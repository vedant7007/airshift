import "server-only";
import { z } from "zod";
import { errorMessage } from "@/lib/errors";
import { logger } from "@/lib/logger";
import type { AirPlan } from "@/lib/air/plan";
import type { Household } from "@/lib/air/profile";
import { weekdayName } from "@/lib/air/time";
import { countInjectionAttempts } from "@/lib/security/prompt-defense";
import { TtlLruCache } from "./cache";
import { planFacts } from "./facts";
import { aiBudget, type DailyBudget } from "./budget";
import { isExhausted, MAX_OUTPUT_TOKENS, type TextModel } from "./model";
import { allowedNumbers, isGrounded } from "./number-guard";
import { COACH_SYSTEM_PROMPT, coachPrompt } from "./prompts";
import { percentOf } from "@/lib/format";

const CACHE_ENTRIES = 200;
const CACHE_TTL_MS = 15 * 60 * 1_000;
const LIMITS = { headline: 100, briefing: 600, why: 260 } as const;

/** The personal briefing shown above the plan. */
export interface Coaching {
  headline: string;
  briefing: string;
  /** One human explanation per change id. */
  whys: Record<string, string>;
  source: "ai" | "engine";
  /** Who wrote the words, for the honest badge: a model name, or the engine. */
  by: string;
}

/** Why the engine's own wording was used, for logs and the UI badge. */
export type CoachingReason =
  "ok" | "cached" | "offline" | "invalid" | "ungrounded" | "exhausted" | "error";

export interface CoachingOutcome {
  coaching: Coaching;
  reason: CoachingReason;
}

/** JSON schema sent to the model for structured output. */
export const COACH_JSON_SCHEMA = {
  type: "object",
  properties: {
    headline: { type: "string" },
    briefing: { type: "string" },
    whys: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, text: { type: "string" } },
        required: ["id", "text"],
        additionalProperties: false,
      },
    },
  },
  required: ["headline", "briefing", "whys"],
  additionalProperties: false,
} as const;

const coachSchema = z.object({
  headline: z.string().trim().min(1).max(LIMITS.headline),
  briefing: z.string().trim().min(1).max(LIMITS.briefing),
  whys: z.array(z.object({ id: z.string(), text: z.string().trim().min(1).max(LIMITS.why) })),
});

const cache = new TtlLruCache<Coaching>(CACHE_ENTRIES, CACHE_TTL_MS);

/** Name shown when the deterministic engine wrote the words. */
const ENGINE_NAME = "the AirShift engine";

/**
 * The engine's own briefing, used offline and whenever the AI's answer fails validation.
 * @param plan - the computed plan.
 */
export function engineCoaching(plan: AirPlan): Coaching {
  const lead = plan.changes.find((change) => change.applied);
  const percent = percentOf(plan.saved.share);
  const day = weekdayName(plan.date);
  return {
    headline: lead
      ? lead.title
      : `Air on ${day} is ${plan.day.worst.label.toLowerCase()} at its worst`,
    briefing:
      percent > 0
        ? `${day}'s air averages ${String(Math.round(plan.day.mean))} µg/m³ of PM2.5, ${plan.day.whoMultiple.toFixed(1)} times the WHO daily guideline. The plan below keeps your routine but moves it into cleaner hours and cleaner air, cutting what you breathe in by ${String(percent)}%.`
        : `${day}'s air averages ${String(Math.round(plan.day.mean))} µg/m³ of PM2.5. Your routine already sits in the cleanest hours available, so the tips below are where the gains are.`,
    whys: Object.fromEntries(plan.changes.map((change) => [change.id, change.reason])),
    source: "engine",
    by: ENGINE_NAME,
  };
}

/** Keeps only grounded whys for known change ids; anything else falls back to the engine. */
function mergeWhys(
  plan: AirPlan,
  whys: readonly { id: string; text: string }[],
  allowed: ReadonlySet<number>,
): Record<string, string> {
  const fallback = engineCoaching(plan).whys;
  const generated = new Map(whys.map((why) => [why.id, why.text]));
  return Object.fromEntries(
    plan.changes.map((change) => {
      const text = generated.get(change.id);
      return [
        change.id,
        text !== undefined && isGrounded(text, allowed)
          ? text
          : (fallback[change.id] ?? change.reason),
      ];
    }),
  );
}

function parseCoaching(
  raw: string,
  plan: AirPlan,
  allowed: ReadonlySet<number>,
  by: string,
): CoachingOutcome {
  let json: unknown;
  try {
    json = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return { coaching: engineCoaching(plan), reason: "invalid" };
  }
  const parsed = coachSchema.safeParse(json);
  if (!parsed.success) return { coaching: engineCoaching(plan), reason: "invalid" };
  const { headline, briefing, whys } = parsed.data;
  if (!isGrounded(headline, allowed) || !isGrounded(briefing, allowed)) {
    return { coaching: engineCoaching(plan), reason: "ungrounded" };
  }
  return {
    coaching: { headline, briefing, whys: mergeWhys(plan, whys, allowed), source: "ai", by },
    reason: "ok",
  };
}

/**
 * Asks the AI model to explain the plan in human terms. Numbers stay the engine's: generated
 * text containing any figure that is not in the facts is discarded. When the daily AI budget
 * or the provider's quota is spent, the reason says so and the engine's words are used.
 * @param model - the configured model, or null offline.
 * @param plan - the computed plan.
 * @param household - the household it is for.
 * @param budget - daily AI call budget; tests inject their own.
 */
export async function coachPlan(
  model: TextModel | null,
  plan: AirPlan,
  household: Household,
  budget: DailyBudget = aiBudget,
): Promise<CoachingOutcome> {
  if (!model) return { coaching: engineCoaching(plan), reason: "offline" };
  const facts = planFacts(plan, household);
  const key = JSON.stringify([model.id, facts, household.notes]);
  const hit = cache.get(key);
  if (hit) return { coaching: hit, reason: "cached" };
  if (!budget.take()) return { coaching: engineCoaching(plan), reason: "exhausted" };
  const injections = countInjectionAttempts(household.notes);
  if (injections > 0) logger.warn("coach.injection_suspected", { count: injections });
  try {
    const raw = await model.generate({
      system: COACH_SYSTEM_PROMPT,
      prompt: coachPrompt(facts, household.notes),
      maxOutputTokens: MAX_OUTPUT_TOKENS.coach,
      jsonSchema: COACH_JSON_SCHEMA,
    });
    const outcome = parseCoaching(raw, plan, allowedNumbers(facts), model.label);
    if (outcome.reason === "ok") cache.set(key, outcome.coaching);
    else logger.warn("coach.fallback", { reason: outcome.reason });
    return outcome;
  } catch (error) {
    logger.warn("coach.error", { message: errorMessage(error) });
    return { coaching: engineCoaching(plan), reason: isExhausted(error) ? "exhausted" : "error" };
  }
}

/** Clears cached coaching; used by tests. */
export function clearCoachCache(): void {
  cache.clear();
}

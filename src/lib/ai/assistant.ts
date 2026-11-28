import "server-only";
import { errorMessage } from "@/lib/errors";
import { logger } from "@/lib/logger";
import type { AirPlan } from "@/lib/air/plan";
import { type ChatTurn, type Household, LIMITS } from "@/lib/air/profile";
import { friendlyTime } from "@/lib/air/time";
import { countInjectionAttempts } from "@/lib/security/prompt-defense";
import { planFacts } from "./facts";
import { aiBudget, type DailyBudget } from "./budget";
import { isExhausted, MAX_OUTPUT_TOKENS, type TextModel } from "./model";
import { allowedNumbers, isGrounded } from "./number-guard";
import { ASSISTANT_SYSTEM_PROMPT, assistantPrompt } from "./prompts";

export interface AssistantAnswer {
  reply: string;
  source: "ai" | "engine";
  /** Shown above the reply when AI is unavailable, so users know why the answer is simpler. */
  notice?: string;
}

/** What users see when the AI allowance or the provider's quota is used up. */
export const AI_EXHAUSTED_NOTICE =
  "AI answers are resting: today's AI allowance is used up. This answer comes from the AirShift engine, using the same numbers. AI is back after midnight UTC.";

const exhausted = (message: string, plan: AirPlan): AssistantAnswer => ({
  reply: offlineReply(message, plan),
  source: "engine",
  notice: AI_EXHAUSTED_NOTICE,
});

/** Rule-based replies by topic, built from the plan, so the chat works without an API key. */
const OFFLINE_TOPICS: { pattern: RegExp; reply: (plan: AirPlan) => string }[] = [
  {
    pattern: /run|walk|exercise|workout|jog|gym|outside|outdoor|play/,
    reply: (plan) =>
      `The cleanest daytime hour is ${friendlyTime(plan.day.facts.ventilateAt)}, at ${String(Math.round(plan.day.facts.ventilatePm25))} µg/m³. The worst is ${friendlyTime(plan.day.facts.peakAt)}, at ${String(Math.round(plan.day.facts.peakPm25))} µg/m³. Hard breathing pulls in several times more air, so time workouts for the clean hour or move them indoors.`,
  },
  {
    pattern: /window|ventilat|fresh air|open/,
    reply: (plan) =>
      `Keep windows shut and air the home once, at ${friendlyTime(plan.day.facts.ventilateAt)}, for 10 to 15 minutes. That is today's cleanest daytime hour.`,
  },
  {
    pattern: /purifier|filter|hepa|clean the air/,
    reply: () =>
      "A true-HEPA purifier sized for the room (CADR in cubic feet per minute at least two-thirds of the floor area in square feet) cut indoor PM2.5 by 48% to 78% in field studies. Run it where you sleep, door closed.",
  },
  {
    pattern: /mask|n95|ffp2/,
    reply: () =>
      "A well-fitted N95 or FFP2 filters at least 95% or 94% of particles, but only if it seals at the nose and chin. Cloth masks leak at the sides.",
  },
];

const offlineDefault = (plan: AirPlan): string =>
  `Today averages ${String(Math.round(plan.day.mean))} µg/m³ of PM2.5. Ask me about timing your workout, airing the home, purifiers, masks or a cleaner commute.`;

/**
 * Picks a rule-based reply for a question.
 * @param message - the question.
 * @param plan - the household's computed plan.
 */
export function offlineReply(message: string, plan: AirPlan): string {
  const text = message.toLowerCase();
  const topic = OFFLINE_TOPICS.find(({ pattern }) => pattern.test(text));
  return topic ? topic.reply(plan) : offlineDefault(plan);
}

/** One question from a household, with the recent conversation. */
export interface Question {
  household: Household;
  history: readonly ChatTurn[];
  message: string;
}

/**
 * Answers one question about the plan. The AI's answer is used only if every number in it
 * comes from the plan's facts; otherwise the rule-based answer is returned. When the AI
 * allowance is spent, the rule-based answer comes with a notice saying so.
 * @param model - the configured model, or null offline.
 * @param plan - the household's computed plan.
 * @param question - who is asking, the conversation so far and the new question.
 * @param budget - daily AI call budget; tests inject their own.
 */
export async function answerQuestion(
  model: TextModel | null,
  plan: AirPlan,
  { household, history, message }: Question,
  budget: DailyBudget = aiBudget,
): Promise<AssistantAnswer> {
  if (!model) return { reply: offlineReply(message, plan), source: "engine" };
  if (!budget.take()) return exhausted(message, plan);
  const injections = countInjectionAttempts(message);
  if (injections > 0) logger.warn("assistant.injection_suspected", { count: injections });
  const facts = planFacts(plan, household);
  try {
    const reply = await model.generate({
      system: ASSISTANT_SYSTEM_PROMPT,
      prompt: assistantPrompt(facts, history, message),
      maxOutputTokens: MAX_OUTPUT_TOKENS.chat,
    });
    const trimmed = reply.slice(0, LIMITS.chatReplyMax);
    if (isGrounded(trimmed, allowedNumbers([...facts, message]))) {
      return { reply: trimmed, source: "ai" };
    }
    logger.warn("assistant.ungrounded", {});
    return { reply: offlineReply(message, plan), source: "engine" };
  } catch (error) {
    logger.warn("assistant.error", { message: errorMessage(error) });
    if (isExhausted(error)) return exhausted(message, plan);
    return { reply: offlineReply(message, plan), source: "engine" };
  }
}

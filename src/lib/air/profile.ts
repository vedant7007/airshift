import { z } from "zod";
import { AGE_GROUPS, COMMUTE_MODES } from "./science";
import { MINUTES_PER_DAY } from "./time";

/** Text and number limits shared by the form, the API and the prompts. */
export const LIMITS = {
  placeNameMax: 120,
  notesMax: 300,
  commuteKmMax: 100,
  chatMessageMax: 400,
  chatReplyMax: 1_100,
  chatHistoryMax: 6,
  placeQueryMin: 2,
  placeQueryMax: 80,
} as const;

export const CONDITIONS = ["asthma", "heart", "pregnancy"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const COOKING_FUELS = ["lpg", "electric", "biomass"] as const;
export type CookingFuel = (typeof COOKING_FUELS)[number];

/** Trims, collapses whitespace and removes control characters from free text. */
const cleanText = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform((value) =>
      value
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .pipe(z.string().max(max));

const minuteOfDay = z
  .number()
  .int()
  .min(0)
  .max(MINUTES_PER_DAY - 1);

export const placeSchema = z.object({
  name: cleanText(LIMITS.placeNameMax).pipe(z.string().min(1, "Pick a place")),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  countryCode: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
});
export type Place = z.output<typeof placeSchema>;

/** Everything AirShift knows about a household. Nothing here is stored on the server. */
export const householdSchema = z.object({
  place: placeSchema,
  /** Which forecast day to plan, YYYY-MM-DD in the place's local time. Defaults to the first full day. */
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  age: z.enum(AGE_GROUPS),
  conditions: z.array(z.enum(CONDITIONS)).max(CONDITIONS.length).default([]),
  children: z.boolean().default(false),
  olderAdults: z.boolean().default(false),
  home: z.object({
    windowsOpen: z.boolean(),
    purifier: z.boolean(),
    cookingFuel: z.enum(COOKING_FUELS).default("lpg"),
    incense: z.boolean().default(false),
  }),
  commute: z
    .object({
      mode: z.enum(COMMUTE_MODES),
      km: z.number().min(0.5).max(LIMITS.commuteKmMax),
      daysPerWeek: z.number().int().min(1).max(7),
      leaveAt: minuteOfDay,
      returnAt: minuteOfDay,
      flexible: z.boolean(),
      carOccupants: z.number().int().min(1).max(7).default(1),
    })
    .refine((commute) => commute.returnAt > commute.leaveAt, {
      message: "Return time must be after you leave",
      path: ["returnAt"],
    })
    .nullable(),
  exercise: z.object({ at: minuteOfDay, minutes: z.number().int().min(10).max(120) }).nullable(),
  eveningWalk: z.boolean().default(false),
  schoolRun: z.boolean().default(false),
  worksOutdoors: z.boolean().default(false),
  notes: cleanText(LIMITS.notesMax).default(""),
});

export type Household = z.output<typeof householdSchema>;
export type HouseholdInput = z.input<typeof householdSchema>;

/**
 * Flattens Zod issues into one message per field path, for forms.
 * @param error - a Zod error.
 */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    fields[key] ??= issue.message;
  }
  return fields;
}

/** One turn of the assistant conversation. */
export const chatTurnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: cleanText(LIMITS.chatReplyMax).pipe(z.string().min(1)),
});
export type ChatTurn = z.output<typeof chatTurnSchema>;

/** Body of POST /api/assistant. The plan is recomputed on the server, never trusted from the client. */
export const assistantRequestSchema = z.object({
  household: householdSchema,
  message: cleanText(LIMITS.chatMessageMax).pipe(z.string().min(1, "Type a question first")),
  history: z.array(chatTurnSchema).max(LIMITS.chatHistoryMax).default([]),
});
export type AssistantRequest = z.output<typeof assistantRequestSchema>;

import { z } from "zod";
import type { ChatTurn, Household, Place } from "@/lib/air/profile";
import { placeSchema } from "@/lib/air/profile";

const GENERIC_ERROR = "Something went wrong. Please try again.";

/** Error from the API with optional per-field messages for the form. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const errorBodySchema = z.object({
  error: z.object({
    message: z.string().optional(),
    fields: z.record(z.string(), z.string()).optional(),
  }),
});

export const coachingSchema = z.object({
  headline: z.string(),
  briefing: z.string(),
  whys: z.record(z.string(), z.string()),
  source: z.enum(["ai", "engine"]),
  by: z.string(),
});
export type Coaching = z.output<typeof coachingSchema>;

/** What /api/plan returns: the forecast day and coaching. The plan itself is computed locally. */
export const planResponseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hourly: z.array(z.number().min(0).max(5_000)).length(24),
  coaching: coachingSchema,
  ai: z.enum(["ok", "cached", "offline", "invalid", "ungrounded", "exhausted", "error"]),
  dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(16),
  timezone: z.string(),
  current: z.object({ pm25: z.number().min(0), usAqi: z.number().nullable() }).nullable(),
});
export type PlanResponse = z.output<typeof planResponseSchema>;

const assistantAnswerSchema = z.object({
  reply: z.string(),
  source: z.enum(["ai", "engine"]),
  notice: z.string().optional(),
});
export type AssistantAnswer = z.output<typeof assistantAnswerSchema>;

const placesSchema = z.object({ places: z.array(placeSchema).max(10) });

async function readResponse<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = errorBodySchema.safeParse(data);
    const details = failure.success ? failure.data.error : {};
    throw new ApiError(details.message ?? GENERIC_ERROR, response.status, details.fields);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError(GENERIC_ERROR, response.status);
  return parsed.data;
}

const postJson = async <T>(
  url: string,
  body: unknown,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> =>
  readResponse(
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    }),
    schema,
  );

/**
 * Asks the server for the forecast day and coaching for a household.
 * @param household - validated household (the place and optionally a date).
 * @param signal - cancellation signal.
 */
export function requestPlan(household: Household, signal?: AbortSignal): Promise<PlanResponse> {
  return postJson("/api/plan", household, planResponseSchema, signal);
}

/**
 * Sends one assistant question; the server recomputes the plan from the household.
 * @param household - validated household.
 * @param history - recent turns.
 * @param message - the new question.
 * @param signal - cancellation signal.
 */
export function askAssistant(
  household: Household,
  history: readonly ChatTurn[],
  message: string,
  signal?: AbortSignal,
): Promise<AssistantAnswer> {
  return postJson("/api/assistant", { household, history, message }, assistantAnswerSchema, signal);
}

/**
 * Searches places by name.
 * @param query - at least two characters.
 * @param signal - cancellation signal.
 */
export async function findPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const response = await fetch(`/api/places?q=${encodeURIComponent(query)}`, { signal });
  return (await readResponse(response, placesSchema)).places;
}

/** What /api/air returns: the air now and one day of hourly PM2.5, for the live card. */
export const airResponseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Local hour now, or null when the day shown is not today. */
  hour: z.number().int().min(0).max(23).nullable(),
  hourly: z.array(z.number().min(0).max(5_000)).length(24),
  timezone: z.string(),
  current: z.object({ pm25: z.number().min(0), usAqi: z.number().nullable() }).nullable(),
});
export type AirResponse = z.output<typeof airResponseSchema>;

const coordinateQuery = (latitude: number, longitude: number): string =>
  `lat=${latitude.toFixed(4)}&lon=${longitude.toFixed(4)}`;

/**
 * Live air for a place: the reading now and today's hourly forecast.
 * @param place - where.
 * @param signal - cancellation signal.
 */
export async function fetchAir(
  place: Pick<Place, "latitude" | "longitude">,
  signal?: AbortSignal,
): Promise<AirResponse> {
  const response = await fetch(`/api/air?${coordinateQuery(place.latitude, place.longitude)}`, {
    signal,
  });
  return readResponse(response, airResponseSchema);
}

const reverseSchema = z.object({ place: placeSchema });

/**
 * Names the town or city at a point.
 * @param latitude - decimal degrees.
 * @param longitude - decimal degrees.
 * @param signal - cancellation signal.
 */
export async function nameLocation(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<Place> {
  const response = await fetch(`/api/places/reverse?${coordinateQuery(latitude, longitude)}`, {
    signal,
  });
  return (await readResponse(response, reverseSchema)).place;
}

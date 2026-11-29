import "server-only";
import { NextResponse } from "next/server";
import { answerQuestion } from "@/lib/ai/assistant";
import { coachPlan } from "@/lib/ai/coach";
import type { TextModel } from "@/lib/ai/model";
import { completeDates, dayProfile, localNow, pickDate } from "@/lib/air/forecast";
import { buildPlan, type AirPlan } from "@/lib/air/plan";
import { assistantRequestSchema, type Household, householdSchema, LIMITS } from "@/lib/air/profile";
import { fetchForecast, ProviderError, reversePlace, searchPlaces } from "@/lib/air/provider";
import {
  airRateLimiter,
  chatRateLimiter,
  placesRateLimiter,
  planRateLimiter,
  type SlidingWindowRateLimiter,
} from "@/lib/security/rate-limit";
import { errorResponse, guardRequest, HTTP_STATUS, okResponse, parseJsonRequest } from "./api";

/** Dependencies are injected so route logic is testable without network calls. */
export interface HandlerDeps {
  model?: () => TextModel | null;
  forecast?: typeof fetchForecast;
  places?: typeof searchPlaces;
  reverse?: typeof reversePlace;
  now?: () => Date;
  limiter?: SlidingWindowRateLimiter;
}

type PlanResult =
  | {
      ok: true;
      plan: AirPlan;
      dates: string[];
      timezone: string;
      current: { pm25: number; usAqi: number | null } | null;
    }
  | { ok: false; response: NextResponse };

const providerFailure = (error: unknown): NextResponse => {
  if (error instanceof ProviderError) {
    return errorResponse(HTTP_STATUS.badGateway, "provider_unavailable", error.message);
  }
  throw error;
};

/** Fetches the forecast and computes the plan for a household. Shared by both POST routes. */
async function planFor(
  household: Household,
  forecast: typeof fetchForecast,
  now: () => Date,
): Promise<PlanResult> {
  let data;
  try {
    data = await forecast(household.place.latitude, household.place.longitude);
  } catch (error) {
    return { ok: false, response: providerFailure(error) };
  }
  const dates = completeDates(data);
  const date = pickDate(dates, localNow(data.timezone, now()), household.date);
  const hourly = date === null ? null : dayProfile(data, date);
  if (date === null || hourly === null) {
    return {
      ok: false,
      response: errorResponse(
        HTTP_STATUS.badGateway,
        "forecast_incomplete",
        "No complete forecast day is available for this place yet.",
      ),
    };
  }
  return {
    ok: true,
    plan: buildPlan(household, date, hourly),
    dates,
    timezone: data.timezone,
    current: data.current ? { pm25: data.current.pm25, usAqi: data.current.usAqi } : null,
  };
}

/** POST /api/plan: live forecast, computed plan and AI coaching (when configured). */
export function createPlanHandler({
  model = () => null,
  forecast = fetchForecast,
  now = () => new Date(),
  limiter = planRateLimiter,
}: HandlerDeps) {
  return async function POST(request: Request): Promise<NextResponse> {
    const parsed = await parseJsonRequest(request, householdSchema, limiter);
    if (!parsed.ok) return parsed.response;
    const result = await planFor(parsed.data, forecast, now);
    if (!result.ok) return result.response;
    const coaching = await coachPlan(model(), result.plan, parsed.data);
    // The browser recomputes the plan from these inputs with the same engine, so only the
    // forecast day and the coaching travel over the wire.
    return okResponse({
      date: result.plan.date,
      hourly: result.plan.hourly,
      coaching: coaching.coaching,
      ai: coaching.reason,
      dates: result.dates,
      timezone: result.timezone,
      current: result.current,
    });
  };
}

/** POST /api/assistant: answers a question about the household's freshly recomputed plan. */
export function createAssistantHandler({
  model = () => null,
  forecast = fetchForecast,
  now = () => new Date(),
  limiter = chatRateLimiter,
}: HandlerDeps) {
  return async function POST(request: Request): Promise<NextResponse> {
    const parsed = await parseJsonRequest(request, assistantRequestSchema, limiter);
    if (!parsed.ok) return parsed.response;
    const { household, history, message } = parsed.data;
    const result = await planFor(household, forecast, now);
    if (!result.ok) return result.response;
    return okResponse(await answerQuestion(model(), result.plan, { household, history, message }));
  };
}

/** GET /api/places?q=: place search for the location picker. */
export function createPlacesHandler({
  places = searchPlaces,
  limiter = placesRateLimiter,
}: HandlerDeps) {
  return async function GET(request: Request): Promise<NextResponse> {
    const rejected = guardRequest(request, limiter);
    if (rejected) return rejected;
    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (query.length < LIMITS.placeQueryMin || query.length > LIMITS.placeQueryMax) {
      return errorResponse(
        HTTP_STATUS.unprocessable,
        "validation_failed",
        `Type ${String(LIMITS.placeQueryMin)} to ${String(LIMITS.placeQueryMax)} characters.`,
      );
    }
    try {
      return okResponse({ places: await places(query) });
    } catch (error) {
      return providerFailure(error);
    }
  };
}

/** Reads ?lat= and ?lon= as finite, in-range coordinates. */
export function parseCoordinates(url: string): { latitude: number; longitude: number } | null {
  const params = new URL(url).searchParams;
  const read = (key: string, limit: number): number | null => {
    const raw = params.get(key);
    if (raw === null || raw.trim() === "" || raw.length > 20) return null;
    const value = Number(raw);
    return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
  };
  const latitude = read("lat", 90);
  const longitude = read("lon", 180);
  return latitude === null || longitude === null ? null : { latitude, longitude };
}

/**
 * Shared front door for the coordinate routes: origin and rate-limit checks, then ?lat=&lon=.
 * @returns the point, or the response that rejects the request.
 */
function coordinateRequest(
  request: Request,
  limiter: SlidingWindowRateLimiter,
): { latitude: number; longitude: number } | NextResponse {
  const rejected = guardRequest(request, limiter);
  if (rejected) return rejected;
  return (
    parseCoordinates(request.url) ??
    errorResponse(
      HTTP_STATUS.unprocessable,
      "validation_failed",
      "Send lat between -90 and 90 and lon between -180 and 180.",
    )
  );
}

/** GET /api/air?lat=&lon=: the air right now and today's 24 hourly PM2.5 values. No AI. */
export function createAirHandler({
  forecast = fetchForecast,
  now = () => new Date(),
  limiter = airRateLimiter,
}: HandlerDeps) {
  return async function GET(request: Request): Promise<NextResponse> {
    const point = coordinateRequest(request, limiter);
    if (point instanceof NextResponse) return point;
    let data;
    try {
      data = await forecast(point.latitude, point.longitude);
    } catch (error) {
      return providerFailure(error);
    }
    const local = localNow(data.timezone, now());
    const dates = completeDates(data);
    const date = dates.includes(local.date) ? local.date : dates[0];
    const hourly = date === undefined ? null : dayProfile(data, date);
    if (date === undefined || hourly === null) {
      return errorResponse(
        HTTP_STATUS.badGateway,
        "forecast_incomplete",
        "No complete forecast day is available for this place yet.",
      );
    }
    return okResponse({
      date,
      hour: date === local.date ? local.hour : null,
      hourly,
      timezone: data.timezone,
      current: data.current ? { pm25: data.current.pm25, usAqi: data.current.usAqi } : null,
    });
  };
}

/** GET /api/places/reverse?lat=&lon=: the town or city at a point, for "Use my location". */
export function createReverseHandler({
  reverse = reversePlace,
  limiter = airRateLimiter,
}: HandlerDeps) {
  return async function GET(request: Request): Promise<NextResponse> {
    const point = coordinateRequest(request, limiter);
    if (point instanceof NextResponse) return point;
    return okResponse({ place: await reverse(point.latitude, point.longitude) });
  };
}

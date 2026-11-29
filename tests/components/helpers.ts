import { vi } from "vitest";
import { dayProfile } from "@/lib/air/forecast";
import type { Place } from "@/lib/air/profile";
import type { AirResponse, PlanResponse } from "@/lib/client/api";
import { DELHI_DATE, delhiForecast } from "../fixtures";

/** The place every component test searches for and chooses. */
export const NEW_DELHI: Place = {
  name: "New Delhi, Delhi, India",
  latitude: 28.6139,
  longitude: 77.209,
  countryCode: "IN",
};

export const LAHORE: Place = {
  name: "Lahore, Punjab, Pakistan",
  latitude: 31.5497,
  longitude: 74.3436,
  countryCode: "PK",
};

export const FORECAST_DATES = ["2026-11-28", "2026-11-29", "2026-11-30"];

/** A JSON response like the API routes send. */
export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** A /api/plan response for one fixture day, shaped by planResponseSchema. */
export function planResponse(
  date: string = DELHI_DATE,
  source: "ai" | "engine" = "engine",
  ai: PlanResponse["ai"] = source === "ai" ? "ok" : "offline",
): PlanResponse {
  const hourly = dayProfile(delhiForecast(), date);
  if (!hourly) throw new Error(`fixture has no complete day ${date}`);
  return {
    date,
    hourly,
    coaching: {
      headline: "Move the workout to the afternoon",
      briefing: "The morning is the smokiest part of the day.",
      whys: {},
      source,
      by: source === "ai" ? "Claude Haiku 5.5" : "the AirShift engine",
    },
    ai,
    dates: FORECAST_DATES,
    timezone: "Asia/Kolkata",
    current: { pm25: 189.5, usAqi: 254 },
  };
}

/** A /api/air response: the fixture day, read at 10 AM. */
export function airResponse(date: string = DELHI_DATE): AirResponse {
  const hourly = dayProfile(delhiForecast(), date);
  if (!hourly) throw new Error(`fixture has no complete day ${date}`);
  return {
    date,
    hour: 10,
    hourly,
    timezone: "Asia/Kolkata",
    current: { pm25: 189.5, usAqi: 254 },
  };
}

/** An Error that the app's isAbortError recognises. */
export function abortError(): Error {
  return Object.assign(new Error("The operation was aborted."), { name: "AbortError" });
}

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

/**
 * Replaces global fetch with a router keyed by path prefix ("/api/places", "/api/plan").
 * Unknown paths fail the test loudly.
 */
export type FakeFetch = ReturnType<typeof vi.fn<typeof fetch>>;

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

export function mockFetch(routes: Record<string, Handler>): FakeFetch {
  const fake = vi.fn<typeof fetch>((input, init) => {
    const url = urlOf(input);
    const route = Object.keys(routes).find((prefix) => url.startsWith(prefix));
    if (route === undefined) return Promise.reject(new Error(`unexpected fetch ${url}`));
    const handler = routes[route]!;
    return Promise.resolve(handler(url, init));
  });
  vi.stubGlobal("fetch", fake);
  return fake;
}

/** A fetch that never settles until its signal aborts, then rejects like the browser does. */
export function pendingUntilAborted(init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(abortError()));
  });
}

/** Parses the JSON body a fake fetch was called with. */
export function sentBody(fake: FakeFetch, call = 0): unknown {
  const init = fake.mock.calls[call]?.[1];
  return typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
}

/** jsdom has no matchMedia; this one reports reduced motion as asked. */
export function stubMatchMedia(reducedMotion: boolean): ReturnType<typeof vi.fn> {
  const matchMedia = vi.fn((query: string) => ({
    matches: reducedMotion && query.includes("prefers-reduced-motion: reduce"),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }));
  vi.stubGlobal("matchMedia", matchMedia);
  return matchMedia;
}

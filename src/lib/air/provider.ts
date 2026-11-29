import "server-only";
import { z } from "zod";
import { TtlLruCache } from "@/lib/ai/cache";
import { logger } from "@/lib/logger";
import { errorMessage } from "@/lib/errors";
import { type AirForecast, parseOpenMeteo } from "./forecast";
import type { Place } from "./profile";
import sample from "./sample-delhi.json";

const AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";
/** Nominatim's usage policy asks every client to identify itself. */
const USER_AGENT = "AirShift/1.0 (+https://airshift-app.vercel.app)";
const TIMEOUT_MS = 8_000;
/** Forecasts update hourly; 15 minutes of reuse saves calls without going stale. */
const FORECAST_TTL_MS = 15 * 60 * 1_000;
const PLACES_TTL_MS = 24 * 60 * 60 * 1_000;
const CACHE_ENTRIES = 500;
const MAX_PLACES = 6;
/** Two decimals is about 1 km, finer than the forecast grid, so nearby users share a cache entry. */
const COORD_DECIMALS = 2;

/** Lets tests replace the network. */
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export class ProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderError";
  }
}

const forecastCache = new TtlLruCache<AirForecast>(CACHE_ENTRIES, FORECAST_TTL_MS);
const placesCache = new TtlLruCache<Place[]>(CACHE_ENTRIES, PLACES_TTL_MS);

async function getJson(
  fetcher: Fetcher,
  url: string,
  headers: Record<string, string> = {},
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(url, {
      headers: { Accept: "application/json", ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    logger.warn("provider.unreachable", { message: errorMessage(error) });
    throw new ProviderError("The air quality service could not be reached.");
  }
  if (!response.ok) {
    logger.warn("provider.status", { status: response.status });
    throw new ProviderError("The air quality service returned an error.");
  }
  return response.json().catch(() => null);
}

/**
 * Builds the forecast request URL: hourly PM2.5, PM10 and US AQI in the place's local time.
 * @param latitude - decimal degrees.
 * @param longitude - decimal degrees.
 */
export function forecastUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(COORD_DECIMALS),
    longitude: longitude.toFixed(COORD_DECIMALS),
    hourly: "pm2_5,pm10,us_aqi",
    current: "pm2_5,us_aqi",
    timezone: "auto",
    forecast_days: "3",
  });
  return `${AIR_URL}?${params.toString()}`;
}

/** Whether to serve the bundled sample instead of live data (end-to-end tests only). */
const sampleMode = (): boolean => process.env.AIR_SAMPLE_MODE === "1";

/**
 * Fetches the hourly air quality forecast for a place, with caching.
 * @param latitude - decimal degrees.
 * @param longitude - decimal degrees.
 * @param fetcher - network function; tests inject a fake.
 * @throws ProviderError when the service is unreachable or returns unusable data.
 */
export async function fetchForecast(
  latitude: number,
  longitude: number,
  fetcher: Fetcher = fetch,
): Promise<AirForecast> {
  if (sampleMode()) {
    const forecast = parseOpenMeteo(sample);
    if (forecast) return forecast;
  }
  const url = forecastUrl(latitude, longitude);
  const hit = forecastCache.get(url);
  if (hit) return hit;
  const forecast = parseOpenMeteo(await getJson(fetcher, url));
  if (!forecast) throw new ProviderError("The air quality forecast was incomplete.");
  forecastCache.set(url, forecast);
  return forecast;
}

const geocodeSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional(),
        country_code: z.string().optional(),
        admin1: z.string().optional(),
      }),
    )
    .optional(),
});

/**
 * Searches places by name with the Open-Meteo geocoding service.
 * @param query - 2 to 80 characters typed by the user.
 * @param fetcher - network function; tests inject a fake.
 */
export async function searchPlaces(query: string, fetcher: Fetcher = fetch): Promise<Place[]> {
  const key = query.trim().toLowerCase();
  const hit = placesCache.get(key);
  if (hit) return hit;
  const params = new URLSearchParams({
    name: key,
    count: String(MAX_PLACES),
    language: "en",
    format: "json",
  });
  const parsed = geocodeSchema.safeParse(
    await getJson(fetcher, `${GEOCODE_URL}?${params.toString()}`),
  );
  const places = (parsed.success ? (parsed.data.results ?? []) : []).map((result): Place => ({
    name: [result.name, result.admin1, result.country].filter(Boolean).join(", "),
    latitude: result.latitude,
    longitude: result.longitude,
    ...(result.country_code && /^[A-Z]{2}$/.test(result.country_code)
      ? { countryCode: result.country_code }
      : {}),
  }));
  placesCache.set(key, places);
  return places;
}

const reverseSchema = z.object({
  address: z
    .object({
      city: z.string().optional(),
      town: z.string().optional(),
      village: z.string().optional(),
      suburb: z.string().optional(),
      county: z.string().optional(),
      state: z.string().optional(),
      country: z.string().optional(),
      country_code: z.string().optional(),
    })
    .optional(),
});

/** A readable name for coordinates when no place name is known. */
export const coordinateName = (latitude: number, longitude: number): string =>
  `Near ${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`;

type ReverseAddress = NonNullable<z.output<typeof reverseSchema>["address"]>;

/** "Hyderabad, Telangana, India" from a Nominatim address, or null when it names nothing. */
function placeFromAddress(
  address: ReverseAddress | undefined,
  latitude: number,
  longitude: number,
): Place | null {
  if (!address) return null;
  const local = address.city ?? address.town ?? address.village ?? address.suburb;
  const name = [local ?? address.county, address.state, address.country].filter(Boolean).join(", ");
  if (!name) return null;
  const code = address.country_code?.toUpperCase();
  return {
    name,
    latitude,
    longitude,
    ...(code && /^[A-Z]{2}$/.test(code) ? { countryCode: code } : {}),
  };
}

/**
 * Names the town or city at a point (OpenStreetMap Nominatim, city zoom), so "Use my
 * location" shows "Hyderabad, Telangana, India" instead of raw coordinates. Coordinates are
 * rounded to about 1 km before they leave the server. Falls back to a coordinate name.
 * @param latitude - decimal degrees.
 * @param longitude - decimal degrees.
 * @param fetcher - network function; tests inject a fake.
 */
export async function reversePlace(
  latitude: number,
  longitude: number,
  fetcher: Fetcher = fetch,
): Promise<Place> {
  const lat = latitude.toFixed(COORD_DECIMALS);
  const lon = longitude.toFixed(COORD_DECIMALS);
  const key = `reverse:${lat},${lon}`;
  const hit = placesCache.get(key)?.[0];
  if (hit) return hit;
  const fallback: Place = { name: coordinateName(latitude, longitude), latitude, longitude };
  if (sampleMode()) return fallback;
  const params = new URLSearchParams({ lat, lon, format: "jsonv2", zoom: "10" });
  params.set("accept-language", "en");
  const body = await getJson(fetcher, `${REVERSE_URL}?${params.toString()}`, {
    "User-Agent": USER_AGENT,
  }).catch(() => null);
  const place = placeFromAddress(reverseSchema.safeParse(body).data?.address, latitude, longitude);
  if (!place) return fallback;
  placesCache.set(key, [place]);
  return place;
}

/** Clears provider caches; used by tests. */
export function clearProviderCaches(): void {
  forecastCache.clear();
  placesCache.clear();
}

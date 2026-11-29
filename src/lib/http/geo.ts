import "server-only";
import type { Place } from "@/lib/air/profile";

/** A place guessed from the visitor's network, shown until they pick one themselves. */
export interface ApproximatePlace extends Place {
  approximate: true;
}

const decode = (value: string | null): string => {
  if (!value) return "";
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return "";
  }
};

const countryName = (code: string): string => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
};

/**
 * Reads the city-level location Vercel attaches to each request (from the IP address). Nothing
 * is stored; the browser only uses it to show local air before the visitor chooses a place.
 * @param headers - incoming request headers.
 * @returns the city, or null off Vercel or when the platform has no confident location.
 */
export function approximatePlace(headers: Headers): ApproximatePlace | null {
  const latitude = Number(headers.get("x-vercel-ip-latitude"));
  const longitude = Number(headers.get("x-vercel-ip-longitude"));
  const city = decode(headers.get("x-vercel-ip-city")).slice(0, 60);
  const code = decode(headers.get("x-vercel-ip-country")).toUpperCase();
  const valid =
    headers.has("x-vercel-ip-latitude") &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180;
  if (!valid || city === "") return null;
  const country = /^[A-Z]{2}$/.test(code) ? code : undefined;
  return {
    name: country ? `${city}, ${countryName(country)}` : city,
    latitude,
    longitude,
    ...(country ? { countryCode: country } : {}),
    approximate: true,
  };
}

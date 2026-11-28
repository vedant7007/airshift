import { z } from "zod";

/** One forecast hour, in the location's local time. */
export interface AirHour {
  /** Local date, YYYY-MM-DD. */
  date: string;
  /** Local hour of day, 0 to 23. */
  hour: number;
  /** Fine particles, µg/m³. */
  pm25: number;
  pm10: number | null;
  /** US EPA AQI as computed by the data provider. */
  usAqi: number | null;
}

export interface AirForecast {
  latitude: number;
  longitude: number;
  /** IANA time zone of the location, for example Asia/Kolkata. */
  timezone: string;
  /** Latest modelled values, when the provider sends them. */
  current: { time: string; pm25: number; usAqi: number | null } | null;
  hours: AirHour[];
}

const numberOrNull = z.number().nullable();

const openMeteoSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string().min(1),
  current: z
    .object({ time: z.string(), pm2_5: numberOrNull, us_aqi: numberOrNull.optional() })
    .optional(),
  hourly: z.object({
    time: z.array(z.string()),
    pm2_5: z.array(numberOrNull),
    pm10: z.array(numberOrNull).optional(),
    us_aqi: z.array(numberOrNull).optional(),
  }),
});

const LOCAL_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}):00$/;

type OpenMeteoHourly = z.output<typeof openMeteoSchema>["hourly"];

/** Builds forecast hours, dropping hours without a PM2.5 value or with a malformed time. */
function toHours(hourly: OpenMeteoHourly): AirHour[] {
  return hourly.time.flatMap((time, index): AirHour[] => {
    const match = LOCAL_TIME.exec(time);
    const pm25 = hourly.pm2_5[index];
    if (!match?.[1] || !match[2] || pm25 === null || pm25 === undefined || pm25 < 0) return [];
    return [
      {
        date: match[1],
        hour: Number(match[2]),
        pm25,
        pm10: hourly.pm10?.[index] ?? null,
        usAqi: hourly.us_aqi?.[index] ?? null,
      },
    ];
  });
}

/**
 * Validates an Open-Meteo air quality response and converts it to the app's shape.
 * @param body - untrusted JSON from the provider.
 * @returns the forecast, or null when the body is not a usable response.
 */
export function parseOpenMeteo(body: unknown): AirForecast | null {
  const parsed = openMeteoSchema.safeParse(body);
  if (!parsed.success) return null;
  const { latitude, longitude, timezone, current, hourly } = parsed.data;
  const hours = toHours(hourly);
  if (hours.length === 0) return null;
  const currentPm = current?.pm2_5;
  return {
    latitude,
    longitude,
    timezone,
    current:
      current && currentPm !== null && currentPm !== undefined
        ? { time: current.time, pm25: currentPm, usAqi: current.us_aqi ?? null }
        : null,
    hours,
  };
}

/**
 * Dates that have a PM2.5 value for every hour, in order. Only these can be planned.
 * @param forecast - parsed forecast.
 */
export function completeDates(forecast: AirForecast): string[] {
  const counts = new Map<string, number>();
  for (const { date } of forecast.hours) counts.set(date, (counts.get(date) ?? 0) + 1);
  return [...counts].filter(([, count]) => count === 24).map(([date]) => date);
}

/**
 * The 24 hourly PM2.5 values for a date.
 * @param forecast - parsed forecast.
 * @param date - YYYY-MM-DD, one of {@link completeDates}.
 * @returns 24 values indexed by hour, or null when the date is incomplete.
 */
export function dayProfile(forecast: AirForecast, date: string): number[] | null {
  const day = forecast.hours.filter((hour) => hour.date === date);
  if (day.length !== 24) return null;
  const profile = Array.from({ length: 24 }, () => Number.NaN);
  for (const { hour, pm25 } of day) profile[hour] = pm25;
  return profile.some(Number.isNaN) ? null : profile;
}

/** Evening hour after which "today" is mostly over, so planning starts with tomorrow. */
const LATE_HOUR = 18;

/**
 * The current local date and hour in a time zone.
 * @param timezone - IANA name from the forecast.
 * @param now - the current instant.
 */
export function localNow(timezone: string, now: Date = new Date()): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((entry) => entry.type === type)?.value ?? "00";
  return { date: `${part("year")}-${part("month")}-${part("day")}`, hour: Number(part("hour")) };
}

/**
 * Chooses which day to plan: the requested one if the forecast covers it, else today before
 * 6 PM local time, else the next full day.
 * @param dates - from {@link completeDates}, in order.
 * @param local - from {@link localNow}.
 * @param requested - a date the user picked, if any.
 */
export function pickDate(
  dates: readonly string[],
  local: { date: string; hour: number },
  requested?: string,
): string | null {
  if (requested !== undefined && dates.includes(requested)) return requested;
  const upcoming = dates.filter((date) =>
    local.hour < LATE_HOUR ? date >= local.date : date > local.date,
  );
  return upcoming[0] ?? dates.at(-1) ?? null;
}

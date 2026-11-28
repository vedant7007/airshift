export const MINUTES_PER_DAY = 1_440;
export const MINUTES_PER_HOUR = 60;

/**
 * Formats minutes after midnight as 24-hour clock time.
 * @param minutes - 0 to 1440.
 * @returns for example "07:30"; 1440 is shown as "24:00".
 */
export function clock(minutes: number): string {
  const whole = Math.round(minutes);
  const hours = Math.floor(whole / MINUTES_PER_HOUR);
  const rest = whole % MINUTES_PER_HOUR;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/**
 * Formats minutes after midnight as friendly 12-hour time, for prose.
 * @param minutes - 0 to 1439.
 * @returns for example "7:30 AM" or "2 PM".
 */
export function friendlyTime(minutes: number): string {
  const whole = Math.round(minutes) % MINUTES_PER_DAY;
  const hours24 = Math.floor(whole / MINUTES_PER_HOUR);
  const rest = whole % MINUTES_PER_HOUR;
  const suffix = hours24 < 12 ? "AM" : "PM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return rest === 0
    ? `${String(hours12)} ${suffix}`
    : `${String(hours12)}:${String(rest).padStart(2, "0")} ${suffix}`;
}

/**
 * Parses "HH:MM" into minutes after midnight.
 * @param value - 24-hour clock time.
 * @returns minutes, or null when the value is not a valid time.
 */
export function parseClock(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match?.[1] || !match[2]) return null;
  return Number(match[1]) * MINUTES_PER_HOUR + Number(match[2]);
}

/**
 * Whether two half-open time ranges overlap.
 * @param a - [start, end) in minutes.
 * @param b - [start, end) in minutes.
 */
export function overlaps(a: readonly [number, number], b: readonly [number, number]): boolean {
  return a[0] < b[1] && b[0] < a[1];
}

/**
 * English weekday name for a calendar date, e.g. "Sunday" for 2026-11-29. Plans are often read
 * the evening before, so copy names the day instead of saying "today".
 * @param date - YYYY-MM-DD.
 */
export function weekdayName(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    timeZone: "UTC",
  });
}

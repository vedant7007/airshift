import { HOURS_PER_DAY } from "./science";

/** A run of consecutive hours and its mean PM2.5. */
export interface HourWindow {
  /** First hour, 0 to 23. */
  start: number;
  /** Number of hours. */
  length: number;
  /** Mean PM2.5 over the window, µg/m³. */
  mean: number;
}

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

function scan(
  hourly: readonly number[],
  length: number,
  from: number,
  to: number,
  better: (candidate: number, best: number) => boolean,
): HourWindow | null {
  let best: HourWindow | null = null;
  for (let start = from; start + length <= Math.min(to, HOURS_PER_DAY); start += 1) {
    const value = mean(hourly.slice(start, start + length));
    if (best === null || better(value, best.mean)) best = { start, length, mean: value };
  }
  return best;
}

/**
 * The cleanest run of hours in waking time, for "best time to be outside".
 * @param hourly - 24 hourly PM2.5 values.
 * @param length - hours in the window, default 2.
 * @param from - earliest start hour, default 6 AM.
 * @param to - hour the window must end by, default 10 PM.
 */
export function cleanestWindow(
  hourly: readonly number[],
  length = 2,
  from = 6,
  to = 22,
): HourWindow | null {
  return scan(hourly, length, from, to, (candidate, best) => candidate < best);
}

/**
 * The dirtiest run of hours across the whole day, for "keep windows shut and stay in".
 * @param hourly - 24 hourly PM2.5 values.
 * @param length - hours in the window, default 3.
 */
export function worstWindow(hourly: readonly number[], length = 3): HourWindow | null {
  return scan(hourly, length, 0, HOURS_PER_DAY, (candidate, best) => candidate > best);
}

/**
 * "3 PM to 5 PM" style label for a window.
 * @param window - the window.
 */
export function windowLabel(window: HourWindow): string {
  const hour = (value: number): string => {
    const h = value % HOURS_PER_DAY;
    if (h === 0) return "midnight";
    if (h === 12) return "noon";
    return `${String(h % 12)} ${h < 12 ? "AM" : "PM"}`;
  };
  return `${hour(window.start)} to ${hour(window.start + window.length)}`;
}

import {
  type AgeGroup,
  CIGARETTE_EQUIVALENT_UG_M3_DAY,
  exposureFactor,
  HOURS_PER_DAY,
  type Intensity,
  inhalationRate,
  type Setting,
} from "./science";
import { MINUTES_PER_HOUR } from "./time";

/** What the person is doing in a block of the day. */
export const ACTIVITY_KINDS = [
  "sleep",
  "home",
  "exercise",
  "commute",
  "work",
  "school-run",
  "walk",
  "cooking",
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** One block of the day. Blocks never cross midnight. */
export interface Activity {
  id: string;
  kind: ActivityKind;
  label: string;
  /** Minutes after local midnight. */
  start: number;
  /** Length in minutes. */
  duration: number;
  intensity: Intensity;
  setting: Setting;
  /** Whether a purifier runs here (only matters indoors with windows closed). */
  purifier: boolean;
  /** Present when the block may move: the earliest and latest allowed start. */
  window?: { earliest: number; latest: number };
  /** Whether the same activity can sensibly be done indoors, such as a workout. */
  canMoveIndoors?: boolean;
}

/** How much PM2.5 one block delivers. */
export interface BlockExposure {
  /** Mean outdoor PM2.5 during the block, µg/m³. */
  outdoorMean: number;
  /** Mean PM2.5 the person actually breathes, µg/m³. */
  breathedMean: number;
  /** Concentration × time, µg·h/m³. */
  exposure: number;
  /** Mass of PM2.5 inhaled, µg. */
  doseUg: number;
}

/**
 * Integrates a block over the hourly forecast. Each hour's value applies to every minute of
 * that hour; a block that spans hours is split at the hour boundaries.
 * @param activity - the block.
 * @param profile - 24 hourly PM2.5 values for the day.
 * @param age - age band, which sets the breathing rate.
 */
export function blockExposure(
  activity: Activity,
  profile: readonly number[],
  age: AgeGroup,
): BlockExposure {
  const factor = exposureFactor(activity.setting, activity.purifier);
  const rate = inhalationRate(age, activity.intensity);
  const end = activity.start + activity.duration;
  let outdoor = 0;
  let minute = activity.start;
  while (minute < end) {
    const hour = Math.floor(minute / MINUTES_PER_HOUR);
    const next = Math.min(end, (hour + 1) * MINUTES_PER_HOUR);
    outdoor += (profile[hour] ?? 0) * (next - minute);
    minute = next;
  }
  const hours = activity.duration / MINUTES_PER_HOUR;
  const outdoorMean = activity.duration > 0 ? outdoor / activity.duration : 0;
  const breathedMean = outdoorMean * factor;
  return {
    outdoorMean,
    breathedMean,
    exposure: breathedMean * hours,
    doseUg: breathedMean * rate * hours,
  };
}

/** Totals for a whole day of blocks. */
export interface DayExposure {
  doseUg: number;
  exposure: number;
  /** Time-weighted mean PM2.5 breathed over the blocks, µg/m³. */
  breathedMean: number;
  /** Berkeley Earth cigarette equivalent of the day's exposure. */
  cigarettes: number;
}

/**
 * Sums a day of blocks. The cigarette equivalent uses Berkeley Earth's 22 µg/m³ for 24 hours
 * per cigarette, applied to the time-weighted concentration actually breathed.
 * @param activities - blocks covering the day.
 * @param profile - 24 hourly PM2.5 values.
 * @param age - age band.
 */
export function dayExposure(
  activities: readonly Activity[],
  profile: readonly number[],
  age: AgeGroup,
): DayExposure {
  const blocks = activities.map((activity) => blockExposure(activity, profile, age));
  const doseUg = blocks.reduce((sum, block) => sum + block.doseUg, 0);
  const exposure = blocks.reduce((sum, block) => sum + block.exposure, 0);
  const hours = activities.reduce((sum, activity) => sum + activity.duration, 0) / MINUTES_PER_HOUR;
  return {
    doseUg,
    exposure,
    breathedMean: hours > 0 ? exposure / hours : 0,
    cigarettes: exposure / (CIGARETTE_EQUIVALENT_UG_M3_DAY * HOURS_PER_DAY),
  };
}

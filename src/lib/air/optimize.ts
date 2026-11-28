import { isAtLeast } from "./categories";
import { COMMUTE_INTENSITY, commuteSetting, fillDay, legMinutes } from "./day";
import { type Activity, blockExposure } from "./exposure";
import type { Household } from "./profile";
import type { AgeGroup, CommuteMode } from "./science";
import { friendlyTime, overlaps } from "./time";

export const CHANGE_KINDS = ["retime", "indoors", "windows", "purifier", "commute-mode"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

/** One recommended change and its measured effect on the PM2.5 breathed. */
export interface Change {
  id: string;
  kind: ChangeKind;
  title: string;
  /** Deterministic one-sentence explanation, with the numbers that justify it. */
  reason: string;
  doseBeforeUg: number;
  doseAfterUg: number;
  /** Applied changes are in the re-timed day; the rest need something the household lacks. */
  applied: boolean;
}

/** Search step for new start times. Forecasts are hourly, so 15 minutes is ample. */
const STEP_MINUTES = 15;
/** Below these a change is noise, not advice. */
const MIN_SAVING_SHARE = 0.1;
const MIN_SAVING_UG = 2;

const span = (activity: Activity): [number, number] => [
  activity.start,
  activity.start + activity.duration,
];

const isMovableBlock = (activity: Activity): boolean => activity.kind !== "home";

/** Inputs shared by every optimisation step. */
export interface OptimiseContext {
  household: Household;
  profile: readonly number[];
  age: AgeGroup;
  /** Whether anyone in the plan is in a sensitive group, which lowers the outdoor threshold. */
  sensitive: boolean;
}

const doseOf = (context: OptimiseContext, activities: readonly Activity[]): number =>
  activities.reduce(
    (sum, activity) => sum + blockExposure(activity, context.profile, context.age).doseUg,
    0,
  );

const worthIt = (before: number, after: number): boolean =>
  before - after >= MIN_SAVING_UG && (before - after) / before >= MIN_SAVING_SHARE;

/**
 * Finds the start time in an activity's window with the lowest dose that does not overlap any
 * other fixed block. Ties go to the start closest to the original.
 */
export function bestStart(
  context: OptimiseContext,
  activity: Activity,
  others: readonly Activity[],
): number {
  const { window } = activity;
  if (!window) return activity.start;
  let best = { start: activity.start, dose: doseOf(context, [activity]) };
  for (let start = window.earliest; start <= window.latest; start += STEP_MINUTES) {
    const moved = { ...activity, start };
    if (others.some((other) => overlaps(span(moved), span(other)))) continue;
    const dose = doseOf(context, [moved]);
    const closer = Math.abs(start - activity.start) < Math.abs(best.start - activity.start);
    if (dose < best.dose - 1e-9 || (Math.abs(dose - best.dose) <= 1e-9 && closer)) {
      best = { start, dose };
    }
  }
  return best.start;
}

function retime(context: OptimiseContext, fixed: Activity[]): Change[] {
  const changes: Change[] = [];
  fixed.forEach((activity, index) => {
    const others = fixed.filter((_, other) => other !== index);
    const start = bestStart(context, activity, others);
    const moved = { ...activity, start };
    const before = doseOf(context, [activity]);
    const after = doseOf(context, [moved]);
    if (start === activity.start || !worthIt(before, after)) return;
    fixed[index] = moved;
    const outdoorBefore = blockExposure(activity, context.profile, context.age).outdoorMean;
    const outdoorAfter = blockExposure(moved, context.profile, context.age).outdoorMean;
    changes.push({
      id: `retime-${activity.id}`,
      kind: "retime",
      title: `Move ${activity.label.toLowerCase()} from ${friendlyTime(activity.start)} to ${friendlyTime(start)}`,
      reason: `PM2.5 averages ${String(Math.round(outdoorAfter))} µg/m³ then, against ${String(Math.round(outdoorBefore))} µg/m³ at ${friendlyTime(activity.start)}.`,
      doseBeforeUg: before,
      doseAfterUg: after,
      applied: true,
    });
  });
  return changes;
}

function moveIndoors(context: OptimiseContext, fixed: Activity[]): Change[] {
  const threshold = context.sensitive ? "moderate" : "poor";
  const changes: Change[] = [];
  fixed.forEach((activity, index) => {
    if (!activity.canMoveIndoors || activity.setting !== "outdoor") return;
    const exposure = blockExposure(activity, context.profile, context.age);
    if (!isAtLeast(exposure.outdoorMean, threshold)) return;
    const indoors: Activity = {
      ...activity,
      label: activity.label.replace(/outdoors/i, "indoors"),
      setting: "indoor-closed",
      purifier: context.household.home.purifier,
    };
    const inside = blockExposure(indoors, context.profile, context.age);
    const after = inside.doseUg;
    if (!worthIt(exposure.doseUg, after)) return;
    fixed[index] = indoors;
    changes.push({
      id: `indoors-${activity.id}`,
      kind: "indoors",
      title: `Do your ${activity.label.replace(/\s*outdoors/i, "").toLowerCase()} indoors instead`,
      reason: `Even at the cleanest workable time, outdoor PM2.5 is ${String(Math.round(exposure.outdoorMean))} µg/m³, and hard breathing pulls more of it in. Indoors with windows shut you breathe about ${String(Math.round(inside.breathedMean))} µg/m³.`,
      doseBeforeUg: exposure.doseUg,
      doseAfterUg: after,
      applied: true,
    });
  });
  return changes;
}

/**
 * Runs the applied steps (re-time, then move indoors) and the home window step.
 * @returns the optimised fixed blocks and the changes made.
 */
export function optimiseBlocks(
  context: OptimiseContext,
  activities: readonly Activity[],
): { fixed: Activity[]; changes: Change[] } {
  const fixed = activities.filter(isMovableBlock);
  const changes = [...retime(context, fixed), ...moveIndoors(context, fixed)];
  return { fixed, changes };
}

/** Home blocks with windows shut, for the window recommendation. */
export function closeWindows(household: Household, activities: readonly Activity[]): Activity[] {
  return activities.map((activity) =>
    activity.setting === "indoor-open"
      ? { ...activity, setting: "indoor-closed", purifier: household.home.purifier }
      : activity,
  );
}

/** Same blocks with a purifier running wherever the person sleeps. */
export function purifySleep(activities: readonly Activity[]): Activity[] {
  return activities.map((activity) =>
    activity.kind === "sleep"
      ? { ...activity, setting: "indoor-closed", purifier: true }
      : activity,
  );
}

/**
 * Re-fills the day after blocks moved, so "At home" covers the freed time.
 * @param household - household settings.
 * @param fixed - non-home blocks.
 */
export function rebuildDay(household: Household, fixed: readonly Activity[]): Activity[] {
  return fillDay(household, fixed);
}

/**
 * The same commute legs by another mode: new setting, breathing rate and travel time.
 * @param legs - the current commute blocks.
 * @param mode - alternative mode.
 * @param km - one-way distance.
 */
export function commuteAs(legs: readonly Activity[], mode: CommuteMode, km: number): Activity[] {
  return legs.map((leg) => ({
    ...leg,
    setting: commuteSetting(mode),
    intensity: COMMUTE_INTENSITY[mode],
    duration: legMinutes(mode, km),
    purifier: false,
  }));
}

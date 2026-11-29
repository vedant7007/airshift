import { type BandInfo, bandFor, isAtLeast } from "./categories";
import { buildDay } from "./day";
import { emissionsReport, type EmissionsReport, isRealistic } from "./emissions";
import {
  type Activity,
  blockExposure,
  type BlockExposure,
  dayExposure,
  type DayExposure,
} from "./exposure";
import { communityActions, type DayFacts, indoorTips, type Tip } from "./hacks";
import {
  type Change,
  closeWindows,
  commuteAs,
  type OptimiseContext,
  optimiseBlocks,
  purifySleep,
  rebuildDay,
} from "./optimize";
import type { Household, Place } from "./profile";
import { type CommuteMode, WHO_PM25_24H } from "./science";
import { MINUTES_PER_HOUR } from "./time";
import { mean, percentOf, shareSaved, whole } from "@/lib/format";

/** Daytime hours considered for airing out the home: 7 AM to 9 PM. */
const VENTILATE_FROM_HOUR = 7;
const VENTILATE_TO_HOUR = 21;

export interface ScheduledBlock extends Activity {
  exposure: BlockExposure;
}

export interface DaySchedule {
  blocks: ScheduledBlock[];
  total: DayExposure;
}

export interface AirPlan {
  place: Place;
  date: string;
  /** Hourly PM2.5 for the planned date, index = hour. */
  hourly: number[];
  /** NAQI band for each hour. */
  bands: BandInfo["band"][];
  day: { mean: number; whoMultiple: number; worst: BandInfo; facts: DayFacts };
  baseline: DaySchedule;
  improved: DaySchedule;
  changes: Change[];
  conflicts: string[];
  saved: { doseUg: number; share: number; cigarettes: number };
  tips: Tip[];
  community: Tip[];
  emissions: EmissionsReport | null;
}

function schedule(context: OptimiseContext, activities: readonly Activity[]): DaySchedule {
  return {
    blocks: activities.map((activity) => ({
      ...activity,
      exposure: blockExposure(activity, context.profile, context.age),
    })),
    total: dayExposure(activities, context.profile, context.age),
  };
}

/** PM2.5 at an hour; hours outside the forecast read as clean air. */
const pmAt = (hourly: readonly number[], hour: number): number => hourly[hour] ?? 0;

/** Index of the lowest (or highest) value in a range of hours. */
function extremeHour(
  hourly: readonly number[],
  from: number,
  to: number,
  pick: "min" | "max",
): number {
  let best = from;
  for (let hour = from; hour < to; hour += 1) {
    const value = pmAt(hourly, hour);
    const current = pmAt(hourly, best);
    if (pick === "min" ? value < current : value > current) best = hour;
  }
  return best;
}

function dayFacts(hourly: readonly number[], blocks: readonly ScheduledBlock[]): DayFacts {
  const clean = extremeHour(hourly, VENTILATE_FROM_HOUR, VENTILATE_TO_HOUR, "min");
  const peak = extremeHour(hourly, 0, hourly.length, "max");
  return {
    worstBand: bandFor(pmAt(hourly, peak)).band,
    ventilateAt: clean * MINUTES_PER_HOUR,
    ventilatePm25: pmAt(hourly, clean),
    peakAt: peak * MINUTES_PER_HOUR,
    peakPm25: pmAt(hourly, peak),
    outdoorInPoorAir: blocks.some(
      (block) => block.setting === "outdoor" && isAtLeast(block.exposure.outdoorMean, "poor"),
    ),
  };
}

function windowChange(context: OptimiseContext, fixed: readonly Activity[]): Change | null {
  const { household } = context;
  if (!household.home.windowsOpen) return null;
  const open = rebuildDay(household, fixed).filter((block) => block.setting === "indoor-open");
  const shut = closeWindows(household, open);
  const before = dayExposure(open, context.profile, context.age).doseUg;
  const after = dayExposure(shut, context.profile, context.age).doseUg;
  return {
    id: "windows",
    kind: "windows",
    title: "Keep windows shut, except for one airing",
    reason: "With windows shut, homes let in about 55% of outdoor PM2.5 instead of all of it.",
    doseBeforeUg: before,
    doseAfterUg: after,
    applied: true,
  };
}

function purifierChange(context: OptimiseContext, day: readonly Activity[]): Change | null {
  if (context.household.home.purifier) return null;
  const sleep = day.filter((activity) => activity.kind === "sleep");
  if (sleep.length === 0) return null;
  const before = dayExposure(sleep, context.profile, context.age).doseUg;
  const after = dayExposure(purifySleep(sleep), context.profile, context.age).doseUg;
  return {
    id: "purifier",
    kind: "purifier",
    title: "Run a HEPA purifier in the bedroom overnight",
    reason:
      "Sleep is the longest stretch of your day. A purifier removes at least 48% of the PM2.5 that leaks into a closed room.",
    doseBeforeUg: before,
    doseAfterUg: after,
    applied: false,
  };
}

const ENCLOSED_ALTERNATIVES: readonly CommuteMode[] = ["metro", "bus"];

function commuteChange(context: OptimiseContext, day: readonly Activity[]): Change | null {
  const { commute } = context.household;
  if (!commute) return null;
  const legs = day.filter((activity) => activity.kind === "commute");
  const inPoorAir = legs.some(
    (leg) =>
      leg.setting === "outdoor" &&
      isAtLeast(blockExposure(leg, context.profile, context.age).outdoorMean, "poor"),
  );
  if (!inPoorAir) return null;
  const mode = ENCLOSED_ALTERNATIVES.find((option) => isRealistic(option, commute.km)) ?? "bus";
  const before = dayExposure(legs, context.profile, context.age).doseUg;
  const after = dayExposure(commuteAs(legs, mode, commute.km), context.profile, context.age).doseUg;
  return {
    id: "commute-mode",
    kind: "commute-mode",
    title: `On smog days, take the ${mode} instead`,
    reason: `Your ${commute.mode.replace("-", " ")} ride puts you in open air during Poor or worse hours. An enclosed ride with windows up lets in about half as much.`,
    doseBeforeUg: before,
    doseAfterUg: after,
    applied: false,
  };
}

/**
 * Builds the complete plan: the household's day, the best re-timed version, indoor and
 * community tips, and commute emissions. Every number is computed here, from the forecast and
 * cited constants; nothing comes from the language model.
 * @param household - validated household.
 * @param date - the planned date, YYYY-MM-DD.
 * @param hourly - 24 hourly PM2.5 values for that date.
 */
export function buildPlan(household: Household, date: string, hourly: readonly number[]): AirPlan {
  const context: OptimiseContext = {
    household,
    profile: hourly,
    age: household.age,
    sensitive: household.conditions.length > 0 || household.age !== "adult",
  };
  const { activities, conflicts } = buildDay(household, date);
  const baseline = schedule(context, activities);
  const optimised = optimiseBlocks(context, activities);
  const windows = windowChange(context, optimised.fixed);
  const rebuilt = rebuildDay(household, optimised.fixed);
  const improvedDay = windows ? closeWindows(household, rebuilt) : rebuilt;
  const improved = schedule(context, improvedDay);
  const suggestions = [purifierChange(context, improvedDay), commuteChange(context, improvedDay)];
  const changes = [
    ...optimised.changes,
    ...(windows ? [windows] : []),
    ...suggestions.filter((change) => change !== null),
  ];
  const average = mean(hourly);
  const savedUg = baseline.total.doseUg - improved.total.doseUg;
  return {
    place: household.place,
    date,
    hourly: [...hourly],
    bands: hourly.map((value) => bandFor(value).band),
    day: {
      mean: average,
      whoMultiple: average / WHO_PM25_24H,
      worst: bandFor(Math.max(...hourly)),
      facts: dayFacts(hourly, baseline.blocks),
    },
    baseline,
    improved,
    changes,
    conflicts,
    saved: {
      doseUg: savedUg,
      share: shareSaved(baseline.total.doseUg, improved.total.doseUg),
      cigarettes: baseline.total.cigarettes - improved.total.cigarettes,
    },
    tips: indoorTips(household, dayFacts(hourly, baseline.blocks)),
    community: communityActions(household),
    emissions: emissionsReport(household),
  };
}

/** Plain summary of a change's effect, for screen readers and the AI prompt. */
export function describeSaving(change: Change): string {
  const saved = change.doseBeforeUg - change.doseAfterUg;
  const share = shareSaved(change.doseBeforeUg, change.doseAfterUg);
  return `${whole(saved)} µg less PM2.5 inhaled (${String(percentOf(share))}% lower)`;
}

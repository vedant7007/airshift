import type { Activity } from "./exposure";
import type { Household } from "./profile";
import {
  type CommuteMode,
  type Intensity,
  OPEN_AIR_MODES,
  type Setting,
  SPEED_KMH,
} from "./science";
import { clock, MINUTES_PER_DAY, MINUTES_PER_HOUR, overlaps } from "./time";

/** Default daily rhythm, in minutes after midnight. */
const RHYTHM = {
  wake: 390,
  bed: 1_350,
  earliestWake: 240,
  schoolRun: 460,
  schoolRunMinutes: 25,
  walk: 1_140,
  walkMinutes: 30,
  cooking: 1_170,
  cookingMinutes: 45,
  outdoorWorkStart: 540,
  outdoorWorkEnd: 1_020,
  /** How far a flexible commute may shift either way. */
  commuteFlex: 60,
  exerciseEarliest: 300,
  exerciseLatest: 1_260,
  walkEarliest: 960,
  walkLatest: 1_290,
} as const;

/** How hard a commuter breathes on the way. */
export const COMMUTE_INTENSITY: Record<CommuteMode, Intensity> = {
  walk: "light",
  cycle: "moderate",
  metro: "sedentary",
  bus: "sedentary",
  "two-wheeler": "sedentary",
  car: "sedentary",
};

/** A day of blocks plus anything that could not be placed. */
export interface DayPlan {
  activities: Activity[];
  /** Plain-language notes about blocks left out because they clashed. */
  conflicts: string[];
}

/**
 * Minutes a commute leg takes at a typical urban speed, rounded to 5 minutes.
 * @param mode - commute mode.
 * @param km - one-way distance.
 */
export function legMinutes(mode: CommuteMode, km: number): number {
  const raw = (km / SPEED_KMH[mode]) * MINUTES_PER_HOUR;
  return Math.max(5, Math.round(raw / 5) * 5);
}

/** Where the person breathes while commuting by a mode. */
export function commuteSetting(mode: CommuteMode): Setting {
  return OPEN_AIR_MODES.has(mode) ? "outdoor" : "vehicle-closed";
}

const homeSetting = (household: Household): Setting =>
  household.home.windowsOpen ? "indoor-open" : "indoor-closed";

function block(
  household: Household,
  partial: Omit<Activity, "purifier" | "setting"> & { setting?: Setting },
): Activity {
  const setting = partial.setting ?? homeSetting(household);
  return { ...partial, setting, purifier: household.home.purifier && setting === "indoor-closed" };
}

/**
 * Whether a date is a commuting day. Commuting days are counted from Monday, so five days a
 * week means Monday to Friday.
 * @param date - YYYY-MM-DD.
 * @param daysPerWeek - commuting days, 1 to 7.
 */
export function isCommuteDay(date: string, daysPerWeek: number): boolean {
  const sundayFirst = new Date(`${date}T12:00:00Z`).getUTCDay();
  const mondayFirst = (sundayFirst + 6) % 7;
  return mondayFirst < daysPerWeek;
}

function commuteBlocks(household: Household, date: string): Activity[] {
  const { commute } = household;
  if (!commute || !isCommuteDay(date, commute.daysPerWeek)) return [];
  const minutes = legMinutes(commute.mode, commute.km);
  const legs: [string, string, number][] = [
    ["commute-out", "Commute out", commute.leaveAt],
    ["commute-back", "Commute home", commute.returnAt],
  ];
  const work = block(household, {
    id: "work",
    kind: "work",
    label: household.worksOutdoors ? "Work outdoors" : "Work or study",
    start: commute.leaveAt + minutes,
    duration: Math.max(commute.returnAt - commute.leaveAt - minutes, 0),
    intensity: household.worksOutdoors ? "light" : "sedentary",
    setting: household.worksOutdoors ? "outdoor" : "indoor-closed",
  });
  return [
    ...legs.map(([id, label, start]) =>
      block(household, {
        id,
        kind: "commute",
        label,
        start,
        duration: Math.min(minutes, MINUTES_PER_DAY - start),
        intensity: COMMUTE_INTENSITY[commute.mode],
        setting: commuteSetting(commute.mode),
        ...(commute.flexible
          ? {
              window: {
                earliest: Math.max(start - RHYTHM.commuteFlex, 0),
                latest: Math.min(start + RHYTHM.commuteFlex, MINUTES_PER_DAY - minutes),
              },
            }
          : {}),
      }),
    ),
    ...(work.duration > 0 ? [work] : []),
  ];
}

function routineBlocks(household: Household, commuting: boolean, weekday: boolean): Activity[] {
  const blocks: Activity[] = [];
  if (!commuting && household.worksOutdoors) {
    blocks.push(
      block(household, {
        id: "work",
        kind: "work",
        label: "Work outdoors",
        start: RHYTHM.outdoorWorkStart,
        duration: RHYTHM.outdoorWorkEnd - RHYTHM.outdoorWorkStart,
        intensity: "light",
        setting: "outdoor",
      }),
    );
  }
  if (household.schoolRun && weekday) {
    blocks.push(
      block(household, {
        id: "school-run",
        kind: "school-run",
        label: "School run",
        start: RHYTHM.schoolRun,
        duration: RHYTHM.schoolRunMinutes,
        intensity: "light",
        setting: "outdoor",
      }),
    );
  }
  if (household.exercise) {
    const { at, minutes } = household.exercise;
    blocks.push(
      block(household, {
        id: "exercise",
        kind: "exercise",
        label: "Workout outdoors",
        start: at,
        duration: minutes,
        intensity: "moderate",
        setting: "outdoor",
        window: { earliest: RHYTHM.exerciseEarliest, latest: RHYTHM.exerciseLatest - minutes },
        canMoveIndoors: true,
      }),
    );
  }
  if (household.eveningWalk) {
    blocks.push(
      block(household, {
        id: "walk",
        kind: "walk",
        label: "Evening walk",
        start: RHYTHM.walk,
        duration: RHYTHM.walkMinutes,
        intensity: "light",
        setting: "outdoor",
        window: { earliest: RHYTHM.walkEarliest, latest: RHYTHM.walkLatest },
      }),
    );
  }
  blocks.push(
    block(household, {
      id: "cooking",
      kind: "cooking",
      label: "Cooking dinner",
      start: RHYTHM.cooking,
      duration: RHYTHM.cookingMinutes,
      intensity: "light",
    }),
  );
  return blocks;
}

/** Wakes early enough for the first fixed commitment, but never before 4 AM. */
function wakeTime(planned: readonly Activity[]): number {
  const first = Math.min(RHYTHM.wake, ...planned.map((activity) => activity.start));
  return Math.max(first, RHYTHM.earliestWake);
}

function sleepBlocks(household: Household, planned: readonly Activity[]): Activity[] {
  const wake = wakeTime(planned);
  const lastEnd = Math.max(0, ...planned.map((activity) => activity.start + activity.duration));
  const bed = Math.min(Math.max(RHYTHM.bed, lastEnd), MINUTES_PER_DAY);
  const sleep = (id: string, start: number, end: number): Activity =>
    block(household, {
      id,
      kind: "sleep",
      label: "Sleep",
      start,
      duration: end - start,
      intensity: "sleep",
    });
  return [
    sleep("sleep-night", 0, wake),
    ...(bed < MINUTES_PER_DAY ? [sleep("sleep-late", bed, MINUTES_PER_DAY)] : []),
  ];
}

const span = (activity: Activity): [number, number] => [
  activity.start,
  activity.start + activity.duration,
];

/** Places blocks in priority order, leaving out any that would overlap one already placed. */
function placeWithoutOverlap(candidates: readonly Activity[]): DayPlan {
  const placed: Activity[] = [];
  const conflicts: string[] = [];
  for (const candidate of candidates) {
    const clash = placed.find((other) => overlaps(span(candidate), span(other)));
    if (clash) {
      conflicts.push(
        `${candidate.label} at ${clock(candidate.start)} clashes with ${clash.label.toLowerCase()}, so it was left out.`,
      );
    } else {
      placed.push(candidate);
    }
  }
  return { activities: placed, conflicts };
}

/**
 * Fills every uncovered minute with "At home" blocks so the day sums to 24 hours.
 * @param household - sets the home's window and purifier state.
 * @param activities - non-overlapping blocks.
 */
export function fillDay(household: Household, activities: readonly Activity[]): Activity[] {
  const sorted = [...activities].sort((a, b) => a.start - b.start);
  const filled: Activity[] = [];
  let cursor = 0;
  for (const activity of [...sorted, null]) {
    const next = activity ? activity.start : MINUTES_PER_DAY;
    if (next > cursor) {
      filled.push(
        block(household, {
          id: `home-${String(cursor)}`,
          kind: "home",
          label: "At home",
          start: cursor,
          duration: next - cursor,
          intensity: "sedentary",
        }),
      );
    }
    if (activity) {
      filled.push(activity);
      cursor = activity.start + activity.duration;
    }
  }
  return filled;
}

/**
 * Builds the household's day from its routine: sleep, commute and work (on commuting days),
 * school run (on weekdays), workout, evening walk and cooking, with "At home" filling the gaps.
 * @param household - validated household.
 * @param date - the planned date, YYYY-MM-DD.
 */
export function buildDay(household: Household, date: string): DayPlan {
  const commute = commuteBlocks(household, date);
  const planned = [
    ...commute,
    ...routineBlocks(household, commute.length > 0, isCommuteDay(date, 5)),
  ];
  const placed = placeWithoutOverlap(planned);
  const sleep = sleepBlocks(household, placed.activities);
  const withSleep = placeWithoutOverlap([...sleep, ...placed.activities]);
  return {
    activities: fillDay(household, withSleep.activities),
    conflicts: [...placed.conflicts, ...withSleep.conflicts],
  };
}

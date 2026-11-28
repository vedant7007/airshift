import type { Household } from "./profile";
import { CO2E_KG_PER_KM, COMMUTE_MODES, type CommuteMode } from "./science";

/** Longest one-way trips that are realistic on foot or by bicycle, a stated assumption. */
const WALKABLE_KM = 3;
const CYCLABLE_KM = 10;
const WEEKS_PER_YEAR = 52;

export interface ModeEmissions {
  mode: CommuteMode;
  /** kg CO₂e per week for this household member's commute. */
  weeklyKg: number;
  yearlyKg: number;
}

export interface EmissionsReport {
  current: ModeEmissions;
  /** Other realistic modes, lowest emissions first, with what switching saves. */
  alternatives: (ModeEmissions & { savedYearlyKg: number })[];
}

/**
 * Weekly commute emissions for a mode. Car emissions are shared between occupants.
 * @param mode - commute mode.
 * @param km - one-way distance.
 * @param daysPerWeek - commuting days.
 * @param occupants - people sharing a car.
 */
export function weeklyKg(
  mode: CommuteMode,
  km: number,
  daysPerWeek: number,
  occupants = 1,
): number {
  const share = mode === "car" ? Math.max(occupants, 1) : 1;
  return (CO2E_KG_PER_KM[mode] * km * 2 * daysPerWeek) / share;
}

/**
 * Whether a mode is realistic for a distance.
 * @param mode - commute mode.
 * @param km - one-way distance.
 */
export function isRealistic(mode: CommuteMode, km: number): boolean {
  if (mode === "walk") return km <= WALKABLE_KM;
  if (mode === "cycle") return km <= CYCLABLE_KM;
  return true;
}

/**
 * Compares the household's commute with the realistic alternatives.
 * @param household - validated household.
 * @returns null when the household does not commute.
 */
export function emissionsReport(household: Household): EmissionsReport | null {
  const { commute } = household;
  if (!commute) return null;
  const modeEmissions = (mode: CommuteMode): ModeEmissions => {
    const weekly = weeklyKg(
      mode,
      commute.km,
      commute.daysPerWeek,
      mode === commute.mode ? commute.carOccupants : 1,
    );
    return { mode, weeklyKg: weekly, yearlyKg: weekly * WEEKS_PER_YEAR };
  };
  const current = modeEmissions(commute.mode);
  const alternatives = COMMUTE_MODES.filter(
    (mode) => mode !== commute.mode && isRealistic(mode, commute.km),
  )
    .map(modeEmissions)
    .filter((option) => option.yearlyKg < current.yearlyKg)
    .map((option) => ({ ...option, savedYearlyKg: current.yearlyKg - option.yearlyKg }))
    .sort((a, b) => a.yearlyKg - b.yearlyKg);
  return { current, alternatives };
}

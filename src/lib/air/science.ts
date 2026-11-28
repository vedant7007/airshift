/**
 * Every physical constant the engine uses, with its source. Nothing here is tuned by hand:
 * if a value has no citation it does not belong in this file. See docs/SCIENCE.md.
 */

/** Activity intensity, matching the US EPA Exposure Factors Handbook categories. */
export const INTENSITIES = ["sleep", "sedentary", "light", "moderate", "high"] as const;
export type Intensity = (typeof INTENSITIES)[number];

/** Age bands with their own breathing rates. */
export const AGE_GROUPS = ["child", "adult", "older"] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

const MINUTES_PER_HOUR = 60;

/**
 * Mean short-term inhalation rates in m³ per minute, males and females combined.
 * Source: US EPA Exposure Factors Handbook (2011), Table 6-2. Child = 6 to <11 years,
 * adult = 21 to <31 years, older = 61 to <71 years.
 */
const INHALATION_M3_PER_MINUTE: Record<AgeGroup, Record<Intensity, number>> = {
  child: { sleep: 4.5e-3, sedentary: 4.8e-3, light: 1.1e-2, moderate: 2.2e-2, high: 4.2e-2 },
  adult: { sleep: 4.3e-3, sedentary: 4.2e-3, light: 1.2e-2, moderate: 2.6e-2, high: 5.0e-2 },
  older: { sleep: 5.2e-3, sedentary: 4.9e-3, light: 1.2e-2, moderate: 2.6e-2, high: 4.7e-2 },
};

/**
 * Air breathed per hour for an age group at an activity level.
 * @param age - age band.
 * @param intensity - how hard the person is breathing.
 * @returns cubic metres per hour.
 */
export function inhalationRate(age: AgeGroup, intensity: Intensity): number {
  return INHALATION_M3_PER_MINUTE[age][intensity] * MINUTES_PER_HOUR;
}

/**
 * Berkeley Earth (Muller and Muller, 2015): breathing air with a 24-hour mean PM2.5 of
 * 22 µg/m³ carries roughly the health impact of smoking one cigarette.
 */
export const CIGARETTE_EQUIVALENT_UG_M3_DAY = 22;
export const HOURS_PER_DAY = 24;

/** WHO Global Air Quality Guidelines (2021): 24-hour mean PM2.5 guideline level. */
export const WHO_PM25_24H = 15;

/** Where a person is, which decides how much outdoor PM2.5 reaches them. */
export const SETTINGS = ["outdoor", "indoor-open", "indoor-closed", "vehicle-closed"] as const;
export type Setting = (typeof SETTINGS)[number];

/**
 * Indoor/outdoor PM2.5 ratio for a home with windows closed and no filtration.
 * Source: residential field measurements, mean I/O ratio 0.55 (Pollutants, 2024, 4(1):26-41).
 * Enclosed vehicles with windows up are given the same ratio, a stated assumption.
 */
export const CLOSED_INFILTRATION = 0.55;

/**
 * A HEPA portable air cleaner lowered indoor PM2.5 by 48% to 78% in homes with windows closed
 * (Xiang et al., Sci Total Environ 2021). The engine uses the low end, 48%, so savings are
 * never overstated.
 */
export const PURIFIER_REDUCTION = 0.48;

/**
 * Fraction of the outdoor PM2.5 concentration a person breathes in a setting. Open windows and
 * the outdoors are treated as equal to outdoor air, a conservative assumption.
 * @param setting - where the person is.
 * @param purifier - whether a HEPA purifier runs (only counts indoors with windows closed).
 */
export function exposureFactor(setting: Setting, purifier: boolean): number {
  if (setting === "outdoor" || setting === "indoor-open") return 1;
  if (setting === "indoor-closed" && purifier) {
    return CLOSED_INFILTRATION * (1 - PURIFIER_REDUCTION);
  }
  return CLOSED_INFILTRATION;
}

/** Ways to commute. */
export const COMMUTE_MODES = ["walk", "cycle", "metro", "bus", "two-wheeler", "car"] as const;
export type CommuteMode = (typeof COMMUTE_MODES)[number];

/**
 * Tank-to-wheel kg CO₂e per passenger-km. Source: UK DESNZ/DEFRA greenhouse gas conversion
 * factors 2025 (AR5): local bus 0.10385, London Underground 0.02780 (used for metro),
 * average motorbike 0.11367 and average petrol car 0.16272 per vehicle-km. UK fleet averages
 * are a transparent proxy; vehicles elsewhere differ.
 */
export const CO2E_KG_PER_KM: Record<CommuteMode, number> = {
  walk: 0,
  cycle: 0,
  metro: 0.0278,
  bus: 0.10385,
  "two-wheeler": 0.11367,
  car: 0.16272,
};

/** Modes whose traveller breathes outdoor air on the way. */
export const OPEN_AIR_MODES: ReadonlySet<CommuteMode> = new Set(["walk", "cycle", "two-wheeler"]);

/** Typical urban speeds used to turn a distance into minutes on the road, a stated assumption. */
export const SPEED_KMH: Record<CommuteMode, number> = {
  walk: 5,
  cycle: 14,
  metro: 30,
  bus: 18,
  "two-wheeler": 25,
  car: 22,
};

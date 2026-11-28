/** Air quality bands, ordered from cleanest to worst. */
export const BANDS = ["good", "satisfactory", "moderate", "poor", "very-poor", "severe"] as const;
export type Band = (typeof BANDS)[number];

export interface BandInfo {
  band: Band;
  /** Name used by India's National Air Quality Index. */
  label: string;
  /** Upper PM2.5 limit of the band in µg/m³ (24-hour basis); Infinity for the last band. */
  upper: number;
  /** One-line health message adapted from CPCB's NAQI health statements. */
  health: string;
}

const SEVERE: BandInfo = {
  band: "severe",
  label: "Severe",
  upper: Number.POSITIVE_INFINITY,
  health: "Affects healthy people and seriously impacts those with existing diseases.",
};

/**
 * India's National Air Quality Index PM2.5 breakpoints (CPCB, 2014): Good 0-30, Satisfactory
 * 31-60, Moderate 61-90, Poor 91-120, Very Poor 121-250, Severe above 250 µg/m³. Hourly
 * forecast values are compared against these 24-hour breakpoints as a guide.
 */
export const PM25_BANDS: readonly BandInfo[] = [
  { band: "good", label: "Good", upper: 30, health: "Minimal impact." },
  {
    band: "satisfactory",
    label: "Satisfactory",
    upper: 60,
    health: "Minor breathing discomfort for sensitive people.",
  },
  {
    band: "moderate",
    label: "Moderate",
    upper: 90,
    health:
      "Breathing discomfort for people with lung or heart disease, children and older adults.",
  },
  {
    band: "poor",
    label: "Poor",
    upper: 120,
    health: "Breathing discomfort for most people on prolonged exposure.",
  },
  {
    band: "very-poor",
    label: "Very Poor",
    upper: 250,
    health: "Respiratory illness on prolonged exposure.",
  },
  SEVERE,
];

/**
 * The NAQI band for a PM2.5 concentration. Boundaries follow CPCB's integer ranges, so 30.4
 * is Good and 30.6 is Satisfactory.
 * @param pm25 - concentration in µg/m³.
 */
export function bandFor(pm25: number): BandInfo {
  const rounded = Math.round(Math.max(pm25, 0));
  // The last band is unbounded, so nothing falls through except NaN, which is treated as worst.
  return PM25_BANDS.find((info) => rounded <= info.upper) ?? SEVERE;
}

/**
 * Whether a concentration is at or above a band.
 * @param pm25 - concentration in µg/m³.
 * @param band - threshold band.
 */
export function isAtLeast(pm25: number, band: Band): boolean {
  return BANDS.indexOf(bandFor(pm25).band) >= BANDS.indexOf(band);
}

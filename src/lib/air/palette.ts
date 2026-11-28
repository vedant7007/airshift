import type { Band } from "./categories";

/** Fill colour per band, from clear teal to smog plum. Always paired with a text label. */
export const BAND_FILL: Record<Band, string> = {
  good: "var(--color-band-good)",
  satisfactory: "var(--color-band-satisfactory)",
  moderate: "var(--color-band-moderate)",
  poor: "var(--color-band-poor)",
  "very-poor": "var(--color-band-very-poor)",
  severe: "var(--color-band-severe)",
};

/** Text colour that meets WCAG AA (4.5:1) on each band fill. */
export const BAND_TEXT: Record<Band, string> = {
  good: "#161514",
  satisfactory: "#161514",
  moderate: "#161514",
  poor: "#161514",
  "very-poor": "#ffffff",
  severe: "#ffffff",
};

/**
 * Haze strength for the page fog, from 0.08 (clean) to 0.62 (severe), scaled on a log curve
 * so the difference between 50 and 150 µg/m³ is as visible as between 150 and 450.
 * @param pm25 - concentration in µg/m³.
 */
export function hazeOpacity(pm25: number): number {
  const scaled = Math.log10(Math.max(pm25, 5) / 5) / Math.log10(500 / 5);
  return Math.round((0.08 + Math.min(Math.max(scaled, 0), 1) * 0.54) * 100) / 100;
}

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

/** Light tint of each band for card backgrounds; ink text on every tint meets WCAG AA. */
export const BAND_SOFT: Record<Band, string> = {
  good: "#dcefe9",
  satisfactory: "#e9f0d8",
  moderate: "#fbefcf",
  poor: "#fbe2d1",
  "very-poor": "#f5d8d8",
  severe: "#ecdce8",
};

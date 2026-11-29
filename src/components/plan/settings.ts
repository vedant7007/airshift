import type { Setting } from "@/lib/air/science";

/** How each place you breathe is drawn and named. Colour is always paired with the label. */
export const SETTING_STYLE: Record<Setting, { fill: string; text: string; label: string }> = {
  outdoor: { fill: "#a3361a", text: "#ffffff", label: "Outdoors" },
  "indoor-open": { fill: "#efc4ad", text: "#111513", label: "Indoors, windows open" },
  "indoor-closed": { fill: "#bfe0d6", text: "#111513", label: "Indoors, windows shut" },
  "vehicle-closed": { fill: "#4a524d", text: "#ffffff", label: "Closed vehicle" },
};

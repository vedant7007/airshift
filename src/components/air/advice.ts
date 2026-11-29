import type { Band } from "@/lib/air/categories";

/** What a family should do at each band, in plain words. Paired with the band label. */
export const BAND_ADVICE: Record<Band, string> = {
  good: "Fine for everyone to be outside. Open the windows.",
  satisfactory: "Fine for most people. Sensitive people can take it easier outdoors.",
  moderate: "Keep long or hard workouts short if you have asthma, a heart condition or kids.",
  poor: "Cut long time outside. Keep windows shut except to air out at the cleanest hour.",
  "very-poor": "Stay indoors with windows shut where you can. Wear an N95 if you go out.",
  severe: "Avoid going out. Keep windows shut, run a purifier, wear an N95 outdoors.",
};

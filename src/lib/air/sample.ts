import { completeDates, dayProfile, parseOpenMeteo } from "./forecast";
import { buildPlan, type AirPlan } from "./plan";
import { householdSchema } from "./profile";
import sample from "./sample-delhi.json";

/** The date of the bundled sample day: a real CAMS forecast for New Delhi. */
export const SAMPLE_DATE = "2026-11-29";

/**
 * A worked example for the landing page: a typical commuter household in New Delhi on a real
 * forecast day. Returns null only if the bundled sample were ever corrupted.
 */
export function samplePlan(): AirPlan | null {
  const forecast = parseOpenMeteo(sample);
  if (!forecast || !completeDates(forecast).includes(SAMPLE_DATE)) return null;
  const hourly = dayProfile(forecast, SAMPLE_DATE);
  if (!hourly) return null;
  const household = householdSchema.parse({
    place: { name: "New Delhi, India", latitude: 28.61, longitude: 77.21, countryCode: "IN" },
    age: "adult",
    home: { windowsOpen: true, purifier: false },
    commute: null,
    exercise: { at: 390, minutes: 45 },
    eveningWalk: true,
  });
  return buildPlan(household, SAMPLE_DATE, hourly);
}

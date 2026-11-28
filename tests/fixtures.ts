import delhi from "./fixtures/delhi.json";
import { dayProfile, parseOpenMeteo, type AirForecast } from "@/lib/air/forecast";
import { type Household, type HouseholdInput, householdSchema } from "@/lib/air/profile";

/** A real Open-Meteo response for New Delhi, captured on 28 Nov 2026. */
export const DELHI_RAW: unknown = delhi;
export const DELHI_DATE = "2026-11-29";

export function delhiForecast(): AirForecast {
  const forecast = parseOpenMeteo(DELHI_RAW);
  if (!forecast) throw new Error("fixture did not parse");
  return forecast;
}

export function delhiDay(): number[] {
  const profile = dayProfile(delhiForecast(), DELHI_DATE);
  if (!profile) throw new Error("fixture day incomplete");
  return profile;
}

/** A flat day at one concentration, for exact arithmetic. */
export const flatDay = (pm25: number): number[] => Array.from({ length: 24 }, () => pm25);

export const HOUSEHOLD_INPUT: HouseholdInput = {
  place: {
    name: "New Delhi, Delhi, India",
    latitude: 28.6139,
    longitude: 77.209,
    countryCode: "IN",
  },
  age: "adult",
  conditions: [],
  children: false,
  olderAdults: false,
  home: { windowsOpen: true, purifier: false, cookingFuel: "lpg", incense: false },
  commute: {
    mode: "two-wheeler",
    km: 8,
    daysPerWeek: 5,
    leaveAt: 540,
    returnAt: 1_080,
    flexible: false,
    carOccupants: 1,
  },
  exercise: { at: 390, minutes: 45 },
  eveningWalk: true,
  schoolRun: false,
  worksOutdoors: false,
  notes: "",
};

export function makeHousehold(overrides: Partial<HouseholdInput> = {}): Household {
  return householdSchema.parse({ ...HOUSEHOLD_INPUT, ...overrides });
}

import type { ZodError } from "zod";
import {
  type Condition,
  type CookingFuel,
  fieldErrors,
  type Household,
  householdSchema,
  type Place,
} from "./profile";
import type { AgeGroup, CommuteMode } from "./science";
import { clock, parseClock } from "./time";

/** Raw form values. Times are "HH:MM" and numbers are strings until submit. */
export interface FormState {
  place: Place | null;
  age: AgeGroup;
  conditions: Condition[];
  children: boolean;
  olderAdults: boolean;
  exercises: boolean;
  exerciseAt: string;
  exerciseMinutes: string;
  commutes: boolean;
  commuteMode: CommuteMode;
  commuteKm: string;
  leaveAt: string;
  returnAt: string;
  daysPerWeek: string;
  flexible: boolean;
  carOccupants: string;
  eveningWalk: boolean;
  schoolRun: boolean;
  worksOutdoors: boolean;
  windowsOpen: boolean;
  purifier: boolean;
  cookingFuel: CookingFuel;
  incense: boolean;
  notes: string;
}

export const DEFAULT_FORM: FormState = {
  place: null,
  age: "adult",
  conditions: [],
  children: false,
  olderAdults: false,
  exercises: true,
  exerciseAt: "06:30",
  exerciseMinutes: "45",
  commutes: true,
  commuteMode: "two-wheeler",
  commuteKm: "8",
  leaveAt: "09:00",
  returnAt: "18:00",
  daysPerWeek: "5",
  flexible: false,
  carOccupants: "1",
  eveningWalk: true,
  schoolRun: false,
  worksOutdoors: false,
  windowsOpen: true,
  purifier: false,
  cookingFuel: "lpg",
  incense: false,
  notes: "",
};

/** Number from a form string; empty or invalid text becomes NaN so validation reports it. */
const num = (value: string): number => (value.trim() === "" ? Number.NaN : Number(value));
const minutes = (value: string): number => parseClock(value) ?? Number.NaN;

/** Builds the API shape from raw form values without validating. */
function toInput(form: FormState): unknown {
  return {
    place: form.place,
    age: form.age,
    conditions: form.conditions,
    children: form.children,
    olderAdults: form.olderAdults,
    home: {
      windowsOpen: form.windowsOpen,
      purifier: form.purifier,
      cookingFuel: form.cookingFuel,
      incense: form.incense,
    },
    commute: form.commutes
      ? {
          mode: form.commuteMode,
          km: num(form.commuteKm),
          daysPerWeek: num(form.daysPerWeek),
          leaveAt: minutes(form.leaveAt),
          returnAt: minutes(form.returnAt),
          flexible: form.flexible,
          carOccupants: form.commuteMode === "car" ? num(form.carOccupants) : 1,
        }
      : null,
    exercise: form.exercises
      ? { at: minutes(form.exerciseAt), minutes: num(form.exerciseMinutes) }
      : null,
    eveningWalk: form.eveningWalk,
    schoolRun: form.schoolRun,
    worksOutdoors: form.worksOutdoors,
    notes: form.notes,
  };
}

/** Friendlier wording for the generic messages Zod produces on form fields. */
const FIELD_MESSAGES: Record<string, string> = {
  place: "Choose a place from the list, or use your location.",
  "commute.km": "Enter a one-way distance between 0.5 and 100 km.",
  "commute.daysPerWeek": "Enter 1 to 7 days a week.",
  "commute.leaveAt": "Enter the time you leave, like 09:00.",
  "commute.returnAt": "Enter a return time after you leave.",
  "commute.carOccupants": "Enter 1 to 7 people.",
  "exercise.at": "Enter a workout time, like 06:30.",
  "exercise.minutes": "Enter 10 to 120 minutes.",
};

function friendlyErrors(error: ZodError): Record<string, string> {
  const raw = fieldErrors(error);
  return Object.fromEntries(
    Object.entries(raw).map(([key, message]) => {
      const root = key.startsWith("place") ? "place" : key;
      return [root, FIELD_MESSAGES[root] ?? message];
    }),
  );
}

export type FormResult =
  { ok: true; household: Household } | { ok: false; errors: Record<string, string> };

/**
 * Validates the form with the same schema the server uses.
 * @param form - raw form values.
 */
export function validateForm(form: FormState): FormResult {
  const result = householdSchema.safeParse(toInput(form));
  return result.success
    ? { ok: true, household: result.data }
    : { ok: false, errors: friendlyErrors(result.error) };
}

/**
 * Fills the form from a saved household, for editing.
 * @param household - a validated household.
 */
export function toFormState(household: Household): FormState {
  const { commute, exercise, home } = household;
  return {
    ...DEFAULT_FORM,
    place: household.place,
    age: household.age,
    conditions: [...household.conditions],
    children: household.children,
    olderAdults: household.olderAdults,
    exercises: exercise !== null,
    exerciseAt: exercise ? clock(exercise.at) : DEFAULT_FORM.exerciseAt,
    exerciseMinutes: exercise ? String(exercise.minutes) : DEFAULT_FORM.exerciseMinutes,
    commutes: commute !== null,
    ...(commute
      ? {
          commuteMode: commute.mode,
          commuteKm: String(commute.km),
          leaveAt: clock(commute.leaveAt),
          returnAt: clock(commute.returnAt),
          daysPerWeek: String(commute.daysPerWeek),
          flexible: commute.flexible,
          carOccupants: String(commute.carOccupants),
        }
      : {}),
    eveningWalk: household.eveningWalk,
    schoolRun: household.schoolRun,
    worksOutdoors: household.worksOutdoors,
    windowsOpen: home.windowsOpen,
    purifier: home.purifier,
    cookingFuel: home.cookingFuel,
    incense: home.incense,
    notes: household.notes,
  };
}

/** Order of fields on screen, for the error summary. */
const FIELD_ORDER = [
  "place",
  "exercise.at",
  "exercise.minutes",
  "commute.km",
  "commute.leaveAt",
  "commute.returnAt",
  "commute.daysPerWeek",
  "commute.carOccupants",
  "notes",
] as const;

/** Lists errors in on-screen order. */
export function orderedErrors(errors: Record<string, string>): [string, string][] {
  const known = FIELD_ORDER.flatMap((key): [string, string][] => {
    const message = errors[key];
    return message ? [[key, message]] : [];
  });
  const onScreen = new Set<string>(FIELD_ORDER);
  const rest = Object.entries(errors).filter(([key]) => !onScreen.has(key));
  return [...known, ...rest];
}

/** DOM id of the control for a field key. */
export const fieldId = (key: string): string => `field-${key.replace(/\./g, "-")}`;

/** A ready-made household to start from; the visitor then adjusts the details. */
export interface FormPreset {
  id: string;
  label: string;
  values: Partial<FormState>;
}

/** Common Indian city households, so most people only need to tweak a field or two. */
export const FORM_PRESETS: readonly FormPreset[] = [
  {
    id: "commuter",
    label: "Office commuter",
    values: {
      commuteMode: "two-wheeler",
      commuteKm: "12",
      leaveAt: "09:00",
      returnAt: "18:30",
      exercises: true,
      exerciseAt: "06:30",
      eveningWalk: false,
    },
  },
  {
    id: "school",
    label: "Family with school kids",
    values: {
      children: true,
      schoolRun: true,
      commuteMode: "car",
      commuteKm: "10",
      carOccupants: "2",
      exercises: false,
      eveningWalk: true,
    },
  },
  {
    id: "elder",
    label: "Older parent at home",
    values: {
      age: "older",
      olderAdults: true,
      commutes: false,
      exercises: true,
      exerciseAt: "07:00",
      exerciseMinutes: "30",
      eveningWalk: true,
    },
  },
  {
    id: "outdoor",
    label: "Works outdoors",
    values: {
      worksOutdoors: true,
      commuteMode: "cycle",
      commuteKm: "5",
      leaveAt: "08:00",
      returnAt: "17:00",
      daysPerWeek: "6",
      exercises: false,
      eveningWalk: false,
    },
  },
];

/**
 * The form for a preset: the defaults with the preset's values, keeping the visitor's notes.
 * @param preset - the preset chosen.
 * @param current - the form as it is now.
 */
export function applyPreset(preset: FormPreset, current: FormState): FormState {
  return { ...DEFAULT_FORM, ...preset.values, place: current.place, notes: current.notes };
}

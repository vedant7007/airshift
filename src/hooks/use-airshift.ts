"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { buildPlan, type AirPlan } from "@/lib/air/plan";
import type { Household, Place } from "@/lib/air/profile";
import { ApiError, requestPlan } from "@/lib/client/api";
import { restorePlace, restoreSaved, type Saved } from "@/lib/client/saved";
import { errorMessage, isAbortError } from "@/lib/errors";

export const STORAGE_KEY = "airshift.v1";
export const PLACE_KEY = "airshift.place.v1";

export interface AirShiftState {
  saved: Saved | null;
  /** The plan, recomputed in the browser from the household and forecast day. */
  plan: AirPlan | null;
  hydrated: boolean;
  /** The place everything is about: the one last picked or planned, else the network guess. */
  place: Place | null;
  /** True while the place is only the guess from the visitor's network. */
  approximate: boolean;
  choosePlace: (place: Place) => void;
  editing: boolean;
  busy: boolean;
  message: string;
  serverErrors: Record<string, string>;
  submit: (household: Household) => Promise<void>;
  changeDate: (date: string) => Promise<void>;
  startEditing: () => void;
  stopEditing: () => void;
  reset: () => void;
}

/**
 * After a new plan renders, moves focus to its title so keyboard and screen reader users land
 * on the result. Restoring a saved plan on page load does not steal focus.
 */
function useFocusOnResult(saved: Saved | null, editing: boolean): () => void {
  const pending = useRef(false);
  useEffect(() => {
    if (!pending.current || saved === null || editing) return;
    pending.current = false;
    document.getElementById("plan-title")?.focus();
  }, [saved, editing]);
  return () => {
    pending.current = true;
  };
}

/**
 * All app state: the place, the saved household and forecast, the request lifecycle and focus.
 * @param guess - city from the visitor's network, used until they choose a place.
 */
export function useAirShift(guess: Place | null = null): AirShiftState {
  const [saved, setSaved, hydrated] = usePersistentState<Saved | null>(
    STORAGE_KEY,
    null,
    restoreSaved,
  );
  const [chosen, setChosen] = usePersistentState<Place | null>(PLACE_KEY, null, restorePlace);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const controller = useRef<AbortController | null>(null);
  const focusResult = useFocusOnResult(saved, editing);

  useEffect(() => () => controller.current?.abort(), []);

  const plan = useMemo(
    () => (saved ? buildPlan(saved.household, saved.response.date, saved.response.hourly) : null),
    [saved],
  );

  /** Cancels any request in flight and resets the request state for a new one. */
  function begin(): AbortController {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setMessage("");
    setServerErrors({});
    return current;
  }

  async function submit(household: Household): Promise<void> {
    const current = begin();
    try {
      const response = await requestPlan(household, current.signal);
      setSaved({ household: { ...household, date: response.date }, response });
      setChosen(household.place);
      setEditing(false);
      focusResult();
    } catch (error) {
      if (isAbortError(error)) return;
      if (error instanceof ApiError) setServerErrors(error.fields);
      setMessage(errorMessage(error, "Could not read the air. Please try again."));
    } finally {
      if (controller.current === current) setBusy(false);
    }
  }

  const place = chosen ?? saved?.household.place ?? guess;

  function choosePlace(next: Place): void {
    setChosen(next);
    // With a plan on screen, a new place re-plans the same routine there, from its first day.
    if (saved && !editing) void submit({ ...saved.household, place: next, date: undefined });
  }

  return {
    saved,
    plan,
    hydrated,
    place,
    approximate: !saved && chosen === null && guess !== null,
    choosePlace,
    editing,
    busy,
    message,
    serverErrors,
    submit,
    changeDate: (date) => (saved ? submit({ ...saved.household, date }) : Promise.resolve()),
    startEditing: () => setEditing(true),
    stopEditing: () => setEditing(false),
    reset: () => {
      setSaved(null);
      setChosen(null);
      setEditing(false);
    },
  };
}

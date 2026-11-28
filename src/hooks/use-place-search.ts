"use client";

import { useEffect, useState } from "react";
import type { Place } from "@/lib/air/profile";
import { LIMITS } from "@/lib/air/profile";
import { findPlaces } from "@/lib/client/api";
import { errorMessage, isAbortError } from "@/lib/errors";

/** Wait this long after the last keystroke before searching. */
const DEBOUNCE_MS = 300;

export interface PlaceSearch {
  results: Place[];
  loading: boolean;
  error: string;
}

/**
 * Debounced place search. Each new query cancels the previous request.
 * @param query - what the user typed.
 */
export function usePlaceSearch(query: string): PlaceSearch {
  const [found, setFound] = useState<{ query: string; results: Place[]; error: string }>({
    query: "",
    results: [],
    error: "",
  });
  const trimmed = query.trim();
  const searchable = trimmed.length >= LIMITS.placeQueryMin;

  useEffect(() => {
    if (!searchable) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      findPlaces(trimmed, controller.signal)
        .then((results) => setFound({ query: trimmed, results, error: "" }))
        .catch((error: unknown) => {
          if (isAbortError(error)) return;
          setFound({ query: trimmed, results: [], error: errorMessage(error, "Search failed.") });
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, searchable]);

  if (!searchable) return { results: [], loading: false, error: "" };
  const fresh = found.query === trimmed;
  return { results: fresh ? found.results : [], loading: !fresh, error: fresh ? found.error : "" };
}

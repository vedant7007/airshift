"use client";

import { useEffect, useState } from "react";
import type { Place } from "@/lib/air/profile";
import { type AirResponse, fetchAir } from "@/lib/client/api";
import { errorMessage, isAbortError } from "@/lib/errors";

export interface LiveAir {
  air: AirResponse | null;
  loading: boolean;
  error: string;
}

const keyOf = (place: Place | null): string =>
  place ? `${place.latitude.toFixed(2)},${place.longitude.toFixed(2)}` : "";

/**
 * Loads the air now and today's hourly forecast whenever the place changes. A newer place
 * cancels the older request, so the card never shows one city's air under another's name.
 * @param place - where, or null before a place is known.
 */
export function useLiveAir(place: Place | null): LiveAir {
  const key = keyOf(place);
  const [state, setState] = useState<{ key: string; air: AirResponse | null; error: string }>({
    key: "",
    air: null,
    error: "",
  });

  const latitude = place?.latitude;
  const longitude = place?.longitude;

  useEffect(() => {
    if (latitude === undefined || longitude === undefined) return;
    const controller = new AbortController();
    fetchAir({ latitude, longitude }, controller.signal)
      .then((air) => setState({ key, air, error: "" }))
      .catch((error: unknown) => {
        if (isAbortError(error)) return;
        setState({ key, air: null, error: errorMessage(error, "Live air is unavailable.") });
      });
    return () => controller.abort();
  }, [key, latitude, longitude]);

  if (!place) return { air: null, loading: false, error: "" };
  const fresh = state.key === key;
  return { air: fresh ? state.air : null, loading: !fresh, error: fresh ? state.error : "" };
}

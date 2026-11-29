"use client";

import { useState } from "react";
import type { Place } from "@/lib/air/profile";
import { nameLocation } from "@/lib/client/api";

/** Coordinates are rounded to 4 decimals (about 10 m); finer detail is never needed or sent. */
const PRECISION = 1e4;

export interface Geolocation {
  locating: boolean;
  error: string;
  locate: () => void;
}

/**
 * Asks the browser for the user's position once, on demand, then names the town it is in.
 * @param onPlace - receives the position as a place.
 */
export function useGeolocation(onPlace: (place: Place) => void): Geolocation {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  function locate(): void {
    setError("");
    if (!("geolocation" in navigator)) {
      setError("This browser cannot share a location. Type your city instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = Math.round(position.coords.latitude * PRECISION) / PRECISION;
        const longitude = Math.round(position.coords.longitude * PRECISION) / PRECISION;
        // Name the town so the page says "Hyderabad, Telangana, India", not raw coordinates.
        nameLocation(latitude, longitude)
          .catch(() => ({ name: "Your location", latitude, longitude }))
          .then((place) => {
            setLocating(false);
            onPlace(place);
          })
          .catch(() => {
            setLocating(false);
          });
      },
      () => {
        setLocating(false);
        setError("Location was not shared. Type your city instead.");
      },
      { timeout: 10_000, maximumAge: 600_000 },
    );
  }

  return { locating, error, locate };
}

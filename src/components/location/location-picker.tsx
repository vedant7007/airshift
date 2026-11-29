"use client";

import { type JSX, useState } from "react";
import { PinIcon, PlaceSearch } from "@/components/household/place-search";
import { fieldId } from "@/lib/air/form";
import type { Place } from "@/lib/air/profile";

interface LocationPickerProps {
  place: Place | null;
  /** True when the place is only guessed from the visitor's network. */
  approximate: boolean;
  error?: string;
  busy?: boolean;
  onChoose: (place: Place) => void;
}

/**
 * Shows the place everything is about, with one click to change it: search by name or use the
 * device's location. Used on the landing page and on the plan.
 */
export function LocationPicker({
  place,
  approximate,
  error,
  busy = false,
  onChoose,
}: LocationPickerProps): JSX.Element {
  const [changing, setChanging] = useState(false);
  const id = fieldId("place");
  const searching = changing || place === null;

  return (
    <div>
      {searching ? (
        <>
          <label htmlFor={id} className="label mb-1.5">
            Where do you live?
          </label>
          <PlaceSearch
            id={id}
            focusOnMount={changing}
            value={null}
            error={error}
            onChange={(next) => {
              if (!next) return;
              onChoose(next);
              setChanging(false);
            }}
          />
          {error && (
            <p id={`${id}-error`} className="mt-1 text-sm font-medium text-alert">
              {error}
            </p>
          )}
          {changing && place && (
            <button
              type="button"
              className="mt-1 text-sm font-medium underline"
              onClick={() => setChanging(false)}
            >
              Keep {place.name.split(",")[0]}
            </button>
          )}
        </>
      ) : (
        <CurrentPlace
          place={place}
          approximate={approximate}
          busy={busy}
          onChange={() => setChanging(true)}
        />
      )}
    </div>
  );
}

interface CurrentPlaceProps {
  place: Place;
  approximate: boolean;
  busy: boolean;
  onChange: () => void;
}

function CurrentPlace({ place, approximate, busy, onChange }: CurrentPlaceProps): JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card px-4 py-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
        <PinIcon />
      </span>
      <p className="min-w-[12rem] flex-1">
        <span className="block font-semibold">{place.name}</span>
        <span className="hint block">
          {approximate
            ? "Approximate, from your internet connection. Change it if this is wrong."
            : "Plans and live air are for this place."}
        </span>
      </p>
      <button type="button" className="btn btn-outline text-sm" onClick={onChange} disabled={busy}>
        Change location
      </button>
    </div>
  );
}

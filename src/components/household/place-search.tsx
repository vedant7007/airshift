"use client";

import { type JSX, useEffect, useId, useRef, useState } from "react";
import { useCombobox } from "@/hooks/use-combobox";
import { useGeolocation } from "@/hooks/use-geolocation";
import { usePlaceSearch } from "@/hooks/use-place-search";
import type { Place } from "@/lib/air/profile";
import { LIMITS } from "@/lib/air/profile";

interface PlaceSearchProps {
  id: string;
  /** Focus the box on mount, when the visitor has just asked to change place. */
  focusOnMount?: boolean;
  value: Place | null;
  error?: string;
  onChange: (place: Place | null) => void;
}

function statusText(
  value: Place | null,
  search: ReturnType<typeof usePlaceSearch>,
  query: string,
): string {
  if (value) return `Using ${value.name}.`;
  if (search.loading) return "Searching…";
  if (search.error) return search.error;
  if (query.trim().length >= LIMITS.placeQueryMin && search.results.length === 0) {
    return "No places found.";
  }
  return "";
}

/**
 * Place picker following the WAI-ARIA combobox pattern: type to search, arrow keys to move,
 * Enter to choose, Escape to close. "Use my location" asks the browser for coordinates.
 */
export function PlaceSearch({
  id,
  focusOnMount = false,
  value,
  error,
  onChange,
}: PlaceSearchProps): JSX.Element {
  const [query, setQuery] = useState(value?.name ?? "");
  const [typing, setTyping] = useState(false);
  const search = usePlaceSearch(typing ? query : "");
  const choose = (place: Place): void => {
    onChange(place);
    setQuery(place.name);
    setTyping(false);
  };
  const box = useCombobox(search.results, choose);
  const listId = useId();
  const statusId = useId();
  const expanded = box.open && search.results.length > 0;
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus only follows an explicit "Change location" click, never a page load.
  useEffect(() => {
    if (focusOnMount) inputRef.current?.focus();
  }, [focusOnMount]);

  return (
    <div className="relative">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={
            expanded && box.active >= 0 ? `${listId}-${String(box.active)}` : undefined
          }
          aria-describedby={[statusId, error ? `${id}-error` : ""].filter(Boolean).join(" ")}
          aria-invalid={Boolean(error)}
          autoComplete="off"
          spellCheck={false}
          maxLength={LIMITS.placeQueryMax}
          ref={inputRef}
          placeholder="Search a city, e.g. Delhi, Lahore, Hyderabad"
          className="field min-w-0 flex-1"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setTyping(true);
            box.setOpen(true);
            box.setActive(-1);
            if (value) onChange(null);
          }}
          onKeyDown={box.onKeyDown}
          onBlur={() => setTimeout(() => box.setOpen(false), 150)}
        />
        <LocateButton onPlace={choose} />
      </div>
      <PlaceOptions
        id={listId}
        places={search.results}
        active={box.active}
        hidden={!expanded}
        onChoose={choose}
      />
      <p id={statusId} className="mt-2 min-h-5 text-sm text-muted" aria-live="polite">
        {statusText(value, search, query)}
      </p>
    </div>
  );
}

interface PlaceOptionsProps {
  id: string;
  places: readonly Place[];
  active: number;
  hidden: boolean;
  onChoose: (place: Place) => void;
}

function PlaceOptions({ id, places, active, hidden, onChoose }: PlaceOptionsProps): JSX.Element {
  return (
    <div
      id={id}
      role="listbox"
      aria-label="Matching places"
      hidden={hidden}
      className="card absolute z-30 mt-2 max-h-72 w-full overflow-auto p-1 shadow-lg"
    >
      {places.map((place, index) => (
        <div
          key={`${place.name}-${String(place.latitude)}`}
          id={`${id}-${String(index)}`}
          role="option"
          tabIndex={-1}
          aria-selected={index === active}
          className={`cursor-pointer rounded-lg px-3 py-2.5 ${index === active ? "bg-ink text-white" : "hover:bg-page"}`}
          onMouseDown={(event) => {
            event.preventDefault();
            onChoose(place);
          }}
        >
          {place.name}
        </div>
      ))}
    </div>
  );
}

/** Location pin. Decorative: the button text names the action. */
export function PinIcon(): JSX.Element {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 21s-7-6.2-7-11.5a7 7 0 1 1 14 0C19 14.8 12 21 12 21Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="9.5" r="2.5" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/** Asks the device for its position and names the town it is in. */
function LocateButton({ onPlace }: { onPlace: (place: Place) => void }): JSX.Element {
  const geo = useGeolocation(onPlace);
  return (
    <div className="flex shrink-0 flex-col">
      <button
        type="button"
        className="btn btn-outline"
        onClick={geo.locate}
        disabled={geo.locating}
      >
        <PinIcon />
        {geo.locating ? "Finding you…" : "Use my location"}
      </button>
      {geo.error && (
        <p role="alert" className="mt-1 max-w-56 text-sm text-alert">
          {geo.error}
        </p>
      )}
    </div>
  );
}

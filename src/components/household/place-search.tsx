"use client";

import { type JSX, useId, useState } from "react";
import { useCombobox } from "@/hooks/use-combobox";
import { useGeolocation } from "@/hooks/use-geolocation";
import { usePlaceSearch } from "@/hooks/use-place-search";
import type { Place } from "@/lib/air/profile";
import { LIMITS } from "@/lib/air/profile";

interface PlaceSearchProps {
  id: string;
  value: Place | null;
  error?: string;
  onChange: (place: Place | null) => void;
}

const coords = (place: Place): string =>
  `${place.latitude.toFixed(2)}°, ${place.longitude.toFixed(2)}°`;

function statusText(
  value: Place | null,
  search: ReturnType<typeof usePlaceSearch>,
  query: string,
): string {
  if (value) return `Using ${value.name} (${coords(value)}).`;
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
export function PlaceSearch({ id, value, error, onChange }: PlaceSearchProps): JSX.Element {
  const [query, setQuery] = useState(value?.name ?? "");
  const [typing, setTyping] = useState(false);
  const search = usePlaceSearch(typing ? query : "");
  const choose = (place: Place): void => {
    onChange(place);
    setQuery(place.name);
    setTyping(false);
  };
  const box = useCombobox(search.results, choose);
  const geo = useGeolocation(choose);
  const listId = useId();
  const statusId = useId();
  const expanded = box.open && search.results.length > 0;

  return (
    <div className="relative">
      <div className="flex flex-wrap items-end gap-3">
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
          placeholder="Delhi, Lahore, Beijing…"
          className="blank min-w-0 flex-1 text-2xl sm:text-3xl"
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
        <button
          type="button"
          className="btn btn-line text-sm"
          onClick={geo.locate}
          disabled={geo.locating}
        >
          {geo.locating ? "Locating…" : "Use my location"}
        </button>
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
        {geo.error && <span className="text-ember"> {geo.error}</span>}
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
      className="slip absolute z-30 mt-2 max-h-72 w-full overflow-auto p-1"
    >
      {places.map((place, index) => (
        <div
          key={`${place.name}-${String(place.latitude)}`}
          id={`${id}-${String(index)}`}
          role="option"
          tabIndex={-1}
          aria-selected={index === active}
          className={`cursor-pointer rounded-lg px-3 py-2.5 ${index === active ? "bg-ink text-paper" : "hover:bg-paper"}`}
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

import type { JSX } from "react";

interface DayPickerProps {
  dates: readonly string[];
  selected: string;
  busy: boolean;
  onSelect: (date: string) => void;
}

const shortDay = (date: string): string =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** Switches between forecast days. The pressed button is the day shown. */
export function DayPicker({ dates, selected, busy, onSelect }: DayPickerProps): JSX.Element {
  return (
    <div
      role="group"
      aria-label="Forecast day"
      className="flex flex-wrap gap-1 rounded-full border border-ink p-1"
    >
      {dates.map((date) => (
        <button
          key={date}
          type="button"
          aria-pressed={date === selected}
          disabled={busy}
          onClick={() => onSelect(date)}
          className={`data min-h-10 rounded-full px-3 text-sm ${date === selected ? "bg-ink text-paper" : "hover:bg-card"}`}
        >
          {shortDay(date)}
        </button>
      ))}
    </div>
  );
}

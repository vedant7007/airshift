import type { JSX } from "react";

export type DayView = "usual" | "shifted";

interface ViewToggleProps {
  view: DayView;
  onChange: (view: DayView) => void;
}

const OPTIONS: readonly (readonly [DayView, string])[] = [
  ["usual", "Your usual day"],
  ["shifted", "Your shifted day"],
];

/** Switches the clock and ledger between the usual and the re-timed day. */
export function ViewToggle({ view, onChange }: ViewToggleProps): JSX.Element {
  return (
    <div
      role="group"
      aria-label="Which day to show"
      className="inline-flex rounded-full border border-ink p-1"
    >
      {OPTIONS.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => onChange(value)}
          className={`min-h-10 rounded-full px-4 text-sm font-semibold ${view === value ? "bg-ink text-paper" : "hover:bg-card"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

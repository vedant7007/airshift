import type { JSX } from "react";
import { bandFor } from "@/lib/air/categories";
import { BAND_FILL } from "@/lib/air/palette";
import { friendlyTime, MINUTES_PER_HOUR } from "@/lib/air/time";

/**
 * Bars scale to the day's own peak, but never below 120 µg/m³ (so a clean day still looks
 * clean) and never above 300 (so a 500 µg/m³ spike does not flatten the rest of the day).
 */
const FLOOR = 120;
const CEILING = 300;
const TICKS: readonly (readonly [number, string])[] = [
  [0, "12 AM"],
  [6, "6 AM"],
  [12, "12 PM"],
  [18, "6 PM"],
];

interface HourStripProps {
  hourly: readonly number[];
  /** Hour to mark as "now", if the day shown is today. */
  nowHour?: number | null;
  /** Accessible summary of the chart. */
  label: string;
  /** Bar area height in pixels. */
  height?: number;
}

/**
 * Today's air as 24 coloured bars, one per hour, coloured by India's NAQI band. Decorative
 * detail sits in per-bar titles; the summary is the accessible name.
 */
export function HourStrip({
  hourly,
  nowHour = null,
  label,
  height = 72,
}: HourStripProps): JSX.Element {
  const top = Math.min(Math.max(...hourly, FLOOR), CEILING);
  return (
    <figure role="img" aria-label={label} className="m-0">
      <div className="flex items-end gap-[3px]" style={{ height }}>
        {hourly.map((pm25, hour) => {
          const band = bandFor(pm25);
          const share = Math.max(Math.min(pm25, top) / top, 0.06);
          const now = hour === nowHour;
          return (
            <div key={hour} className="relative flex h-full flex-1 items-end">
              <div
                className="bar w-full rounded-t-[3px]"
                style={{ height: `${String(share * 100)}%`, background: BAND_FILL[band.band] }}
                title={`${friendlyTime(hour * MINUTES_PER_HOUR)}: ${String(Math.round(pm25))} µg/m³, ${band.label}`}
              />
              {now && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 left-1/2 h-[calc(100%+0.5rem)] w-0.5 -translate-x-1/2 rounded bg-ink"
                />
              )}
            </div>
          );
        })}
      </div>
      <div aria-hidden="true" className="relative mt-1.5 h-4 text-xs text-muted">
        {TICKS.map(([hour, text]) => (
          <span key={hour} className="absolute" style={{ left: `${String((hour / 24) * 100)}%` }}>
            {text}
          </span>
        ))}
        {nowHour !== null && (
          <span
            className="absolute -translate-x-1/2 font-semibold text-ink"
            style={{ left: `${String(((nowHour + 0.5) / 24) * 100)}%`, top: "1rem" }}
          >
            now
          </span>
        )}
      </div>
    </figure>
  );
}

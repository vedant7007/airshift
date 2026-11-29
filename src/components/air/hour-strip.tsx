"use client";

import { type JSX, type PointerEvent, useId, useState } from "react";
import { bandFor } from "@/lib/air/categories";
import { BAND_FILL } from "@/lib/air/palette";
import { friendlyTime, MINUTES_PER_HOUR } from "@/lib/air/time";

/**
 * Bars scale to the day's own peak, but never below 120 µg/m³ (so a clean day still looks
 * clean) and never above 300 (so a 500 µg/m³ spike does not flatten the rest of the day).
 */
const FLOOR = 120;
const CEILING = 300;
const LAST_HOUR = 23;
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
  /** Adds a slider and a readout so people can check any hour. */
  explorable?: boolean;
  /** Hour picked first when explorable; defaults to now, else the cleanest hour. */
  initialHour?: number;
}

/** "3 PM: 78 µg/m³, Moderate" for one hour. */
export function hourReadout(hourly: readonly number[], hour: number): string {
  const pm25 = hourly[hour] ?? 0;
  return `${friendlyTime(hour * MINUTES_PER_HOUR)}: ${String(Math.round(pm25))} µg/m³, ${bandFor(pm25).label}`;
}

const cleanestHour = (hourly: readonly number[]): number =>
  hourly.reduce((best, value, hour) => (value < (hourly[best] ?? Infinity) ? hour : best), 0);

/**
 * The day's air as 24 coloured bars, one per hour, coloured by India's NAQI band. When
 * explorable, hovering, tapping, or the slider (arrow keys) reads out any hour.
 */
export function HourStrip({
  hourly,
  nowHour = null,
  label,
  height = 72,
  explorable = false,
  initialHour,
}: HourStripProps): JSX.Element {
  const [picked, setPicked] = useState(initialHour ?? nowHour ?? cleanestHour(hourly));
  const sliderId = useId();
  const top = Math.min(Math.max(...hourly, FLOOR), CEILING);

  function pickFromPointer(event: PointerEvent<HTMLDivElement>): void {
    if (!explorable) return;
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / Math.max(box.width, 1);
    setPicked(Math.min(Math.max(Math.floor(share * 24), 0), LAST_HOUR));
  }

  return (
    <figure className="m-0">
      <div
        role="img"
        aria-label={label}
        className={`flex items-end gap-[3px] ${explorable ? "cursor-crosshair touch-none" : ""}`}
        style={{ height }}
        onPointerMove={pickFromPointer}
        onPointerDown={pickFromPointer}
      >
        {hourly.map((pm25, hour) => (
          <Bar
            key={hour}
            pm25={pm25}
            share={Math.max(Math.min(pm25, top) / top, 0.06)}
            now={hour === nowHour}
            dimmed={explorable && hour !== picked}
          />
        ))}
      </div>
      <Ticks nowHour={nowHour} />
      {explorable && (
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <label htmlFor={sliderId} className="sr-only">
            Check any hour
          </label>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={LAST_HOUR}
            step={1}
            value={picked}
            aria-valuetext={hourReadout(hourly, picked)}
            onChange={(event) => setPicked(Number(event.target.value))}
            className="hour-range min-w-40 flex-1"
          />
          <output htmlFor={sliderId} className="num text-sm font-semibold" aria-live="polite">
            {hourReadout(hourly, picked)}
          </output>
        </div>
      )}
    </figure>
  );
}

function Bar({
  pm25,
  share,
  now,
  dimmed,
}: {
  pm25: number;
  share: number;
  now: boolean;
  dimmed: boolean;
}): JSX.Element {
  const band = bandFor(pm25);
  return (
    <div className="relative flex h-full flex-1 items-end">
      <div
        className="bar w-full rounded-t-[3px]"
        style={{
          height: `${String(share * 100)}%`,
          background: BAND_FILL[band.band],
          opacity: dimmed ? 0.45 : 1,
        }}
      />
      {now && (
        <span
          aria-hidden="true"
          className="absolute -top-1 left-1/2 h-[calc(100%+0.5rem)] w-0.5 -translate-x-1/2 rounded bg-ink"
        />
      )}
    </div>
  );
}

function Ticks({ nowHour }: { nowHour: number | null }): JSX.Element {
  return (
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
  );
}

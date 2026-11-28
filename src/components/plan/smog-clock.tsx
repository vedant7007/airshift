import { type JSX, useId } from "react";
import { bandFor } from "@/lib/air/categories";
import {
  CLOCK_CENTRE,
  CLOCK_SIZE,
  angleAt,
  hourLabel,
  pointAt,
  ringSegment,
} from "@/lib/air/clock";
import type { DaySchedule } from "@/lib/air/plan";
import { BAND_FILL } from "@/lib/air/palette";
import type { Setting } from "@/lib/air/science";
import { clock, MINUTES_PER_HOUR } from "@/lib/air/time";

const RING = {
  hourInner: 168,
  hourOuter: 202,
  activityInner: 126,
  activityOuter: 156,
  sleepInner: 114,
  sleepOuter: 120,
  label: 216,
};
const LABEL_HOURS = [0, 3, 6, 9, 12, 15, 18, 21];
/** Room around the face for hour labels. */
const PAD = 24;

/** Arc colour by where the person breathes. */
export const SETTING_STYLE: Record<Setting, { fill: string; label: string }> = {
  outdoor: { fill: "var(--color-ember)", label: "Outdoors" },
  "indoor-open": { fill: "#d9a58c", label: "Indoors, windows open" },
  "indoor-closed": { fill: "var(--color-sky)", label: "Indoors, windows shut" },
  "vehicle-closed": { fill: "var(--color-ink)", label: "Enclosed vehicle" },
};

interface SmogClockProps {
  hourly: readonly number[];
  schedule: DaySchedule;
  /** Name of the schedule shown, for the accessible description. */
  view: string;
}

function HourRing({ hourly }: { hourly: readonly number[] }): JSX.Element {
  return (
    <g>
      {hourly.map((pm25, hour) => {
        const band = bandFor(pm25);
        const start = hour * MINUTES_PER_HOUR;
        return (
          <path
            key={start}
            d={ringSegment(RING.hourInner, RING.hourOuter, start, start + MINUTES_PER_HOUR)}
            fill={BAND_FILL[band.band]}
            stroke="var(--color-paper)"
            strokeWidth="1.5"
          >
            <title>{`${clock(start)}: ${String(Math.round(pm25))} µg/m³, ${band.label}`}</title>
          </path>
        );
      })}
      <circle
        cx={CLOCK_CENTRE}
        cy={CLOCK_CENTRE}
        r={RING.hourOuter + 1}
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth="1"
      />
      {LABEL_HOURS.map((hour) => {
        const [x, y] = pointAt(RING.label, angleAt(hour * MINUTES_PER_HOUR));
        return (
          <text
            key={hour}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            className="data"
            fontSize="13"
            fill="var(--color-muted)"
          >
            {hourLabel(hour)}
          </text>
        );
      })}
    </g>
  );
}

function ActivityRing({ schedule }: { schedule: DaySchedule }): JSX.Element {
  return (
    <g>
      {schedule.blocks
        .filter((block) => block.kind !== "home")
        .map((block) => {
          const sleep = block.kind === "sleep";
          const inner = sleep ? RING.sleepInner : RING.activityInner;
          const outer = sleep ? RING.sleepOuter : RING.activityOuter;
          return (
            <path
              key={block.id}
              className="clock-arc"
              d={ringSegment(inner, outer, block.start, block.start + block.duration)}
              fill={sleep ? "var(--color-muted)" : SETTING_STYLE[block.setting].fill}
              opacity={sleep ? 0.35 : 1}
            >
              <title>{`${block.label}, ${clock(block.start)} to ${clock(block.start + block.duration)}`}</title>
            </path>
          );
        })}
    </g>
  );
}

/**
 * The Smog Clock: the day's 24 forecast hours as a coloured ring, with the household's
 * activities drawn inside it. Switching schedules animates the arcs to their new hours.
 */
export function SmogClock({ hourly, schedule, view }: SmogClockProps): JSX.Element {
  const dose = Math.round(schedule.total.doseUg);
  const id = useId();
  return (
    <svg
      viewBox={`${String(-PAD)} ${String(-PAD)} ${String(CLOCK_SIZE + PAD * 2)} ${String(CLOCK_SIZE + PAD * 2)}`}
      role="img"
      aria-labelledby={`${id}-title ${id}-desc`}
      className="h-auto w-full max-w-[460px]"
    >
      <title id={`${id}-title`}>Smog clock, {view}</title>
      <desc id={`${id}-desc`}>
        {`Outer ring: PM2.5 for each hour of the day, coloured by air quality band. Inner ring: your activities. ${view} totals ${dose.toLocaleString("en-IN")} micrograms of PM2.5 inhaled. The hour-by-hour table below has the same data.`}
      </desc>
      <HourRing hourly={hourly} />
      <ActivityRing schedule={schedule} />
      <text
        x={CLOCK_CENTRE}
        y={CLOCK_CENTRE - 6}
        textAnchor="middle"
        className="data"
        fontSize="44"
        fill="var(--color-ink)"
      >
        {dose.toLocaleString("en-IN")}
      </text>
      <text
        x={CLOCK_CENTRE}
        y={CLOCK_CENTRE + 22}
        textAnchor="middle"
        fontSize="13"
        fill="var(--color-muted)"
      >
        µg PM2.5 breathed in
      </text>
      <text
        x={CLOCK_CENTRE}
        y={CLOCK_CENTRE + 42}
        textAnchor="middle"
        className="data"
        fontSize="12"
        fill="var(--color-muted)"
      >
        ≈ {schedule.total.cigarettes.toFixed(1)} cigarettes
      </text>
    </svg>
  );
}

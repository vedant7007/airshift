"use client";

import { type CSSProperties, type JSX, useState } from "react";
import { HourStrip } from "@/components/air/hour-strip";
import type { DaySchedule, ScheduledBlock } from "@/lib/air/plan";
import { friendlyTime, MINUTES_PER_DAY } from "@/lib/air/time";
import { useInView } from "@/hooks/use-in-view";
import { SETTING_STYLE } from "./settings";

/** Blocks narrower than this share of the day get no text label, only a tooltip. */
const MIN_LABEL_SHARE = 0.07;

interface DayTimelineProps {
  hourly: readonly number[];
  usual: DaySchedule;
  shifted: DaySchedule;
  /** Accessible summary of the forecast bars. */
  summary: string;
}

const span = (block: ScheduledBlock): string =>
  `${friendlyTime(block.start)} to ${friendlyTime(block.start + block.duration)}`;

/** Only the blocks worth seeing: everything except plain time at home and sleep. */
const visible = (schedule: DaySchedule): ScheduledBlock[] =>
  schedule.blocks.filter((block) => block.kind !== "home" && block.kind !== "sleep");

/**
 * The day before and after, on one shared 24-hour axis under the hourly forecast. Each row is
 * a list, so screen readers hear every activity with its time and setting.
 */
export function DayTimeline({ hourly, usual, shifted, summary }: DayTimelineProps): JSX.Element {
  const [ref, seen] = useInView<HTMLElement>();
  const [replays, setReplays] = useState(0);
  const origins = new Map(usual.blocks.map((block) => [block.id, block.start]));
  const moved = visible(shifted).some((block) => origins.get(block.id) !== block.start);
  return (
    <section ref={ref} aria-labelledby="timeline-title" className="card p-5 sm:p-6">
      <h2 id="timeline-title" className="text-2xl">
        Your day, before and after
      </h2>
      <p className="hint mt-1">
        The coloured bars are the smog forecast for each hour. Each block below is something you do.
        AirShift moves them out of the dirty hours.
      </p>
      <div className="mt-5 grid grid-cols-[5.5rem_1fr] items-start gap-x-3 gap-y-3">
        <span className="hint pt-6 font-semibold">Smog</span>
        <HourStrip hourly={hourly} label={summary} height={64} />
        <TimelineRow title="Usual day" schedule={usual} />
        <TimelineRow
          key={replays}
          title="Shifted day"
          schedule={shifted}
          origins={seen ? origins : undefined}
        />
      </div>
      {moved && (
        <button
          type="button"
          className="no-print mt-4 text-sm font-semibold text-brand underline underline-offset-4"
          onClick={() => setReplays((count) => count + 1)}
        >
          Replay the move
        </button>
      )}
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label="Block colours">
        {Object.values(SETTING_STYLE).map((style) => (
          <li key={style.label} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-3 w-5 rounded-sm border border-line"
              style={{ background: style.fill }}
            />
            {style.label}
          </li>
        ))}
      </ul>
    </section>
  );
}

interface TimelineRowProps {
  title: string;
  schedule: DaySchedule;
  /** Usual start of each block; moved blocks slide in from there once the row is visible. */
  origins?: ReadonlyMap<string, number>;
}

type BlockStyle = CSSProperties & { "--from"?: string };

/** Position and colour of a block; a moved block also carries where it slides in from. */
function blockStyle(
  block: ScheduledBlock,
  style: (typeof SETTING_STYLE)[keyof typeof SETTING_STYLE],
  origin: number | undefined,
): BlockStyle {
  const css: BlockStyle = {
    left: percent(block.start),
    width: `${String(Math.max((block.duration / MINUTES_PER_DAY) * 100, 0.8))}%`,
    background: style.fill,
    color: style.text,
  };
  if (origin !== undefined) css["--from"] = percent(origin);
  return css;
}

const percent = (minutes: number): string => `${String((minutes / MINUTES_PER_DAY) * 100)}%`;

function TimelineRow({ title, schedule, origins }: TimelineRowProps): JSX.Element {
  const blocks = visible(schedule);
  return (
    <>
      <span className="pt-2 text-sm font-semibold">{title}</span>
      <ul aria-label={title} className="relative h-10 rounded-lg bg-page">
        {blocks.map((block) => {
          const style = SETTING_STYLE[block.setting];
          const share = block.duration / MINUTES_PER_DAY;
          const origin = origins?.get(block.id);
          const slides = origin !== undefined && origin !== block.start;
          return (
            <li
              key={block.id}
              className={`absolute top-1 bottom-1 flex items-center overflow-hidden rounded-md px-1.5 text-xs font-semibold whitespace-nowrap ${slides ? "slide-in" : ""}`}
              style={blockStyle(block, style, slides ? origin : undefined)}
              title={`${block.label}, ${span(block)}, ${style.label.toLowerCase()}`}
            >
              <span aria-hidden="true">{share >= MIN_LABEL_SHARE ? block.label : ""}</span>
              <span className="sr-only">
                {block.label}, {span(block)}, {style.label.toLowerCase()}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

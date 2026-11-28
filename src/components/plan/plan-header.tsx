import type { JSX } from "react";
import { bandFor } from "@/lib/air/categories";
import type { AirPlan } from "@/lib/air/plan";
import type { PlanResponse } from "@/lib/client/api";
import { Haze } from "@/components/hero/haze";
import { DayPicker } from "./day-picker";

interface PlanHeaderProps {
  plan: AirPlan;
  response: PlanResponse;
  haze: number;
  busy: boolean;
  onDate: (date: string) => void;
  onEdit: () => void;
  onReset: () => void;
}

function nowLabel(current: PlanResponse["current"]): string {
  if (!current) return "No live reading";
  const band = bandFor(current.pm25).label;
  return current.usAqi === null ? band : `${band} · US AQI ${String(current.usAqi)}`;
}

const longDate = (date: string): string =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

/** Place, day, live reading and the day's headline numbers, under haze that matches the air. */
export function PlanHeader({
  plan,
  response,
  haze,
  busy,
  onDate,
  onEdit,
  onReset,
}: PlanHeaderProps): JSX.Element {
  const now = response.current;
  return (
    <section aria-labelledby="plan-title" className="relative overflow-hidden border-b border-line">
      <Haze opacity={haze} />
      <div className="relative mx-auto max-w-6xl px-5 pt-10 pb-8">
        <p className="eyebrow">Air ledger · {longDate(plan.date)}</p>
        <h1
          id="plan-title"
          tabIndex={-1}
          className="display mt-3 text-5xl focus:outline-none sm:text-7xl"
        >
          {plan.place.name.split(",")[0]}
        </h1>
        <p className="mt-1 text-muted">{plan.place.name}</p>
        <dl className="mt-8 grid gap-6 sm:grid-cols-3">
          <div>
            <dt className="eyebrow">Day average</dt>
            <dd className="data mt-1 text-4xl">
              {Math.round(plan.day.mean)} <span className="text-base">µg/m³</span>
            </dd>
            <dd className="text-sm text-muted">
              {plan.day.whoMultiple.toFixed(1)}× the WHO 24-hour guideline (15)
            </dd>
          </div>
          <div>
            <dt className="eyebrow">Worst hour</dt>
            <dd className="data mt-1 text-4xl">
              {Math.round(plan.day.facts.peakPm25)} <span className="text-base">µg/m³</span>
            </dd>
            <dd className="text-sm text-muted">
              {plan.day.worst.label}: {plan.day.worst.health}
            </dd>
          </div>
          <div>
            <dt className="eyebrow">Right now</dt>
            <dd className="data mt-1 text-4xl">
              {now ? Math.round(now.pm25) : "–"} <span className="text-base">µg/m³</span>
            </dd>
            <dd className="text-sm text-muted">{nowLabel(now)}</dd>
          </div>
        </dl>
        <div className="no-print mt-8 flex flex-wrap items-center gap-3">
          <DayPicker dates={response.dates} selected={plan.date} busy={busy} onSelect={onDate} />
          <button type="button" className="btn btn-line text-sm" onClick={onEdit}>
            Edit household
          </button>
          <button type="button" className="btn btn-line text-sm" onClick={onReset}>
            New place
          </button>
        </div>
      </div>
    </section>
  );
}

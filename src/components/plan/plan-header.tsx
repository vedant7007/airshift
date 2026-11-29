import type { JSX } from "react";
import { LocationPicker } from "@/components/location/location-picker";
import { bandFor } from "@/lib/air/categories";
import { BAND_SOFT } from "@/lib/air/palette";
import type { AirPlan } from "@/lib/air/plan";
import type { Place } from "@/lib/air/profile";
import { cleanestWindow, windowLabel, worstWindow } from "@/lib/air/windows";
import type { PlanResponse } from "@/lib/client/api";
import { CountUp } from "@/components/ui/count-up";
import { DayPicker } from "./day-picker";

interface PlanHeaderProps {
  plan: AirPlan;
  response: PlanResponse;
  busy: boolean;
  onPlace: (place: Place) => void;
  onDate: (date: string) => void;
  onEdit: () => void;
  onReset: () => void;
}

const ug = (value: number): string => Math.round(value).toLocaleString("en-IN");

const longDate = (date: string): string =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

/** Where and when, the controls to change either, and the three answers that matter most. */
export function PlanHeader({
  plan,
  response,
  busy,
  onPlace,
  onDate,
  onEdit,
  onReset,
}: PlanHeaderProps): JSX.Element {
  return (
    <section aria-labelledby="plan-title" className="border-b border-line">
      <div className="mx-auto max-w-6xl px-5 pt-8 pb-8">
        <p className="hint font-semibold">Your cleaner day · {longDate(plan.date)}</p>
        <h1 id="plan-title" tabIndex={-1} className="mt-2 text-4xl focus:outline-none sm:text-5xl">
          {plan.place.name.split(",")[0]}
        </h1>
        <div className="no-print mt-5 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <LocationPicker place={plan.place} approximate={false} busy={busy} onChoose={onPlace} />
          <div className="flex flex-wrap items-center gap-2">
            <DayPicker dates={response.dates} selected={plan.date} busy={busy} onSelect={onDate} />
            <button type="button" className="btn btn-outline text-sm" onClick={onEdit}>
              Edit routine
            </button>
            <button type="button" className="btn btn-outline text-sm" onClick={onReset}>
              Start over
            </button>
          </div>
        </div>
        {busy && (
          <p role="status" className="mt-3 font-medium text-brand">
            Updating the plan…
          </p>
        )}
        <Summary plan={plan} current={response.current} />
      </div>
    </section>
  );
}

function Summary({
  plan,
  current,
}: {
  plan: AirPlan;
  current: PlanResponse["current"];
}): JSX.Element {
  const best = cleanestWindow(plan.hourly);
  const worst = worstWindow(plan.hourly);
  const percent = Math.round(plan.saved.share * 100);
  return (
    <dl className="fade-up mt-6 grid gap-3 md:grid-cols-3">
      <div className="rounded-xl p-4" style={{ background: BAND_SOFT[plan.day.worst.band] }}>
        <dt className="text-sm font-semibold">Air that day</dt>
        <dd className="mt-1">
          <span className="num text-3xl font-bold">{Math.round(plan.day.mean)}</span> µg/m³ average,
          worst {plan.day.worst.label}
        </dd>
        <dd className="hint text-ink">
          {plan.day.whoMultiple.toFixed(1)}× the WHO daily limit
          {current &&
            `. Right now ${String(Math.round(current.pm25))} µg/m³, ${bandFor(current.pm25).label}`}
          .
        </dd>
      </div>
      <div className="card p-4">
        <dt className="text-sm font-semibold">Best time to be outside</dt>
        <dd className="mt-1 text-2xl font-bold">{best ? windowLabel(best) : "No clean window"}</dd>
        <dd className="hint">
          {best && `About ${String(Math.round(best.mean))} µg/m³.`}
          {worst && ` Stay in from ${windowLabel(worst)}.`}
        </dd>
      </div>
      <div className="card border-brand p-4">
        <dt className="text-sm font-semibold">You breathe in</dt>
        <dd className="mt-1">
          <CountUp
            value={percent}
            from={0}
            format={(value) => `${String(Math.round(value))}% less`}
            className="num text-3xl font-bold text-brand"
          />
        </dd>
        <dd className="hint">
          {ug(plan.baseline.total.doseUg)} → {ug(plan.improved.total.doseUg)} µg of PM2.5, about{" "}
          {plan.saved.cigarettes.toFixed(1)} cigarettes&rsquo; worth, same routine.
        </dd>
      </div>
    </dl>
  );
}

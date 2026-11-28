import type { JSX } from "react";
import type { EmissionsReport, ModeEmissions } from "@/lib/air/emissions";
import type { CommuteMode } from "@/lib/air/science";

const MODE_LABELS: Record<CommuteMode, string> = {
  walk: "Walk",
  cycle: "Cycle",
  metro: "Metro",
  bus: "Bus",
  "two-wheeler": "Two-wheeler",
  car: "Car",
};

const kg = (value: number): string => Math.round(value).toLocaleString("en-IN");

function Bar({
  option,
  max,
  current,
}: {
  option: ModeEmissions;
  max: number;
  current: boolean;
}): JSX.Element {
  const width = max > 0 ? Math.max((option.yearlyKg / max) * 100, 1) : 1;
  return (
    <li className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3">
      <span className={current ? "font-semibold" : ""}>
        {MODE_LABELS[option.mode]}
        {current && <span className="sr-only"> (your commute)</span>}
      </span>
      <span aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-card">
        <span
          className={`block h-full rounded-full ${current ? "bg-ember" : "bg-sky"}`}
          style={{ width: `${String(width)}%` }}
        />
      </span>
      <span className="data text-sm">{kg(option.yearlyKg)} kg</span>
    </li>
  );
}

/** Commute emissions a year, by mode, so the climate cost of each choice is visible. */
export function EmissionsPanel({ report }: { report: EmissionsReport }): JSX.Element {
  const options = [report.current, ...report.alternatives].sort((a, b) => b.yearlyKg - a.yearlyKg);
  const max = Math.max(...options.map((option) => option.yearlyKg));
  const best = report.alternatives[0];
  return (
    <section aria-labelledby="emissions-title" className="slip p-6">
      <h2 id="emissions-title" className="display text-3xl">
        Your commute&rsquo;s smoke
      </h2>
      <p className="mt-1 text-muted">
        kg CO₂e a year for your commute, by mode. Burning less fuel also means less exhaust on the
        street everyone breathes.
      </p>
      <ul className="mt-5 grid gap-3">
        {options.map((option) => (
          <Bar
            key={option.mode}
            option={option}
            max={max}
            current={option.mode === report.current.mode}
          />
        ))}
      </ul>
      {best ? (
        <p className="mt-5 text-lg">
          Switching to <strong>{MODE_LABELS[best.mode].toLowerCase()}</strong> saves{" "}
          <span className="data font-medium">{kg(best.savedYearlyKg)} kg</span> CO₂e a year.
        </p>
      ) : (
        <p className="mt-5 text-lg">
          You already commute the lowest-emission realistic way. Thank you.
        </p>
      )}
      <p className="mt-2 text-sm text-muted">
        Factors: UK DESNZ/DEFRA 2025 tank-to-wheel averages, used as a transparent proxy. Car
        emissions are shared between the people in it.
      </p>
    </section>
  );
}

import type { JSX } from "react";
import type { AirPlan } from "@/lib/air/plan";

const ug = (value: number): string => Math.round(value).toLocaleString("en-IN");

/** The headline result: what the usual day costs your lungs, and what the shifted day saves. */
export function Savings({ plan }: { plan: AirPlan }): JSX.Element {
  const { baseline, improved, saved } = plan;
  return (
    <section aria-labelledby="savings-title" className="slip p-6">
      <h2 id="savings-title" className="eyebrow">
        What changes
      </h2>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="data struck text-3xl">{ug(baseline.total.doseUg)}</span>
        <span aria-hidden="true" className="text-2xl">
          →
        </span>
        <span className="data text-5xl text-sky">{ug(improved.total.doseUg)}</span>
        <span className="text-muted">µg of PM2.5 breathed in over the day</span>
      </p>
      <p className="mt-4 text-lg">
        <span className="data font-medium">{Math.round(saved.share * 100)}% less</span>, about{" "}
        <span className="data font-medium">{saved.cigarettes.toFixed(1)}</span> cigarettes&rsquo;
        worth of smoke kept out of your lungs, with the same routine.
      </p>
      <p className="mt-2 text-sm text-muted">
        Inhaled dose = PM2.5 you actually breathe × your breathing rate × time. Cigarettes use
        Berkeley Earth&rsquo;s 22 µg/m³ for a day ≈ 1 cigarette.
      </p>
    </section>
  );
}

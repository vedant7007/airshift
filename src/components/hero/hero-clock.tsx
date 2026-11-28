"use client";

import { type JSX, useEffect, useMemo, useState } from "react";
import { SmogClock } from "@/components/plan/smog-clock";
import { samplePlan } from "@/lib/air/sample";

/** Seconds between the usual and the shifted day in the demo. */
const CYCLE_MS = 3_200;

/**
 * A worked example: the same Sunday in New Delhi, usual versus re-timed, alternating so the
 * idea is clear at a glance. It holds still for anyone who prefers reduced motion.
 */
export function HeroClock(): JSX.Element | null {
  const plan = useMemo(() => samplePlan(), []);
  const [shifted, setShifted] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setShifted((value) => !value), CYCLE_MS);
    return () => clearInterval(timer);
  }, []);

  if (!plan) return null;
  const usual = Math.round(plan.baseline.total.doseUg).toLocaleString("en-IN");
  const better = Math.round(plan.improved.total.doseUg).toLocaleString("en-IN");
  return (
    <figure className="mx-auto w-full max-w-[420px]">
      <SmogClock
        hourly={plan.hourly}
        schedule={shifted ? plan.improved : plan.baseline}
        view={shifted ? "the shifted day" : "the usual day"}
      />
      <figcaption className="mt-2 text-center text-sm text-muted">
        <span className="data">{shifted ? "Shifted day" : "Usual day"}</span> · real forecast, New
        Delhi, Sun 29 Nov.
        <br />
        Same routine: <span className="data">{usual}</span> µg →{" "}
        <span className="data text-sky">{better}</span> µg breathed in.
      </figcaption>
    </figure>
  );
}

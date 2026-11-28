"use client";

import type { JSX } from "react";
import { useAirShift } from "@/hooks/use-airshift";
import { Hero } from "./hero/hero";
import { HouseholdForm } from "./household/household-form";
import { PlanView } from "./plan/plan-view";

/** Top level: the household form, then the plan. State survives reloads, in this browser only. */
export function AirShiftApp(): JSX.Element {
  const app = useAirShift();
  const { saved, plan } = app;

  if (saved && plan && !app.editing) {
    return (
      <PlanView
        plan={plan}
        household={saved.household}
        response={saved.response}
        busy={app.busy}
        onDate={(date) => void app.changeDate(date)}
        onEdit={app.startEditing}
        onReset={app.reset}
      />
    );
  }

  return (
    <>
      <Hero />
      {app.message !== "" && (
        <p
          role="alert"
          className="mx-auto mb-6 max-w-4xl rounded-xl border-2 border-ember bg-ember-soft p-4 font-medium text-ember"
        >
          {app.message}
        </p>
      )}
      <HouseholdForm
        key={saved ? "edit" : "new"}
        initial={app.editing ? (saved?.household ?? null) : null}
        busy={app.busy}
        serverErrors={app.serverErrors}
        onSubmit={(household) => void app.submit(household)}
      />
      {app.editing && (
        <div className="mx-auto -mt-12 max-w-4xl px-5 pb-16">
          <button type="button" className="btn btn-line" onClick={app.stopEditing}>
            Back to my plan
          </button>
        </div>
      )}
    </>
  );
}

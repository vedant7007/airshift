"use client";

import type { JSX } from "react";
import { type AirShiftState, useAirShift } from "@/hooks/use-airshift";
import { useLiveAir } from "@/hooks/use-live-air";
import type { Place } from "@/lib/air/profile";
import { HouseholdForm } from "./household/household-form";
import { Hero } from "./landing/hero";
import { HowItWorks } from "./landing/how-it-works";
import { LocationPicker } from "./location/location-picker";
import { PlanView } from "./plan/plan-view";

interface AirShiftAppProps {
  /** City guessed from the visitor's network, if the platform provides one. */
  guess?: Place | null;
}

/** Top level: live air and the household form, then the plan. State stays in this browser. */
export function AirShiftApp({ guess = null }: AirShiftAppProps): JSX.Element {
  const app = useAirShift(guess);
  const { saved, plan } = app;
  const live = useLiveAir(plan && !app.editing ? null : app.place);

  if (saved && plan && !app.editing) {
    return (
      <PlanView
        plan={plan}
        household={saved.household}
        response={saved.response}
        busy={app.busy}
        message={app.message}
        onPlace={app.choosePlace}
        onDate={(date) => void app.changeDate(date)}
        onEdit={app.startEditing}
        onReset={app.reset}
      />
    );
  }

  return (
    <>
      {app.editing ? (
        <EditingTop app={app} />
      ) : (
        <>
          <Hero
            place={app.place}
            approximate={app.approximate}
            live={live}
            placeError={app.serverErrors.place}
            onChoose={app.choosePlace}
          />
          <HowItWorks />
        </>
      )}
      <ErrorBanner message={app.message} />
      <HouseholdForm
        key={saved ? "edit" : "new"}
        initial={app.editing ? (saved?.household ?? null) : null}
        place={app.place}
        editing={app.editing}
        busy={app.busy}
        serverErrors={app.serverErrors}
        onSubmit={(household) => void app.submit(household)}
      />
    </>
  );
}

/** While editing: the way back to the plan, and the place the edited plan is for. */
function EditingTop({ app }: { app: AirShiftState }): JSX.Element {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 pb-6">
      <button type="button" className="btn btn-outline mb-6" onClick={app.stopEditing}>
        ← Back to my plan
      </button>
      <LocationPicker
        place={app.place}
        approximate={false}
        error={app.serverErrors.place}
        onChoose={app.choosePlace}
      />
    </div>
  );
}

/** The last request's error, if any. */
function ErrorBanner({ message }: { message: string }): JSX.Element | null {
  if (message === "") return null;
  return (
    <p
      role="alert"
      className="mx-auto mb-6 max-w-6xl rounded-xl border border-alert bg-alert-soft p-4 font-medium text-alert"
    >
      {message}
    </p>
  );
}

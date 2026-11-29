"use client";

import type { JSX } from "react";
import type { AirPlan } from "@/lib/air/plan";
import type { Household, Place } from "@/lib/air/profile";
import { cleanestWindow, windowLabel, worstWindow } from "@/lib/air/windows";
import type { PlanResponse } from "@/lib/client/api";
import { AssistantChat } from "./assistant-chat";
import { ChangesList } from "./changes-list";
import { CoachingCard } from "./coaching-card";
import { DayTimeline } from "./day-timeline";
import { EmissionsPanel } from "./emissions-panel";
import { HourlyTable } from "./hourly-table";
import { Ledger } from "./ledger";
import { MethodNotes } from "./method-notes";
import { PlanHeader } from "./plan-header";
import { SectionNav } from "./section-nav";
import { TipsList } from "./tips-list";

interface PlanViewProps {
  plan: AirPlan;
  household: Household;
  response: PlanResponse;
  busy: boolean;
  /** Error from the last request, such as a failed change of place. */
  message: string;
  onPlace: (place: Place) => void;
  onDate: (date: string) => void;
  onEdit: () => void;
  onReset: () => void;
}

function forecastSummary(hourly: readonly number[]): string {
  const best = cleanestWindow(hourly);
  const worst = worstWindow(hourly);
  return [
    "PM2.5 forecast for each hour of the day",
    best ? `cleanest from ${windowLabel(best)}` : "",
    worst ? `worst from ${windowLabel(worst)}` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/** The plan: summary, AI briefing, before and after, changes, tips, the numbers and chat. */
export function PlanView({
  plan,
  household,
  response,
  message,
  ...actions
}: PlanViewProps): JSX.Element {
  return (
    <article aria-labelledby="plan-title">
      <PlanHeader plan={plan} response={response} {...actions} />
      <SectionNav />
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10">
        {message !== "" && (
          <p
            role="alert"
            className="rounded-xl border border-alert bg-alert-soft p-4 font-medium text-alert"
          >
            {message}
          </p>
        )}
        <CoachingCard coaching={response.coaching} status={response.ai} />
        <DayTimeline
          hourly={plan.hourly}
          usual={plan.baseline}
          shifted={plan.improved}
          summary={forecastSummary(plan.hourly)}
        />
        {plan.conflicts.length > 0 && (
          <ul
            className="card list-disc space-y-1 p-4 pl-9 text-sm"
            aria-label="Notes about your routine"
          >
            {plan.conflicts.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
        <ChangesList changes={plan.changes} whys={response.coaching.whys} />
        <AssistantChat household={household} />
        <TipsList
          id="tips-title"
          title="Cleaner air at home"
          intro="Matched to your home and this day's forecast."
          tips={plan.tips}
        />
        {plan.emissions && <EmissionsPanel report={plan.emissions} />}
        <TipsList
          id="community-title"
          title="Help cut the smog itself"
          intro="Choices that lower what everyone around you breathes."
          tips={plan.community}
        />
        <div className="grid gap-4">
          <Ledger plan={plan} />
          <HourlyTable hourly={plan.hourly} />
        </div>
        <MethodNotes />
      </div>
    </article>
  );
}

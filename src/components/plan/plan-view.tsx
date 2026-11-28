"use client";

import { type JSX, useState } from "react";
import type { AirPlan } from "@/lib/air/plan";
import { hazeOpacity } from "@/lib/air/palette";
import type { Household } from "@/lib/air/profile";
import type { PlanResponse } from "@/lib/client/api";
import { AssistantChat } from "./assistant-chat";
import { ChangesList } from "./changes-list";
import { ClockLegend } from "./clock-legend";
import { CoachingCard } from "./coaching-card";
import { EmissionsPanel } from "./emissions-panel";
import { HourlyTable } from "./hourly-table";
import { Ledger } from "./ledger";
import { MethodNotes } from "./method-notes";
import { PlanHeader } from "./plan-header";
import { Savings } from "./savings";
import { SmogClock } from "./smog-clock";
import { TipsList } from "./tips-list";
import { type DayView, ViewToggle } from "./view-toggle";

interface PlanViewProps {
  plan: AirPlan;
  household: Household;
  response: PlanResponse;
  busy: boolean;
  onDate: (date: string) => void;
  onEdit: () => void;
  onReset: () => void;
}

/** The day, read: header, clock, savings, ledger, changes, tips, emissions and chat. */
export function PlanView({ plan, household, response, ...actions }: PlanViewProps): JSX.Element {
  const [view, setView] = useState<DayView>("usual");
  const schedule = view === "usual" ? plan.baseline : plan.improved;
  // The haze over the header thins by the share of smoke the shifted day keeps out.
  const haze = hazeOpacity(plan.day.mean) * (view === "shifted" ? 1 - plan.saved.share : 1);
  return (
    <article aria-labelledby="plan-title">
      <PlanHeader plan={plan} response={response} haze={haze} {...actions} />
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10">
        <CoachingCard coaching={response.coaching} status={response.ai} />
        <ClockSection plan={plan} view={view} onView={setView} schedule={schedule} />
        {plan.conflicts.length > 0 && (
          <ul
            className="slip list-disc space-y-1 p-4 pl-9 text-sm"
            aria-label="Notes about your routine"
          >
            {plan.conflicts.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
        <Ledger plan={plan} view={view} />
        <ChangesList changes={plan.changes} whys={response.coaching.whys} />
        <TipsList
          id="tips-title"
          title="Indoor air, today"
          intro="Matched to your home and to today's forecast."
          tips={plan.tips}
        />
        {plan.emissions && <EmissionsPanel report={plan.emissions} />}
        <TipsList
          id="community-title"
          title="Cut the smog itself"
          intro="Choices that lower what everyone around you breathes."
          tips={plan.community}
        />
        <AssistantChat household={household} />
        <MethodNotes />
      </div>
    </article>
  );
}

interface ClockSectionProps {
  plan: AirPlan;
  view: DayView;
  onView: (view: DayView) => void;
  schedule: AirPlan["baseline"];
}

function ClockSection({ plan, view, onView, schedule }: ClockSectionProps): JSX.Element {
  return (
    <section
      aria-labelledby="clock-heading"
      className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div className="flex flex-col items-center gap-4">
        <h2 id="clock-heading" className="sr-only">
          Your day on the smog clock
        </h2>
        <ViewToggle view={view} onChange={onView} />
        <SmogClock
          hourly={plan.hourly}
          schedule={schedule}
          view={view === "usual" ? "your usual day" : "your shifted day"}
        />
      </div>
      <div className="grid gap-6">
        <Savings plan={plan} />
        <ClockLegend />
        <HourlyTable hourly={plan.hourly} />
      </div>
    </section>
  );
}

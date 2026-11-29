import type { JSX } from "react";
import type { Coaching, PlanResponse } from "@/lib/client/api";

/** Plain-language notices for the AI states a user should know about. */
export const AI_STATUS_NOTICES: Partial<Record<PlanResponse["ai"], string>> = {
  exhausted:
    "AI explanations are resting: today's AI allowance is used up. Every number and recommendation is unchanged; these words come from the AirShift engine. AI is back after midnight UTC.",
  error:
    "The AI service did not respond, so the AirShift engine wrote this briefing. Every number is unchanged.",
};

interface CoachingCardProps {
  coaching: Coaching;
  status: PlanResponse["ai"];
}

/** The personal briefing. The badge says honestly who wrote the words. */
export function CoachingCard({ coaching, status }: CoachingCardProps): JSX.Element {
  const notice = AI_STATUS_NOTICES[status];
  return (
    <section aria-labelledby="coach-title" className="card border-l-4 border-l-brand p-6">
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-muted">
        Your briefing
        <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-medium text-brand">
          {coaching.source === "ai"
            ? `Words by ${coaching.by} · numbers by AirShift`
            : `Written by ${coaching.by}`}
        </span>
      </p>
      <h2 id="coach-title" className="mt-3 text-3xl sm:text-4xl">
        {coaching.headline}
      </h2>
      <p className="mt-3 text-lg">{coaching.briefing}</p>
      {notice && (
        <p
          role="status"
          className="mt-4 rounded-xl border border-alert bg-alert-soft p-3 text-sm font-medium text-ink"
        >
          {notice}
        </p>
      )}
    </section>
  );
}

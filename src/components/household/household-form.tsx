"use client";

import { type JSX, type SubmitEvent, useEffect, useRef, useState } from "react";
import {
  applyPreset,
  DEFAULT_FORM,
  FORM_PRESETS,
  type FormState,
  orderedErrors,
  toFormState,
  validateForm,
} from "@/lib/air/form";
import type { Household, Place } from "@/lib/air/profile";
import { ErrorSummary } from "./error-summary";
import { DaySection, HomeSection } from "./home-section";
import { type Update, WhoSection } from "./sections";

interface HouseholdFormProps {
  initial: Household | null;
  /** The place chosen in the location picker; the form plans for it. */
  place: Place | null;
  editing: boolean;
  busy: boolean;
  serverErrors: Record<string, string>;
  onSubmit: (household: Household) => void;
}

/** The household's usual day, in three short steps. Validates with the server's schema. */
export function HouseholdForm({
  initial,
  place,
  editing,
  busy,
  serverErrors,
  onSubmit,
}: HouseholdFormProps): JSX.Element {
  const [form, setForm] = useState<FormState>(initial ? toFormState(initial) : DEFAULT_FORM);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [failures, setFailures] = useState(0);
  const summaryRef = useRef<HTMLDivElement>(null);
  const errors: Record<string, string | undefined> = { ...serverErrors, ...clientErrors };

  useEffect(() => {
    if (failures > 0) summaryRef.current?.focus();
  }, [failures]);

  const update: Update = (key, value) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const result = validateForm({ ...form, place });
    setClientErrors(result.ok ? {} : result.errors);
    if (result.ok) {
      onSubmit(initial?.date ? { ...result.household, date: initial.date } : result.household);
    } else setFailures((count) => count + 1);
  }

  return (
    <form
      id="household"
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="form-title"
      aria-busy={busy}
      className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-20"
    >
      <div className="card grid gap-8 p-5 sm:p-8">
        <div>
          <h2 id="form-title" className="text-3xl">
            {editing ? "Edit your usual day" : "Tell us about a usual day"}
          </h2>
          <p className="mt-2 max-w-2xl text-muted">
            {place
              ? `AirShift will plan it around the forecast for ${place.name.split(",")[0]}.`
              : "Choose your city above first, then fill this in."}{" "}
            The answers stay in this browser.
          </p>
        </div>
        <ErrorSummary
          ref={summaryRef}
          entries={orderedErrors({ ...serverErrors, ...clientErrors })}
        />
        <Presets
          onPick={(index) => {
            const preset = FORM_PRESETS[index];
            if (preset) setForm((previous) => applyPreset(preset, previous));
          }}
        />
        <WhoSection form={form} errors={errors} update={update} />
        <DaySection form={form} errors={errors} update={update} />
        <HomeSection form={form} errors={errors} update={update} />
        <SubmitBar busy={busy} />
      </div>
    </form>
  );
}

function SubmitBar({ busy }: { busy: boolean }): JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-4 border-t border-line pt-6">
      <button type="submit" className="btn btn-brand px-6 text-lg" disabled={busy}>
        {busy ? "Planning your day…" : "Plan my cleaner day"}
      </button>
      <p className="text-sm text-muted" aria-live="polite">
        {busy
          ? "Fetching the live forecast and planning your day."
          : "Takes a few seconds. Nothing is stored on our server."}
      </p>
    </div>
  );
}

/** One tap to start from a typical household. Fills the form; nothing is submitted. */
function Presets({ onPick }: { onPick: (index: number) => void }): JSX.Element {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div role="group" aria-labelledby="presets-label" className="rounded-xl bg-page p-4">
      <p id="presets-label" className="label">
        Quick start: pick the closest, then adjust
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {FORM_PRESETS.map((preset, index) => (
          <button
            key={preset.id}
            type="button"
            aria-pressed={picked === index}
            className={`min-h-11 rounded-full border px-4 py-2 text-sm font-semibold ${
              picked === index
                ? "border-brand bg-brand text-white"
                : "border-line bg-card hover:border-ink"
            }`}
            onClick={() => {
              setPicked(index);
              onPick(index);
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}

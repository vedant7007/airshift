"use client";

import { type JSX, type SubmitEvent, useEffect, useRef, useState } from "react";
import {
  DEFAULT_FORM,
  type FormState,
  fieldId,
  orderedErrors,
  toFormState,
  validateForm,
} from "@/lib/air/form";
import type { Household } from "@/lib/air/profile";
import { ErrorSummary } from "./error-summary";
import { DaySection, HomeSection } from "./home-section";
import { PlaceSearch } from "./place-search";
import { type SectionProps, type Update, WhoSection } from "./sections";

interface HouseholdFormProps {
  initial: Household | null;
  busy: boolean;
  serverErrors: Record<string, string>;
  onSubmit: (household: Household) => void;
}

/** The household, written as sentences with blanks. Validates with the server's schema. */
export function HouseholdForm({
  initial,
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
    const result = validateForm(form);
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
      className="mx-auto max-w-4xl space-y-12 px-5 pb-20"
    >
      <h2 id="form-title" className="sr-only">
        Your household
      </h2>
      <ErrorSummary
        ref={summaryRef}
        entries={orderedErrors({ ...serverErrors, ...clientErrors })}
      />
      <PlaceField form={form} errors={errors} update={update} />
      <WhoSection form={form} errors={errors} update={update} />
      <DaySection form={form} errors={errors} update={update} />
      <HomeSection form={form} errors={errors} update={update} />
      <SubmitBar busy={busy} />
    </form>
  );
}

function PlaceField({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <div>
      <label htmlFor={fieldId("place")} className="eyebrow mb-3 block">
        00 · Where are you breathing?
      </label>
      <PlaceSearch
        id={fieldId("place")}
        value={form.place}
        error={errors.place}
        onChange={(place) => update("place", place)}
      />
      {errors.place && (
        <p id={`${fieldId("place")}-error`} className="text-sm font-medium text-ember">
          {errors.place}
        </p>
      )}
    </div>
  );
}

function SubmitBar({ busy }: { busy: boolean }): JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-4 border-t border-line pt-6">
      <button type="submit" className="btn btn-ink text-lg" disabled={busy}>
        {busy ? "Reading the air…" : "Read my air →"}
      </button>
      <p className="text-sm text-muted" aria-live="polite">
        {busy
          ? "Fetching the live forecast and planning your day."
          : "Nothing is stored on our server."}
      </p>
    </div>
  );
}

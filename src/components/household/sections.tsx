import type { JSX, ReactNode } from "react";
import { type FormState, fieldId } from "@/lib/air/form";
import { CONDITIONS, type Condition } from "@/lib/air/profile";
import type { AgeGroup, CommuteMode } from "@/lib/air/science";
import { CheckOption, InputField, RadioOptions, SelectField } from "./blanks";

export type Update = <K extends keyof FormState>(key: K, value: FormState[K]) => void;

export interface SectionProps {
  form: FormState;
  errors: Partial<Record<string, string>>;
  update: Update;
}

/** A numbered block of the form with a heading and a short explanation. */
export function FormSection({
  step,
  title,
  intro,
  children,
}: {
  step: number;
  title: string;
  intro: string;
  children: ReactNode;
}): JSX.Element {
  const id = `section-${String(step)}`;
  return (
    <section
      aria-labelledby={id}
      className="grid gap-5 border-t border-line pt-8 md:grid-cols-[14rem_1fr]"
    >
      <div>
        <p className="hint font-semibold">Step {step} of 3</p>
        <h3 id={id} className="mt-1 text-xl">
          {title}
        </h3>
        <p className="hint mt-1">{intro}</p>
      </div>
      <div className="grid gap-5">{children}</div>
    </section>
  );
}

const AGES: readonly (readonly [AgeGroup, string])[] = [
  ["adult", "An adult"],
  ["child", "A child"],
  ["older", "An older adult (65+)"],
];

const CONDITION_LABELS: Record<Condition, string> = {
  asthma: "Asthma or COPD",
  heart: "Heart condition",
  pregnancy: "Pregnancy",
};

function OptionGroup({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <fieldset>
      <legend className="label mb-1.5">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/** Who the plan is for, and who else shares the home. */
export function WhoSection({ form, update }: SectionProps): JSX.Element {
  const toggleCondition = (condition: Condition, on: boolean): void =>
    update(
      "conditions",
      on ? [...form.conditions, condition] : form.conditions.filter((c) => c !== condition),
    );
  return (
    <FormSection
      step={1}
      title="Who is breathing"
      intro="Children, older adults and people with lung or heart conditions get stricter advice."
    >
      <RadioOptions
        name="field-age"
        legend="Who is this plan for?"
        value={form.age}
        options={AGES}
        onChange={(age) => update("age", age)}
      />
      <OptionGroup label="Also true for your home (tick any)">
        <CheckOption
          id="field-children"
          checked={form.children}
          onChange={(on) => update("children", on)}
        >
          Children live here
        </CheckOption>
        <CheckOption
          id="field-older"
          checked={form.olderAdults}
          onChange={(on) => update("olderAdults", on)}
        >
          Older adults live here
        </CheckOption>
        {CONDITIONS.map((condition) => (
          <CheckOption
            key={condition}
            id={`field-condition-${condition}`}
            checked={form.conditions.includes(condition)}
            onChange={(on) => toggleCondition(condition, on)}
          >
            {CONDITION_LABELS[condition]}
          </CheckOption>
        ))}
      </OptionGroup>
    </FormSection>
  );
}

/** The workout: on or off, then when and how long. */
export function ExerciseFields({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <div className="grid gap-3">
      <CheckOption
        id="field-exercises"
        checked={form.exercises}
        onChange={(on) => update("exercises", on)}
      >
        I work out outdoors (run, walk, yoga, sport)
      </CheckOption>
      {form.exercises && (
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            id={fieldId("exercise.at")}
            label="Usual start time"
            type="time"
            value={form.exerciseAt}
            error={errors["exercise.at"]}
            onChange={(value) => update("exerciseAt", value)}
          />
          <InputField
            id={fieldId("exercise.minutes")}
            label="How long (minutes)"
            type="number"
            min={10}
            max={120}
            step={5}
            value={form.exerciseMinutes}
            error={errors["exercise.minutes"]}
            onChange={(value) => update("exerciseMinutes", value)}
          />
        </div>
      )}
    </div>
  );
}

const MODES: readonly (readonly [CommuteMode, string])[] = [
  ["walk", "Walking"],
  ["cycle", "Bicycle"],
  ["metro", "Metro"],
  ["bus", "Bus"],
  ["two-wheeler", "Two-wheeler"],
  ["car", "Car"],
];

/** The commute: on or off, then mode, distance, times and days. */
export function CommuteFields(props: SectionProps): JSX.Element {
  const { form, update } = props;
  return (
    <div className="grid gap-3">
      <CheckOption
        id="field-commutes"
        checked={form.commutes}
        onChange={(on) => update("commutes", on)}
      >
        I commute to work or college
      </CheckOption>
      {form.commutes && <CommuteDetails {...props} />}
    </div>
  );
}

function CommuteDetails({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        id="field-mode"
        label="How you travel"
        value={form.commuteMode}
        options={MODES}
        onChange={(mode) => update("commuteMode", mode)}
      />
      <InputField
        id={fieldId("commute.km")}
        label="Distance one way (km)"
        type="number"
        min={0.5}
        max={100}
        step={0.5}
        value={form.commuteKm}
        error={errors["commute.km"]}
        onChange={(value) => update("commuteKm", value)}
      />
      <InputField
        id={fieldId("commute.leaveAt")}
        label="Leave home at"
        type="time"
        value={form.leaveAt}
        error={errors["commute.leaveAt"]}
        onChange={(value) => update("leaveAt", value)}
      />
      <InputField
        id={fieldId("commute.returnAt")}
        label="Head home at"
        type="time"
        value={form.returnAt}
        error={errors["commute.returnAt"]}
        onChange={(value) => update("returnAt", value)}
      />
      <InputField
        id={fieldId("commute.daysPerWeek")}
        label="Days a week"
        type="number"
        min={1}
        max={7}
        value={form.daysPerWeek}
        error={errors["commute.daysPerWeek"]}
        onChange={(value) => update("daysPerWeek", value)}
      />
      <CommuteExtras form={form} errors={errors} update={update} />
    </div>
  );
}

/** Car sharing (cars only) and whether the hours can move. */
function CommuteExtras({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <>
      {form.commuteMode === "car" && (
        <InputField
          id={fieldId("commute.carOccupants")}
          label="People in the car"
          type="number"
          min={1}
          max={7}
          value={form.carOccupants}
          error={errors["commute.carOccupants"]}
          onChange={(value) => update("carOccupants", value)}
        />
      )}
      <div className="sm:col-span-2">
        <CheckOption
          id="field-flexible"
          checked={form.flexible}
          onChange={(on) => update("flexible", on)}
        >
          My hours can shift by up to an hour
        </CheckOption>
      </div>
    </>
  );
}

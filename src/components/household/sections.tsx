import type { JSX } from "react";
import { type FormState, fieldId } from "@/lib/air/form";
import { CONDITIONS, type Condition } from "@/lib/air/profile";
import type { AgeGroup, CommuteMode } from "@/lib/air/science";
import { BlankError, Chip, InputBlank, SelectBlank } from "./blanks";

export type Update = <K extends keyof FormState>(key: K, value: FormState[K]) => void;

export interface SectionProps {
  form: FormState;
  errors: Partial<Record<string, string>>;
  update: Update;
}

const SENTENCE = "display text-2xl leading-[1.75] sm:text-[2rem]";

const AGES: readonly (readonly [AgeGroup, string])[] = [
  ["adult", "an adult"],
  ["child", "a child"],
  ["older", "an older adult"],
];

const CONDITION_LABELS: Record<Condition, string> = {
  asthma: "Asthma or COPD",
  heart: "Heart condition",
  pregnancy: "Pregnancy",
};

/** Who the plan is for, and who else shares the home. */
export function WhoSection({ form, update }: SectionProps): JSX.Element {
  const toggleCondition = (condition: Condition, on: boolean): void =>
    update(
      "conditions",
      on ? [...form.conditions, condition] : form.conditions.filter((c) => c !== condition),
    );
  return (
    <fieldset className="space-y-4">
      <legend className="eyebrow mb-3">01 · Who is breathing</legend>
      <p className={SENTENCE}>
        I&rsquo;m planning for{" "}
        <SelectBlank
          id="field-age"
          label="Who the plan is for"
          value={form.age}
          options={AGES}
          onChange={(age) => update("age", age)}
        />
        .
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Also at home">
        <Chip id="field-children" checked={form.children} onChange={(on) => update("children", on)}>
          Children at home
        </Chip>
        <Chip
          id="field-older"
          checked={form.olderAdults}
          onChange={(on) => update("olderAdults", on)}
        >
          Older adults at home
        </Chip>
        {CONDITIONS.map((condition) => (
          <Chip
            key={condition}
            id={`field-condition-${condition}`}
            checked={form.conditions.includes(condition)}
            onChange={(on) => toggleCondition(condition, on)}
          >
            {CONDITION_LABELS[condition]}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

const MODES: readonly (readonly [CommuteMode, string])[] = [
  ["walk", "walking"],
  ["cycle", "bicycle"],
  ["metro", "metro"],
  ["bus", "bus"],
  ["two-wheeler", "two-wheeler"],
  ["car", "car"],
];

const YES_NO_EXERCISE = [
  ["yes", "work out outdoors"],
  ["no", "don't work out outdoors"],
] as const;

/** The workout sentence. */
export function ExerciseSentence({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <div>
      <p className={SENTENCE}>
        I{" "}
        <SelectBlank
          id="field-exercises"
          label="Do you work out outdoors"
          value={form.exercises ? "yes" : "no"}
          options={YES_NO_EXERCISE}
          onChange={(value) => update("exercises", value === "yes")}
        />
        {form.exercises && (
          <>
            {" "}
            at{" "}
            <InputBlank
              id={fieldId("exercise.at")}
              label="Workout start time"
              type="time"
              width="w-44"
              value={form.exerciseAt}
              error={errors["exercise.at"]}
              onChange={(value) => update("exerciseAt", value)}
            />{" "}
            for{" "}
            <InputBlank
              id={fieldId("exercise.minutes")}
              label="Workout length in minutes"
              type="number"
              width="w-20"
              min={10}
              max={120}
              step={5}
              value={form.exerciseMinutes}
              error={errors["exercise.minutes"]}
              onChange={(value) => update("exerciseMinutes", value)}
            />{" "}
            minutes
          </>
        )}
        .
      </p>
      <BlankError id={fieldId("exercise.at")} error={errors["exercise.at"]} />
      <BlankError id={fieldId("exercise.minutes")} error={errors["exercise.minutes"]} />
    </div>
  );
}

/** The commute sentence, including car sharing. */
export function CommuteSentence(props: SectionProps): JSX.Element {
  const { form, errors, update } = props;
  const keys = [
    "commute.km",
    "commute.leaveAt",
    "commute.returnAt",
    "commute.daysPerWeek",
    "commute.carOccupants",
  ] as const;
  return (
    <div>
      <p className={SENTENCE}>
        I{" "}
        <SelectBlank
          id="field-commutes"
          label="Do you commute"
          value={form.commutes ? "yes" : "no"}
          options={
            [
              ["yes", "commute"],
              ["no", "don't commute"],
            ] as const
          }
          onChange={(value) => update("commutes", value === "yes")}
        />
        {form.commutes && <CommuteDetails {...props} />}.
      </p>
      {keys.map((key) => (
        <BlankError key={key} id={fieldId(key)} error={errors[key]} />
      ))}
    </div>
  );
}

const FLEXIBILITY = [
  ["no", "fixed"],
  ["yes", "flexible by an hour"],
] as const;

function CommuteDetails(props: SectionProps): JSX.Element {
  const { form, errors, update } = props;
  return (
    <>
      {" "}
      <InputBlank
        id={fieldId("commute.km")}
        label="One-way distance in kilometres"
        type="number"
        width="w-20"
        min={0.5}
        max={100}
        step={0.5}
        value={form.commuteKm}
        error={errors["commute.km"]}
        onChange={(value) => update("commuteKm", value)}
      />{" "}
      km by{" "}
      <SelectBlank
        id="field-mode"
        label="How you commute"
        value={form.commuteMode}
        options={MODES}
        onChange={(mode) => update("commuteMode", mode)}
      />
      <CommuteTimes {...props} />
      days a week. My hours are{" "}
      <SelectBlank
        id="field-flexible"
        label="Are your commute times flexible"
        value={form.flexible ? "yes" : "no"}
        options={FLEXIBILITY}
        onChange={(value) => update("flexible", value === "yes")}
      />
      {form.commuteMode === "car" && <CarShare {...props} />}
    </>
  );
}

function CommuteTimes({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <>
      , leaving at{" "}
      <InputBlank
        id={fieldId("commute.leaveAt")}
        label="Time you leave"
        type="time"
        width="w-44"
        value={form.leaveAt}
        error={errors["commute.leaveAt"]}
        onChange={(value) => update("leaveAt", value)}
      />{" "}
      and heading home at{" "}
      <InputBlank
        id={fieldId("commute.returnAt")}
        label="Time you head home"
        type="time"
        width="w-44"
        value={form.returnAt}
        error={errors["commute.returnAt"]}
        onChange={(value) => update("returnAt", value)}
      />
      ,{" "}
      <InputBlank
        id={fieldId("commute.daysPerWeek")}
        label="Commuting days per week"
        type="number"
        width="w-14"
        min={1}
        max={7}
        value={form.daysPerWeek}
        error={errors["commute.daysPerWeek"]}
        onChange={(value) => update("daysPerWeek", value)}
      />{" "}
    </>
  );
}

function CarShare({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <>
      , and we are{" "}
      <InputBlank
        id={fieldId("commute.carOccupants")}
        label="People in the car"
        type="number"
        width="w-14"
        min={1}
        max={7}
        value={form.carOccupants}
        error={errors["commute.carOccupants"]}
        onChange={(value) => update("carOccupants", value)}
      />{" "}
      in the car
    </>
  );
}

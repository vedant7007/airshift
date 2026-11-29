import type { JSX } from "react";
import { LIMITS } from "@/lib/air/profile";
import { CheckOption, FieldError, SelectField } from "./blanks";
import { CommuteFields, ExerciseFields, FormSection, type SectionProps } from "./sections";

/** Daily movement: workout, commute and other outdoor time. */
export function DaySection(props: SectionProps): JSX.Element {
  const { form, update } = props;
  return (
    <FormSection
      step={2}
      title="A usual day"
      intro="Only the things that take you outside. AirShift moves what can move to cleaner hours."
    >
      <ExerciseFields {...props} />
      <CommuteFields {...props} />
      <fieldset>
        <legend className="label mb-1.5">Other time outside (tick any)</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          <CheckOption
            id="field-walk"
            checked={form.eveningWalk}
            onChange={(on) => update("eveningWalk", on)}
          >
            Evening walk
          </CheckOption>
          <CheckOption
            id="field-school"
            checked={form.schoolRun}
            onChange={(on) => update("schoolRun", on)}
          >
            School run on weekdays
          </CheckOption>
          <CheckOption
            id="field-outdoors"
            checked={form.worksOutdoors}
            onChange={(on) => update("worksOutdoors", on)}
          >
            I work outdoors
          </CheckOption>
        </div>
      </fieldset>
    </FormSection>
  );
}

/** The home: windows, purifier, cooking fuel and indoor smoke. */
export function HomeSection({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <FormSection
      step={3}
      title="Your home"
      intro="Most of the day is spent indoors, so this is often where the biggest savings are."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="field-windows"
          label="Windows are usually"
          value={form.windowsOpen ? "open" : "closed"}
          options={
            [
              ["open", "Open"],
              ["closed", "Closed"],
            ] as const
          }
          onChange={(value) => update("windowsOpen", value === "open")}
        />
        <SelectField
          id="field-fuel"
          label="We cook on"
          value={form.cookingFuel}
          options={
            [
              ["lpg", "Gas (LPG or PNG)"],
              ["electric", "Electric or induction"],
              ["biomass", "Wood, coal or other solid fuel"],
            ] as const
          }
          onChange={(fuel) => update("cookingFuel", fuel)}
        />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <CheckOption
          id="field-purifier"
          checked={form.purifier}
          onChange={(on) => update("purifier", on)}
        >
          We have an air purifier
        </CheckOption>
        <CheckOption
          id="field-incense"
          checked={form.incense}
          onChange={(on) => update("incense", on)}
        >
          We burn incense, candles or mosquito coils
        </CheckOption>
      </div>
      <NotesField form={form} errors={errors} update={update} />
    </FormSection>
  );
}

/** Free-text notes for the AI coach, with a live character count. */
function NotesField({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <div>
      <label htmlFor="field-notes" className="label mb-1.5">
        Anything else? (optional)
      </label>
      <textarea
        id="field-notes"
        className="field min-h-24"
        maxLength={LIMITS.notesMax}
        value={form.notes}
        placeholder="My father is 70 and walks every evening. We live next to a construction site."
        aria-describedby="field-notes-count"
        onChange={(event) => update("notes", event.target.value)}
      />
      <p id="field-notes-count" className="hint mt-1">
        {form.notes.length}/{LIMITS.notesMax} characters. The AI reads this to personalise its
        advice.
      </p>
      <FieldError id="field-notes" error={errors.notes} />
    </div>
  );
}

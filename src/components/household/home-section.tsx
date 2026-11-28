import type { JSX } from "react";
import { LIMITS } from "@/lib/air/profile";
import { BlankError, Chip, SelectBlank } from "./blanks";
import type { SectionProps } from "./sections";
import { CommuteSentence, ExerciseSentence } from "./sections";

const SENTENCE = "display text-2xl leading-[1.75] sm:text-[2rem]";

/** Daily movement: workout, commute and other outdoor time. */
export function DaySection(props: SectionProps): JSX.Element {
  const { form, update } = props;
  return (
    <fieldset className="space-y-4">
      <legend className="eyebrow mb-3">02 · A usual day</legend>
      <ExerciseSentence {...props} />
      <CommuteSentence {...props} />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Other time outdoors">
        <Chip
          id="field-walk"
          checked={form.eveningWalk}
          onChange={(on) => update("eveningWalk", on)}
        >
          Evening walk
        </Chip>
        <Chip id="field-school" checked={form.schoolRun} onChange={(on) => update("schoolRun", on)}>
          School run on weekdays
        </Chip>
        <Chip
          id="field-outdoors"
          checked={form.worksOutdoors}
          onChange={(on) => update("worksOutdoors", on)}
        >
          I work outdoors
        </Chip>
      </div>
    </fieldset>
  );
}

/** The home: windows, purifier, cooking fuel and indoor smoke. */
export function HomeSection({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <fieldset className="space-y-4">
      <legend className="eyebrow mb-3">03 · Home</legend>
      <p className={SENTENCE}>
        At home the windows are usually{" "}
        <SelectBlank
          id="field-windows"
          label="Windows at home"
          value={form.windowsOpen ? "open" : "closed"}
          options={
            [
              ["open", "open"],
              ["closed", "closed"],
            ] as const
          }
          onChange={(value) => update("windowsOpen", value === "open")}
        />
        , we{" "}
        <SelectBlank
          id="field-purifier"
          label="Air purifier at home"
          value={form.purifier ? "yes" : "no"}
          options={
            [
              ["no", "don't have"],
              ["yes", "have"],
            ] as const
          }
          onChange={(value) => update("purifier", value === "yes")}
        />{" "}
        an air purifier, and we cook on{" "}
        <SelectBlank
          id="field-fuel"
          label="Cooking fuel"
          value={form.cookingFuel}
          options={
            [
              ["lpg", "gas (LPG/PNG)"],
              ["electric", "electric"],
              ["biomass", "wood or other solid fuel"],
            ] as const
          }
          onChange={(fuel) => update("cookingFuel", fuel)}
        />
        .
      </p>
      <Chip id="field-incense" checked={form.incense} onChange={(on) => update("incense", on)}>
        We burn incense, candles or mosquito coils
      </Chip>
      <NotesField form={form} errors={errors} update={update} />
    </fieldset>
  );
}

/** Free-text notes for the AI coach, with a live character count. */
function NotesField({ form, errors, update }: SectionProps): JSX.Element {
  return (
    <div>
      <label htmlFor="field-notes" className="eyebrow block">
        Anything else AirShift should know? (optional)
      </label>
      <textarea
        id="field-notes"
        className="slip mt-2 min-h-24 w-full p-3"
        maxLength={LIMITS.notesMax}
        value={form.notes}
        placeholder="My father is 70 and walks every evening. Our building is next to a construction site."
        aria-describedby="field-notes-count"
        onChange={(event) => update("notes", event.target.value)}
      />
      <p id="field-notes-count" className="text-sm text-muted">
        {form.notes.length}/{LIMITS.notesMax} characters. The AI coach reads this to personalise the
        coaching.
      </p>
      <BlankError id="field-notes" error={errors.notes} />
    </div>
  );
}

import { describeSaving, type AirPlan } from "@/lib/air/plan";
import type { Household } from "@/lib/air/profile";
import { friendlyTime, MINUTES_PER_HOUR, weekdayName } from "@/lib/air/time";

/** Reference figures the model may mention, each with the source it comes from. */
export const REFERENCE_FACTS: readonly string[] = [
  "WHO 2021 guideline: 24-hour mean PM2.5 of 15 µg/m³.",
  "Berkeley Earth: 22 µg/m³ of PM2.5 for a day is about one cigarette.",
  "N95 respirators filter at least 95% of particles; FFP2 at least 94%.",
  "Closed homes let in about 55% of outdoor PM2.5; HEPA purifiers cut indoor PM2.5 by 48% to 78%.",
];

const round = (value: number): string => String(Math.round(value));

const AGE_WORDS: Record<Household["age"], string> = {
  child: "a child",
  adult: "an adult",
  older: "an older adult",
};

function householdFacts(household: Household): string[] {
  const who = [`Planning for: ${AGE_WORDS[household.age]}.`];
  if (household.conditions.length > 0) {
    who.push(`Health notes: ${household.conditions.join(", ")}.`);
  }
  if (household.children) who.push("Children live in the home.");
  if (household.olderAdults) who.push("Older adults live in the home.");
  who.push(
    household.commute
      ? `Commutes ${String(household.commute.km)} km each way by ${household.commute.mode}, ${String(household.commute.daysPerWeek)} days a week.`
      : "Does not commute.",
  );
  who.push(
    `Home: windows usually ${household.home.windowsOpen ? "open" : "closed"}, ${household.home.purifier ? "has" : "no"} air purifier, cooks with ${household.home.cookingFuel}.`,
  );
  return who;
}

/**
 * Turns a computed plan into short, numbered facts for the prompt. The same lines are used by
 * the number guard, so the model can only repeat numbers that the engine produced.
 * @param plan - the computed plan.
 * @param household - the household it was computed for.
 */
export function planFacts(plan: AirPlan, household: Household): string[] {
  const { day, baseline, improved, saved } = plan;
  return [
    `Place: ${plan.place.name}. Planned day: ${weekdayName(plan.date)} (${plan.date}).`,
    `Average PM2.5 on ${weekdayName(plan.date)}: ${round(day.mean)} µg/m³, ${day.whoMultiple.toFixed(1)} times the WHO daily guideline. Worst band: ${day.worst.label}.`,
    `Peak: ${round(day.facts.peakPm25)} µg/m³ at ${friendlyTime(day.facts.peakAt)}. Cleanest daytime hour: ${round(day.facts.ventilatePm25)} µg/m³ at ${friendlyTime(day.facts.ventilateAt)}.`,
    `Hourly PM2.5 forecast on ${weekdayName(plan.date)}: ${plan.hourly
      .map((pm25, hour) => `${friendlyTime(hour * MINUTES_PER_HOUR)} ${round(pm25)}`)
      .join(", ")}.`,
    `Usual day: ${round(baseline.total.doseUg)} µg of PM2.5 inhaled, about ${baseline.total.cigarettes.toFixed(1)} cigarettes.`,
    `Shifted day: ${round(improved.total.doseUg)} µg inhaled, about ${improved.total.cigarettes.toFixed(1)} cigarettes. Saved ${round(saved.doseUg)} µg (${round(saved.share * 100)}%).`,
    ...plan.changes.map(
      (change) =>
        `Change ${change.id} (${change.applied ? "in the plan" : "optional, needs a purchase or new habit"}): ${change.title}. ${change.reason} Effect: ${describeSaving(change)}.`,
    ),
    ...householdFacts(household),
    ...REFERENCE_FACTS,
  ];
}

/**
 * Hallucination guard for numbers. AirShift lets the AI write the words but never the figures:
 * every number in generated text must already appear in the facts the engine computed. Text
 * that introduces a new number is rejected and the deterministic wording is used instead.
 */

/** Small counts ("2 changes", "10 minutes") are wording, not data claims. */
const SMALL_NUMBER_MAX = 10;

const NUMBER_PATTERN = /\d[\d,]*(?:\.\d+)?/g;

/**
 * Extracts the numbers written in a text, ignoring thousands separators.
 * @param text - any text.
 * @returns numbers in order of appearance.
 */
export function numbersIn(text: string): number[] {
  return (text.match(NUMBER_PATTERN) ?? [])
    .map((token) => Number(token.replace(/,/g, "")))
    .filter((value) => Number.isFinite(value));
}

/**
 * Builds the set of numbers a model may use from the facts given to it, so a fact like 172.6
 * also permits its rounded form 173.
 * @param facts - the text of every fact shown to the model.
 */
export function allowedNumbers(facts: readonly string[]): Set<number> {
  const allowed = new Set<number>();
  for (const value of facts.flatMap(numbersIn)) {
    allowed.add(value);
    allowed.add(Math.round(value));
    allowed.add(Math.round(value * 10) / 10);
  }
  return allowed;
}

/**
 * Whether every number in a generated text is grounded in the facts.
 * @param text - model output.
 * @param allowed - from {@link allowedNumbers}.
 */
export function isGrounded(text: string, allowed: ReadonlySet<number>): boolean {
  return numbersIn(text).every((value) => value <= SMALL_NUMBER_MAX || allowed.has(value));
}

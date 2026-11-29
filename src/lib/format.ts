/**
 * Number formatting shared by the engine's text, the AI facts and the interface, so the
 * same quantity always reads the same way everywhere.
 */

/** Whole number as a string, e.g. 153.4 → "153". */
export const whole = (value: number): string => String(Math.round(value));

/** Whole number with Indian digit grouping, e.g. 1372.4 → "1,372". */
export const grouped = (value: number): string => Math.round(value).toLocaleString("en-IN");

/** A share from 0 to 1 as a whole percentage number, e.g. 0.466 → 47. */
export const percentOf = (share: number): number => Math.round(share * 100);

/**
 * Share of a dose removed by a change, from 0 to 1; 0 when there was nothing to remove.
 * @param before - dose before the change.
 * @param after - dose after the change.
 */
export function shareSaved(before: number, after: number): number {
  return before > 0 ? (before - after) / before : 0;
}

/**
 * Arithmetic mean; 0 for an empty list.
 * @param values - the numbers to average.
 */
export function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

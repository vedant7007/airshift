import { MINUTES_PER_DAY } from "./time";

/** Size of the clock's square viewBox; everything is drawn around its centre. */
export const CLOCK_SIZE = 440;
export const CLOCK_CENTRE = CLOCK_SIZE / 2;

const FULL_TURN = Math.PI * 2;
/** Midnight at the top, time running clockwise. */
const START_ANGLE = -Math.PI / 2;
/** Arcs that span a whole day are drawn a hair short so the path still has two ends. */
const EPSILON = 1e-4;

/**
 * Angle of a time of day on the clock face.
 * @param minutes - minutes after midnight.
 * @returns radians, midnight at the top and clockwise.
 */
export function angleAt(minutes: number): number {
  return START_ANGLE + (minutes / MINUTES_PER_DAY) * FULL_TURN;
}

/**
 * Cartesian point on the clock face.
 * @param radius - distance from the centre.
 * @param angle - radians from {@link angleAt}.
 */
export function pointAt(radius: number, angle: number): [number, number] {
  return [
    Math.round((CLOCK_CENTRE + radius * Math.cos(angle)) * 100) / 100,
    Math.round((CLOCK_CENTRE + radius * Math.sin(angle)) * 100) / 100,
  ];
}

/**
 * SVG path for a ring segment between two times.
 * @param inner - inner radius.
 * @param outer - outer radius.
 * @param from - start, minutes after midnight.
 * @param to - end, minutes after midnight (greater than `from`).
 */
export function ringSegment(inner: number, outer: number, from: number, to: number): string {
  const span = Math.min(to - from, MINUTES_PER_DAY * (1 - EPSILON));
  const a0 = angleAt(from);
  const a1 = angleAt(from + span);
  const large = span > MINUTES_PER_DAY / 2 ? 1 : 0;
  const [x0, y0] = pointAt(outer, a0);
  const [x1, y1] = pointAt(outer, a1);
  const [x2, y2] = pointAt(inner, a1);
  const [x3, y3] = pointAt(inner, a0);
  return [
    `M ${String(x0)} ${String(y0)}`,
    `A ${String(outer)} ${String(outer)} 0 ${String(large)} 1 ${String(x1)} ${String(y1)}`,
    `L ${String(x2)} ${String(y2)}`,
    `A ${String(inner)} ${String(inner)} 0 ${String(large)} 0 ${String(x3)} ${String(y3)}`,
    "Z",
  ].join(" ");
}

/** Short hour label for the clock face, for example "6a" or "3p". */
export function hourLabel(hour: number): string {
  const suffix = hour < 12 ? "a" : "p";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(twelve)}${suffix}`;
}

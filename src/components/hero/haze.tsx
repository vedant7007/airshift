import type { JSX } from "react";

/**
 * Drifting smog layers whose density follows the air (see hazeOpacity). Purely decorative and
 * hidden from assistive technology; motion stops under prefers-reduced-motion.
 */
export function Haze({ opacity }: { opacity: number }): JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="haze-layer pointer-events-none absolute inset-0 overflow-hidden"
      style={{ opacity }}
    >
      <div className="haze" />
      <div className="haze haze-slow" />
    </div>
  );
}

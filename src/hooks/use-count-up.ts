"use client";

import { useEffect, useRef, useState } from "react";

const DURATION_MS = 800;

/** Skip motion on the server, for reduced-motion users, and where animation is unavailable. */
function skipMotion(): boolean {
  if (typeof window === "undefined") return true;
  if (typeof window.requestAnimationFrame !== "function") return true;
  if (typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Counts from a starting value to a target with an ease-out curve, and from each target to
 * the next, so a new reading feels live. Lands exactly on the target; reduced-motion users
 * see the target at once.
 * @param target - the number to show.
 * @param from - where the first count starts; defaults to the target (no first animation).
 */
export function useCountUp(target: number, from: number = target): number {
  const [shown, setShown] = useState(from);
  const latest = useRef(from);

  useEffect(() => {
    if (skipMotion()) return;
    const start = performance.now();
    const origin = latest.current;
    let frame = 0;
    const step = (time: number): void => {
      const progress = Math.min((time - start) / DURATION_MS, 1);
      const value = origin + (target - origin) * (1 - (1 - progress) ** 3);
      latest.current = value;
      setShown(value);
      if (progress < 1) frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [target]);

  return skipMotion() ? target : shown;
}

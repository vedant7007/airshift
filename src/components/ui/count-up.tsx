"use client";

import type { JSX } from "react";
import { useCountUp } from "@/hooks/use-count-up";

interface CountUpProps {
  value: number;
  /** Where the first count starts; defaults to the value itself. */
  from?: number;
  /** Formats the rounded number; defaults to Indian digit grouping. */
  format?: (value: number) => string;
  className?: string;
}

const grouped = (value: number): string => Math.round(value).toLocaleString("en-IN");

/**
 * A number that animates to its value. Screen readers get only the final value, once, so the
 * animation never floods them with intermediate numbers.
 */
export function CountUp({ value, from, format = grouped, className }: CountUpProps): JSX.Element {
  const shown = useCountUp(value, from);
  if (format(shown) === format(value)) return <span className={className}>{format(value)}</span>;
  return (
    <span className={className}>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

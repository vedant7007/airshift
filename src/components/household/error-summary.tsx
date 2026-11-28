import type { JSX, Ref } from "react";
import { fieldId } from "@/lib/air/form";

interface ErrorSummaryProps {
  entries: [string, string][];
  ref?: Ref<HTMLDivElement>;
}

/** Lists every validation error with a link to its field. Receives focus after a failed submit. */
export function ErrorSummary({ entries, ref }: ErrorSummaryProps): JSX.Element | null {
  if (entries.length === 0) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-title"
      className="rounded-xl border-2 border-ember bg-ember-soft p-4"
    >
      <h2 id="error-summary-title" className="font-semibold text-ember">
        {entries.length === 1
          ? "One detail needs fixing"
          : `${String(entries.length)} details need fixing`}
      </h2>
      <ul className="mt-2 list-disc pl-5">
        {entries.map(([key, message]) => (
          <li key={key}>
            <a className="font-medium text-ember underline" href={`#${fieldId(key)}`}>
              {message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

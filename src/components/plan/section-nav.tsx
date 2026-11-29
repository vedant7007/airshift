import type { JSX } from "react";

/** Jump links to each part of the plan, kept under the site header as you scroll. */
export const PLAN_SECTIONS: readonly (readonly [string, string])[] = [
  ["coach-title", "Briefing"],
  ["timeline-title", "Timeline"],
  ["changes-title", "Changes"],
  ["assistant-heading", "Ask AI"],
  ["tips-title", "Home"],
  ["community-title", "Community"],
  ["ledger-title", "Numbers"],
];

/** A sticky row of links to the plan's sections; scrolls sideways on small screens. */
export function SectionNav(): JSX.Element {
  return (
    <nav
      aria-label="Plan sections"
      className="no-print sticky top-[57px] z-30 border-b border-line bg-page/95 backdrop-blur"
    >
      <ul className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-5 py-2 text-sm font-semibold">
        {PLAN_SECTIONS.map(([id, label]) => (
          <li key={id} className="shrink-0">
            <a
              href={`#${id}`}
              className="inline-flex min-h-9 items-center rounded-lg px-3 hover:bg-card"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

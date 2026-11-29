import type { JSX } from "react";
import type { Tip } from "@/lib/air/hacks";

interface TipsListProps {
  id: string;
  title: string;
  intro: string;
  tips: Tip[];
}

/** Tips with what to do, what it changes, and the evidence behind it. */
export function TipsList({ id, title, intro, tips }: TipsListProps): JSX.Element {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-3xl">
        {title}
      </h2>
      <p className="mt-1 text-muted">{intro}</p>
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {tips.map((tip) => (
          <li key={tip.id} className="card p-5">
            <h3 className="text-lg font-semibold">{tip.title}</h3>
            <p className="mt-2">{tip.how}</p>
            <p className="mt-2 text-muted">
              <span className="font-medium text-ink">Impact: </span>
              {tip.impact}
            </p>
            <p className="hint font-semibold mt-3">
              {tip.evidence === "measured" ? "Measured" : "Expert guidance"} · {tip.source}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

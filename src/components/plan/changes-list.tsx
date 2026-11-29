import type { JSX } from "react";
import type { Change } from "@/lib/air/optimize";
import { grouped, percentOf, shareSaved } from "@/lib/format";

function Meter({ change }: { change: Change }): JSX.Element {
  const after = 100 - percentOf(shareSaved(change.doseBeforeUg, change.doseAfterUg));
  return (
    <div
      aria-hidden="true"
      className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-alert-soft"
    >
      <div
        className="h-full rounded-full bg-brand"
        style={{ width: `${String(Math.max(after, 2))}%` }}
      />
    </div>
  );
}

/** Every recommended change, why it helps, and its measured effect. */
export function ChangesList({
  changes,
  whys,
}: {
  changes: Change[];
  whys: Record<string, string>;
}): JSX.Element {
  if (changes.length === 0) {
    return (
      <section aria-labelledby="changes-title" className="card p-6">
        <h2 id="changes-title" className="text-2xl">
          Changes
        </h2>
        <p className="mt-2">
          Your routine already sits in the cleanest hours available. The home tips below are where
          the gains are.
        </p>
      </section>
    );
  }
  return (
    <section aria-labelledby="changes-title">
      <h2 id="changes-title" className="text-3xl">
        What to change, and why
      </h2>
      <ol className="mt-4 grid gap-4 md:grid-cols-2">
        {changes.map((change) => {
          const share = percentOf(shareSaved(change.doseBeforeUg, change.doseAfterUg));
          return (
            <li key={change.id} className="card p-5">
              <p className="hint font-semibold">
                {change.applied ? "In your shifted day" : "Optional upgrade"}
              </p>
              <h3 className="mt-2 text-lg font-semibold">{change.title}</h3>
              <p className="mt-2">{whys[change.id] ?? change.reason}</p>
              <Meter change={change} />
              <p className="num mt-2 text-sm">
                {grouped(change.doseBeforeUg)} → {grouped(change.doseAfterUg)} µg ·{" "}
                <strong>−{share}%</strong>
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

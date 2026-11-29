import type { JSX } from "react";

const STEPS = [
  {
    title: "Pick your city",
    body: "AirShift pulls the live PM2.5 forecast for the next few days, hour by hour, from the Copernicus CAMS model via Open-Meteo.",
  },
  {
    title: "Describe a usual day",
    body: "Who is at home, when you work out and commute, and how your home is set up. It takes under a minute.",
  },
  {
    title: "Get a cleaner day",
    body: "New times for each activity, indoor air fixes and greener ways to travel, each with the pollution it saves. Then ask the AI anything about your plan.",
  },
] as const;

/** Three steps, plus the one rule that keeps the numbers honest. */
export function HowItWorks(): JSX.Element {
  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="mx-auto max-w-6xl scroll-mt-20 px-5 py-14"
    >
      <h2 id="how-title" className="text-3xl">
        How it works
      </h2>
      <ol className="mt-6 grid gap-4 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.title} className="card p-5">
            <span
              aria-hidden="true"
              className="num grid h-9 w-9 place-items-center rounded-full bg-ink font-bold text-white"
            >
              {index + 1}
            </span>
            <h3 className="mt-4 text-xl">{step.title}</h3>
            <p className="mt-2 text-muted">{step.body}</p>
          </li>
        ))}
      </ol>
      <p className="mt-6 max-w-3xl rounded-xl border border-line bg-card p-4">
        <strong>Why you can trust the numbers:</strong> every figure comes from a tested calculation
        using published breathing rates and pollution studies. The AI (Claude) only explains them in
        plain words, and any AI answer that invents a number is thrown away.
      </p>
    </section>
  );
}

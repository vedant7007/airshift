import type { JSX } from "react";
import { Haze } from "./haze";
import { HeroClock } from "./hero-clock";

const FACTS = [
  ["24", "hours of PM2.5 forecast, per place"],
  ["6", "India NAQI bands, never colour alone"],
  ["0", "numbers written by the AI"],
] as const;

/** Opening statement over a slow haze. */
export function Hero(): JSX.Element {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <Haze opacity={0.42} />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pt-14 pb-10 sm:pt-20 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <p className="eyebrow">Winter smog · urban air · families</p>
          <h1 id="hero-title" className="display mt-4 text-[clamp(3.4rem,8.6vw,7.6rem)]">
            Breathe less
            <br />
            <em className="text-sky">of it.</em>
          </h1>
          <p className="mt-6 max-w-2xl text-lg sm:text-xl">
            AirShift reads the air over your city hour by hour, then re-times your day around it:
            the workout, the commute, when the windows open. It shows exactly how much smoke each
            choice keeps out of your lungs.
          </p>
          <dl className="mt-10 grid max-w-3xl grid-cols-3 gap-4 border-t border-line pt-5">
            {FACTS.map(([value, label]) => (
              <div key={label}>
                <dt className="sr-only">{label}</dt>
                <dd className="data text-3xl sm:text-4xl">{value}</dd>
                <dd className="text-sm text-muted">{label}</dd>
              </div>
            ))}
          </dl>
        </div>
        <HeroClock />
      </div>
    </section>
  );
}

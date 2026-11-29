import type { JSX } from "react";
import { AirNowCard } from "@/components/air/air-now-card";
import { LocationPicker } from "@/components/location/location-picker";
import type { LiveAir } from "@/hooks/use-live-air";
import type { Place } from "@/lib/air/profile";

interface HeroProps {
  place: Place | null;
  approximate: boolean;
  live: LiveAir;
  placeError?: string;
  onChoose: (place: Place) => void;
}

/** What AirShift does, where you are, and the air there right now. */
export function Hero({ place, approximate, live, placeError, onChoose }: HeroProps): JSX.Element {
  return (
    <section aria-labelledby="hero-title" className="border-b border-line">
      <div className="mx-auto grid max-w-6xl items-start gap-10 px-5 pt-10 pb-12 sm:pt-16 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">
            Smog season planner for families
          </p>
          <h1 id="hero-title" className="mt-4 text-[clamp(2.4rem,5.4vw,4rem)]">
            Know when the air is safe to step out.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            AirShift reads the hour-by-hour smog forecast for your city and plans your
            family&rsquo;s day around it: when to work out, travel, open the windows and run the
            purifier. Every change shows how much pollution it keeps out of your lungs.
          </p>
          <div className="mt-8 max-w-xl">
            <LocationPicker
              place={place}
              approximate={approximate}
              error={placeError}
              onChoose={onChoose}
            />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <a href="#household" className="btn btn-primary">
              Plan my day
            </a>
            <a href="#how" className="font-semibold underline underline-offset-4">
              How it works
            </a>
          </div>
          <p className="hint mt-4">Free. No sign-up. Your answers stay in this browser.</p>
        </div>
        <AirNowCard place={place} live={live} />
      </div>
    </section>
  );
}

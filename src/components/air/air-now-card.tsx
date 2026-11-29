import type { JSX } from "react";
import { bandFor } from "@/lib/air/categories";
import { BAND_SOFT } from "@/lib/air/palette";
import type { Place } from "@/lib/air/profile";
import { WHO_PM25_24H } from "@/lib/air/science";
import { cleanestWindow, type HourWindow, windowLabel, worstWindow } from "@/lib/air/windows";
import type { LiveAir } from "@/hooks/use-live-air";
import type { AirResponse } from "@/lib/client/api";
import { CountUp } from "@/components/ui/count-up";
import { BAND_ADVICE } from "./advice";
import { HourStrip } from "./hour-strip";

interface AirNowCardProps {
  place: Place | null;
  live: LiveAir;
}

const round = (value: number): string => String(Math.round(value));

/** The air right now where the visitor is, with today's hour-by-hour forecast. */
export function AirNowCard({ place, live }: AirNowCardProps): JSX.Element {
  return (
    <section
      aria-labelledby="air-now-title"
      className="card overflow-hidden"
      aria-busy={live.loading}
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 id="air-now-title" className="text-base font-semibold tracking-normal">
          Air right now
        </h2>
        <span className="flex items-center gap-1.5 text-sm text-muted">
          <span aria-hidden="true" className="live-dot h-2 w-2 rounded-full bg-band-good" />
          Live forecast
        </span>
      </div>
      <AirNowBody place={place} live={live} />
    </section>
  );
}

function AirNowBody({ place, live }: AirNowCardProps): JSX.Element {
  if (!place) {
    return (
      <p className="p-5 text-muted">
        Choose your city to see the air there right now and when it will be cleanest today.
      </p>
    );
  }
  if (live.loading) return <AirNowSkeleton name={place.name} />;
  if (!live.air) {
    return (
      <p role="alert" className="p-5 text-alert">
        {live.error || "Live air is unavailable right now."} You can still plan your day below.
      </p>
    );
  }
  return <AirNowReading place={place} air={live.air} />;
}

function AirNowReading({ place, air }: { place: Place; air: AirResponse }): JSX.Element {
  const reading = air.current?.pm25 ?? air.hourly[air.hour ?? 0] ?? 0;
  const band = bandFor(reading);
  const best = cleanestWindow(air.hourly);
  const worst = worstWindow(air.hourly);
  const mean = air.hourly.reduce((sum, value) => sum + value, 0) / air.hourly.length;
  const aqi = air.current?.usAqi ?? null;
  return (
    <div className="fade-up">
      <div className="px-5 pt-5 pb-4" style={{ background: BAND_SOFT[band.band] }}>
        <p className="text-sm font-medium text-muted">{place.name}</p>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <CountUp value={reading} from={0} className="num text-6xl font-bold" />
          <span className="text-base font-medium">µg/m³ PM2.5</span>
          <span className="rounded-full bg-ink px-3 py-1 text-sm font-semibold text-white">
            {band.label}
          </span>
        </p>
        <p className="mt-2 font-medium">{BAND_ADVICE[band.band]}</p>
        <p className="hint mt-1">
          Today averages {round(mean)} µg/m³, {(mean / WHO_PM25_24H).toFixed(1)}× the WHO daily
          limit of {String(WHO_PM25_24H)}.{aqi !== null && ` US AQI now: ${String(aqi)}.`}
        </p>
      </div>
      <div className="px-5 pt-4 pb-5">
        <HourStrip
          hourly={air.hourly}
          nowHour={air.hour}
          label={stripLabel(best, worst)}
          explorable
        />
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          {best && <WindowFact title="Best time to be outside" window={best} />}
          {worst && <WindowFact title="Worst air today" window={worst} />}
        </dl>
      </div>
    </div>
  );
}

function stripLabel(best: HourWindow | null, worst: HourWindow | null): string {
  const parts = ["PM2.5 for each hour of today"];
  if (best) parts.push(`cleanest from ${windowLabel(best)}`);
  if (worst) parts.push(`worst from ${windowLabel(worst)}`);
  return parts.join(", ");
}

function WindowFact({ title, window }: { title: string; window: HourWindow }): JSX.Element {
  const band = bandFor(window.mean);
  return (
    <div className="rounded-xl border border-line p-3">
      <dt className="hint">{title}</dt>
      <dd className="mt-0.5 text-lg font-semibold">{windowLabel(window)}</dd>
      <dd className="hint">
        about {round(window.mean)} µg/m³, {band.label}
      </dd>
    </div>
  );
}

function AirNowSkeleton({ name }: { name: string }): JSX.Element {
  return (
    <div className="space-y-4 p-5">
      <p className="text-sm font-medium text-muted">Reading the air over {name}…</p>
      <div className="skeleton h-14 w-48" />
      <div className="skeleton h-4 w-3/4" />
      <div className="skeleton h-20 w-full" />
    </div>
  );
}

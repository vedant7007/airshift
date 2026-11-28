import type { JSX } from "react";
import { PM25_BANDS } from "@/lib/air/categories";
import { BAND_FILL } from "@/lib/air/palette";
import { SETTINGS } from "@/lib/air/science";
import { SETTING_STYLE } from "./smog-clock";

const range = (index: number): string => {
  const lower = index === 0 ? 0 : (PM25_BANDS[index - 1]?.upper ?? 0) + 1;
  const upper = PM25_BANDS[index]?.upper ?? 0;
  return Number.isFinite(upper) ? `${String(lower)}–${String(upper)}` : `${String(lower - 1)}+`;
};

/** Keys for both rings of the Smog Clock, as text plus colour. */
export function ClockLegend(): JSX.Element {
  return (
    <div className="grid gap-4 text-sm sm:grid-cols-2">
      <div>
        <h3 className="eyebrow mb-2">
          Outer ring · PM2.5 <span className="normal-case">µg/m³</span>, India NAQI
        </h3>
        <ul className="grid gap-y-1">
          {PM25_BANDS.map((band, index) => (
            <li key={band.band} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3 w-3 shrink-0 rounded-sm border border-ink"
                style={{ background: BAND_FILL[band.band] }}
              />
              <span className="flex-1">{band.label}</span>
              <span className="data whitespace-nowrap text-muted">{range(index)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="eyebrow mb-2">Inner ring · where you breathe</h3>
        <ul className="grid gap-y-1">
          {SETTINGS.map((setting) => (
            <li key={setting} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3 w-6 shrink-0 rounded-sm"
                style={{ background: SETTING_STYLE[setting].fill }}
              />
              {SETTING_STYLE[setting].label}
            </li>
          ))}
          <li className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-1.5 w-6 shrink-0 rounded-sm bg-muted opacity-40"
            />
            Sleep
          </li>
        </ul>
      </div>
    </div>
  );
}

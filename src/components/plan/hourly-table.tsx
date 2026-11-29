import type { JSX } from "react";
import { bandFor } from "@/lib/air/categories";
import { clock, MINUTES_PER_HOUR } from "@/lib/air/time";

/** The clock's outer ring as a table, for screen readers and anyone who prefers numbers. */
export function HourlyTable({ hourly }: { hourly: readonly number[] }): JSX.Element {
  return (
    <details className="card p-4">
      <summary className="cursor-pointer font-semibold">Hour-by-hour forecast table</summary>
      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">PM2.5 forecast for each hour and its air quality band</caption>
        <thead>
          <tr className="hint font-semibold border-b border-ink text-left">
            <th scope="col" className="py-1.5">
              Hour
            </th>
            <th scope="col" className="py-1.5 text-right">
              PM2.5 <span className="normal-case">µg/m³</span>
            </th>
            <th scope="col" className="py-1.5 pl-4">
              Band
            </th>
          </tr>
        </thead>
        <tbody>
          {hourly.map((pm25, hour) => (
            <tr key={hour} className="border-b border-line">
              <th scope="row" className="num py-1.5 text-left font-normal">
                {clock(hour * MINUTES_PER_HOUR)}
              </th>
              <td className="num py-1.5 text-right">{Math.round(pm25)}</td>
              <td className="py-1.5 pl-4">{bandFor(pm25).label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

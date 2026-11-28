import type { JSX } from "react";

const SOURCES = [
  [
    "Hourly PM2.5 forecast",
    "Open-Meteo Air Quality API, Copernicus CAMS models (CC BY 4.0)",
    "https://open-meteo.com/en/docs/air-quality-api",
  ],
  [
    "Air quality bands",
    "CPCB National Air Quality Index, PM2.5 breakpoints (2014)",
    "https://cpcb.nic.in/",
  ],
  [
    "Breathing rates",
    "US EPA Exposure Factors Handbook (2011), Table 6-2",
    "https://www.epa.gov/expobox/about-exposure-factors-handbook",
  ],
  [
    "Indoor share of outdoor PM2.5 (0.55)",
    "Residential field measurements, Pollutants 2024, 4(1):26-41",
    "https://pmc.ncbi.nlm.nih.gov/articles/PMC10863606/",
  ],
  [
    "HEPA purifier effect (48% to 78%)",
    "Xiang et al., Science of the Total Environment, 2021",
    "https://pmc.ncbi.nlm.nih.gov/articles/PMC8026580/",
  ],
  [
    "Cigarette equivalence",
    "Berkeley Earth, Air Pollution and Cigarette Equivalence (2015)",
    "https://berkeleyearth.org/air-pollution-and-cigarette-equivalence/",
  ],
  [
    "WHO guideline (15 µg/m³, 24 h)",
    "WHO Global Air Quality Guidelines (2021)",
    "https://www.who.int/publications/i/item/9789240034228",
  ],
  [
    "Commute CO₂e",
    "UK DESNZ/DEFRA greenhouse gas conversion factors 2025",
    "https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2025",
  ],
] as const;

/** How every number is made, and where each constant comes from. */
export function MethodNotes(): JSX.Element {
  return (
    <section aria-labelledby="method-title" className="border-t border-line pt-8">
      <h2 id="method-title" className="display text-3xl">
        How AirShift counts
      </h2>
      <p className="mt-2 max-w-3xl">
        A tested engine does every calculation. For each block of your day it takes the forecast
        PM2.5, multiplies by the share that reaches you where you are, by your breathing rate for
        that activity and age, and by the time spent. The AI model only writes the explanations, and
        any sentence with a number the engine did not produce is thrown away.
      </p>
      <ol className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
        {SOURCES.map(([what, source, url]) => (
          <li key={what}>
            <span className="font-medium">{what}:</span>{" "}
            <a href={url} className="underline" rel="noopener noreferrer">
              {source}
            </a>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-muted">
        Forecasts are model estimates for your area, not a reading at your door. AirShift gives
        general guidance, not medical advice.
      </p>
    </section>
  );
}

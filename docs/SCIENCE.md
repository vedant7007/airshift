# The science behind every number

AirShift never lets the language model produce a figure. Each number on screen comes from the forecast or from one of the constants below, all in `src/lib/air/science.ts` and `src/lib/air/categories.ts`.

## Dose model

For each block of the day:

```
breathed PM2.5 (µg/m³) = forecast PM2.5 for that hour × share that reaches you where you are
inhaled dose (µg)      = breathed PM2.5 × breathing rate (m³/h) × hours
exposure (µg·h/m³)     = breathed PM2.5 × hours
cigarettes             = day's exposure ÷ (22 µg/m³ × 24 h)
```

Blocks that span an hour boundary are split by minutes. The day always sums to 24 hours.

| Constant                                     | Value                                                                                                  | Source                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Breathing rates by age and activity          | e.g. adult moderate 0.026 m³/min                                                                       | US EPA Exposure Factors Handbook (2011), Table 6-2; child = 6 to <11 y, adult = 21 to <31 y, older = 61 to <71 y    |
| Share of outdoor PM2.5 indoors, windows shut | 0.55                                                                                                   | Residential field measurements, mean indoor/outdoor ratio, _Pollutants_ 2024, 4(1):26-41                            |
| HEPA purifier reduction                      | 48% (low end of 48% to 78%)                                                                            | Xiang et al., _Science of the Total Environment_ 2021                                                               |
| Windows open, outdoors                       | 1.0                                                                                                    | Conservative assumption: indoor air equals outdoor air                                                              |
| Enclosed vehicle                             | 0.55                                                                                                   | Stated assumption, same as a shut home                                                                              |
| Cigarette equivalence                        | 22 µg/m³ for 24 h ≈ 1 cigarette                                                                        | Berkeley Earth, Muller and Muller (2015)                                                                            |
| WHO guideline                                | 15 µg/m³, 24-hour mean                                                                                 | WHO Global Air Quality Guidelines (2021)                                                                            |
| Air quality bands                            | Good 0-30, Satisfactory 31-60, Moderate 61-90, Poor 91-120, Very Poor 121-250, Severe >250             | CPCB National Air Quality Index (2014), PM2.5 24-hour breakpoints, applied to hourly values as a guide              |
| Commute CO₂e per passenger-km                | metro 0.0278, bus 0.10385, motorbike 0.11367, petrol car 0.16272 (per vehicle-km, shared by occupants) | UK DESNZ/DEFRA greenhouse gas conversion factors 2025, tank-to-wheel; UK fleet averages used as a transparent proxy |
| Urban speeds                                 | walk 5, cycle 14, metro 30, bus 18, two-wheeler 25, car 22 km/h                                        | Stated assumption, only used to turn distance into minutes on the road                                              |

## Decisions

- **Re-timing:** a block with a window is tried every 15 minutes inside it; any slot that overlaps another fixed block is skipped; the lowest dose wins, ties go to the original time. A change must save at least 10% and 2 µg to be shown.
- **Moving indoors:** a workout moves indoors if even its best slot is Poor or worse (Moderate or worse for children, older adults, or anyone with asthma, a heart condition or pregnancy).
- **Windows:** keeping windows shut except for one airing, at the cleanest hour between 7 AM and 9 PM.
- **Optional upgrades** (a purifier, an enclosed commute) are shown with their measured effect but are not counted in the AirShift day.
- **Weekends:** commuting days count from Monday; the school run is weekdays only.

## What the AI does

The AI model (Claude Haiku 5.5 by default) receives the computed facts and writes a headline, a short briefing and one sentence per change explaining why it helps this household. The number guard (`src/lib/ai/number-guard.ts`) extracts every number from the output; if any is not in the facts (counts up to 10 excepted), that text is discarded and the engine's own sentence is used.

# AirShift · know when the air is safe to step out

[![Live](https://img.shields.io/badge/live-airshift--app.vercel.app-0d5c4f)](https://airshift-app.vercel.app)
[![CI](https://github.com/vedant7007/airshift/actions/workflows/ci.yml/badge.svg)](https://github.com/vedant7007/airshift/actions/workflows/ci.yml)
[![CodeQL](https://github.com/vedant7007/airshift/actions/workflows/codeql.yml/badge.svg)](https://github.com/vedant7007/airshift/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**AirShift** tells families when the air is safe to step out. Open it and it shows the air right now where you are, plus the best and worst hours today. Describe a usual day and it re-times that day around the hourly PM2.5 forecast: the workout, the walk, the commute, when the windows open. It tailors indoor air fixes and low-emission choices to your home and lifestyle, shows how much smoke each choice keeps out of your lungs, and Claude explains it all in plain words.

**Live:** https://airshift-app.vercel.app · **Demo video:** https://youtu.be/ls7b0Jspc6A · **Challenge:** PromptWars Virtual, Challenge 6, Urban Air Quality Assistant

> A Delhi family's Sunday on the real 29 Nov 2026 forecast: the usual day breathes in **1,372 µg** of PM2.5. The shifted day, with the same routine, breathes in **732 µg**. That is 47% less, about 3.5 cigarettes' worth of smoke.

| Live air for your city                                              | Your cleaner day                                            |
| ------------------------------------------------------------------- | ----------------------------------------------------------- |
| ![Landing page with live air](docs/screenshots/desktop-landing.png) | ![Plan with AI briefing](docs/screenshots/desktop-plan.png) |

![Before and after timeline](docs/screenshots/desktop-timeline.png)

<p align="center">
  <img src="docs/screenshots/mobile-landing.png" alt="Mobile landing" width="260" />
  <img src="docs/screenshots/mobile-plan.png" alt="Mobile plan" width="260" />
</p>

## Chosen vertical

**Challenge 6: Urban Air Quality Assistant.** The persona is a family in an Indian city during winter smog, with Delhi as the reference case: parents who commute, children on a school run, an older parent who walks every evening, maybe someone with asthma. They cannot leave the city and cannot stay indoors all day. What they can change is **when** and **how** they do the things they already do.

## Approach and logic

The core insight: PM2.5 in a smog city swings more than 3x within one day. It peaks at night and early morning, exactly when people run, walk and commute, and dips in the afternoon. Moving the same activities a few hours changes how much smoke reaches the lungs, with no lifestyle change.

Two layers, each doing what it is good at:

1. **A deterministic engine decides.** It turns the hourly forecast and the household into an inhaled dose for every block of the day, then searches for a cleaner schedule. Every number shown to users comes from here, with a cited constant behind it.
2. **Claude explains.** It turns the engine's facts into a personal briefing and answers follow-up questions. It never computes: a number guard drops any AI sentence that contains a figure the engine did not produce.

Decisions that change with the user's context:

| Context                                             | Decision                                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Child, older adult, asthma, heart or pregnancy      | Stricter threshold: outdoor exercise moves indoors from Moderate air instead of Poor      |
| Flexible activity (workout, walk, flexible commute) | Re-timed in 15-minute steps within its window, never overlapping other commitments        |
| A change saves less than 10% or 2 µg                | Not suggested, so the plan only shows changes worth making                                |
| Best slot is still Poor (Moderate if sensitive)     | Exercise moves indoors instead of outdoors                                                |
| Windows usually open                                | Keep them shut, air the home at the cleanest daytime hour                                 |
| No purifier                                         | Bedroom HEPA purifier offered as an optional upgrade, with its saving                     |
| Commute in Poor air by walk, cycle or two-wheeler   | Metro or bus offered when realistic for the distance (walk up to 3 km, cycle up to 10 km) |
| Weekend, or fewer commuting days                    | Commute and school run are dropped on non-commuting days, counted from Monday             |
| Opened after 6 PM local time                        | The plan is for tomorrow, and the copy names the day instead of saying "today"            |

## How the solution works

1. **Location.** The page guesses the city from the network (Vercel city headers, never stored), or the user taps "Use my location" (named via OpenStreetMap) or searches.
2. **Live air.** `GET /api/air` returns the current reading and today's 24 hourly PM2.5 values from the Copernicus CAMS forecast (via Open-Meteo), shown with the best and worst hours and a slider for any hour.
3. **Routine.** A three-step form (or a one-tap preset) describes who lives there, the usual day and the home.
4. **Plan.** `POST /api/plan` validates the household with Zod, builds the usual day and the shifted day, and returns the forecast day, the AI coaching and the available dates. The browser recomputes the same plan from those 24 numbers, so the payload stays small.
5. **Explanation.** Claude Haiku 5.5 writes the headline, briefing and one "why" per change from the engine's facts. If the AI is unavailable or over budget, the engine writes them instead and the user sees a clear notice.
6. **Questions.** `POST /api/assistant` answers questions such as "is it safe for my kids to play outside this evening?" from the plan's hourly numbers.

## What it does

| The challenge asks for                                                        | AirShift                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Help families and communities navigate severe winter smog and urban pollution | Live Copernicus CAMS forecast for any city, hour by hour, in India's NAQI bands, against the WHO guideline                                                                                                                                                                                                                                                                       |
| Low-emission daily routines                                                   | Commute emissions by mode (kg CO₂e a year), the best realistic switch, carpool sharing, and community actions (no open burning, no idling)                                                                                                                                                                                                                                       |
| Indoor air quality hacks                                                      | When to air the home (the cleanest hour), purifier sizing and use, a DIY box-fan cleaner, cooking and incense smoke, wet cleaning, masks that seal                                                                                                                                                                                                                               |
| Tailored to location and lifestyle                                            | Location first: a city guess from the network, one-tap "Use my location" (named via OpenStreetMap), or search, changeable on the plan too. Then a three-step household form: who breathes (children, older adults, asthma, heart, pregnancy), workout, commute (mode, distance, hours, flexibility, weekdays), windows, purifier, cooking fuel, free-text notes for the AI coach |
| Clearly explaining the direct impact of choices                               | Every change shows µg of PM2.5 before and after, the % saved, a cigarette equivalent and a plain reason with the forecast numbers behind it. A before-and-after timeline and a ledger that crosses out the old line                                                                                                                                                              |

## Signature ideas

- **Air right now, before any typing.** The landing page guesses your city from the network (Vercel's city headers, never stored), shows the live reading, what it means for a family, and the cleanest and dirtiest hours today.
- **Before and after on one timeline.** Your usual day and your shifted day sit on the same 24-hour axis under the hourly smog bars, so you can see the workout move out of the dirty morning.
- **Three answers first.** The plan opens with the air that day, the best time to be outside, and how much less you breathe in.
- **Check any hour.** Hover, tap or slide across the day's bars to read any hour's PM2.5 and band; moved activities slide into their new times on the timeline.
- **Quick start.** Four typical households (office commuter, school family, older parent, outdoor worker) fill the form in one tap.
- **Installable.** Web app manifest and icons, so it can sit on a phone's home screen.
- **The number guard.** The AI writes the words; the engine owns every figure. Any generated sentence with a number the engine did not compute is thrown away.

## Architecture

```
Open-Meteo (CAMS) ─▶ forecast day ─▶ engine (dose model, optimiser, tips, emissions) ─▶ facts ─▶ AI coach
                                         │                                                     │
                                         └─────────────── browser recomputes the same plan ◀───┘
```

- **Engine** (`src/lib/air`): for each block of the day, breathed PM2.5 = forecast × share reaching you (1.0 outdoors, 0.55 behind shut windows, less with a HEPA purifier); inhaled dose = breathed PM2.5 × EPA breathing rate for that age and activity × time. The optimiser searches each flexible block's window in 15-minute steps, never overlapping other commitments, then moves hard exercise indoors when even the best slot is Poor (Moderate for sensitive groups). Weekends drop the commute and school run. Every constant is cited in [docs/SCIENCE.md](docs/SCIENCE.md).
- **AI** (`src/lib/ai`): Claude Haiku 5.5 (`claude-haiku-5-5`, the cheapest current Claude model) through the official `@anthropic-ai/sdk`, with structured JSON output, thinking off and low effort; Google Gemini (`@google/genai`) is a drop-in alternative behind the same interface. It writes the day's headline, a briefing and one "why" per change tailored to the household (for example the 70-year-old father in the notes), and answers chat questions grounded in the plan. Spend is capped three ways: per-client rate limits, a daily app-wide AI budget, and output-token ceilings. When the allowance or the provider quota runs out, users see a clear notice and the engine keeps answering with the same numbers.
- **Data:** Open-Meteo air quality and geocoding APIs (free, keyless, CC BY 4.0). No Google Cloud spend, no database.

## Quality

- **Code quality:** TypeScript strict with `noUncheckedIndexedAccess`; type-aware ESLint (`typescript-eslint` strict and stylistic type-checked: explicit return types on exports, no unsafe `any`, exhaustive switches), the strict `jsx-a11y` rule set, and size limits (complexity 12, 70 lines and 15 statements per function, 300 lines per file). Duplicate-code detection (`jscpd`, 0 clones) and unused-code detection (`knip`: no dead files, exports or dependencies) run in CI; Husky + lint-staged lint and format-check every commit. Shared formatting lives in one module (`src/lib/format.ts`). Prettier and `.editorconfig` checked in CI. Pure engine, pluggable AI providers, injected dependencies, no type assertions on external data. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the [ADRs](docs/adr).
- **Security:** nonce CSP with `strict-dynamic`, HSTS preload, COOP/CORP, strict Permissions-Policy, same-origin checks, per-client rate limits on every route, body caps, prompt-injection fencing, the number guard, Zod everywhere, `server-only` secrets, exact dependency versions, `npm audit` and CodeQL in CI. See [SECURITY.md](SECURITY.md).
- **Efficiency:** forecast cache (15 min, coordinates rounded to about 1 km), place cache (24 h), coaching cache, debounced search with cancellation, the plan recomputed locally from 24 numbers instead of shipping a large payload, self-hosted fonts.
- **Testing:** 281 unit, API and component tests (99.7% lines, 95.1% branches) with coverage thresholds enforced (`npm run test:coverage`), plus 34 Playwright end-to-end tests on desktop and mobile in a network-free sample mode, with axe accessibility scans.
- **Accessibility:** WCAG 2.1 AA: semantic landmarks, skip link, WAI-ARIA combobox, labelled fields with visible labels, error summary with focus and links, focus moved to results, live regions for chat, charts described in text, timeline blocks read as lists, an hour-by-hour table, colour never used alone, reduced-motion support, AA contrast checked for every pairing.

## Run it

```bash
npm ci
cp .env.example .env.local   # optional: add ANTHROPIC_API_KEY (or GEMINI_API_KEY)
npm run dev                  # http://localhost:3000
npm run verify               # format, lint, duplicates, unused code, typecheck, tests with coverage, build, e2e
```

Without a key everything still works: the engine writes the briefing and answers chat from rule-based topics.

## Project structure

```
src/lib/air/       engine: science.ts (cited constants), categories, forecast, exposure, day,
                   optimize, plan, emissions, hacks, windows, form, provider (server)
src/lib/ai/        Claude and Gemini clients, provider registry, daily budget, facts, prompts,
                   coach, assistant, number guard, cache
src/lib/http/      request pipeline and injectable route handlers
src/lib/security/  CSP and headers, rate limiter, prompt-injection defence
src/components/    landing, air (live card, hour strip), location, household form, plan
tests/             unit, api and component tests, real Delhi forecast fixture
e2e/               Playwright journeys, keyboard, axe and security headers
docs/              ARCHITECTURE.md, SCIENCE.md, adr/
```

## Assumptions

- Forecasts are model estimates for an area (about 1 km after rounding), not readings at your door.
- Indoors with windows shut, 55% of outdoor PM2.5 gets in (Pollutants 2024); open windows count as outdoor air.
- A HEPA purifier removes 48% of indoor PM2.5, the low end of the published 48 to 78% range, so savings are never overstated.
- Breathing rates come from the US EPA Exposure Factors Handbook, by age group and activity level.
- Travel time uses typical urban speeds per mode; commute emissions use UK DESNZ 2025 factors as a transparent proxy for India.
- A flexible commute can move up to an hour either way; a workout can move between 5 AM and 9 PM, and the evening walk between 4 PM and 9:30 PM.
- One day of PM2.5 at 22 µg/m³ is counted as about one cigarette (Berkeley Earth), only as a way to picture the dose.
- AirShift gives general guidance, not medical advice.

Built by Vedant Manmath Idlgave. MIT licensed.

# AirShift · shift your day to cleaner air

**AirShift** is a GenAI assistant that helps families get through winter smog. It reads the live hourly PM2.5 forecast for your place, then re-times your day around it: the workout, the walk, the commute, when the windows open. It tailors indoor air hacks and low-emission choices to your home and lifestyle, and shows exactly how much smoke each choice keeps out of your lungs.

**Live:** https://airshift-app.vercel.app · **Challenge:** PromptWars Virtual, Challenge 6, Urban Air Quality Assistant

> A Delhi family's Sunday on the real 29 Nov 2026 forecast: the usual day breathes in **1,372 µg** of PM2.5. The shifted day, with the same routine, breathes in **732 µg**. That is 47% less, about 3.5 cigarettes' worth of smoke.

## What it does

| The challenge asks for                                                        | AirShift                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Help families and communities navigate severe winter smog and urban pollution | Live Copernicus CAMS forecast for any city, hour by hour, in India's NAQI bands, against the WHO guideline                                                                                                                                   |
| Low-emission daily routines                                                   | Commute emissions by mode (kg CO₂e a year), the best realistic switch, carpool sharing, and community actions (no open burning, no idling)                                                                                                   |
| Indoor air quality hacks                                                      | When to air the home (the cleanest hour), purifier sizing and use, a DIY box-fan cleaner, cooking and incense smoke, wet cleaning, masks that seal                                                                                           |
| Tailored to location and lifestyle                                            | A "fill in the sentence" household form: who breathes (children, older adults, asthma, heart, pregnancy), workout, commute (mode, distance, hours, flexibility, weekdays), windows, purifier, cooking fuel, free-text notes for the AI coach |
| Clearly explaining the direct impact of choices                               | Every change shows µg of PM2.5 before and after, the % saved, a cigarette equivalent and a plain reason with the forecast numbers behind it. The Breath Ledger crosses out the old line and writes the new one                               |

## Signature ideas

- **The Smog Clock.** A 24-hour dial: the outer ring is each hour's PM2.5, coloured by band; the inner ring is your day. Switch from "Your usual day" to "Your shifted day" and the workout arc slides into the afternoon dip.
- **Living haze.** A drifting fog over the page whose density follows the real air, and which thins by exactly the share of smoke your new plan removes.
- **The number guard.** The AI writes the words; the engine owns every figure. Any generated sentence with a number the engine did not compute is thrown away.
- **Sentences, not forms.** "I commute 8 km by two-wheeler, leaving at 09:00…" with accessible blanks.

## How it works

```
Open-Meteo (CAMS) ─▶ forecast day ─▶ engine (dose model, optimiser, tips, emissions) ─▶ facts ─▶ AI coach
                                         │                                                     │
                                         └─────────────── browser recomputes the same plan ◀───┘
```

- **Engine** (`src/lib/air`): for each block of the day, breathed PM2.5 = forecast × share reaching you (1.0 outdoors, 0.55 behind shut windows, less with a HEPA purifier); inhaled dose = breathed PM2.5 × EPA breathing rate for that age and activity × time. The optimiser searches each flexible block's window in 15-minute steps, never overlapping other commitments, then moves hard exercise indoors when even the best slot is Poor (Moderate for sensitive groups). Weekends drop the commute and school run. Every constant is cited in [docs/SCIENCE.md](docs/SCIENCE.md).
- **AI** (`src/lib/ai`): Claude Haiku 5.5 (`claude-haiku-5-5`, the cheapest current Claude model) through the official `@anthropic-ai/sdk`, with structured JSON output, thinking off and low effort; Google Gemini (`@google/genai`) is a drop-in alternative behind the same interface. It writes the day's headline, a briefing and one "why" per change tailored to the household (for example the 70-year-old father in the notes), and answers chat questions grounded in the plan. Spend is capped three ways: per-client rate limits, a daily app-wide AI budget, and output-token ceilings. When the allowance or the provider quota runs out, users see a clear notice and the engine keeps answering with the same numbers.
- **Data:** Open-Meteo air quality and geocoding APIs (free, keyless, CC BY 4.0). No Google Cloud spend, no database.

## Quality

- **Code quality:** TypeScript strict with `noUncheckedIndexedAccess`; type-aware ESLint (`typescript-eslint` strict and stylistic type-checked: explicit return types on exports, no unsafe `any`, exhaustive switches), the strict `jsx-a11y` rule set, and size limits (complexity 12, 70 lines and 15 statements per function, 300 lines per file). Prettier and `.editorconfig` checked in CI. Pure engine, pluggable AI providers, injected dependencies, no type assertions on external data. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the [ADRs](docs/adr).
- **Security:** nonce CSP with `strict-dynamic`, HSTS preload, COOP/CORP, strict Permissions-Policy, same-origin checks, per-client rate limits on every route, body caps, prompt-injection fencing, the number guard, Zod everywhere, `server-only` secrets, CodeQL and Dependabot. See [SECURITY.md](SECURITY.md).
- **Efficiency:** forecast cache (15 min, coordinates rounded to about 1 km), place cache (24 h), coaching cache, debounced search with cancellation, the plan recomputed locally from 24 numbers instead of shipping a large payload, self-hosted fonts.
- **Testing:** unit, API and component suites with coverage thresholds enforced (`npm run test:coverage`), plus Playwright end-to-end tests on desktop and mobile in a network-free sample mode, with axe accessibility scans.
- **Accessibility:** WCAG 2.1 AA: semantic landmarks, skip link, WAI-ARIA combobox, labelled sentence blanks, error summary with focus and links, focus moved to results, live regions for chat, the Smog Clock described in text with an hour-by-hour table, colour never used alone, reduced-motion support, AA contrast checked for every pairing.

## Run it

```bash
npm ci
cp .env.example .env.local   # optional: add ANTHROPIC_API_KEY (or GEMINI_API_KEY)
npm run dev                  # http://localhost:3000
npm run verify               # format, lint, typecheck, tests with coverage, build, e2e
```

Without a key everything still works: the engine writes the briefing and answers chat from rule-based topics.

## Project structure

```
src/lib/air/       engine: science.ts (cited constants), categories, forecast, exposure, day,
                   optimize, plan, emissions, hacks, clock geometry, form, provider (server)
src/lib/ai/        Claude and Gemini clients, provider registry, daily budget, facts, prompts,
                   coach, assistant, number guard, cache
src/lib/http/      request pipeline and injectable route handlers
src/lib/security/  CSP and headers, rate limiter, prompt-injection defence
src/components/    hero, household (sentence form), plan (clock, ledger, changes, tips, chat)
tests/             unit, api and component tests, real Delhi forecast fixture
e2e/               Playwright journeys, keyboard, axe and security headers
docs/              ARCHITECTURE.md, SCIENCE.md, adr/
```

## Limits

Forecasts are model estimates for an area, not readings at your door. Emission factors are UK fleet averages used as a transparent proxy. AirShift gives general guidance, not medical advice.

Built by Vedant Manmath Idlgave. MIT licensed.

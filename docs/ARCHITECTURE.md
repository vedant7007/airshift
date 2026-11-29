# Architecture

```
Browser                                   Server (Next.js route handlers)
───────                                   ───────────────────────────────
HouseholdForm ── validateForm (Zod) ──▶  POST /api/plan
                                            guardRequest → parse → householdSchema
                                            fetchForecast (Open-Meteo, cached 15 min)
                                            pickDate → dayProfile
                                            buildPlan  ─────────────▶ coachPlan (Claude Haiku + number guard)
useAirShift ◀── { date, hourly[24], coaching } ◀───────────────────────
buildPlan (same engine, in the browser)
PlanView: summary, timeline, changes, chat, tips, emissions, ledger
AssistantChat ─────────────────────────▶  POST /api/assistant (plan recomputed server-side)
PlaceSearch ───────────────────────────▶  GET /api/places (Open-Meteo geocoding, cached 24 h)
Use my location ───────────────────────▶  GET /api/places/reverse (Nominatim, ~1 km, cached 24 h)
AirNowCard (useLiveAir) ───────────────▶  GET /api/air (current reading + today's 24 hours)
page.tsx (server) ── Vercel city headers ─▶ approximate place, passed to the app, never stored
```

## Layers

```
src/
  app/              layout (CSP nonce), page, API routes, icon, manifest, share image,
                    robots and sitemap
  proxy.ts          per-request nonce Content-Security-Policy
  components/
    landing/        hero (what it does, location, live air) and how it works
    air/            live air card, 24-hour strip, plain advice per band
    location/       location picker: current place, change, search or device location
    household/      three-step form: labelled fields, option tiles, place combobox, errors
    plan/           header and summary, day picker, before/after timeline, ledger, changes,
                    tips, emissions, hourly table, assistant, method notes
  hooks/            useAirShift, useLiveAir, useCountUp, useInView, usePlaceSearch, useCombobox, useGeolocation, useAssistantChat,
                    usePersistentState
  lib/
    air/            the engine: science constants, bands, forecast parsing, time, exposure,
                    day builder, optimiser, emissions, tips, plan, clean/dirty windows, form
    ai/             provider registry (Claude Haiku 5.5, or Gemini), daily budget, facts,
                    prompts, coach, assistant, number guard, LRU cache
    http/           request pipeline and injectable handlers
    security/       CSP and headers, rate limiter, prompt-injection defence
    client/         typed fetch wrappers that validate every response, saved-state restore
```

`lib/air` has no I/O except `provider.ts` (server-only). Everything else in it is pure and runs on both sides, which is why the browser can recompute the exact plan the server coached.

## Decisions

- [ADR 0001: The engine computes, the AI explains](adr/0001-engine-computes-ai-explains.md)
- [ADR 0002: Recompute instead of transferring results](adr/0002-recompute-not-transfer.md)
- [ADR 0003: Live open data, no database](adr/0003-open-data-no-database.md)
- [The science behind every number](SCIENCE.md)

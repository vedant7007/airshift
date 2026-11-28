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
PlanView: Smog Clock, ledger, changes, tips, emissions, chat
AssistantChat ─────────────────────────▶  POST /api/assistant (plan recomputed server-side)
PlaceSearch ───────────────────────────▶  GET /api/places (Open-Meteo geocoding, cached 24 h)
```

## Layers

```
src/
  app/              layout (CSP nonce), page, API routes
  proxy.ts          per-request nonce Content-Security-Policy
  components/
    hero/           headline, living haze, worked-example clock
    household/      the sentence form: blanks, sections, place combobox, error summary
    plan/           header, day picker, Smog Clock, legend, savings, ledger, changes, tips,
                    emissions, hourly table, assistant, method notes
  hooks/            useAirShift, usePlaceSearch, useCombobox, useGeolocation, useAssistantChat,
                    usePersistentState
  lib/
    air/            the engine: science constants, bands, forecast parsing, time, exposure,
                    day builder, optimiser, emissions, tips, plan, clock geometry, form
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

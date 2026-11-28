# ADR 0002: Recompute instead of transferring results

## Status

Accepted

## Context

The browser needs the plan, the server needs it for coaching and chat. Sending a computed plan in either direction means trusting data that could be stale or tampered with.

## Decision

The plan API returns only the forecast day (24 hourly values), the chosen date and the coaching. The browser recomputes the plan with the same pure engine. The assistant API receives the household, not the plan, and recomputes from the live forecast.

## Consequences

- Responses are small and fully validated by Zod.
- Server and browser can never disagree about numbers, because they run the same code.
- Saved state in local storage cannot inject numbers: it is re-validated and recomputed.

# ADR 0001: The engine computes, the AI explains

## Status

Accepted

## Context

Health guidance about air pollution must be accurate. Language models can produce fluent text with wrong figures, and a wrong "safe" time or dose could mislead a family.

## Decision

All numbers come from a tested deterministic engine using cited constants and the live forecast. The AI model writes only the headline, the briefing and the "why" sentences, from a list of computed facts. A number guard rejects any generated text containing a figure that is not in those facts, field by field, and substitutes the engine's wording.

## Consequences

- Every figure on screen is reproducible and traceable to `docs/SCIENCE.md`.
- The app is fully useful without an API key.
- The model cannot add a statistic, even a true one, unless the engine provided it.

# Contributing to AirShift

Thanks for helping. This guide keeps changes small, safe and easy to review.

## Setup

```bash
npm ci
cp .env.example .env.local   # optional: ANTHROPIC_API_KEY for live AI coaching
npm run dev
```

The app works fully without a key (offline mode), so most work needs no credentials.

## Before you open a pull request

```bash
npm run verify   # format check, lint, typecheck, tests with coverage, build, e2e
```

CI runs the same steps, plus a dependency audit and CodeQL.

## Conventions

- **Where code goes.** The engine lives in `src/lib/air`; only `provider.ts` does I/O. Anything that talks to an AI provider lives in `src/lib/ai`. React state lives in hooks under `src/hooks`; components stay presentational.
- **The AI never writes a number.** Every figure comes from the engine and a cited constant in `src/lib/air/science.ts`. Generated text passes the number guard.
- **Untrusted data is parsed, not cast.** API responses and local storage go through Zod schemas (`src/lib/client/saved.ts`). Type assertions are reserved for literal types.
- **Limits are constants.** Lengths, counts and ranges come from `LIMITS` in `src/lib/air/profile.ts` and the constants in `science.ts`, shared by the client, server and schema.
- **Accessibility is a requirement.** Every new component gets a test with an axe check, real labels, and keyboard support. ESLint runs the strict `jsx-a11y` rule set.
- **Tests.** Add or update tests with every change. Coverage thresholds are enforced (90% lines, functions and statements, 85% branches).
- **Style.** Prettier formats. Type-aware ESLint enforces explicit return types on exports, no unsafe `any`, and limits on complexity, function length (70 lines, 15 statements) and file length (300 lines). Public functions have JSDoc.
- **Dependencies.** Versions are pinned exactly (`.npmrc` sets `save-exact`). Dependabot proposes updates weekly.

## Reporting security issues

Please follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

# Baseline

The advisor ran these checks on `origin/development` at `185f2363`.

- `pnpm typecheck` exits 0.
- `pnpm build:harness` exits 0.
- `npx vitest run`: 5299 passed, 2 failed, 3 skipped.

## Baseline failures

1. `bundle-identity.test.ts`, the standalone clipboard case. This failure is a known baseline. Never stop the process on port 3500.
2. `slack-lock.test.ts` US-009, the SIGTERM case. This failure is an intermittent baseline.

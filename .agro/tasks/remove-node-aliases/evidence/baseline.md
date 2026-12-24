# Baseline

Branch `feat/1840-remove-node-aliases` at `67fdc988` (base `origin/development` `8727c05a`), 2026-12-24.

- `pnpm run typecheck`: exit 0.
- `pnpm exec vitest run`: 3 failed, 5311 passed, 5 skipped (149 files).

Baseline failures (known, not caused by this task):

- `.agro/scripts/__tests__/slack-lock.test.ts` › US-009 › releases it on SIGINT (intermittent).
- `.agro/scripts/__tests__/slack-lock.test.ts` › US-009 › releases it on SIGHUP (intermittent).
- `.agro/cli/src/__tests__/bundle-identity.test.ts` › standalone clipboard inside the actual sandbox (port 3500 is in use by the Vite dev server).

# Baseline

Branch `feat/1842-node-user` at `7234067d` (base `origin/development` `36d63360`), 2026-12-24.

- `pnpm install --frozen-lockfile`: exit 0.
- `pnpm run typecheck`: exit 0.
- `pnpm exec vitest run`: 1 failed, 5314 passed, 5 skipped (149 files).

Baseline failures (known, not caused by this task):

- `.agro/cli/src/__tests__/bundle-identity.test.ts` › standalone clipboard inside the actual sandbox (port 3500 is in use by the Vite dev server).
- `.agro/scripts/__tests__/slack-lock.test.ts` › US-009 › SIGINT, SIGHUP, and SIGTERM cases fail at random on this node. This run passed them.

# Baseline: task/1792-agro-skill at 549a97f8 (development 12e8e300 plus the plan)

Run on 2026-12-17 in `/home/sandbox/harness/.worktrees/task/agro-skill`, location sandbox.

- `pnpm install --frozen-lockfile`: exit 0.
- `pnpm typecheck`: exit 0.
- `npx vitest run`: exit 1. Test Files 2 failed, 144 passed (146). Tests 3 failed, 4904 passed, 3 skipped (4910).

Baseline failures:

1. `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox > serves, uploads, isolates, refuses collisions, and cleans only owned sessions. An unrelated process holds port 3500. Do not stop that process.
2. `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > releases it on SIGINT. Flaky under the full run; passes alone.
3. `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > releases it on SIGHUP. Flaky under the full run; passes alone.

Expected failure after US-001 until US-007: the observed-replay case of `.agro/scripts/__tests__/sandbox-routing.test.ts` (`stale source`).

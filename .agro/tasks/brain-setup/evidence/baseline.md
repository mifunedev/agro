# Baseline: feat/1800-brain-setup at 1da9ee70

Run in `/home/sandbox/harness/.worktrees/task/brain-setup` on 2026-12-18, before the first wave.

- `pnpm install --frozen-lockfile`: exit 0.
- `pnpm typecheck`: exit 0.
- `npx vitest run`: exit 1. 3 failed, 5059 passed, 3 skipped (5065). 144 of 146 test files pass.

Failing tests on the base:

- `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox > serves, uploads, isolates, refuses collisions, and cleans only owned sessions. The test needs port 3500, which a process outside this task holds.
- `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > releases it on SIGINT. Known flake.
- `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > releases it on SIGTERM. Known flake.

# Baseline at 0469220c (origin/development 2696dc21)

- `pnpm typecheck`: exit 0.
- `pnpm build:harness`: exit 0.
- `npx vitest run .agro/cli`: 2965 passed, 1 failed.
  - Baseline failure: `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox. Port 3500 is held by a process that this task did not start.
- Known intermittent cases outside `.agro/cli`: `slack-lock.test.ts` US-009 signal cases.

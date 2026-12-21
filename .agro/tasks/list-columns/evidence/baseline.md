# list-columns baseline

Head: `feat/1804-list-columns` after the plan commit, on `development` at `cadeca41`.
Location: sandbox, execution directory `.worktrees/task/list-columns`.

| Command | Exit |
|---|---|
| `pnpm typecheck` | 0 |
| `pnpm build:harness` | 0 |
| `npx vitest run` | 1 (2 failed, 5120 passed, 3 skipped; 146 files) |

Baseline failures (known; not owned by any story):

- `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > records supervisor PID in slack.owner.lock and releases it on SIGTERM (signal flake).
- `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox (port 3500 is held by a process this task did not start; the task stops no process).

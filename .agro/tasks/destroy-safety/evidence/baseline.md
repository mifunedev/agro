# destroy-safety baseline

Head: `feat/1802-destroy-safety` after the plan commits, on `development` at `93ca5e1d`.
Location: sandbox, execution directory `.worktrees/task/destroy-safety`.

| Command | Exit |
|---|---|
| `pnpm typecheck` | 0 |
| `pnpm build:harness` | 0 |
| `npx vitest run` | 1 (2 failed, 5084 passed, 3 skipped; 146 files) |

Baseline failures (known; not owned by any story):

- `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > reclaims a stale dead-PID lock atomically under concurrent contention (timing flake).
- `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox (port 3500 is held by a process this task did not start; the task stops no process).

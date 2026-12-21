# brain-host-name baseline

Head: `task/1816-brain-host-name` after the plan commit, on `development` at `8b295d1b`.
Location: sandbox, execution directory `.worktrees/task/brain-host-name`.

| Command | Exit |
|---|---|
| `pnpm typecheck` | 0 |
| `pnpm build:harness` | 0 |
| `npx vitest run` | 1 (2 failed, 5142 passed, 3 skipped; 146 files) |

Baseline failures (known; not owned by any story):

- `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > records supervisor PID in slack.owner.lock and releases it on SIGHUP (signal flake).
- `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox (port 3500 is held by a process that this task did not start; the task stops no process).

Expected during the task: `sandbox-routing.test.ts` fails from the first edit of a hashed file until US-005 records the replay.

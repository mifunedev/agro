# docs-replay baseline

Head: `task/1806-docs-replay` after the plan commit, on `development` at `c0d7abbc`.
Location: sandbox, execution directory `.worktrees/task/docs-replay`.

| Command | Exit |
|---|---|
| `pnpm typecheck` | 0 |
| `pnpm build:harness` | 0 |
| `npx vitest run` | 1 (2 failed, 5139 passed, 3 skipped; 146 files) |

Baseline failures (known; not owned by any story):

- `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > records supervisor PID in slack.owner.lock and releases it on SIGTERM (signal flake).
- `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox (port 3500 is held by a process that this task did not start; the task stops no process).

Expected during the task: `sandbox-routing.test.ts` fails from the first edit of a hashed file until US-004 records the replay.

# pre-release-fixes baseline

Head: `development` at `b9336706`.
Location: sandbox, execution directory `.worktrees/task/pre-release-fixes`.

| Command | Exit |
|---|---|
| `pnpm typecheck` | 0 |
| `pnpm build:harness` | 0 |
| `npx vitest run` | 1 (3 failed, 5184 passed, 3 skipped; 146 files) |

Baseline failures (known; no story owns them):

- `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > records supervisor PID and releases it on SIGINT, and on SIGTERM. This is a signal flake, and the SIGHUP case can also fail.
- `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox. Another process holds port 3500, and the task stops no process.

Expected during the task: `sandbox-routing.test.ts` fails from the first edit of a hashed file until US-006 records the replay.

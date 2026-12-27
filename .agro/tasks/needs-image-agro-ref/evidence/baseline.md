# Baseline (origin/development fe462e15)

- `pnpm run typecheck`: exit 0.
- `pnpm test`: exit 1. 5527 passed, 2 failed, 6 skipped (5535).
  - `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox (port 3500 is busy in this sandbox).
  - `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 records supervisor PID in slack.owner.lock and releases it on SIGTERM (signal timing under load).

The run used the worktree of bug/1858-cli-help-docs-truth, which starts from the same commit.

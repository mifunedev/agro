# Baseline: agro-skill-other-verbs

Branch `task/1861-agro-skill-other-verbs` at origin/development 2c35c518, worktree, sandbox.

- `pnpm run typecheck`: exit 0.
- `pnpm test`: exit 1. 5536 passed, 2 failed, 6 skipped. Both failures are known flakes:
  - `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > records supervisor PID in slack.owner.lock and releases it on SIGHUP (signal timing under load).
  - `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox (port 3500 is busy).

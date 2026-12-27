# Baseline: agro-app-domain

Branch `feat/1866-agro-app-domain` at origin/development e87e4ef3, worktree, sandbox.

- `pnpm run typecheck`: exit 0.
- `pnpm run build:harness`: exit 0.
- `pnpm test`: exit 1. 5540 passed, 1 failed, 6 skipped. The failure is a known flake:
  - `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 > records supervisor PID in slack.owner.lock and releases it on SIGHUP (signal timing under load).

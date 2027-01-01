# Baseline

Commit `a928c5931`, development Hand, Node 22. Install, type check and build exit 0. `pnpm test:scripts`: 5575 passed, 13 skipped, 7 failed.

All 7 failures are in `.agro/scripts/__tests__/herdr-default.test.ts`, which needs `zsh`. The Hand has no `zsh`. CI installs it.

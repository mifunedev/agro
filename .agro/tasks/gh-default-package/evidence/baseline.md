# Baseline

Branch `feat/1719-gh-default-package` at `593fc992` (base `development` `091d49f0`).
Command: `agro run -- bash -lc 'pnpm install --frozen-lockfile; pnpm typecheck; pnpm vitest run'` (host, ephemeral container `ghcr.io/mifunedev/agro:0.43.0`).

- `pnpm typecheck`: exit 0.
- `pnpm vitest run`: exit 1. 2 failed, 4095 passed, 6 skipped (130 files).

Baseline failures:

- `.agro/cli/src/__tests__/invalid-entry.test.ts` > other verbs that target a registry entry > `agro run,--sandbox,old-box,--,true` exits 1 with the error and the remedy and keeps the entry
- `.agro/scripts/__tests__/antigravity-statusline.test.ts` > antigravity-statusline.sh > exists with mode 0755 and passes bash -n

# Baseline

Branch `task/1789-agro-node-noun` at the plan commit, on base `03d80e8a`. The commands run in the sandbox, in the task checkout.

- `pnpm typecheck`: exit 0.
- `pnpm test`: exit 1. 1 failed, 4796 passed, 3 skipped, in 146 files.

Failing test before any story:

- `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox > serves, uploads, isolates, refuses collisions, and cleans only owned sessions. The test reads `startup.log` after `clipboard start` returns non-zero (ENOENT at line 112). The test binds port 3500 in the live sandbox. No story of this task changes the clipboard.

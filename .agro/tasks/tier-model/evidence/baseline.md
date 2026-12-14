# Baseline: tier-model

Branch `feat/1757-tier-model` at `456149ec` (development `ce6588ad` plus the plan commit). Task checkout: `/home/sandbox/harness/.worktrees/feat/1757-tier-model`.

| Command | Exit | Result |
|---|---|---|
| `pnpm typecheck` | 0 | clean |
| `pnpm build` | 0 | clean |
| `pnpm test` | 0 | 138 files passed; 4458 tests passed, 2 skipped |
| `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` | 0 | 33 passed |

Failing tests at baseline: none.

Docker resources that exist before the task (never delete): containers `agro-sbx-local`, `agro-hand-mifune`, `pgadmin`; volumes include `agro-sbx-local_workspace`, `agro-hand-mifune`, `mifunetu-home`, `oh-sbx-local_workspace`; networks include `agro-hands`. The full lists are in `evidence/pre-docker.txt` (3 containers, 100 volumes).

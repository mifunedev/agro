# Baseline (#1898)

The advisor ran the checks on the plan commit, before the first story.

| Command | Exit |
|---|---:|
| `pnpm run typecheck` | 0 |
| `pnpm run build` | 0 |
| `pnpm test` | 1 |

`pnpm test`: 5575 passed, 13 skipped, 7 failed. All 7 failures are in `.agro/scripts/__tests__/herdr-default.test.ts`.

`ste-check.sh` findings: `agro/SKILL.md` 2, `agro/references/node.md` 0, `delegate/SKILL.md` 4, `supervisor/SKILL.md` 0.

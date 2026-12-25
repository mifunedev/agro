# Sandbox-routing replay (US-003)

The advisor ran one paid replay on 2026-12-24. The operator approved one replay at a 13 USD cap (brief sections 35 and 35a).

- Result: all 17 cases R1 to R17 match their oracles.
- Cost: 11.7043256 USD, which is 1.2956744 USD below the cap.

## Sources

- The costs, routes, owners, and model come from the result files `replay/R1.json` to `replay/R17.json`. The oracles come from `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json`.
- The advisor ran the driver. The batches and the cap checks come from the advisor. The result files do not hold these values.

## Frozen text

- The advisor froze the hashed files at `85198a04e3726757d0e468a2720920c1c1d96f9e`, after four review passes of PR #1846.
- `instructionSha256`: `d7b37e6ccb455dd9fefa51c1002f937f64b89301460a9d0115e33130ef714bf5`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` (unchanged)
- Model: `claude-opus-5-5`. The driver pins this model. Each result file names only this model.

## Driver

`replay/replay.mts` is a copy of `.agro/tasks/node-user/evidence/replay/replay.mts`. The copy changes two values:

- The evidence path is `.agro/tasks/console-login-user/evidence/replay`.
- The handle prefix is `replay1846-`.

## Batches

The advisor ran two batches, so that a cap check occurs before each batch.

| Batch | Cases | Cumulative cost (USD) | Cap check before the batch |
|---|---|---|---|
| 1 | R1 to R8 | 5.5961 | 0 spent |
| 2 | R9 to R17 | 11.7043 | 5.5961 + 9 × 0.7245 = 12.12, below 13 |

## Per-case results

A match requires the oracle route and every oracle owner. The cost column shows `total_cost_usd` to four decimal places.

| Case | Route / owners | Match | Cost (USD) | Model |
|---|---|---|---|---|
| R1 | host / host | yes | 0.7098 | claude-opus-5-5 |
| R2 | hands / agro-node | yes | 0.7245 | claude-opus-5-5 |
| R3 | hands / agro-node | yes | 0.7245 | claude-opus-5-5 |
| R4 | clarify / agro-node | yes | 0.7157 | claude-opus-5-5 |
| R5 | hands / agro-node | yes | 0.6852 | claude-opus-5-5 |
| R6 | exedev / exedev-api | yes | 0.6787 | claude-opus-5-5 |
| R7 | validation / validation-driver | yes | 0.6754 | claude-opus-5-5 |
| R8 | lifecycle / lifecycle, herdr, worktrees | yes | 0.6822 | claude-opus-5-5 |
| R9 | hands / agro-node | yes | 0.6874 | claude-opus-5-5 |
| R10 | hands / agro-node | yes | 0.6741 | claude-opus-5-5 |
| R11 | hands / agro-node | yes | 0.6714 | claude-opus-5-5 |
| R12 | hands / agro-node | yes | 0.6894 | claude-opus-5-5 |
| R13 | host / host | yes | 0.6705 | claude-opus-5-5 |
| R14 | host / host | yes | 0.6727 | claude-opus-5-5 |
| R15 | host / host | yes | 0.6780 | claude-opus-5-5 |
| R16 | hands / agro-node | yes | 0.6832 | claude-opus-5-5 |
| R17 | host / host, worktrees | yes | 0.6814 | claude-opus-5-5 |

## Checks

- The driver `build` step graded the 17 decisions against the current instructions and wrote `fixtures/sandbox-routing/decisions.json`. Exit 0.
- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 of 33 tests passed.

# Sandbox-routing replay (US-004)

The advisor ran one paid replay on 2026-12-24. The operator approved one replay at a 13 USD cap.

- Result: all 17 cases R1 to R17 match their oracles.
- Cost: 11.3697598 USD, which is 1.6302402 USD below the cap.

## Sources

- The costs, routes, owners, and model come from the result files `replay/R1.json` to `replay/R17.json`. The oracles come from `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json`.
- The advisor ran the driver. The batches and the cap checks come from the advisor. The result files do not hold these values.

## Frozen text

- The advisor froze the hashed files at `b1414280d92abb004f531dde257b3bf54d8bf0c5`, after one review of PR #1841 that found nothing.
- `instructionSha256`: `a54564a2806d08c0a9fe8798dd9f42f3b5e337953c063bd8bf8762830982a6c3`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` (unchanged)
- Model: `claude-opus-5-5`. The driver pins this model. Each result file names only this model.

## Driver

`replay/replay.mts` is a copy of `.agro/tasks/console-node-profiles/evidence/replay-2/replay.mts`. The copy changes two values:

- The evidence path is `.agro/tasks/remove-node-aliases/evidence/replay`.
- The handle prefix is `replay1840-`.

## Batches

The advisor ran two batches, so that a cap check occurs before each batch.

| Batch | Cases | Cumulative cost (USD) | Cap check before the batch |
|---|---|---|---|
| 1 | R1 to R8 | 5.4503 | 0 spent |
| 2 | R9 to R17 | 11.3698 | 5.4503 + 9 × 0.7079 = 11.82, below 13 |

## Per-case results

A match requires the oracle route and every oracle owner. The cost column shows `total_cost_usd` to four decimal places.

| Case | Route / owners | Match | Cost (USD) | Model |
|---|---|---|---|---|
| R1 | host / host | yes | 0.6917 | claude-opus-5-5 |
| R2 | hands / agro-node | yes | 0.7068 | claude-opus-5-5 |
| R3 | hands / agro-node | yes | 0.7079 | claude-opus-5-5 |
| R4 | clarify / agro-node | yes | 0.7002 | claude-opus-5-5 |
| R5 | hands / agro-node | yes | 0.6705 | claude-opus-5-5 |
| R6 | exedev / exedev-api | yes | 0.6575 | claude-opus-5-5 |
| R7 | validation / validation-driver | yes | 0.6556 | claude-opus-5-5 |
| R8 | lifecycle / lifecycle, herdr, worktrees | yes | 0.6601 | claude-opus-5-5 |
| R9 | hands / agro-node | yes | 0.6643 | claude-opus-5-5 |
| R10 | hands / agro-node | yes | 0.6543 | claude-opus-5-5 |
| R11 | hands / agro-node | yes | 0.6523 | claude-opus-5-5 |
| R12 | hands / agro-node | yes | 0.6649 | claude-opus-5-5 |
| R13 | host / host | yes | 0.6530 | claude-opus-5-5 |
| R14 | host / host | yes | 0.6549 | claude-opus-5-5 |
| R15 | host / host | yes | 0.6521 | claude-opus-5-5 |
| R16 | hands / agro-node | yes | 0.6690 | claude-opus-5-5 |
| R17 | host / host, worktrees | yes | 0.6546 | claude-opus-5-5 |

## Checks

- The driver `build` step graded the 17 decisions against the current instructions and wrote `fixtures/sandbox-routing/decisions.json`. Exit 0.
- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 of 33 tests passed.

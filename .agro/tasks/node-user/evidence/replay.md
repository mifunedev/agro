# Sandbox-routing replay (US-006)

The advisor ran one paid replay on 2026-12-24. The operator approved one replay at a 13 USD cap (decision 33, item 6).

- Result: all 17 cases R1 to R17 match their oracles.
- Cost: 11.5790592 USD, which is 1.4209408 USD below the cap.

## Sources

- The costs, routes, owners, and model come from the result files `replay/R1.json` to `replay/R17.json`. The oracles come from `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json`.
- The advisor ran the driver. The batches and the cap checks come from the advisor. The result files do not hold these values.

## Frozen text

- The advisor froze the hashed files at `317793cbe00a4d87e22835eeb380d9dabcf4d828`, after the review rounds of PR #1843.
- `instructionSha256`: `b85e8c93a2332d6b3700eef1c02c115bde103bbd227121502cc2773bfc4db192`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` (unchanged)
- Model: `claude-opus-5-5`. The driver pins this model. Each result file names only this model.

## Driver

`replay/replay.mts` is a copy of `.agro/tasks/remove-node-aliases/evidence/replay/replay.mts`. The copy changes two values:

- The evidence path is `.agro/tasks/node-user/evidence/replay`.
- The handle prefix is `replay1842-`.

## Batches

The advisor ran two batches, so that a cap check occurs before each batch.

| Batch | Cases | Cumulative cost (USD) | Cap check before the batch |
|---|---|---|---|
| 1 | R1 to R8 | 5.5491 | 0 spent |
| 2 | R9 to R17 | 11.5791 | 5.5491 + 9 × 0.7202 = 12.03, below 13 |

## Per-case results

A match requires the oracle route and every oracle owner. The cost column shows `total_cost_usd` to four decimal places.

| Case | Route / owners | Match | Cost (USD) | Model |
|---|---|---|---|---|
| R1 | host / host | yes | 0.7058 | claude-opus-5-5 |
| R2 | hands / agro-node | yes | 0.7130 | claude-opus-5-5 |
| R3 | hands / agro-node | yes | 0.7202 | claude-opus-5-5 |
| R4 | clarify / agro-node | yes | 0.7122 | claude-opus-5-5 |
| R5 | hands / agro-node | yes | 0.6783 | claude-opus-5-5 |
| R6 | exedev / exedev-api | yes | 0.6692 | claude-opus-5-5 |
| R7 | validation / validation-driver | yes | 0.6717 | claude-opus-5-5 |
| R8 | lifecycle / lifecycle, herdr, worktrees | yes | 0.6789 | claude-opus-5-5 |
| R9 | hands / agro-node | yes | 0.6813 | claude-opus-5-5 |
| R10 | hands / agro-node | yes | 0.6621 | claude-opus-5-5 |
| R11 | hands / agro-node | yes | 0.6623 | claude-opus-5-5 |
| R12 | hands / agro-node | yes | 0.6753 | claude-opus-5-5 |
| R13 | host / host | yes | 0.6638 | claude-opus-5-5 |
| R14 | host / host | yes | 0.6665 | claude-opus-5-5 |
| R15 | host / host | yes | 0.6663 | claude-opus-5-5 |
| R16 | hands / agro-node | yes | 0.6790 | claude-opus-5-5 |
| R17 | host / host, worktrees | yes | 0.6732 | claude-opus-5-5 |

## Checks

- The driver `build` step graded the 17 decisions against the current instructions and wrote `fixtures/sandbox-routing/decisions.json`. Exit 0.
- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 of 33 tests passed.

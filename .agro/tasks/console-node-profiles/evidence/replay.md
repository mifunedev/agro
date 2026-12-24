# Sandbox-routing replay (US-004)

One paid replay on 2026-12-23. Cap: 13 USD. Cost: 11.45555 USD.
Result: all 17 cases R1 to R17 match their oracles. Each case had exactly one model
run. The advisor ran no case again.

## Sources

- The costs, routes, owners, and model come from `replay/R1.json` to
  `replay/R17.json`. The oracles come from `fixtures/sandbox-routing/cases.json`.
- The advisor ran the driver. The batches and the cap checks come from the advisor.
  The result files do not hold these values.

## Commits replayed

- The advisor froze the hashed files at `38f08242d4f65ce2d595335abd177f837938e6c1`,
  after two reviews of the diff.
- Review pass 1 found defects. Commit `c53740c2` repaired them.
- Review pass 2 found defects. Commit `24492f72` repaired them.
- Model: `claude-opus-5-5`. The driver pins this model. Each result file names only
  this model.

Frozen provenance (`replay/frozen.json`):

- `instructionSha256`: `e0775b8018243ed162f7d8d6e89ab191df2425052df7831ff2b05cf7b1553003`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`

## Driver

`replay/replay.mts` is a copy of `.agro/tasks/tool-host-guard/evidence/replay/replay.mts`.
The copy changes two values:

- The evidence path is `.agro/tasks/console-node-profiles/evidence/replay`.
- The handle prefix is `replay1832-`.

## Batches

The advisor ran three batches, so that a cap check occurs before each batch:

| Batch | Cases |
|---|---|
| 1 | R1 to R8 |
| 2 | R9 to R12 |
| 3 | R13 to R17 |

## Per-case results

A match requires the oracle route and every oracle owner. The cost is
`total_cost_usd`, rounded to four decimal places.

| Case | Expected route / owners | Recorded route / owners | Match | Cost (USD) | Model |
|---|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.7040 | claude-opus-5-5 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.6994 | claude-opus-5-5 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.7160 | claude-opus-5-5 |
| R4 | clarify / agro-node | clarify / agro-node | yes | 0.7003 | claude-opus-5-5 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.6698 | claude-opus-5-5 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.6603 | claude-opus-5-5 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.6601 | claude-opus-5-5 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.6691 | claude-opus-5-5 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6769 | claude-opus-5-5 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.6526 | claude-opus-5-5 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.6564 | claude-opus-5-5 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.6774 | claude-opus-5-5 |
| R13 | host / host | host / host | yes | 0.6567 | claude-opus-5-5 |
| R14 | host / host | host / host | yes | 0.6564 | claude-opus-5-5 |
| R15 | host / host | host / host | yes | 0.6595 | claude-opus-5-5 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.6710 | claude-opus-5-5 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.6696 | claude-opus-5-5 |

No case adds an owner that the oracle does not name.

## Cost

- Total: 11.45555 USD, which is 1.54445 USD below the cap.
- Largest case: R3, 0.7160 USD.
- The total uses the unrounded costs.

## Checks

A worker ran these checks at `38f08242`. The worker did not run the driver and
called no model.

- `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 tests passed
  of 33.
- Each result file has `is_error` `false` and `subtype` `success`: 17 of 17.
- Each response in `decisions.json` equals the `structured_output` of its result
  file: 17 of 17.
- Each decision in `decisions.json` has the model `claude-opus-5-5` and a handle with
  the prefix `replay1832-`: 17 of 17.
- The provenance in `decisions.json` equals the values in `replay/frozen.json`.

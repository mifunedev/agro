# Sandbox-routing replay (US-002)

The advisor ran one paid replay on 2026-12-23.

- Cap: 13 USD. Cost: 11.4551152 USD.
- All 17 cases R1 to R17 match their oracles. No case needed a rerun.

## Sources

- The costs, routes, owners, and model come from the result files `R1.json` to
  `R17.json` in `replay/`. The oracles come from `fixtures/sandbox-routing/cases.json`.
- The advisor ran the driver. The batches and the cap checks come from the advisor.
  The result files do not hold these values.

## Commits replayed

- Commit `00e9cd53` adds the line "A brain token cannot create `--profile brain`;
  use `--operator`." to `docs/lifecycle-commands.md`, a hashed file.
- The advisor reviewed the US-001 diff at `00e9cd53`. The review found no defect.
- The advisor froze the hashed files at `8aeda5a86ca99197d20bcf72af557d90a9923919`,
  after that review. The hashed files did not change after the freeze.
- Model: `claude-opus-5-5`. The driver pins this model. Each result file names only
  this model.

Frozen provenance (`replay/frozen.json`):

- `instructionSha256`: `fb03c6537fe21b0989d5cbd7d2e0d189d7169e0c45f9cb2975c1a3c4c84bb8ea`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`
  (the same value as in the console-node-profiles replays). The SHA-256 of
  `cases.json` is this value.

## Driver

`replay/replay.mts` is a copy of `.agro/tasks/tool-host-guard/evidence/replay/replay.mts`.
`diff` shows that the copy changes two values only:

- The evidence path is `.agro/tasks/brain-token-line/evidence/replay`.
- The handle prefix is `replay1834-`.

## Batches

The advisor ran two batches, so that a cap check occurs before each batch:

| Batch | Cases |
|---|---|
| 1 | R1 to R8 |
| 2 | R9 to R17 |

## Per-case results

A match requires the oracle route and every oracle owner. The cost is
`total_cost_usd`, rounded to four decimal places.

| Case | Expected route / owners | Recorded route / owners | Match | Cost (USD) | Model |
|---|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.6939 | claude-opus-5-5 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.7150 | claude-opus-5-5 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.7095 | claude-opus-5-5 |
| R4 | clarify / agro-node | clarify / agro-node, lifecycle | yes | 0.7062 | claude-opus-5-5 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.6724 | claude-opus-5-5 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.6625 | claude-opus-5-5 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.6651 | claude-opus-5-5 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.6660 | claude-opus-5-5 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6811 | claude-opus-5-5 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.6527 | claude-opus-5-5 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.6557 | claude-opus-5-5 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.6692 | claude-opus-5-5 |
| R13 | host / host | host / host | yes | 0.6559 | claude-opus-5-5 |
| R14 | host / host | host / host | yes | 0.6576 | claude-opus-5-5 |
| R15 | host / host | host / host, worktrees | yes | 0.6608 | claude-opus-5-5 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.6664 | claude-opus-5-5 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.6652 | claude-opus-5-5 |

Two cases add an owner that the oracle does not name: R4 adds `lifecycle`, and R15
adds `worktrees`. The match rule in the driver and in `gradeDecisions` requires
each oracle owner and accepts an added owner. Thus both cases match.

## Cost

- Total: 11.4551152 USD, which is 1.5448848 USD below the cap.
- Largest case: R2, 0.7150 USD.
- The total uses the unrounded costs.

## Checks

A worker ran these checks at `8aeda5a8`. The worker did not run the driver and
called no model.

- `decisions.json` holds the new provenance. Its provenance equals the values in
  `replay/frozen.json`.
- `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 tests passed
  of 33. Exit 0.
- Each result file has `is_error` `false` and `subtype` `success`: 17 of 17.
- Each recorded route and owner set satisfies its oracle in `cases.json`: 17 of 17.
- Each response in `decisions.json` equals the `structured_output` of its result
  file: 17 of 17.
- Each decision in `decisions.json` has the model `claude-opus-5-5` and a handle with
  the prefix `replay1834-`: 17 of 17.
- The advisor table `replay1834-table.tsv` agrees with the result files for each
  route, owner set, cost, and model.

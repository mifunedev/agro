# Sandbox-routing replay (US-004)

One paid replay on 2026-12-19 (local time, UTC-7). Cap: 12 USD. Cost: 11.402507 USD.
Result: all 17 cases R1 to R17 match their oracles. Each case had exactly one model
run. One part failed before a model call started, and a second start completed the part.

## Sources

- The costs, routes, owners, and model come from `replay/R1.json` to
  `replay/R17.json`. The oracles come from `fixtures/sandbox-routing/cases.json`.
- The advisor ran the driver. The run commits, the exit statuses, the failure text,
  the operator approval, and the cap checks come from the advisor. The result files
  do not hold these values.

## Commits replayed

- `freeze` and R1 to R8 ran at `3663f07e`. R9 to R17 and `build` ran at `c3ee580f`.
- `git diff --exit-code 3663f07e c3ee580f` on the nine hashed files and `cases.json`
  exits 0. The two commits hold the same replayed text.
- Model: `claude-opus-5-5`. Each result file names only this model.
- CLI: Claude Code 2.1.353. Runtime: node v24.22.1 for each step, `freeze` included.

Frozen provenance (`replay/frozen.json`):

- `instructionSha256`: `74c1c2d16bca4bd002afb48795c46b11a21f3fa738bdf96c373c8cc71a1efde6`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`

## Commands

The advisor ran `replay/replay.mts` with these arguments, in this order:

| Driver arguments | Exit status |
|---|---|
| `freeze` | 0 |
| `run 1 4` | 0 |
| `run 5 8` | 0 |
| `run 9 12` | 1 |
| `run 9 12`, after the operator approval | 0 |
| `run 13 16` | 0 |
| `run 17 17` | 0 |
| `build` | 0 |

## Failed part

The first `run 9 12` failed for R9 to R12 with this message:

```text
timeout: failed to run command 'claude': No such file or directory
```

No model call started, and the cost was 0 USD. The driver left four empty result
files. The cause is not known. The advisor stopped and set the status `blocked`.
The operator approved the deletion of the four empty files and the completion of
R9 to R17.

## Per-case results

A match requires the oracle route and every oracle owner. The cost is
`total_cost_usd`, rounded to six decimal places.

| Case | Expected route / owners | Recorded route / owners | Match | Cost (USD) |
|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.687967 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.704765 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.705838 |
| R4 | clarify / agro-node | clarify / agro-node | yes | 0.697298 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.683160 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.663917 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.669724 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.671471 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.672371 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.654523 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.653897 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.664347 |
| R13 | host / host | host / host | yes | 0.650688 |
| R14 | host / host | host / host | yes | 0.652778 |
| R15 | host / host | host / host | yes | 0.651002 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.662909 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.655852 |

No case adds an owner that the oracle does not name.

## Cost

Before each part, the advisor checked the running sum plus the next case count
multiplied by the largest case cost against the cap. The projections below are
computed from the result files.

| Part | Projection before the part (USD) | Running sum after the part (USD) |
|---|---|---|
| R1 to R4 | no earlier case in this replay | 2.795868 |
| R5 to R8 | 5.619218 | 5.484139 |
| R9 to R12 | 8.307489 | 8.129278 |
| R13 to R16 | 10.952629 | 10.746655 |
| R17 | 11.452493 | 11.402507 |

- Total: 11.402507 USD, which is 0.597493 USD below the cap.
- Largest case: R3, 0.705838 USD.
- The sums use the unrounded costs.

## Checks

A worker ran these checks at `590cf94d`. The worker did not run the driver and
called no model.

- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 tests
  passed of 33.
- Each result file has `is_error` `false` and `subtype` `success`: 17 of 17.
- Each response in `decisions.json` equals the `structured_output` of its result
  file: 17 of 17.
- The provenance in `decisions.json` equals the values in `replay/frozen.json`.

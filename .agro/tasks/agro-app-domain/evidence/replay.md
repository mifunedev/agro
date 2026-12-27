# Sandbox-routing replay (#1867)

The operator approved one paid replay at a 13 USD cap on 2026-12-26.

## Estimate before the run

- The frozen files of this replay hold 197,675 bytes. The replay of #1864 held 194,313 bytes and cost 12.3828 USD.
- The estimate uses the costliest earlier replay, replay 1 of #1862: 12.5743 USD for 193,605 bytes, with 0.7739 USD for its largest case.
- The byte ratio gives about 12.84 USD in total and about 0.790 USD for the largest case. The replay of #1864 gives about 12.60 USD. Each estimate is below 13 USD, so the advisor runs the replay.
- The advisor runs four batches. Before each batch, the spent cost plus the largest observed case for each case that remains must stay at or below 13 USD.

## Frozen text

- The advisor froze the hashed files at `6eb910e0caab14ad93957f198aaa54349fb4623c`, after the code review of #1867 and the repair of its finding.
- `instructionSha256`: `28b7c6ec11ac3154ce895d0bea85f3e272d3f47fedf0f7ba860a2a257fa1515d`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` (unchanged)
- Model: `claude-opus-5-5`. The driver pins this model. Each result file names only this model.
- `replay/replay.mts` is a copy of the #1862 driver with a new evidence path and the handle prefix `replay1867-`.

## Batches

| Batch | Cases | Cumulative cost (USD) | Worst case for all 17 cases before the batch (USD) |
|---|---|---|---|
| 1 | R1 to R4 | 2.9730 | estimate 12.84 |
| 2 | R5 to R8 | 5.9369 | 12.78 |
| 3 | R9 to R12 | 8.9166 | 12.73 |
| 4 | R13 to R17 | 12.6189 | 12.76 |

## Result

- All 17 cases match their oracles: each route is the oracle route, and each oracle owner is present.
- The costliest case is R9, at 0.7686 USD. Each `replay/R<n>.json` holds its own route, owners, and cost.
- Total cost: 12.6189 USD, which is 0.3811 USD below the cap.
- The driver `build` step rebuilt `fixtures/sandbox-routing/decisions.json`.

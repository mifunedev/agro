# Sandbox-routing replay (#1871)

The operator approved one paid replay at a 14 USD cap on 2026-12-27.

## Estimate before the run

- The frozen files hold 202,890 bytes. The replay of #1867 held 197,675 bytes and cost 12.6189 USD. The byte ratio gives about 12.95 USD.
- Before each batch, the spent cost plus the largest observed case for each case that remains must stay at or below 14 USD. The first batch used 0.79 USD for the largest case.

## Frozen text

- The advisor froze the hashed files at `cfa7b023`, after the last grading round and the code review of `a803e6ba`.
- `instructionSha256`: `5bb34e6c1d60f0ac4f42c234561005c151681b1a6c47fc8c978175829663b495`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` (unchanged)
- Model: `claude-opus-5-5`. The driver pins this model.
- `replay/replay.mts` is a copy of the #1867 driver with a new evidence path and the handle prefix `replay1871-`.

## Batches

| Batch | Cases | Cumulative cost (USD) | Worst case for all 17 cases before the batch (USD) |
|---|---|---|---|
| 1 | R1 to R4 | 3.1750 | 13.43 |
| 2 | R5 to R8 | 6.2022 | 13.66 |
| 3 | R9 to R12 | 9.2271 | 13.46 |
| 4 | R13 to R17 | 13.0082 | 13.26 |

## Result

- All 17 cases match their oracles.
- Total cost: 13.0082 USD, which is 0.9918 USD below the cap. The costliest case cost 0.8062 USD.
- An earlier start stopped before the first case, because the cost check of the advisor had a defect. That start made no paid call.
- The driver `build` step rebuilt `fixtures/sandbox-routing/decisions.json`.

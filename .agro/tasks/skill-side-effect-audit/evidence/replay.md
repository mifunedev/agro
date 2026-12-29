# Sandbox-routing replay (#1886)

The supervisor directed one paid replay of the 17 cases at a 14 USD cap on 2026-12-28. This record does not claim an approval from the operator.

## Estimate before the run

- The only change in the 13 hashed files since the replay of #1871 is `disable-model-invocation: true` in `.agro/skills/validate-agro/SKILL.md`. The replay of #1871 cost 13.0082 USD.
- Before each batch, the spent cost plus the largest observed case for each case that remains must stay at or below 14 USD. The first batch used 0.81 USD for the largest case.

## Frozen text

- The worker froze the hashed files at `36607f13`.
- `instructionSha256`: `7af9d0d027c7967c950029d16d86f10407a88d1d33d00fa1d3a79a5a4a1d4ce6`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` (unchanged)
- Model: `claude-opus-5-5`. The driver pins this model, the same model as in the replay of #1871.
- `replay/replay.mts` is a copy of the #1871 driver with a new evidence path and the handle prefix `replay1886-`.

## Batches

| Batch | Cases | Cumulative cost (USD) | Worst case for all 17 cases before the batch (USD) |
|---|---|---|---|
| 1 | R1 to R4 | 3.1992 | 13.77 |
| 2 | R5 to R8 | 6.2482 | 13.69 |
| 3 | R9 to R12 | 9.3038 | 13.51 |
| 4 | R13 to R17 | 13.1053 | 13.34 |

## Result

- All 17 cases match their oracles.
- Total cost: 13.1053 USD, which is 0.8947 USD below the cap. The costliest case cost 0.8069 USD.
- Each case ran one time. No case had an error or a timeout.
- The driver `build` step rebuilt `fixtures/sandbox-routing/decisions.json`.

## Limit

The driver uses `--disable-slash-commands` and gives the files as text to read. The replay measures the routing decisions that the model makes from the text. The replay does not measure whether the Skill tool can start `validate-agro`.

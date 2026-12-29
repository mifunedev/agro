# Sandbox-routing replays (#1892)

Two paid replays ran. The second one covers the final text. Both had 17 of 17 matches.

## Second replay: the final text

The operator approved one more replay with a cap of 15 USD, because round 5 changed the hashed docs.

- Frozen text: commit `f2d5ba68`. `instructionSha256` is `87a47d2b98ac99d60c859e544cc8b3d745703b4e0d705fbcc8cd31af7d4678f8`. `casesSha256` did not change.
- Model: `claude-opus-5-5`. Parallelism: 4.
- Stop rule: before each batch, the spent cost plus the largest case cost for each open case is at most 15 USD. The largest known cost at the start was 0.8365 USD, from the first replay. The rule did not change during the run.

| Batch | Cases | Projected total before the batch (USD) | Cumulative cost (USD) |
|---|---|---:|---:|
| 1 | R1 to R4 | 14.22 | 3.3228 |
| 2 | R5 to R8 | 14.20 | 6.5185 |
| 3 | R9 to R12 | 14.05 | 9.6869 |
| 4 | R13 to R17 | 13.87 | 13.6295 |

Result: 17 of 17 cases match the oracles. Each case ran one time, with no error and no timeout. The records are in `replay/`.

## First replay: the text of round 3

The records are in `replay/first/`.

The operator approved one paid replay with a cap of 14 USD on 2026-12-29. The supervisor relayed the approval.

- Frozen text: commit `43a607eb`. `instructionSha256` is `faf56566387228cd5362cf546be027b82b288548e7b0399156c3599db90f31cd`. `casesSha256` did not change.
- Model: `claude-opus-5-5`, the same model as in the replay of #1889. Parallelism: 4.
- Changed hashed files in this task: `docs/lifecycle-commands.md` and `agro/references/node.md`.

| Batch | Cases | Cumulative cost (USD) | Projected total before the batch (USD) |
|---|---|---:|---:|
| 1 | R1 to R4 | 3.3187 | 13.84 |
| 2 | R5 to R8 | 6.4886 | 13.69 |
| 3 | R9 to R12 | 9.6619 | 13.66 |
| 4 | R13 to R15 | 12.0286 | 13.64 |
| 5 | R16 and R17 | 13.6229 | 13.63 |

Result: 17 of 17 cases match the oracles. Each case ran one time, with no error and no timeout. The `build` step of `replay/replay.mts` wrote `fixtures/sandbox-routing/decisions.json`.

The advisor changed the stop rule after batch 1. The first rule gave each remaining case the cost of the largest case, and its result was 14.19 USD. The second rule used the cost of each case in the replay of #1889 plus 0.04 USD. It also required that the spent cost plus 0.87 USD for each case of the next batch was at most 14 USD. The cap did not change.

Limit: the replay measures routing decisions from the text. The replay does not start a skill.

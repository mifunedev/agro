# Sandbox-routing replay (#1889)

The operator approved one paid replay of about 13 USD on 2026-12-28. The supervisor relayed the approval.

- Frozen text: commit `b29a3704`. `instructionSha256` is `cb1eb5ee48c77db815cfcee170ce0d9720fdbc72a8fa0637301878e009c0de54`. `casesSha256` did not change.
- Model: `claude-opus-5-5`, the same model as in the replay of #1886. Parallelism: 4.
- Changed hashed files since that replay: `agro/SKILL.md`, `agro/references/harness.md`, and `agro/references/tool.md`.
- Rule before each batch: the spent cost plus the largest case for each case that remains is at most 14 USD.

| Batch | Cases | Cumulative cost (USD) | Worst case before the batch (USD) |
|---|---|---:|---:|
| 1 | R1 to R4 | 3.1976 | 13.77 |
| 2 | R5 to R8 | 6.2374 | 13.78 |
| 3 | R9 to R12 | 9.2710 | 13.57 |
| 4 | R13 to R17 | 13.0498 | 13.34 |

Result: 17 of 17 cases match the oracles. Each case ran one time, with no error and no timeout. The `build` step of `replay/replay.mts` wrote `fixtures/sandbox-routing/decisions.json`.

Limit: the replay measures routing decisions from the text. The replay does not start a skill.

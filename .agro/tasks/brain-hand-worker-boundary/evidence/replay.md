# Sandbox-routing replay (#1898)

The operator approved one replay of the 17 cases. Each case ran one time, with no error and no timeout.

- Frozen text: commit `d8e67c58edc4f44f67a92d5d5dd17e1ae6ff326b`.
- `instructionSha256`: `69cba7e2b1f55ad76385969948c1c71cfef035ac9f1b0ffaa00343aeb31e0c67`.
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`.
- Model: `claude-opus-5-5`. Parallelism: 4.
- Result: 17 of 17 cases match the oracles.
- Cost: 13.8105 USD, the sum of `total_cost_usd` in the 17 record files. The run used a subscription login, so this value is the equivalent cost that the CLI reports.

The records are in `replay/`. The `build` step of `replay/replay.mts` wrote `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json`.

Limit: the replay measures routing decisions from the text. The replay does not start a skill.

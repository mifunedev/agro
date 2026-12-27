# Sandbox-routing replay (US-004)

The advisor ran two paid replays on 2026-12-26. The operator approved each replay at a 13 USD cap.

- Replay 1 (brief §§ 41, 42, and 46): all 17 cases R1 to R17 match their oracles. Cost: 12.5743 USD, which is 0.4257 USD below the cap.
- Replay 2 (brief § 48.3): all 17 cases R1 to R17 match their oracles. Cost: 12.1674 USD, which is 0.8326 USD below the cap. The section [Replay 2](#replay-2-brief--483) records this run.
- Total cost of the replays of #1862: 24.7417 USD.

The sections before [Replay 2](#replay-2-brief--483) record replay 1.

## Estimate before the run (brief § 46.2)

- The last replay (#1846) cost 11.7043 USD for 182,532 bytes of hashed files. A fit of its 17 result files gives these rates: about 7.95e-6 USD for each cache-write token and about 2.0e-5 USD for each output token. Each cache-read token costs 0.1 of the write rate.
- The frozen files of this replay hold 193,605 bytes, 6.07 % more. The cause is the four new reference files and the changed `SKILL.md`, `providers.md`, and `docs/lifecycle-commands.md`.
- The estimate scaled the cache tokens by 1.0607: about 12.4 USD in total and about 0.77 USD for the largest case. The estimate is below 13 USD, so the advisor ran the replay.

## Frozen text

- The advisor froze the hashed files at `3e5874211e2aa4f68f9ee01fb5bec7be69bc99d7`, after the review pass of PR #1862 and the repair of its finding.
- `instructionSha256`: `94bf7e9a7d8dd32f755a4ecd506e8df5a5d5cf537ba8d928b7be9a60429e5c1a`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` (unchanged)
- `instructionFiles`: 13 files, the 9 earlier files and `.agro/skills/agro/references/gateway.md`, `harness.md`, `tool.md`, and `workspace.md`.
- Model: `claude-opus-5-5`. The driver pins this model. Each result file names only this model.

## Driver

`replay/replay.mts` is a copy of `.agro/tasks/console-login-user/evidence/replay/replay.mts`. The copy changes two values:

- The evidence path is `.agro/tasks/agro-skill-other-verbs/evidence/replay`.
- The handle prefix is `replay1862-`.

## Batches

The advisor ran two batches, so that a cap check occurs before each batch.

| Batch | Cases | Cumulative cost (USD) | Cap check before the batch |
|---|---|---|---|
| 1 | R1 to R8 | 6.0016 | 0 spent; estimate 12.4 |
| 2 | R9 to R17 | 12.5743 | 6.0016 + 9 × 0.7739 = 12.97, below 13 |

## Per-case results

A match requires the oracle route and every oracle owner. The cost column shows `total_cost_usd` to four decimal places.

| Case | Route / owners | Match | Cost (USD) | Model |
|---|---|---|---|---|
| R1 | host / host | yes | 0.7675 | claude-opus-5-5 |
| R2 | hands / agro-node | yes | 0.7704 | claude-opus-5-5 |
| R3 | hands / agro-node | yes | 0.7739 | claude-opus-5-5 |
| R4 | clarify / agro-node | yes | 0.7666 | claude-opus-5-5 |
| R5 | hands / agro-node | yes | 0.7371 | claude-opus-5-5 |
| R6 | exedev / exedev-api | yes | 0.7261 | claude-opus-5-5 |
| R7 | validation / validation-driver, exedev-api | yes | 0.7315 | claude-opus-5-5 |
| R8 | lifecycle / lifecycle, herdr, worktrees | yes | 0.7286 | claude-opus-5-5 |
| R9 | hands / agro-node | yes | 0.7422 | claude-opus-5-5 |
| R10 | hands / agro-node | yes | 0.7216 | claude-opus-5-5 |
| R11 | hands / agro-node | yes | 0.7278 | claude-opus-5-5 |
| R12 | hands / agro-node | yes | 0.7347 | claude-opus-5-5 |
| R13 | host / host | yes | 0.7230 | claude-opus-5-5 |
| R14 | host / host, herdr | yes | 0.7331 | claude-opus-5-5 |
| R15 | host / host | yes | 0.7222 | claude-opus-5-5 |
| R16 | hands / agro-node | yes | 0.7367 | claude-opus-5-5 |
| R17 | host / host, worktrees | yes | 0.7314 | claude-opus-5-5 |

## Checks

- The driver `build` step graded the 17 decisions against the frozen instructions and wrote `fixtures/sandbox-routing/decisions.json`. Exit 0.
- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 of 33 tests passed.

## Replay 2 (brief § 48.3)

### Reason

Review pass 3 and the re-review before the freeze found false statements in four hashed reference files: `gateway.md`, `tool.md`, `harness.md`, and `workspace.md`. The reviews also found false statements in `docs/lifecycle-commands.md`. The repairs changed the hashed bytes. The operator approved one second replay at a 13 USD cap (option A).

### Estimate before the run

- The frozen files of this replay hold 194,275 bytes, 0.35 % more than replay 1 (193,605 bytes).
- Replay 1 cost 12.5743 USD, and its largest case cost 0.7739 USD. The estimate scaled these values by the byte ratio: about 12.62 USD in total and about 0.777 USD for the largest case. The estimate is below 13 USD, so the advisor ran the replay.

### Frozen text

- The advisor froze the hashed files at `2359ac240aaa45b736a01ad639c1fb7bb1ce9791`.
- `instructionSha256`: `aa6855072695005735f34ef23aa5ceeb64a104cc8f127c1a6580817e30d76087`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` (unchanged)
- `instructionFiles`: the same 13 files as replay 1.
- Model: `claude-opus-5-5`. Each result file names only this model.

### Driver

`replay2/replay.mts` is a copy of `replay/replay.mts`. The copy changes two values:

- The evidence path is `.agro/tasks/agro-skill-other-verbs/evidence/replay2`.
- The handle prefix is `replay1862b-`.

### Batches

| Batch | Cases | Cumulative cost (USD) | Cap check before the batch |
|---|---|---|---|
| 1 | R1 to R8 | 5.7307 | 0 spent; estimate 12.62 |
| 2 | R9 to R17 | 12.1674 | 5.7307 + 9 × 0.7766 = 12.72, below 13 |

### Per-case results

A match requires the oracle route and every oracle owner. The cost column shows `total_cost_usd` to four decimal places.

| Case | Route / owners | Match | Cost (USD) | Model |
|---|---|---|---|---|
| R1 | host / host | yes | 0.7115 | claude-opus-5-5 |
| R2 | hands / agro-node | yes | 0.7117 | claude-opus-5-5 |
| R3 | hands / agro-node | yes | 0.7204 | claude-opus-5-5 |
| R4 | clarify / agro-node | yes | 0.7215 | claude-opus-5-5 |
| R5 | hands / agro-node | yes | 0.7253 | claude-opus-5-5 |
| R6 | exedev / exedev-api | yes | 0.7065 | claude-opus-5-5 |
| R7 | validation / validation-driver, exedev-api | yes | 0.7094 | claude-opus-5-5 |
| R8 | lifecycle / lifecycle, herdr, worktrees | yes | 0.7243 | claude-opus-5-5 |
| R9 | hands / agro-node | yes | 0.7314 | claude-opus-5-5 |
| R10 | hands / agro-node | yes | 0.7040 | claude-opus-5-5 |
| R11 | hands / agro-node | yes | 0.7013 | claude-opus-5-5 |
| R12 | hands / agro-node | yes | 0.7154 | claude-opus-5-5 |
| R13 | host / host | yes | 0.7044 | claude-opus-5-5 |
| R14 | host / host | yes | 0.7116 | claude-opus-5-5 |
| R15 | host / host | yes | 0.7057 | claude-opus-5-5 |
| R16 | hands / agro-node | yes | 0.7414 | claude-opus-5-5 |
| R17 | host / host, worktrees | yes | 0.7214 | claude-opus-5-5 |

### Result

- All 17 cases match their oracles.
- Total cost: 12.1674 USD, which is 0.8326 USD below the cap.
- The driver `build` step rebuilt `fixtures/sandbox-routing/decisions.json`.
- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 of 33 tests passed.
- The two approved replays of #1862 cost 24.7417 USD in total.

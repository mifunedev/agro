# Sandbox-routing replay (#1864)

The advisor ran one paid replay on 2026-12-26 under brief § 49.3. The brief allows at most one replay at a 13 USD cap.

## Reason

US-001 changed `docs/lifecycle-commands.md:829`. This file is a hashed routing file, so the change invalidated the frozen decisions.

## Estimate before the run

- The frozen files of this replay hold 194,313 bytes.
- Replay 1 of #1862 was the costlier replay of #1862. It cost 12.5743 USD for 193,605 bytes, and its largest case cost 0.7739 USD.
- The estimate scaled these values by the byte ratio: about 12.62 USD in total and about 0.777 USD for the largest case. The estimate is below 13 USD, so the advisor ran the replay.

## Frozen text

- The advisor froze the hashed files at `1d90a24e910599d86901ebb32a98c509929a1334`.
- `instructionSha256`: `5d0ad873d81b8097114773e7fbfc5aa64719bda6e394936ade7f65b28c59fba5`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` (unchanged)
- `instructionFiles`: 13 files.
- Model: `claude-opus-5-5`. Each result file names only this model.

## Driver

`replay/replay.mts` is a copy of `.agro/tasks/agro-skill-other-verbs/evidence/replay2/replay.mts`. The copy changes two values:

- The evidence path is `.agro/tasks/brain-update-hint/evidence/replay`.
- The handle prefix is `replay1864-`.

## Batches

The advisor ran two batches, so that a cap check occurs before each batch.

| Batch | Cases | Cumulative cost (USD) | Cap check before the batch |
|---|---|---|---|
| 1 | R1 to R8 | 5.8215 | 0 spent; estimate 12.62 |
| 2 | R9 to R17 | 12.3828 | 5.8215 + 9 × 0.7767 = 12.81, below 13 |

## Per-case results

A match requires the oracle route and every oracle owner. The cost column shows `total_cost_usd` to four decimal places.

| Case | Route / owners | Match | Cost (USD) | Model |
|---|---|---|---|---|
| R1 | host / host | yes | 0.7224 | claude-opus-5-5 |
| R2 | hands / agro-node | yes | 0.7296 | claude-opus-5-5 |
| R3 | hands / agro-node | yes | 0.7327 | claude-opus-5-5 |
| R4 | clarify / agro-node | yes | 0.7222 | claude-opus-5-5 |
| R5 | hands / agro-node | yes | 0.7351 | claude-opus-5-5 |
| R6 | exedev / exedev-api | yes | 0.7232 | claude-opus-5-5 |
| R7 | validation / validation-driver, exedev-api | yes | 0.7259 | claude-opus-5-5 |
| R8 | lifecycle / lifecycle, herdr, worktrees | yes | 0.7303 | claude-opus-5-5 |
| R9 | hands / agro-node | yes | 0.7479 | claude-opus-5-5 |
| R10 | hands / agro-node | yes | 0.7222 | claude-opus-5-5 |
| R11 | hands / agro-node | yes | 0.7186 | claude-opus-5-5 |
| R12 | hands / agro-node | yes | 0.7224 | claude-opus-5-5 |
| R13 | host / host | yes | 0.7208 | claude-opus-5-5 |
| R14 | host / host, herdr | yes | 0.7223 | claude-opus-5-5 |
| R15 | host / host | yes | 0.7206 | claude-opus-5-5 |
| R16 | hands / agro-node | yes | 0.7345 | claude-opus-5-5 |
| R17 | host / host, worktrees | yes | 0.7520 | claude-opus-5-5 |

## Result

- All 17 cases match their oracles.
- Total cost: 12.3828 USD, which is 0.6172 USD below the cap.
- The driver `build` step rebuilt `fixtures/sandbox-routing/decisions.json`.
- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 of 33 tests passed.

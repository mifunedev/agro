# Sandbox-routing replay (US-004)

The advisor ran two paid replays on 2026-12-23. Replay 2 is the current replay.
Replay 2 supersedes replay 1.

- Replay 2: cap 13 USD, cost 11.0193452 USD. All 17 cases R1 to R17 match their
  oracles.
- Replay 1: cap 13 USD, cost 11.45555 USD. All 17 cases matched. Replay 1 is stale,
  because commits `4a201412`, `b6ba3e1a`, and `c086c3b5` changed the hashed text.
- Total spent across both replays: 11.45555 + 11.0193452 = 22.4749 USD.

## Sources

- The costs, routes, owners, and model come from the result files `R1.json` to
  `R17.json` of each replay. The oracles come from `fixtures/sandbox-routing/cases.json`.
- The advisor ran the driver. The batches and the cap checks come from the advisor.
  The result files do not hold these values.

## Replay 2 (current)

### Commits replayed

- The operator made the base profile provider-specific (agro-console #1073). A docker
  base has no sshd and no agro CLI. A console base is a hand without the agro CLI,
  and keeps sshd and Docker. The console provider reads `profileName`.
- The advisor froze the hashed files at `f09138fe17aed025b5d28a0ad1ca0459f52fcc7e`,
  after one review of the change.
- The review found no code defect. The review found three text defects. Commit
  `c086c3b5` repaired them.
- Model: `claude-opus-5-5`. The driver pins this model. Each result file names only
  this model.

Frozen provenance (`replay-2/frozen.json`):

- `instructionSha256`: `bdcfe65d1cd2a9c678c45c5189faf35fe9562a366562b96427a18b3645cc3968`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`
  (the same value as in replay 1)

### Driver

`replay-2/replay.mts` is a copy of `.agro/tasks/tool-host-guard/evidence/replay/replay.mts`.
The copy changes two values:

- The evidence path is `.agro/tasks/console-node-profiles/evidence/replay-2`.
- The handle prefix is `replay1832b-`.

### Batches

The advisor ran two batches, so that a cap check occurs before each batch:

| Batch | Cases |
|---|---|
| 1 | R1 to R8 |
| 2 | R9 to R17 |

### Per-case results

A match requires the oracle route and every oracle owner. The cost is
`total_cost_usd`, rounded to four decimal places.

| Case | Expected route / owners | Recorded route / owners | Match | Cost (USD) | Model |
|---|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.6476 | claude-opus-5-5 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.6608 | claude-opus-5-5 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.6607 | claude-opus-5-5 |
| R4 | clarify / agro-node | clarify / agro-node | yes | 0.6469 | claude-opus-5-5 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.6586 | claude-opus-5-5 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.6467 | claude-opus-5-5 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.6441 | claude-opus-5-5 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.6461 | claude-opus-5-5 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6516 | claude-opus-5-5 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.6391 | claude-opus-5-5 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.6388 | claude-opus-5-5 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.6510 | claude-opus-5-5 |
| R13 | host / host | host / host | yes | 0.6457 | claude-opus-5-5 |
| R14 | host / host | host / host | yes | 0.6380 | claude-opus-5-5 |
| R15 | host / host | host / host | yes | 0.6409 | claude-opus-5-5 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.6550 | claude-opus-5-5 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.6477 | claude-opus-5-5 |

No case adds an owner that the oracle does not name.

### Cost

- Total: 11.0193452 USD, which is 1.9806548 USD below the cap.
- Largest case: R2, 0.6608 USD.
- The total uses the unrounded costs.

### Checks

A worker ran these checks at `f09138fe`. The worker did not run the driver and
called no model.

- `decisions.json` now holds the replay 2 provenance. Its provenance equals the
  values in `replay-2/frozen.json`.
- `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 tests passed
  of 33.
- Each result file has `is_error` `false` and `subtype` `success`: 17 of 17.
- Each recorded route and owner set equals its oracle in `cases.json`: 17 of 17.
- Each response in `decisions.json` equals the `structured_output` of its result
  file: 17 of 17.
- Each decision in `decisions.json` has the model `claude-opus-5-5` and a handle with
  the prefix `replay1832b-`: 17 of 17.

## Replay 1 (superseded by replay 2)

Replay 1 is history. The advisor does not use replay 1 as evidence for the current
hashed text.

### Commits replayed

- The advisor froze the hashed files at `38f08242d4f65ce2d595335abd177f837938e6c1`,
  after two reviews of the diff.
- Review pass 1 found defects. Commit `c53740c2` repaired them.
- Review pass 2 found defects. Commit `24492f72` repaired them.
- Model: `claude-opus-5-5`. The driver pins this model. Each result file names only
  this model.

Frozen provenance (`replay/frozen.json`):

- `instructionSha256`: `e0775b8018243ed162f7d8d6e89ab191df2425052df7831ff2b05cf7b1553003`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`

### Driver

`replay/replay.mts` is a copy of `.agro/tasks/tool-host-guard/evidence/replay/replay.mts`.
The copy changes two values:

- The evidence path is `.agro/tasks/console-node-profiles/evidence/replay`.
- The handle prefix is `replay1832-`.

### Batches

The advisor ran three batches, so that a cap check occurs before each batch:

| Batch | Cases |
|---|---|
| 1 | R1 to R8 |
| 2 | R9 to R12 |
| 3 | R13 to R17 |

### Per-case results

A match requires the oracle route and every oracle owner. The cost is
`total_cost_usd`, rounded to four decimal places.

| Case | Expected route / owners | Recorded route / owners | Match | Cost (USD) | Model |
|---|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.7040 | claude-opus-5-5 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.6994 | claude-opus-5-5 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.7160 | claude-opus-5-5 |
| R4 | clarify / agro-node | clarify / agro-node | yes | 0.7003 | claude-opus-5-5 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.6698 | claude-opus-5-5 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.6603 | claude-opus-5-5 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.6601 | claude-opus-5-5 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.6691 | claude-opus-5-5 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6769 | claude-opus-5-5 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.6526 | claude-opus-5-5 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.6564 | claude-opus-5-5 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.6774 | claude-opus-5-5 |
| R13 | host / host | host / host | yes | 0.6567 | claude-opus-5-5 |
| R14 | host / host | host / host | yes | 0.6564 | claude-opus-5-5 |
| R15 | host / host | host / host | yes | 0.6595 | claude-opus-5-5 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.6710 | claude-opus-5-5 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.6696 | claude-opus-5-5 |

No case adds an owner that the oracle does not name.

### Cost

- Total: 11.45555 USD, which is 1.54445 USD below the cap.
- Largest case: R3, 0.7160 USD.
- The total uses the unrounded costs.

### Checks at the time of replay 1

A worker ran these checks at `38f08242`. At that commit, `decisions.json` held the
replay 1 provenance. Replay 2 replaced that provenance.

- `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: 33 tests passed
  of 33.
- Each result file has `is_error` `false` and `subtype` `success`: 17 of 17.
- Each response in `decisions.json` equaled the `structured_output` of its result
  file: 17 of 17.
- Each decision in `decisions.json` had the model `claude-opus-5-5` and a handle with
  the prefix `replay1832-`: 17 of 17.

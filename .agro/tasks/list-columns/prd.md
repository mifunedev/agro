# PRD: Profile and size columns in agro node list (E6)

Status: DRAFT

## User Stories

### US-001: Docker list reads the size and the profile of each node

**Description:** As an operator, I want the docker list to read real limits and mounts so that old nodes also show true values.

**Acceptance Criteria:**

- [ ] `Hand` has an optional field `size`. The docker `list()` sets `size` on each row. The other docker verbs do not set it.
- [ ] `list()` reads the limits and the mounts of all nodes with one `docker container inspect` call. With no node, `list()` makes no inspect call. Tests assert both call counts.
- [ ] A node with the label `agro.hand.spec=n4`, 2 CPUs, and 4 GiB has the size `n4`.
- [ ] A node with the label `agro.hand.spec=n2`, 2 CPUs, and 4 GiB (the old `nN` meaning) has the size `2c/4g`.
- [ ] A node with the label `agro.hand.spec=n4`, 1.5 CPUs, and 1536 MiB (the `--cpus` and `--memory` overrides) has the size `1.5c/1536m`.
- [ ] A node with no valid spec label shows its limits. A node with no readable limits has the size `null`, and the other rows keep their sizes.
- [ ] A node with a profile label keeps that profile. An unlabeled node with a mount at `/var/run/docker.sock` has the profile `brain`. An unlabeled node without that mount has the profile `hand`.
- [ ] An unlabeled node with unreadable mounts has the profile `null`, not `hand`. `list()` still returns that row and the other rows.
- [ ] When the inspect call exits 1 because one node disappeared, `list()` uses the rows that the call printed and returns `ok: true`.
- [ ] `pnpm typecheck` exits 0. `npx vitest run .agro/cli/src/lib/hands/__tests__/docker-provider.test.ts .agro/cli/src/commands/__tests__/hands-docker.test.ts .agro/cli/src/commands/__tests__/hands.test.ts .agro/cli/src/commands/__tests__/shell-hand.test.ts` exits 0.

### US-002: PROFILE and SIZE in the table and the JSON output

**Description:** As an operator, I want `agro node list` to show the profile and the size so that I can tell a brain from a hand.

**Acceptance Criteria:**

- [ ] The text table has the columns `NAME`, `PROVIDER`, `PROFILE`, `SIZE`, and `STATUS`, in that order, with and without `--provider`.
- [ ] A value that a provider does not supply shows `-` in the table and `null` in `--json`. An exe.dev row shows `-` for both columns.
- [ ] A console row shows the profile and the spec name that the console API returns.
- [ ] Each `--json` row of each provider has the keys `profile` and `size`. Each key that exists today, including `spec` and `desc`, keeps its name and its value.
- [ ] `list` still removes the stored descriptions of nodes that an answering provider no longer lists. The existing prune tests pass.
- [ ] The `node` help text names the five columns, the `-` rule, the container-limit form of `SIZE`, and the `--json` keys `profile`, `size`, and `desc`. It does not name a `DESC` column.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]`, `### Changed`, of 250 characters or less, with the issue link.
- [ ] `git diff --name-only origin/development` prints no path under `docs/` and no path under `.agro/skills/`.
- [ ] `pnpm typecheck` and `pnpm build:harness` exit 0. `npx vitest run .agro/cli/src/commands/__tests__ .agro/cli/src/lib/hands/__tests__` exits 0.

### US-003: Manual review evidence

**Description:** As a reviewer, I want a transcript of the built CLI so that I can see the new columns on a real Docker endpoint.

**Acceptance Criteria:**

- [ ] `.agro/tasks/list-columns/evidence/manual-review.md` records each command, its output, and its exit status. Each command uses the entry point `node .agro/cli/dist/agro.js` and an inline `AGRO_HOME` that names a new temp directory.
- [ ] The transcript has `node list --provider docker`, `node list --provider docker --json`, and the listing paragraph of `node --help`.
- [ ] The transcript compares each row with the `docker container inspect` limits, the socket mount, and the labels of that node.
- [ ] The run reads existing nodes only. It creates, changes, and removes no container and no volume. `docker ps -a --filter label=agro.hand=1 --format '{{.Names}} {{.State}}'` prints the same lines before and after.
- [ ] The transcript does not contact console or exe.dev, and it states which cases only the tests prove.

## Summary

`agro node list` prints `NAME`, `PROVIDER`, `STATUS`, and `DESC` (`printHands`, `hands.ts`). The E6 row and § List of `spec-agro.md` set the columns `NAME`, `PROVIDER`, `PROFILE`, `SIZE`, and `STATUS`, and add `profile` and `size` to `--json`.

Verified state at `cadeca41`:

- E2 writes the label `agro.hand.profile`. `profileOf` derives `brain` or `hand` for an unlabeled node from the socket mount. Only E2 and later create a base, and each of these nodes has the label. Thus an unlabeled node is never a base, and the socket mount alone decides the profile.
- `list` runs one mount inspect for each unlabeled node. A failed mount read lists the node as a hand.
- E5 changed the meaning of `nN`. The label holds only the name, also for a node with `--cpus` or `--memory`. Each size of the current table differs from the old meaning (N CPUs and 2N GiB), so a comparison of the container limits with the table finds each old node.
- Console rows already carry `profile` and `spec`. An exe.dev row carries neither.

Approach: one inspect call gives the limits and the mounts of all docker nodes. `SIZE` shows the spec name when the limits match the size table, else the limits.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/provider.ts` | `Hand` | The optional `size` field |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `list`, `describe`, `profileOf`, `mountsOf`, `SIZES`, `LIMITS_FORMAT`, `dockerMemory` | Size and profile of each docker row |
| `.agro/cli/src/commands/hands.ts` | `printHands`, `providerRow`, the listing and docker help text | Table, JSON, help |
| `.agro/cli/src/lib/hands/console-provider.ts` | `toHand` | Read only: the source of the console profile and spec |
| `.agro/cli/src/lib/hands/exedev-provider.ts` | `toHand` | Read only: profile and spec are `null` |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | `fakeDocker`, the list cases | Docker table and JSON |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | the cross-provider list cases | Fan-out table and JSON |
| `.agro/cli/src/commands/__tests__/hands-exedev.test.ts` | the list case | exe.dev table |
| `.agro/cli/src/commands/__tests__/shell-hand.test.ts` | docker lookup through `list` | The shell lookup stays green |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node list` text | Changed | `PROFILE` and `SIZE` added, `DESC` removed |
| `agro node list --json` | Added | The keys `profile` and `size` on each row |
| `agro node --help` | Changed | Listing paragraph |

## Storage

N/A: the change reads labels, limits, and mounts that exist today. It writes no label and no file.

## Architectural Decisions

- The container limits are the source of truth for `SIZE`. The label gives only the name.
- The `--json` key `spec` stays, so scripts keep working. `size` is the display value.
- `agro hands list` is an alias, so it prints the same table.
- `docs/lifecycle-commands.md` and `.agro/skills/agro/` change in task 6a. The skill files have hash-pinned routing evidence, and 6a holds the one approved replay.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | new size, old size, override size, no label, unreadable limits, unreadable mounts, vanished node, call counts | US-001 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | table and JSON of docker rows | US-001, US-002 |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | fan-out table, JSON keys, prune, help | US-002 |
| `.agro/cli/src/commands/__tests__/hands-exedev.test.ts` | `-` in both columns | US-002 |

## Design Principles

- Show measured values. Show `-` for an unknown value, never a guess.
- One inspect call for the list, inside the existing 15-second limit.
- No comments in tracked code (AGENTS.md non-negotiable 5).
- YAGNI: no new flag, no column selection.

## Out of Scope

- `docs/lifecycle-commands.md` and the `/agro` skill (task 6a).
- The new console profile names (console epic, K1).
- Sizes for exe.dev (decision 13).
- A rewrite of the labels of old nodes.

## Open Questions

None. The advisor recorded these recommendations as the answers under the operator approval in brief sections 13 and 14:

1. `DESC`: follow the approved spec and remove the column. `--json` keeps `desc`. The `/agro` skill selects a node by the `DESC` column today, so task 6a must change that step to read `desc` from `agro node list --json`. No release occurs between E6 and 6a.
2. Old `nN` nodes: take the spec proposal and show the limits, for example `2c/4g`.
3. `--cpus` and `--memory` nodes: show the limits, as the E5 plan states.
4. Console profile names: show the value that the API returns.
5. Unreadable mounts of an unlabeled node: show `-`. E2 listed such a node as a hand, and the new column would print that guess as a fact.

## Acceptance Criteria

- [ ] `agro node list` prints the columns `NAME`, `PROVIDER`, `PROFILE`, `SIZE`, and `STATUS`.
- [ ] `agro node list --json` has `profile` and `size` on each row and keeps each existing key.
- [ ] A docker node from before E2 and E5 lists the correct profile and its real limits without a recreate.
- [ ] `pnpm typecheck` and `pnpm build:harness` exit 0, and `npx vitest run` shows only the baseline failures.

## Lessons

1. Claim: review pass 1, finding 2. A stuck container could take the SSH address from healthy nodes. Evidence: the one inspect call ran before the `docker port` calls, also for labeled nodes, and used the whole 15-second limit. Outcome: fixed in this PR (`9703f7b0`). `list` reads the ports first, and the inspect call has a 5-second limit.
2. Claim: review pass 1, finding 1, and the only finding of pass 2. The `/agro` skill (`SKILL.md` lines 76-80) and `docs/lifecycle-commands.md` still name the `DESC` column. Evidence: both files. Outcome: dropped from this PR. The approved spec removes the column (Open Questions, answer 1), and task 6a owns both files and the one routing replay. Task 6a must change the skill step to read `desc` from `agro node list --json`.
3. Claim: an inspect failure shows `-` and prints no reason. Evidence: review pass 1, finding 2. Outcome: dropped. The help states that `-` marks a value that agro cannot read, and the other columns stay correct.
4. Claim: the E2 list showed an unlabeled node with unreadable mounts as a hand. Evidence: the E2 test in `docker-provider.test.ts`. Outcome: fixed in this PR. The list shows `-`.
5. Claim: the live run proves one row only. Evidence: the Docker endpoint had one node, an unlabeled old `n2` hand. Outcome: dropped. The tests cover the other rows, and a new node needs operator approval.
6. Claim: two guard blocks occurred. Evidence: CC Safety Net blocked an advisor command with a variable script path. The container-inspect guard blocked an advisor tracker entry. The entry named the inspect command without a template. Outcome: dropped. The advisor used the named remedy each time: a literal path, and an explicit narrow `--format` template in the entry. The evidence used that template form. No guarded effect ran.
7. Claim: the advisor started a CI wait and a review before the blocked push. Evidence: both ran against the old PR head. Outcome: dropped. The advisor stopped both and started them again on the pushed head.

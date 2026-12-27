# PRD: Docker node container name equals the node name

Status: APPROVED

## User Stories

### US-001: The docker provider uses the node name as the container name

**Description:** As an operator, I want `docker ps` to show the node name that I chose so that one name means one node.

**Acceptance Criteria:**

- [x] `create --name agro-sbx-local` starts a container with `--name agro-sbx-local` and `--hostname agro-sbx-local` for the profiles `base`, `hand`, and `brain`.
- [x] `create` and `fork` keep the fork image name `agro-hand-<name>:fork-<owner value>`.
- [x] `list`, `resolve`, `pause`, `resume`, `recreate`, `fork`, and `destroy` find a legacy container `agro-hand-<name>` by the reference `<name>`.
- [x] A verb with the reference `foo` never acts on a container whose label `agro.hand.name` is not `foo`. A test covers a node named `agro-hand-foo` and an absent node `foo`.
- [x] A verb with the reference `postgres` refuses an unlabeled container `postgres` and changes nothing. If a labeled legacy container `agro-hand-postgres` also exists, the verb acts on the legacy container.
- [x] `create` and `fork` exit 1 before any change when a container has the name `<name>` or `agro-hand-<name>`. A container id that starts with `<name>` is not a collision.
- [x] `recreate` of a legacy container starts the new container as `<name>`, keeps the home volume, and removes the old container.
- [x] `recreate` of a legacy container exits 1 before it stops the node when another container has the name `<name>`.
- [x] `recreate` restores an interrupted backup of each form, `<name>-recreate-old` and `agro-hand-<name>-recreate-old`, to the original container name.
- [x] A brain container identifies itself by the host name `<name>` and by the legacy host name `agro-hand-<name>`. The identity check still needs the matching container name, the label `agro.hand=1`, and the Docker socket mount.
- [x] A brain container refuses each verb on itself by its node name, for the new form and for the legacy form.
- [x] In container mode, the SSH host of a new container is `<name>.agro-hands`. The SSH host of a legacy container stays `agro-hand-<name>`.
- [x] `create --profile brain --volume <volume>` and `recreate` of a legacy brain print one `next:` line that names `agro update --version <CLI version>` in the brain.
- [x] A new docker node name has 2 characters or more. `recreate` of a legacy node with a name of 1 character exits 1 before it stops the node.
- [x] `recreate --profile brain` prints the `next:` line also when the container already has the plain name.
- [x] `recreate` prints the size of the measured limits.
- [x] In container mode, `docker run` sets the network alias `<name>.agro-hands`.
- [x] `pnpm run typecheck` and `pnpm test` exit 0, apart from baseline failures.
- [x] `CHANGELOG.md` has an entry under `## [Unreleased]`.

### US-002: The default home volume is `<name>_workspace`

**Description:** As an operator, I want one volume name form so that a node and its volume match, as they did for a sandbox.

**Acceptance Criteria:**

- [x] `create` without `--volume`, and `fork`, create the volume `<name>_workspace` with the labels `agro.hand=1` and `agro.hand.name=<name>`.
- [x] `create --name <name> --volume <name>_workspace` mounts that volume and does not report a name collision.
- [x] `create` and `fork` without `--volume` exit 1 before any change when the volume `<name>_workspace` or `agro-hand-<name>` exists. The error names the volume that exists and a remedy that works.
- [x] `recreate` of a node keeps the volume that the old container mounts, for `<name>_workspace`, `agro-hand-<name>`, and a volume from `--volume`.
- [x] `fork` copies from the volume that the source container mounts.
- [x] `destroy` of a hand removes only a volume that `create` or `fork` made for that hand. A volume that `--volume` mounted stays, also after a recreate and with matching labels.
- [x] `destroy` of a brain removes the mounted volume, and `--keep-volume` keeps it, as before.
- [x] No verb renames, copies, or relabels an existing volume, except the copy that `fork` makes.
- [x] `pnpm run typecheck` and `pnpm test` exit 0, apart from baseline failures.
- [x] `CHANGELOG.md` has an entry under `## [Unreleased]`.

### US-003: The docs, skills, and validation checks state the new name

**Description:** As an operator, I want the docs to match the containers so that each documented command works.

**Acceptance Criteria:**

- [x] `docs/lifecycle-commands.md` states the container name `<name>`, the volume name `<name>_workspace`, both legacy forms, and the `recreate` rename.
- [x] `docs/lifecycle-commands.md` tells the operator to run `agro update` in a brain that keeps its home volume.
- [x] `.agro/skills/agro/references/node.md` states both brain host names and the SSH host `<name>.agro-hands`.
- [x] `.agro/skills/validate-agro/checks/agro-rows.sh` sets `CTR="$SBX"`.
- [x] Each remaining `agro-hand-` match in `docs/` and `.agro/skills/` names a fork image, a legacy volume, or a legacy container.
- [x] `pnpm test` exits 0, apart from baseline failures.

### US-004: A live run proves the name on real containers

**Description:** As a reviewer, I want a transcript of real containers so that I can trust the change.

**Acceptance Criteria:**

- [x] `.agro/tasks/node-container-name/evidence/manual-review.md` records a created node whose `docker ps` name equals its node name.
- [x] The transcript records a legacy node, made by the released CLI 0.57.0, that `list` shows and that `recreate` renames.
- [x] The transcript records that a marker file in the home volume survives the rename, and that the legacy volume keeps its name.
- [x] The transcript records a new node with the volume `<name>_workspace`. The transcript also records a second node that mounts a kept volume of that form.
- [x] The transcript records a name collision refusal and its exit status.
- [x] The transcript records a brain container that lists nodes and reaches a hand over SSH.
- [x] The run deletes each container, volume, and image that it creates, and touches no other container.

## Summary

`agro node create --name agro-sbx-local` starts the container `agro-hand-agro-sbx-local`.
`containerName()` in `.agro/cli/src/lib/hands/docker-provider.ts` adds the constant `HAND_PREFIX` for each profile.
ADR #1710 decided that the container name equals the node name and removed the prefix. The code never applied that decision.
ADR #1766 states that no code generates the machine name prefix.

The change splits one function into two. The container name becomes the node name, and the default volume name becomes `<name>_workspace`. The fork image name stays.
The label `agro.hand.name` owns the node identity. The legacy container name stays valid until a recreate.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/docker-provider.ts` | `containerName`, `isNodeContainerName`, `nodeBrainNetworks`, `parsePsLine` | Name and identity rules |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `readBrainNetworks`, `requireUsableBrainNetwork`, `findContainer`, `describe` | Brain identity, lookup, and SSH host |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `plan`, `start`, `recreate`, `findBackup`, `restoreBackup`, `swap` | Create and rename |
| `.agro/cli/src/commands/hands.ts` | help text, `runRecreate`, create output | CLI text |
| `.agro/skills/validate-agro/checks/agro-rows.sh` | `CTR` | Validation check |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node create`, `agro node fork` | Changed | The container and the host name equal the node name |
| `agro node recreate` | Changed | A legacy container gets the plain name |
| `agro node list --json` | Changed | In container mode, `sshHost` is `<name>.agro-hands` for a new container |
| `docker ps` | Changed | The name has no generated prefix |

## Storage

A new home volume has the name `<name>_workspace`, the form that the earlier sandboxes use. An existing volume keeps its name. Docker cannot rename a volume, and a copy of a home volume is slow and can lose data.

## Architectural Decisions

- The label `agro.hand.name` is the source of truth. A container name is valid when it equals `<name>` or `agro-hand-<name>`.
- The mounts of the container are the source of truth for the home volume of an existing node. The default name applies only at create time.
- The volume labels name the owner node. A container label records that `--volume` mounted the home. The `destroy` verb of a hand removes the volume only when the volume labels name the hand and the container label is absent.
- The operator chose the `<name>_workspace` default on 2026-12-27.
- The SSH host uses the Docker DNS form `<container>.<network>`. SSH reads a name of digits, for example `123456`, as an IP address. A generated name can have only digits.
- A CLI at 0.57.0 or older in a kept home rejects the new host name of the brain. The `next:` line tells the operator to update the CLI in that home.
- No verb renames a legacy container without a recreate, because Docker cannot change a host name in place.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | New name, legacy lookup, mislabeled name, unlabeled name, collision, recreate rename, backup restore, brain identity, SSH host | US-001 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | Command output, the `next:` line, and argument lists | US-001, US-002 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | Default volume, kept volume of the same name, legacy volume, unlabeled volume | US-002 |
| `.agro/scripts/__tests__/agro-skill.test.ts` | Brain host name text | US-003 |
| `.agro/scripts/__tests__/validate-agro-skill.test.ts` | `CTR` value | US-003 |

## Design Principles

- Keep one owner for each name rule.
- Never act on a container that the label does not identify.
- Delete code that the change makes obsolete.
- Add no comments to tracked code.

## Out of Scope

- A rename of existing volumes.
- A rename of the fork image repository.
- The per-brain network and the `agro.node.id` label of ADR #1710.
- A rename of the exe.dev tag `agro-hand` or the git remote `hand-<name>`.
- A change to the default `--spec` size.
- A change to the running node `agro-sbx-local`.

## Open Questions

None

## Acceptance Criteria

- [x] A new docker node has a container name and a host name that equal its node name.
- [x] A legacy node works with each verb before a recreate and has the plain name after a recreate.
- [x] Each verb leaves every container other than the named node unchanged.
- [ ] CI is green on the pull request.

## Lessons

1. **The prefix hid a Docker limit.** Docker refuses a container name of 1 character. Evidence: code review 1. Outcome: fixed in this PR.
2. **A same-name mount changed the meaning of `destroy`.** The labels alone let `destroy` of a hand delete a volume that the operator kept. Evidence: code review 1 and section K of `evidence/live.log`. Outcome: fixed in this PR.
3. **An older CLI can mount a volume of the new form.** That CLI writes no mount label, so `destroy` deleted a kept volume. Evidence: grading round 2, a reproduction on real containers, and section Q of `evidence/live.log`. Outcome: fixed in this PR.
4. **A graduated hand can hold an old CLI under a plain name.** The first `next:` rule covered only a rename. Evidence: code review 1. Outcome: fixed in this PR.
5. **The name `<container>.<network>` is a Docker feature.** Podman can lack it. Evidence: code review 1. Outcome: fixed in this PR with an explicit network alias. Nobody tested Podman.
6. **`recreate` and `fork` printed the spec name for custom limits.** The limits stayed. Evidence: the first live run. Outcome: fixed in this PR.
7. **An ADR without a test did not hold.** ADR #1710 removed the prefix, and later work kept the prefix. Outcome: fixed in this PR, because tests now pin the name for each profile.
8. **CLI 0.57.0 names a wrong remedy in a renamed brain.** A shipped version cannot change. Outcome: dropped, because the `next:` line and the docs name the correct remedy.
9. **The Slack supervisor tests leave processes behind.** About 48 processes stay after each full run. Outcome: dropped, because the defect is test tooling outside this change.
10. **An edit of a hashed instruction file needs a paid replay.** Outcome: dropped, because `sandbox-routing.test.ts` requires a current record. The replay runs one time, after the last text edit.

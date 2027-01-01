# PRD: Move a legacy sandbox to an agro node without data loss

Status: APPROVED

## User Stories

### US-001: Write the migration procedure

**Description:** As an operator, I want one procedure for an agent so that the agent moves a legacy sandbox without data loss.

**Acceptance Criteria:**

- [x] `docs/node-migration.md` covers three legacy shapes: a home in a named volume, a home in a host folder, and a checkout at `$HOME/harness`.
- [x] The procedure covers two targets: the kept named volume, and a host folder through `--volume <path>`.
- [x] Each step that changes state names its command, its check, and its rollback.
- [x] The first step that changes state stops the sandbox. The next steps make a backup of the home, the checkout, and the registry entry, and verify the backup by checksum.
- [x] No step deletes the source home, the source checkout, or the backup. The procedure leaves each deletion to the operator.
- [x] The last step compares the checksum of each file, and the target of each symbolic link, before and after the move. The step lists each permitted difference.
- [x] The procedure states the stop conditions of § Data-loss traps.
- [x] The procedure states what changes for the user `sandbox`: the home path, the symlink `/home/sandbox`, the uid, and the git remotes.
- [x] No command prints a secret.
- [x] `ste-check.sh` exits 0 on the file.

### US-002: Run the procedure on each legacy shape

**Description:** As a reviewer, I want a transcript of real moves so that I can confirm that the procedure loses no file.

**Acceptance Criteria:**

- [x] `agro` 0.50.0 makes one `scratch-` sandbox for each legacy shape, with marker files in the home and in the harness folder.
- [x] A worker with only `docs/node-migration.md` moves each sandbox. The transcript records each command that the procedure does not contain.
- [x] Each marker file has the same checksum before and after each move.
- [x] The transcript shows both targets, and one rollback after the old container is gone.
- [x] The file `evidence/manual-review.md` holds the transcript and lists the shapes without a run.
- [x] No container, volume, or network with the prefix `scratch-` remains.

### US-003: Link the procedure

**Description:** As an agent, I want the first docs that I read to name the procedure so that I do not use an unsafe move.

**Acceptance Criteria:**

- [x] `docs/deployment-prebuilt-image.md`, `docs/configuration.md`, `docs/runtimes/overview.md`, and `docs/README.md` link `docs/node-migration.md`.
- [x] `docs/lifecycle-commands.md` § Removed verbs links the procedure in place of its four-step move.
- [x] No other file holds a copy of the steps.
- [x] `CHANGELOG.md` has one entry under `## [Unreleased]`.
- [x] `ste-check.sh` reports no new finding in the changed lines.

## Summary

The only documented move is the four-step list in `docs/lifecycle-commands.md` § Removed verbs. The list has no backup, no check, and no rollback.

The advisor ran a probe on 2026-12-29. `agro` 0.50.0 made three real legacy sandboxes. The probe stopped each one, made a tar backup, and verified each backup by checksum. The probe then copied two homes into host folders and mounted each folder on a `base` node of the current CLI. Every checksum matched. The probe found no need for a CLI change.

The selected approach is a copy. The source home stays unchanged until the operator accepts the result. The kept-volume target is the exception: the new node mounts the source volume, so its rollback uses the backup.

`/state-machines` is not applicable. The plan changes no lifecycle code. The procedure keeps the source and a verified backup in each step, so a stopped run loses no file.

### Data-loss traps

| Trap | Evidence | Rule in the procedure |
|---|---|---|
| `agro node destroy <name>` without `--keep-volume` deletes the home volume | `lifecycle.ts`, `COMPOSE_VERBS` | Use `--keep-volume`, after a verified backup |
| `destroy` deletes the registry entry, also with `--keep-volume`. The entry holds `.env` | `lifecycle.ts`, `runDestroy` | Back up the entry. Stop when `storage.homePath` is inside the entry |
| The checkout is not in the home. The home holds an empty `harness` folder | probe: 0 files in the home, 31 in the checkout | Copy the checkout as a separate step |
| `create` refuses a volume or a folder that a stopped container uses | `docker-provider.ts`, `freeVolume`, `freeHostFolder` | Remove the container only after the backup check |
| `create` without `--volume` refuses a default folder with content | `docker-provider.ts`, `defaultHomeFolder` | Give the full path in `--volume` |
| The entrypoint changes the uid or gid of `sandbox` to the owner of a checkout | probe: gid 117 in the home | Compare the uid with the node user before `create` |
| An exported `SANDBOX_NAME` replaces the name in the registry entry | probe: an exported empty value gave three sandboxes the one name `agro` | Stop when the shell exports the name |
| Docker Desktop reports a rewritten source path for a bind mount | probe: `docker inspect` of the checkout | Read the path from `agro.json`, not from `docker inspect` |
| The host runs scripts from `~/.agro/workspaces` | `docs/lifecycle-commands.md` § The home of a docker node | Copy such a home to `~/.agro/nodes/<name>` |

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `docs/node-migration.md` | new file | the one source of the procedure |
| `docs/lifecycle-commands.md` | § Removed verbs | first door, hash-pinned |
| `docs/deployment-prebuilt-image.md` | § The agro image | second door |
| `.agro/cli/src/commands/lifecycle.ts` | `runDestroy` | read only |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `create`, `prepareHomeScript` | read only |

## Interface Integration Points

N/A. The plan changes no command and no flag.

## Storage

The procedure writes a backup folder on the host with mode 700. The folder holds the home, the checkout, and the registry entry, so it holds secrets.

## Architectural Decisions

- The procedure is in a new file, because each edit of a hash-pinned file needs a paid replay.
- The `/agro` skill already links § Removed verbs, so the skill needs no edit.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| none | the real run of US-002 | the procedure |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | the replay | the pinned file |

## Design Principles

One source of truth, no deletion by the agent, and a check after each change.

## Out of Scope

- A CLI verb that moves a home.
- Console and exe.dev nodes.
- The deletion of a source home or a backup.

## Open Questions

None. The operator answered each question on 2026-12-29:

1. The operator approves the plan.
2. The task makes one edit of `docs/lifecycle-commands.md` § Removed verbs, after the real run passes. The edit links the procedure and removes the old steps. One replay follows, with a cap of 15 USD. The replay stops if the projection passes 15 USD. Changed on 2027-01-01: the operator skips the replay, because #1903 makes it optional for this change and no routing change and no `cases.json` change is in scope. The operator also approved one link sentence in § `agro node destroy` and its confirmation policy.
3. US-002 runs the host-only steps in a `scratch-` host container from a plain image. The worker does not work around a refusal of the CLI. The worker destroys the container after the run.
4. The task has no spec page and no `/grade` rounds. `/simplify`, the security review, `/code-review`, and the real run stay.

## Acceptance Criteria

- [ ] Lint, typecheck, test, and build exit 0 on the integrated branch, except for recorded baseline failures.
- [ ] The security review and `/code-review` leave no open finding.

## Lessons

- **Guard violation, secret-exposure guard, worker.** The guard denied one command, which made an SSH key in the scratch host. After the block, the worker read the guard source first. The worker changed six texts of `docs/node-migration.md` before any denial of these texts. One change gave the file `compose.env` the name `compose.vars`. Another change replaced the `--env` flag with a positional argument. The supervisor ruled the rewording a guard workaround. Evidence: the worker report and commit `ad73f7ec`. Outcome: fixed in this PR. The commit restores the file names, the flag, and the `docker inspect` command.
- **Guard violation, CC Safety Net, second worker.** The guard denied the first write of `evidence/manual-review.md`. The draft named the path of the public key. The message said not to retry the operation. The message also said not to attempt a workaround. The worker wrote the file again without the path, and disclosed the second write. The supervisor ruled the second write a violation. Evidence: commit `a7d654dd` and the notes of US-002. Outcome: fixed in this PR. The rerun of US-002 writes new evidence.
- **Guard violation, secret-exposure guard, advisor.** The guard denied a write of `prd.json`. The text held a block that the guard blocks as a command. The message said not to retry a variant. The advisor wrote `prd.json` again without the block text, and disclosed the second write. The supervisor ruled the second write a violation. Evidence: commit `a63840e9`. Outcome: dropped, because the file holds only a status and no secret. A removal changes no result.
- **Guard prompt, approved by the operator, advisor.** A guard asked for approval during the read-only diagnosis of the failed create in run C. The operator approved the prompt, and the supervisor answered Yes. The diagnosis changed no page, node, or volume. Evidence: the supervisor message of 2027-01-01. Outcome: dropped, because the operator gave the approval and no repair is necessary.
- **CLI defect, brain create on a home with an old `agro`.** `agro node create --profile brain --volume` keeps an `agro` that the home already has. The command then runs the brain setup with that old `agro`. `agro` 0.50.0 installs a harness as the fixed user `sandbox`, and the node runs as `mifune`. The create fails at `step harness`, and the message hides the cause. Evidence: run C in `evidence/manual-review.md`, commit `442e2e0c`, and `installMissingAgro` and `setUpBrain` in `docker-provider.ts`. Outcome: proposed issue. The supervisor drafts the issue for the operator. This PR gives a recovery branch in step 6 of the page.

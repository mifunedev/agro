# PRD: Bind the home of a docker node to a host folder

Status: APPROVED by the operator

## User Stories

### US-001: Bind a host folder at the home of a docker node

**Description:** As an operator, I want the home of a docker node in a host folder so that I can read its files.

**Acceptance Criteria:**

- [ ] On the host, `agro node create --provider docker --name <name>` without `--volume` makes `${AGRO_HOME:-~/.agro}/workspaces/<name>` and mounts it at the home of the node user.
- [ ] `create` without `--volume` exits 1 before any change when that folder holds a file. The error names `--volume <folder>`.
- [ ] In a brain container, `create` without `--volume` makes and mounts the named volume `<name>_workspace`, as before.
- [ ] `create --volume <volume>` with a volume name sends the same `docker run` arguments as before.
- [ ] `create --volume <absolute path>` mounts that host folder at the home of the node user, on the host and in a brain container.
- [ ] `create --volume` exits 1 before any change for a relative path, a missing folder, a file, and `/`.
- [ ] `create --volume` exits 1 before any change for a path with a character outside `A-Z a-z 0-9 . _ / @ + -`.
- [ ] `create --volume` exits 1 for the whole host home, unless the operator passes `--allow-host-home`. The whole host home is one of these: the home of the caller on the host, a parent of it, `/root`, `/home`, `/home/<x>`, `/Users`, or `/Users/<x>`.
- [ ] `create --volume <path>` exits 1 when a container already uses the folder. The error names the container.
- [ ] When the folder is empty, `create` gives it to the node user and copies the home files of the image into it. When the folder has content, `create` changes no owner, and it exits 1 if the node user does not own the folder. The error names the `chown` command.
- [ ] The container label `agro.hand.volume` holds the path that the operator gave. `recreate` mounts that path again and exits 1 before it stops the node when the folder is missing.
- [ ] `fork` copies a host folder home into the new named volume `<new>_workspace`.
- [ ] No verb deletes a host folder. The destroy prompt of a brain says that the folder stays.
- [ ] The `next:` line of `agro node update` for a hand with a host folder home adds `--volume <path>` to the `create` command.
- [ ] The host workspace commands refuse a folder that `create` made as a default node home: `agro workspace create` and `agro harness install --host` exit 1, and `agro workspace list` omits the folder.
- [ ] The new tests fail on the base commit and pass on the story commit.
- [ ] `pnpm run typecheck` and the CLI test suite exit 0.

### US-002: Document the host folder home

**Description:** As an operator, I want the docs to state where a node keeps its home so that I can find and delete the data.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` states the default folder, the host path form of `--volume`, and `--allow-host-home`.
- [ ] `docs/lifecycle-commands.md` states the ownership rule and the behavior of `recreate`, `fork`, and `destroy`.
- [ ] The docs and `.agro/skills/agro/references/node.md` no longer say that a new docker node always uses a named volume.
- [ ] `CHANGELOG.md` has an entry under `## [Unreleased]` that marks the new default.
- [ ] `ste-check.sh` reports no new finding in the changed lines.

### US-003: Record the real run

**Description:** As a reviewer, I want a transcript of a real node so that I can confirm the mount in both directions.

**Acceptance Criteria:**

- [ ] `.agro/tasks/node-home-bind-mount/evidence/manual-review.md` holds the reproduction: the old command, its output before and after `b5df39f2`, and the failure on the current release.
- [ ] The transcript creates a `scratch-` node on a host folder, writes a file on each side, and reads it on the other side.
- [ ] The transcript recreates the node and reads the files again.
- [ ] The transcript shows the default folder in host mode.
- [ ] The transcript destroys each `scratch-` node, and the host folder still holds the files.

## Summary

The old form was `agro sandbox install docker --home-mount <dir>` (#1042). Commit `b5df39f2` (#1758) deleted the sandbox controller and that option. The replacement `agro node create --volume` accepted only a volume name, so the current release prints `--volume must be a Docker volume name`.

Old and new behavior:

| Case | Before `b5df39f2` | Release 0.58.0 | This change |
|---|---|---|---|
| Default home | named volume `<name>_workspace` | named volume `<name>_workspace` | on the host, `~/.agro/workspaces/<name>`; in a brain container, the named volume |
| Home at a host path | `--home-mount <dir>` | not possible | `--volume <path>` |
| Host folder at `$HOME/harness` | `--checkout <dir>` | not possible for a node | no change |
| Existing node | not applicable | named volume | same volume, no change |

The old code never mounted `~/.agro/workspaces/<name>` by default. The operator selected that folder as the new default on 2026-12-29, after this finding. `<name>` is the node name. The host name of a new node equals the node name.

- The option `--volume` alone owns the home. It takes a volume name or an absolute path, so each printed `--volume <home>` remedy stays valid. A second option such as `--home` needs a conflict rule.

- An empty folder can change its owner. A folder with content cannot. A recursive `chown` can lock the host user out of the files.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/docker-provider.ts` | `create`, `freeVolume`, `start`, `parseMounts`, `mountsOf`, `requireHome`, `hasMountedVolume`, `destroy`, `destroyBrain`, `fork`, `recreate`, `PS_FORMAT` | mount, validation, and lifecycle of the home |
| `.agro/cli/src/lib/hands/provider.ts` | `Hand`, `HandRequest` | request flag and the folder of a node |
| `.agro/cli/src/lib/host-config.ts` | `workspaceRoot` | the default folder |
| `.agro/cli/src/commands/hands.ts` | help text, `parseCreate`, `runCreate`, `imageRoute` | flags, output, and the `next:` line |
| `.agro/cli/src/commands/lifecycle.ts` | `destroyBrain` | destroy prompt of a brain |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node create --provider docker` | Changed default | On the host, the home is `~/.agro/workspaces/<name>` |
| `--volume <volume\|path>` | Extended | An absolute path binds a host folder |
| `--allow-host-home` | New flag | Permits the whole host home |
| `agro.hand.volume` label | Extended | Holds the host path |

## Storage

The home of a new node on the host is a host folder. The label `agro.hand.volume` holds the path, because Docker Desktop can report a rewritten source path. Existing nodes and their volumes do not change.

## Architectural Decisions

- One option owns the home. `--volume` takes a volume name or an absolute path, so each printed `--volume <home>` remedy stays valid. A second option such as `--home` needs a conflict rule.
- The CLI checks that the folder exists. Docker Desktop creates a missing bind source and exits 0. In a brain container, a short container reads the host root read-only for this check.
- An empty folder can change its owner. A folder with content cannot, because a recursive `chown` can lock the host user out of the files.
- `fork` keeps the named volume for the copy, because a failed `fork` deletes its own volume and must never delete a host folder.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | default folder, container mode, each refusal, ownership, label, recreate, fork, destroy | provider behavior |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | flags, output, `next:` line | CLI behavior |
| `.agro/cli/src/__tests__/destroy.test.ts` | the prompt of a brain with a host folder | destroy text |

## Design Principles

Smallest truthful model, one owner for the home option, no deletion of host data, and no change to an existing node.

## Out of Scope

- A host folder at `$HOME/harness` of a node.
- A move of an existing named volume into a host folder.
- Console and exe.dev nodes.

## Open Questions

None

## Acceptance Criteria

- [ ] The PR body shows the old and the new behavior side by side.
- [ ] Lint, typecheck, test, and build exit 0 on the integrated branch, except for recorded baseline failures.
- [ ] Each `scratch-` container and volume of this task is gone.

## Lessons

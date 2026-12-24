# PRD: Host run fixes before v0.54.0

Status: DRAFT

## User Stories

### US-001: Fix the destroy and create messages of a docker node

**Description:** As an operator, I want each refusal and each create report of a docker node to state the real fact and the next command. Then I do not guess the host command, the size, or whether the node exists.

**Acceptance Criteria:**

- [ ] Inside a brain, `agro node destroy <this brain> --provider docker --keep-volume` exits 1 and prints `agro node destroy: refusing to destroy brain <name> inside a brain: only the host creates, recreates, or destroys a brain; run agro node destroy <name> --provider docker --keep-volume on the host`. Without `--keep-volume`, the printed command has no `--keep-volume`. A test in `hands-docker.test.ts` pins both lines.
- [ ] The human create output of a docker node prints the line `size: <label>` in place of `spec: <spec>`. The label is the label of the SIZE column of `agro node list`: the spec name when the CPU and memory limits equal the spec, and `<cpus>c/<memory>` otherwise. A create with `--memory 640m` prints `size: 2c/640m`. A create with no override prints `size: n4`. Tests in `hands-docker.test.ts` pin both lines.
- [ ] `agro node destroy <missing> --provider docker`, with no container, no hand volume, and no fork image for that name, asks no question. The command prints `agro node destroy: no docker hand named <missing>` and exits 1. A test asserts that the confirm function received no question.
- [ ] When a hand volume stays for a missing name, the same command asks no question. The command prints the current message, which names the kept volume and its remedy, and exits 1. A test pins the message.
- [ ] When a fork image stays for a missing name, the confirmation prompt still runs before the removal of the image. A test pins the prompt.
- [ ] `CHANGELOG.md` has one `### Fixed` entry under `## [Unreleased]` of 250 characters or less that links the issue.
- [ ] `git diff --name-only origin/development` lists none of the nine hashed routing files and not `cases.json`.
- [ ] `pnpm typecheck`, `pnpm build:harness`, and `npx vitest run .agro/cli` exit 0, apart from the failures in `evidence/baseline.md`.

### US-002: Record the manual review

**Description:** As a reviewer, I want a command transcript of the changed paths. The PR then shows the behavior through the entry point that a user types.

**Acceptance Criteria:**

- [ ] `.agro/tasks/host-run-fixes/evidence/manual-review.md` holds the command, the output, and the exit status of `pnpm build:harness` and of `node .agro/cli/dist/agro.js node destroy e26-missing-<hex> --provider docker`. The name is a new random name. The destroy prints the missing-node line, asks no question, and exits 1.
- [ ] Before the destroy run, `docker ps -a --filter name=e26-missing-<hex> -q` and `docker volume ls --filter name=e26-missing-<hex> -q` print nothing. After the run, both still print nothing.
- [ ] The transcript states that the brain-self path and the create path are proved by the tests of US-001, because a live brain or a live create needs operator approval.
- [ ] The run creates no container, no volume, and no image, and touches no protected node.

## Summary

The operator ran `host-steps-decision-2.md` with v0.53.0 (`host-run-2026-12-24.md`). Every check passed. Section 26 of `brief-advisor-agro.md` asks for one small PR before v0.54.0 for four findings.

Verified current state on `origin/development` at `2696dc21`:

- Finding 1. `runDestroy` in `hands.ts` calls `provider.brain(ref)`. Inside a brain, `findContainer` returns `brainRefusal` for the own name (`isBrainName`) before `runDestroy` reaches `hostOnlyBrainRefusal`. The user sees "refusing to destroy <name>: it is this brain" with no host command. The fix maps the own-brain case to `hostOnlyBrainRefusal`, with the command that `runDestroy` already builds.
- Finding 2. `printRunning` prints `spec: ${hand.spec}`. `create` returns `describe(started.value)`, which holds the spec label only. `plan` already holds the real CPU and memory values, and `sizeLabel` already makes the list label. The fix sets `size` on the created hand and prints `size: ${hand.size ?? hand.spec ?? "-"}`.
- Finding 3. `runDestroy` calls `confirmDestroy` before `provider.destroy(ref)`, and `destroy` reports a missing node. The fix checks for a missing node before the prompt. The prompt stays when a fork image remains, because `destroy` removes that image.
- Finding 4. `describe` sets `hostKeyAlias: container.id`. The Dockerfile deletes `/etc/ssh/ssh_host_*`, and `entrypoint.sh` runs `ssh-keygen -A` in each new container. A recreate therefore gives a new host key. With a name alias, `StrictHostKeyChecking=accept-new` refuses the changed key, and each SSH command after a recreate fails. The change is not small. Lessons records it, as section 26 directs.
- Finding 5 (the `n4` size on a small host) is a steps-file fact, not code. Section 26 does not list it.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/commands/hands.ts` | `runDestroy`, `printRunning`, `hostOnlyBrainRefusal`, `confirmDestroy` call | Order of the checks and the printed lines |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `brain`, `findContainer`, `isBrainName`, `create`, `plan`, `sizeLabel`, `destroy`, `DockerHandProvider` | Own-brain detection, real size, missing-node check |
| `.agro/cli/src/lib/hands/provider.ts` | `Hand.size` | Existing optional field that carries the size |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | create output pins (`spec: n4`, `spec: n8`, `spec: n2`), destroy tests | Pins of the changed output |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | `brain`, `destroy` tests | Provider behavior pins |
| `CHANGELOG.md` | `## [Unreleased]` | Fixed entry |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node create --provider docker` human output | Changed | `size: <label>` replaces `spec: <spec>` |
| `agro node destroy` inside a brain | Changed | The own-brain refusal names the host command |
| `agro node destroy <missing> --provider docker` | Changed | No prompt before the missing-node report |

## Storage

N/A: the change reads existing container labels and limits and stores nothing.

## Architectural Decisions

- The docker provider stays the source of truth for the size label and the missing-node message. `hands.ts` orders the checks only.
- The `--json` create output does not change.
- `fork` and `recreate` print through the same `printRunning`. They print `size:` with the spec label, because they do not set `size`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | own-brain destroy inside a brain, with and without `--keep-volume` | Finding 1 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | create with `--memory 640m`; create with no override | Finding 2 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | destroy of a missing name: no volume, kept volume, fork image | Finding 3 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | updated `brain` and `destroy` cases | Provider pins |

## Design Principles

- Apply YAGNI. Change only the three messages and their order.
- Write no comments in tracked code.
- Write each new test before the fix, and see it fail.

## Out of Scope

- Finding 4, the known-hosts alias. Lessons records the reason.
- Finding 5, the `n4` size note in the steps file.
- The `--json` create output, `fork`, and `recreate` size values.
- Any change to a hashed routing file. If a change needs one, the advisor stops before any paid replay.

## Open Questions

None. The advisor chose `size:` as the create line, to match the SIZE column of `agro node list`.

## Acceptance Criteria

- [ ] Each US-001 test fails on `origin/development` and passes on the task branch.
- [ ] CI is green on the PR head.
- [ ] No hashed routing file changes, so no paid replay runs.

## Lessons

- **Review.** Claim: `/code-review low 1837` read the PR diff and reported no finding. Evidence: the review result is empty at the reviewed commit. Outcome: dropped, because no finding needs a fix.
- **Known hosts under the hand name (finding 4 of section 26).** Claim: the fix is not small. Evidence: the Dockerfile deletes `/etc/ssh/ssh_host_*`, and `entrypoint.sh` runs `ssh-keygen -A` in each new container, so a recreate gives the hand a new host key. With a name alias, `StrictHostKeyChecking=accept-new` refuses the changed key, and SSH fails after each recreate. A correct fix must keep the host key in the home volume. Outcome: dropped, because the change is not small, as section 26 item 4 allows.
- **Missing node with `--keep-volume`.** Claim: `agro node destroy <missing> --keep-volume` now reports the missing node in place of the keep-volume refusal. Evidence: `runDestroy` calls `destroyTarget` before the keep-volume check, and the US-001 test of a kept volume pins the message. Outcome: fixed in this PR.
- **Base red run.** Claim: each new and changed test of US-001 fails on `origin/development`. Evidence: the advisor copied the two test files onto `2696dc21` in a scratch worktree; 19 tests failed there, and the same files passed on the branch with 630 tests. Outcome: fixed in this PR.
- **The size note of `n4` (finding 5 of the host run).** Claim: the note is outside the scope of section 26. Evidence: section 26 names four findings. Outcome: dropped, because the operator did not select it.

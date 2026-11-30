# PRD: Sweep resources that a killed agro run leaves behind

Status: DRAFT

## User Stories

### US-001: Probe msb 0.7.13 on the hand

**Description:** As the advisor, I want the exact msb messages measured on a KVM host so that the sweep matches real msb output.

**Acceptance Criteria:**

- [ ] On `agro-sbx-dev-001`, with `PATH="$HOME/.local/bin:$PATH"`, `msb --version` prints `msb 0.7.13`.
- [ ] The probe records the stderr text and the exit status of `msb rm --force agro-run-probe-missing`. No microVM has the name `agro-run-probe-missing`.
- [ ] The probe records whether `msb run` accepts a label option, from `msb run --help`.
- [ ] The probe writes all three results verbatim to `.agro/tasks/run-sigkill-sweep/evidence/probe.md`.
- [ ] The probe creates no microVM and changes no repository file outside the evidence folder.

### US-002: Sweep labeled Docker resources of dead runs

**Description:** As an operator, I want each `agro run` to remove the labeled residue of killed runs so that a SIGKILL leaks nothing for good.

**Acceptance Criteria:**

- [ ] Red first: a new `run.test.ts` case fails on `origin/development`. The case has a dead PID label on this host and expects `docker rm -f` for the stale container.
- [ ] At the start of each `agro run`, the CLI lists containers and networks with the label `agro.run.host` equal to `os.hostname()`.
- [ ] The CLI groups the matches by `agro.run.id` and skips a group when `process.kill(pid, 0)` succeeds or throws `EPERM`.
- [ ] The CLI skips the group of the current run id.
- [ ] The sweep also runs before an `agro run --sandbox` command. The sweep touches only labeled resources and run records, never a long-lived sandbox.
- [ ] For a group with a dead PID, the CLI removes containers before networks, in the teardown order of `run.ts` `teardown`.
- [ ] A resource with a missing or non-numeric `agro.run.pid` label stays in place, and the CLI prints one warning to stderr.
- [ ] A sweep failure prints a warning to stderr and does not change the exit code of the command.
- [ ] When the `docker` binary is missing, the sweep prints no warning. The run continues, and the existing missing-Docker error applies.
- [ ] `run-interrupt.e2e.test.ts` has a case that SIGKILLs `agro run` with one service, then runs `agro run` again and finds no resource with the first run id. The case runs only with `AGRO_E2E_DOCKER=1`.
- [ ] `pnpm --dir .agro/cli test` and `pnpm --dir .agro/cli typecheck` exit 0.

### US-003: Sweep the microVM run records of dead runs

**Description:** As an operator, I want each `agro run` to remove the microVM of a killed run so that no orphan VM keeps running.

**Acceptance Criteria:**

- [ ] Red first: a new `run.test.ts` case fails on `origin/development`. The case has a record in `${AGRO_HOME}/runs/` with a dead PID on this host and expects `msb rm --force <name>`.
- [ ] At the start of each `agro run`, the CLI reads each `${AGRO_HOME:-~/.agro}/runs/*.json` record.
- [ ] For a record with this host and a dead PID, the CLI runs `msb rm --force <name>`. The CLI deletes the record only after the removal succeeds or msb reports the exact not-found message from US-001.
- [ ] The CLI skips a record with a live PID, another host, or the current run id.
- [ ] A malformed record file stays in place, and the CLI prints one warning to stderr that names the file.
- [ ] When the `msb` binary is missing, the CLI keeps each record and prints one warning to stderr.
- [ ] The regex at `.agro/cli/src/lib/execution/microvm-target.ts:127` matches only the exact not-found message from US-001. This change closes review item R3-3.
- [ ] `pnpm --dir .agro/cli test` and `pnpm --dir .agro/cli typecheck` exit 0.

### US-004: Add agro run --prune

**Description:** As an operator, I want `agro run --prune` to run only the sweep so that I can clean up after a killed run without starting a command.

**Acceptance Criteria:**

- [ ] `agro run --prune` runs the sweeps of US-002 and US-003 and starts no container and no microVM.
- [ ] `agro run --prune` prints one line to stdout for each removed resource and each removed record.
- [ ] `agro run --prune` exits 1 when a removal fails, and exits 0 otherwise.
- [ ] `agro run --prune -- <command>` exits 1 with a usage error.
- [ ] The `run` usage text in `.agro/cli/src/cli.ts` names `--prune`.
- [ ] `pnpm --dir .agro/cli test` and `pnpm --dir .agro/cli typecheck` exit 0.

### US-005: Update the docs, the changelog, and the routing replay

**Description:** As a reader, I want accurate lifecycle docs for the sweep and the signal limits so that the docs promise only real behaviour.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` `### Interrupting a run` describes the startup sweep and `agro run --prune`. The text "there is no automatic sweep" is gone.
- [ ] R3-1: the docs state that a `SIGINT` sent with `kill` while stdin is a TTY is not forwarded, and the grace escalation applies.
- [ ] R3-5: services step 5 no longer reads as guaranteed cleanup. The step states that cleanup is an attempt, and that cleanup errors go to stderr.
- [ ] R3-5: the docs restore the dropped guidance "Inspect cleanup errors. Remove only resources that belong to the approved run." in the egress section.
- [ ] R3-5: the docs restore the dropped deadline guidance. At the deadline, the agent stops the run and inspects cleanup errors and owned resources.
- [ ] `.agro/skills/sandbox/references/local-docker.md` line 103 names the sweep and `--prune`.
- [ ] `CHANGELOG.md` `## [Unreleased]` has one entry for the sweep and `--prune`.
- [ ] The implementer refreshes `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` with the 17-case fresh decision-only replay driver of PR #1687 (`replay.mts`: `freeze`, three case ranges, `build`). The PR evidence records the exact commands.
- [ ] `pnpm vitest run .agro/scripts/__tests__/sandbox-routing.test.ts .agro/scripts/__tests__/sandbox-skill.test.ts .agro/cli/src/__tests__/compose-verbs.test.ts` exits 0.

### US-006: Record the model gate and the live review evidence

**Description:** As a reviewer, I want the LiveSweep gate and a live kill-and-sweep transcript so that the PR proves the SIGKILL residual is gone.

**Acceptance Criteria:**

- [ ] `external` The advisor runs `scripts/check.sh -config spec/RunCleanupLiveSweep.cfg spec/RunCleanup.tla` in the run directory. The check exits 0 with `distinct > 0`.
- [ ] `external` The advisor confirms that `spec/RunCleanupLive.cfg` still exits 13 with `loopTo:-1`.
- [ ] Before any live resource exists, the transcript runs `docker info --format '{{.ServerVersion}}'` and `msb ls` on `agro-sbx-dev-001`. If either command fails, the story sets `blocked` and creates nothing.
- [ ] `.agro/tasks/run-sigkill-sweep/evidence/manual-review.md` holds the transcript. Each command runs through the `agro` entry point, with `AGRO_HOME=<new temp dir>` inline and `PATH="$HOME/.local/bin:$PATH"`.
- [ ] Container path: the transcript SIGKILLs `agro run` with one service and lists the labeled residue. Then the transcript runs `agro run --prune` and shows an empty listing for that run id.
- [ ] MicroVM path: the transcript SIGKILLs `agro run --isolation microvm`, shows the record and the VM, runs `agro run --prune`, and shows that both are gone.
- [ ] The transcript deletes each resource and each temp directory that it creates.
- [ ] The live run has operator approval before it starts. `external`

## Summary

PR #1687 (`39a8caf8`) made `agro run` clean up on `SIGINT`, `SIGTERM`, and `SIGHUP`. `SIGKILL`, an OOM kill, and a host crash still leave labeled containers, networks, and microVMs. `FIX_SPEC.md` § 5 assigned the sweep to this second PR. The model gate `RunCleanupLiveSweep.cfg` passes at 0.

Verified current state on `origin/development` at `39a8caf8`:

- `run.ts` labels each container and network with `agro.run.id`, `agro.run.pid`, `agro.run.host`, and `agro.run.started`.
- `run.ts` `removeLabeled` removes only the current run id. No code removes resources of another run.
- `runMicrovm` writes `${AGRO_HOME:-~/.agro}/runs/<id>.json` with `id`, `pid`, `host`, `kind`, `name`, and `started`.
- `microvm-target.ts:127` accepts any message that matches `/not found|no such/i` (R3-3).
- `docs/lifecycle-commands.md` says "there is no automatic sweep" and gives a manual remedy.
- `docs/lifecycle-commands.md` is in `instructionFiles` in `.agro/scripts/__tests__/helpers/sandbox-routing.ts`. A docs edit invalidates `decisions.json` until a 17-case fresh replay refreshes it.
- `agro-sbx-dev-001` has `/dev/kvm`, user `exedev` in group `kvm`, and `msb 0.7.13` at `/home/exedev/.local/bin/msb`.

The selected approach adds a host-scoped startup sweep, `agro run --prune`, and the deferred docs fixes in one PR. One docs change pays for one routing replay.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/commands/run.ts` | `runRun`, `teardown`, `removeLabeled`, `removeDocker`, `removeMicrovm`, `runMicrovm`, `RunOptions` | Sweep entry, removal order, record format |
| `.agro/cli/src/lib/execution/microvm-target.ts` | `destroy`, regex at line 127 | Exact msb not-found match |
| `.agro/cli/src/cli.ts` | `run` usage text at line 375 | `--prune` help |
| `.agro/cli/src/__tests__/run.test.ts` | new sweep and prune cases | Unit tests |
| `.agro/cli/src/__tests__/run-interrupt.e2e.test.ts` | new SIGKILL case | Docker e2e with `AGRO_E2E_DOCKER=1` |
| `docs/lifecycle-commands.md` | services steps, `### Interrupting a run`, egress section | Public docs |
| `.agro/skills/sandbox/references/local-docker.md` | line 103 | Skill docs |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` | provenance `instructionSha256` | Routing replay |
| `.agro/scripts/__tests__/sandbox-skill.test.ts` | docs assertions at lines 117-154 | Docs coupling |
| `.agro/cli/src/__tests__/compose-verbs.test.ts` | docs assertions at lines 190-231 | Docs coupling |
| `CHANGELOG.md` | `## [Unreleased]` | Changelog entry |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro run` | Behaviour added | A host-scoped sweep runs before each command |
| `agro run --prune` | New flag | Runs only the sweep |
| stderr | New warnings | Malformed record, bad label, missing `msb`, failed removal |
| `docs/lifecycle-commands.md` | Modified | Sweep, `--prune`, R3-1, R3-5 |

## Storage

The sweep reads Docker labels and the existing records in `${AGRO_HOME:-~/.agro}/runs/<id>.json`. The record format stays unchanged. The sweep deletes a record only after the VM removal succeeds or msb reports the exact not-found message.

## Architectural Decisions

- Docker labels and run records are the source of truth for ownership. The sweep acts only on `agro.run.host` equal to this host.
- A PID counts as alive when `process.kill(pid, 0)` succeeds or throws `EPERM`. Only `ESRCH` counts as dead.
- The sweep never touches the current run id, a live PID, or another host.
- Sweep errors are warnings. They never change the exit code of the user command.
- All repository edits happen in a worktree on `agro-sbx-dev-001`. The live microVM review runs on `agro-sbx-dev-001`.
- After the issue exists, the branch name becomes `bug/<N>-run-sigkill-sweep`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/run.test.ts` | dead PID swept; live PID kept; `EPERM` kept; other host kept; current id kept; bad pid label warns | Docker sweep rules |
| `.agro/cli/src/__tests__/run.test.ts` | record swept; live record kept; malformed record warns; missing `msb` keeps records; exact not-found deletes record | MicroVM sweep rules |
| `.agro/cli/src/__tests__/run.test.ts` | `--prune` runs no command; `--prune -- cmd` exits 1; removal failure exit code | `--prune` flag |
| `.agro/cli/src/__tests__/run-interrupt.e2e.test.ts` | SIGKILL then next run sweeps | Live Docker path |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | refreshed `decisions.json` | Replay matches the edited docs |
| `.agro/scripts/__tests__/sandbox-skill.test.ts`, `.agro/cli/src/__tests__/compose-verbs.test.ts` | docs assertions | Docs coupling |
| `spec/RunCleanupLiveSweep.cfg` in the run directory | exit 0 | Model gate for the sweep |

## Design Principles

- Never remove a resource that another live process or host owns.
- Reuse `removeDocker` and the teardown order. Add no daemon and no cron job.
- Add no explanatory comments to tracked code.
- Apply `/ste` to every docs line.

## Out of Scope

- The state-machines skill updates. The task `state-machines-skill-updates` plans that work.
- A sweep across hosts that share one Docker daemon.
- Changes to the TTY `SIGINT` rule (R1-5, R2-2). This PR only documents the rule.
- R3-2 and R3-4. `CODE_REVIEW.md` dropped both with reasons.
- A third lifecycle-commands nit. The run artifacts support only R3-1 and R3-5. The R1-1 "docs overstate" item is already fixed: the docs say that further signals do not shorten cleanup.
- The two old unlabeled Nov 19-20 networks. The operator removed both outside any PR.

## Open Questions

None. The operator ruled on four questions on 2026-11-30:

1. `agro run --prune` exits 1 when a removal fails, and exits 0 otherwise. The startup sweep never changes the exit code of a normal run.
2. The routing replay reuses the 17-case fresh decision-only replay driver of PR #1687. The PR evidence records the exact commands.
3. The host-scoped startup sweep also runs before `--sandbox` runs. The sweep never touches long-lived sandbox VMs.
4. The operator approves live Docker and microVM resources on `agro-sbx-dev-001` for US-006, under the gates of US-006.

## Acceptance Criteria

- [ ] `RunCleanupLiveSweep.cfg` exits 0 and `RunCleanupLive.cfg` exits 13 with `loopTo:-1`.
- [ ] After a SIGKILL of `agro run`, the next `agro run` or `agro run --prune` on the same host removes every resource of the killed run.
- [ ] The routing replay passes against the edited docs, with one refresh in the PR.
- [ ] The PR stays a draft. Nobody merges it in this task.
- [ ] The `agro-supervisor` main checkout at `/home/exedev/.agro/workspaces/harness` has no change from this task.

## Lessons

- **Claim:** `agro run -- git fetch --prune` failed with a usage error, because the parser read the user command. **Evidence:** review round 1. **Outcome:** fixed in this PR. The parser reads `--prune` only before `--`, and `--prune --help` shows help (round 2).
- **Claim:** a signal during the startup sweep did not stop the run. **Evidence:** review round 1. **Outcome:** fixed in this PR. The sweep listings go through the abort-aware runner. Each removal starts only when no signal arrived, and the CLI never kills a removal in progress (round 2). A test shows exit 143 with no command.
- **Claim:** a reused PID keeps the resources of a dead run. **Evidence:** review round 1. **Outcome:** dropped. Round 1 added a boot-time rule. Review round 2 showed that a clock jump can make that rule remove a live run. The PR keeps PID-only liveness, which never removes a live run. A boot ID label is the safe fix, and the label change needs a new routing replay.
- **Claim:** hosts or containers with the same hostname that share one Docker daemon can remove the live runs of each other. **Evidence:** review rounds 1 and 2. **Outcome:** dropped. The plan puts a shared daemon out of scope, and the `agro run --help` text states the assumption.
- **Claim:** a stopped Docker daemon printed two warnings on each run. **Evidence:** review round 1. **Outcome:** fixed in this PR. A failed container listing prints one warning and skips the network listing.
- **Claim:** the e2e launches could sweep the real `~/.agro/runs` of a developer. **Evidence:** review round 1. **Outcome:** fixed in this PR. Each e2e launch sets `AGRO_HOME` inside its test directory.
- **Claim:** a parallel sweep could read a half-written run record and call it malformed. **Evidence:** review round 2. **Outcome:** fixed in this PR. The CLI writes the record to `<id>.json.partial` and renames it. The malformed-record warning names the manual remedy.
- **Claim:** the record sweep does not check the msb version. **Evidence:** review round 2. **Outcome:** dropped. The not-found match follows the probed msb 0.7.13 message, and a mismatch keeps the record and reports it.
- **Claim:** microVM runs also run the Docker sweep. **Evidence:** review rounds 1 and 2. **Outcome:** dropped. The operator ruled a host-wide sweep before every run, including `--sandbox` runs.
- **Claim:** `agro run --prune` prints "removed" for a resource that a parallel sweep removed first, and exits 0 when `docker` is missing. **Evidence:** review rounds 1 and 2. **Outcome:** dropped. The end state is the same, and a missing binary is not a failed removal.
- **Claim:** the egress proxy temp directory of a SIGKILLed allowlist run is not swept. **Evidence:** review round 1. **Outcome:** dropped. The docs list only containers, networks, and microVMs.
- **Claim:** the routing replay ran on the brain with the `openai-codex/gpt-6.2-sol` route, not `exe-dev-openai/gpt-6.2-sol@llm`. **Evidence:** the brain has no `exe-dev-openai` provider, and no `pi` may run on the hand. **Outcome:** dropped. The PR keeps the driver, prompt, tools, and grading of PR #1687, and 17 of 17 cases match the oracle.

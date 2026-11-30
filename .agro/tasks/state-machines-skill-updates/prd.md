# PRD: State-machines skill updates from the signal-safe run retro

Status: DRAFT

## User Stories

### US-001: Record the H3 ruling and the network cleanup in the run record

**Description:** As the advisor, I want the run record to show the F1 ruling so that the new pattern has its required evidence.

This story is `external: true`. The advisor does it on `agro-supervisor`, outside the repository, before any worker story starts.

**Acceptance Criteria:**

- [ ] `external` In `/home/exedev/.local/state/agro/state-machines/harness-20261130T005341Z/findings.md`, F1 has the label CONFIRMED-BUG, evidence level L3, and the H3 ruling "operator merged PR #1687 as `39a8caf8`".
- [ ] `external` In the same directory, `run.json` has `stops.H3 = "ruled"` and the F1 entry has `"label": "CONFIRMED-BUG"` and `"level": "L3"`.
- [ ] `external` `run.json` records the calibration fact: the confirmed finding F1 came from the rank-1 candidate with sum 4 of 6.
- [ ] `external` `run.json` holds that fact in a top-level `calibration` field.
- [ ] `external` The run notes record that `docker network inspect` reports "not found" for `agro-run-7c89d69c699e` and `agro-run-3d1a52daf556` on `agro-sbx-dev-001`.
- [ ] `external` `jq -e . run.json` exits 0.

### US-002: Capture the eval baseline and add the two gate rules

**Description:** As a skill user, I want gate rules for a failing main cfg and a fixed model so that each model proves non-vacuous.

**Acceptance Criteria:**

- [ ] Before any edit under `.agro/skills/state-machines/`, the worker runs `bash .agro/skills/state-machines/scripts/eval.sh --verbose` and saves stdout, stderr, and the exit status to `.agro/tasks/state-machines-skill-updates/evidence/eval-before.txt`.
- [ ] The baseline file shows stdout `14` and exit status 0.
- [ ] `SKILL.md` § 4 states this rule: when the main cfg fails, add an environment-off control cfg. Apply the four pass gates to the control cfg.
- [ ] `references/modeling.md` § 5 states the same rule and gives the example control `Interruptible=FALSE` from the signal-safe run.
- [ ] `SKILL.md` has an optional step "6b. Fixed-model gate" after step 6.
- [ ] Step 6b holds a cfg table template with the columns cfg, constants, expected exit, and design choice gated.
- [ ] Step 6b states that a fixed-model row that fails blocks the fix plan until the plan changes or the row changes.
- [ ] `bash .agro/skills/state-machines/scripts/eval.sh` prints `14` and exits 0 after the edit.

### US-003: Add the kill-and-sweep eval fixture

**Description:** As a skill maintainer, I want a synthetic fixture for uncatchable termination so that `eval.sh` pins the sweep behaviour of the new pattern.

**Acceptance Criteria:**

- [ ] `assets/evals/KillSweep.tla` models one resource, a catchable `Signal` action, an uncatchable `Kill` environment action, and a `Sweep` action guarded by a `Sweep` constant.
- [ ] `assets/evals/KillSweep.cfg` sets `Sweep = TRUE`, and `scripts/check.sh -config KillSweep.cfg KillSweep.tla` exits 0 with `distinct > 0`.
- [ ] `assets/evals/KillSweepBroken.cfg` sets `Sweep = FALSE`, and the check exits 13 with status `liveness` and `loopTo` equal to -1.
- [ ] `assets/evals/KillSweepReach.cfg` holds a witness invariant, and the check exits 12.
- [ ] A rerun with one constant raised by 1 passes, and the evidence file records its `distinct` count.
- [ ] `assets/evals/cases.json` has three new cases, `kill-sweep-ok`, `kill-sweep-broken`, and `kill-sweep-reach`, each with the measured exit, status, and `distinct`.
- [ ] `bash .agro/skills/state-machines/scripts/eval.sh` prints `17` and exits 0.
- [ ] The fixture holds no product code, no secrets, and no production log content.

### US-004: Add the pattern, the discovery smells, and the report rules

**Description:** As a skill user, I want the confirmed pattern and the retro rules so that the next run finds signal-path leaks.

**Acceptance Criteria:**

- [ ] `references/patterns.md` has a new entry `cleanup-survives-termination` with `status: active`, in the entry format of § 1, and the Contents list names the entry.
- [ ] The entry `evidence` names run `harness-20261130T005341Z` finding F1, L3 evidence, and the human ruling from US-001.
- [ ] The entry `see_fail` names `Sweep = FALSE` with exit 13 and `loopTo:-1` and cites `assets/evals/KillSweepBroken.cfg`.
- [ ] The entry holds no product code, no secrets, and no production log content.
- [ ] `references/discovery.md` § 2 coupling pass lists two "signal-path cleanup" smells. Smell 1: a `finally` around `spawnSync` does not run on `SIGINT`, `SIGTERM`, or `SIGHUP`. Smell 2: a blocking `spawnSync` starves JS signal handlers.
- [ ] `references/discovery.md` § 6 records the calibration data point: the confirmed finding came from the rank-1 candidate with sum 4 of 6.
- [ ] `assets/run.json` has the same `calibration` field as the run record of US-001.
- [ ] `assets/findings.md` has a "Below-model risks" list for each finding, and `SKILL.md` § 6 names that list in the report contents.
- [ ] `SKILL.md` § 5 states that a PLAUSIBLE-BUG finding must cite a proposed repro diff under `${RUN}/proposed/`.
- [ ] `bash .agro/skills/state-machines/scripts/eval.sh` prints `17` and exits 0.
- [ ] `CHANGELOG.md` `## [Unreleased]` has one entry for the state-machines skill update.

### US-005: Record the before and after eval evidence

**Description:** As a reviewer, I want the before and after eval results in one file so that the PR meets the skill write-back rule.

**Acceptance Criteria:**

- [ ] The worker runs `bash .agro/skills/state-machines/scripts/eval.sh --verbose` on the final branch head and saves the output and exit status to `.agro/tasks/state-machines-skill-updates/evidence/eval-after.txt`.
- [ ] The after file shows stdout `17` and exit status 0.
- [ ] `.agro/tasks/state-machines-skill-updates/evidence/eval.md` lists the before count, the after count, and the three new case ids.
- [ ] `eval.md` records a manual agent-tier before and after run on the seeded fixtures, per `SKILL.md` Write-back step 2. The record names the exact commands, the bugs detected, and the false positives.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` reports no finding on a line that this PR adds to a Markdown file under `.agro/skills/state-machines/`.

## Summary

The signal-safe run on `mifunedev/agro` produced eight queued lessons in `RETRO.md` § (c). PR #1687 did not edit `.agro/skills/state-machines/`. The operator merged PR #1687 as `39a8caf8`. That merge is the human ruling that makes F1 a CONFIRMED-BUG with L3 evidence.

Verified current state on `origin/development` at `39a8caf8`:

- `SKILL.md` § 4 lists four pass gates and assumes that a PASS exists. The section has no rule for a main cfg that fails.
- `SKILL.md` has steps 1 to 6 and a Write-back section. Step 6b does not exist.
- `references/patterns.md` has seven `seed` entries and no `active` entry.
- `references/discovery.md` § 2 coupling pass names no signal-path smell. § 6 holds no calibration data point.
- `assets/findings.md` has no below-model risk list.
- `assets/evals/cases.json` has 13 cases. `eval.sh` prints `14`: the 13 cases plus the `cex-to-trace.sh` round trip.

The selected approach edits only `.agro/skills/state-machines/`, its task folder, and `CHANGELOG.md`. The advisor records the ruling in the run record first.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/state-machines/SKILL.md` | § 4 Check, § 5 Triage, § 6 Report, new step 6b | Gate and report rules |
| `.agro/skills/state-machines/references/modeling.md` | § 5 Pass gates | Environment-off control rule |
| `.agro/skills/state-machines/references/patterns.md` | Contents, new entry `cleanup-survives-termination` | Pattern library |
| `.agro/skills/state-machines/references/discovery.md` | § 2 item 7 Coupling pass, § 6 Calibration evidence | Discovery smells and calibration |
| `.agro/skills/state-machines/assets/findings.md` | Findings entry template | Below-model risk list |
| `.agro/skills/state-machines/assets/evals/cases.json` | case array | Tool-tier regression cases |
| `.agro/skills/state-machines/assets/evals/KillSweep*.{tla,cfg}` | new fixture | Kill-and-sweep regression |
| `.agro/skills/state-machines/scripts/eval.sh` | case loop, final count | Before and after gate |
| `CHANGELOG.md` | `## [Unreleased]` | Changelog entry |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `/state-machines` skill text | Modified | New gate rules, step 6b, report rules |
| `references/patterns.md` | Added entry | First `active` pattern |
| `scripts/eval.sh` output | Changed value | The printed count changes from `14` to `17` |

## Storage

The run record lives outside the repository at `/home/exedev/.local/state/agro/state-machines/harness-20261130T005341Z/`. Only the advisor edits it, in US-001. The repository change stores no runtime state.

## Architectural Decisions

- The run record is the source of truth for the F1 ruling. `patterns.md` cites the run id and the finding id.
- A run never edits the skill. This PR is the reviewed write-back that `SKILL.md` Write-back step 2 requires.
- All repository edits happen in a worktree on `agro-sbx-dev-001` from `origin/development` at `39a8caf8` or later.
- After the issue exists, the branch name becomes `skill/<N>-state-machines-skill-updates`.
- The advisor dispatches workers from delegated Herdr tabs on `agro-supervisor`. No worker starts through SSH and tmux on the hand.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/skills/state-machines/scripts/eval.sh` | all 13 existing cases plus the round trip | No regression; baseline `14` |
| `.agro/skills/state-machines/assets/evals/cases.json` | `kill-sweep-ok`, `kill-sweep-broken`, `kill-sweep-reach` | The new fixture; after count `17` |
| `.github/workflows/ci-harness.yml` | shellcheck of `.agro/skills/state-machines/scripts/*.sh` | Scripts stay unchanged and clean |
| `.agro/scripts/__tests__/skill-shell-portability.test.ts`, `standard-skills-link.test.ts` | existing cases | Skill structure and links stay valid |

The red step for US-003 is the three new cases in `cases.json` before the fixture files exist. `eval.sh` then exits 1.

## Design Principles

- Apply `/ste` to every added sentence.
- Add no machinery. The fixture reuses `check.sh` and `eval.sh`.
- Generalize the pattern. Name no `agro run` code path in `patterns.md`.
- Keep holdout fixtures outside the repository, as `SKILL.md` Write-back step 3 requires.

## Out of Scope

- PR2: the SIGKILL sweep, `agro run --prune`, and the three lifecycle docs nits. The task `run-sigkill-sweep` plans that work.
- Any change to `agro` CLI code, `docs/`, or the sandbox routing replay.
- A new state-machines run on another target.
- An evidence story with a command transcript: this PR changes no user interface and no CLI, server, or API behaviour. US-005 holds the eval evidence.
- Follow-up issues. Other findings go in `## Lessons`.

## Open Questions

None. The operator ruled on three questions on 2026-11-30:

1. The advisor, or a worker that the advisor verifies, runs the agent-tier before and after pass in US-005. The pass follows `SKILL.md` Write-back step 2 as written. `eval.md` names the procedure used.
2. US-001 adds a top-level `calibration` field to the run record. US-004 adds the same field to the template `assets/run.json`.
3. The calibration data point goes in the run record and in `references/discovery.md` § 6. The data point is a recorded fact, not a rubric change.

## Acceptance Criteria

- [ ] All eight retro lessons from `RETRO.md` § (c) map to a story criterion in this plan.
- [ ] `eval.sh` prints `14` with exit 0 before the change and `17` with exit 0 after the change.
- [ ] `patterns.md` has exactly one `active` entry, `cleanup-survives-termination`, with F1 as its evidence.
- [ ] The PR stays a draft. Nobody merges it in this task.
- [ ] The `agro-supervisor` main checkout at `/home/exedev/.agro/workspaces/harness` has no change from this task.

## Lessons

- **Claim:** the first `cleanup-survives-termination` entry claimed L3 evidence for the uncatchable-kill path. **Evidence:** review round 1; F1 proved only the catchable-signal path. **Outcome:** fixed in this PR. The evidence line scopes F1 to the catchable path and marks the kill and sweep path as model and fixture evidence only.
- **Claim:** the first `KillSweep` fixture did not pin the sweep's dead-owner guard, and its witness did not need the sweep. **Evidence:** review round 1. **Outcome:** fixed in this PR. `LiveOwnerHolds` catches the guard mutation (exit 12), and the witness `NeverSwept` exits 0 with `Sweep = FALSE`.
- **Claim:** the failing-main-cfg rule needed bounds: an environment action, the same property in the control, and the trace to retell. **Evidence:** review rounds 1 and 2. **Outcome:** fixed in this PR (`SKILL.md` § 4, `references/modeling.md` § 5).
- **Claim:** the PLAUSIBLE-BUG repro rule conflicted with the L2 definition. **Evidence:** review round 1. **Outcome:** fixed in this PR. The rule allows a stated reason, and the diff raises a finding to L3 only after the test fails.
- **Claim:** smell 1 needed a condition on the signal handler. **Evidence:** review rounds 1 and 2. **Outcome:** fixed in this PR.
- **Claim:** the step 6b residual row rejected a residual cycle, and the fixed model lived only on one host. **Evidence:** review round 2. **Outcome:** fixed in this PR. The row states the expected `loopTo`, and the fix plan records the `${RUN}` path and host.
- **Claim:** the `calibration` template held placeholder numbers that read as data. **Evidence:** review round 2. **Outcome:** fixed in this PR. The template starts with an empty list, and `SKILL.md` § 6 fills the list only for a CONFIRMED-BUG finding.
- **Claim:** the PR showed no before and after eval evidence, because task evidence is git-ignored. **Evidence:** review round 2. **Outcome:** fixed in this PR. The PR body Verification section holds the results.
- **Claim:** the pattern stays `active` with half of its promise at model tier. **Evidence:** review round 2. **Outcome:** dropped. The operator ruled the pattern `active` on the F1 ruling, and the evidence line states the scope. PR2 (`run-sigkill-sweep`) can add L3 evidence for the kill path.
- **Claim:** no eval case pins the guard mutation. **Evidence:** review round 2. **Outcome:** dropped. The plan pins the eval count at 17. `evidence/kill-sweep.txt` records the mutation, and `LiveOwnerHolds` sits in the pinned main cfg.
- **Claim:** `prd.md` keeps `Status: DRAFT` and lacks the "Typecheck passes" criteria of `prd.json`. **Evidence:** review rounds 1 and 2. **Outcome:** dropped. `prd.json` holds completion state, and the tracker conversion rule adds the typecheck criterion only there.
- **Claim:** a Claude Code worker on the brain stopped on an interactive prompt, and the operator moved the work into the advisor session. **Evidence:** US-003 to US-005 ran in the advisor session. **Outcome:** dropped. This is process friction, and the retro records it.

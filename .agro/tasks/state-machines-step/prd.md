# PRD: Add a conditional state-machines step to the advisor workflow

Status: APPROVED

The operator approved option 1 of `.agro/tasks/skill-prune/state-machines-placement.md`. The supervisor gave this contract and its Definition of Done (D1 to D5) on 2026-12-29.

## User Stories

### US-001: Add the conditional step and its routing

**Description:** As an operator, I want `/state-machines` to run before `/delegate` on a risky lifecycle so that the checker finds a design defect before the build.

**Acceptance Criteria:**

- [ ] D1: `supervisor/SKILL.md` § Default advisor workflow has step 2a between step 2 and step 3. The step states its two-part condition, its output, and the action on a finding: a story or an acceptance criterion in `prd.md` before `/delegate`.
- [ ] D2: each text that states the order of `/prd` and `/delegate` agrees with step 2a. A text that stays true has no edit.
- [ ] D3: step 2a names the PR body `## Lessons` as the record of each eligible run, and states the review after five eligible tasks. The diff adds no tracker, script, or file for the review.
- [ ] D4: the description of `state-machines/SKILL.md` names the trigger for this step in 1024 characters or fewer. The body of that skill has no edit.
- [ ] `supervisor-skill.test.ts` checks step 2a and its position. The test fails before the skill edit and passes after it.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]`.
- [ ] `ste-check.sh` reports no new finding in a changed skill file.

## Summary

The default advisor workflow goes from step 2 `prd` to step 3 `delegate`. No workflow calls `/state-machines`. Step 2a adds the call only when both conditions are true:

1. The plan changes state that a retry, a crash, a timeout, or a second writer can reach.
2. A failure would hurt a user, lose money, or leak a paid resource.

The step runs before the operator approves `prd.md`, so the approval covers each story that a finding adds.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/supervisor/SKILL.md` | § Default advisor workflow | Owner of the step |
| `.agro/skills/prd/SKILL.md` | § Handoff | States the order from the plan to `/delegate` |
| `.agro/skills/state-machines/SKILL.md` | `description` | Routes to the step |
| `.agro/scripts/__tests__/supervisor-skill.test.ts` | `supervisor default advisor workflow` | Guards the step |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Default advisor workflow | Modify | One conditional step |

## Storage

N/A. The record of a run is one line in a PR body.

## Architectural Decisions

- `supervisor/SKILL.md` is the only copy of the condition. `/prd` links to it.
- The diagram and the input rules of `/delegate` stay true, so `/delegate` has no edit. `AGENTS.md` and `docs/` do not state the order.
- No changed file is in `instructionFiles` of `sandbox-routing.ts`, so no paid replay is necessary.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/supervisor-skill.test.ts` | Step 2a is between step 2 and step 3 | D1 and D3 |

## Design Principles

- Apply YAGNI. Add text only.
- Keep one source of truth for the condition.

## Out of Scope

- A merge of the PR.
- An edit to the body, scripts, or references of `/state-machines`.
- An evidence story. The change has no user interface, server, CLI, or API. The PR gives the guarding test as its manual review.

## Open Questions

None.

## Acceptance Criteria

- [ ] Typecheck, build, test, and `link-providers.sh --check` exit 0.
- [ ] `/simplify` and `/code-review` ran, and each finding has an outcome.
- [ ] CI is green, and the PR is ready. The advisor does not merge.

## Lessons

- `/simplify` ran with three reviewers instead of four, and one reviewer took two angles. It gave 3 repairs: one statement of the approval deadline, a count command, and a `/prd` pointer that covers the skip. Fixed in this PR. Dropped: a `grep` recipe in `/prd`, because the link names the section.
- `/code-review` pass 1 gave 7 findings. Three concern the record: a false match in the count command, a record that a session can lose, and no path for NO-VERDICT. Four concern the procedure: a fold of results that are not bugs, no fixed-model table, no new check of the plan, and no mode for a supervised advisor. Evidence: the first count command returned #1891. Fixed in this PR at `6a0f9564`.
- `/code-review` pass 2 gave 1 finding: `/delegate` § Close did not name the record line. Step 2a now adds the line as a task-level criterion, which Close checks. Fixed in this PR at `fae477ae`, with no edit to `/delegate`. The advisor read the diff of this repair. No third independent pass ran.
- Two parallel vitest shards made 12 tests fail, and 11 of the 12 errors were timeouts at 5 seconds. The full suite without shards passed 5 times. Vitest already runs its files in parallel. Dropped: a tooling observation.
- The advisor did not run `next.sh --claim`, because its Stop hook escalates and the contract forbids that. Dropped: a contract rule.
- The task ran in a worktree, and the advisor also verified there. The main checkout holds an uncommitted edit of another session. Dropped: a correct result of the isolation rule.
- This task is not eligible for step 2a, because it changes only instruction text. Dropped: no action.

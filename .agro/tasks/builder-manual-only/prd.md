# PRD: Make each `builder` skill with a side effect manual-only

Issue: #1877. Branch: `bug/1877-builder-manual-only`. Base: `development` at `9b3f288c`.

## Summary

PR #1876 left a gap. If the operator types `/builder skill` for guidance with one mutating step, `builder` can classify the request as reference content. The new skill then has no `disable-model-invocation: true`. The cause is the condition "the request is a procedure with side effects" in Dispatch step 4 of `.agro/skills/builder/SKILL.md`. The fix makes one side-effect step the condition, for each typed type.

## Contract

- **D1:** `builder` makes a skill with one side-effect step or more carry the manual-only rule, for each typed type. A side effect is mutating, destructive, or outward-facing. The typed type wins, and `builder` advises one time.
- **D2:** A fresh worker with the old `builder` makes a skill without the rule. A second fresh worker with the fixed `builder` makes a skill with the rule, on the same task. A read-only task does not get the rule from the fixed `builder`.
- **D3:** One `/grade` round against `.agro/tasks/builder-rubric/rubric.md` v1 with the default council has no criterion below 1.000 without a recorded reason. `builder` has fewer than 5400 words. The gates pass, except the known `antigravity-statusline` failure. CI is green.
- **D4:** `/simplify` and `/code-review` run on the diff. The PR maps D1 to D4 to evidence and is ready on green CI. The operator merges.

## Scope limits

- The task edits only `.agro/skills/builder/`, `CHANGELOG.md`, and this task folder.
- A needed rubric change, a decision outside this contract, or a criterion or gate that fails two times stops the task as `blocked`.
- No session of this task sends a Herdr or Slack message to the supervisor. The state is in `prd.json` and the PR body.

## Stories

### US-001: Show the failure with the old `builder`

**Description:** As an operator, I want a failing sample before the fix so that I know that the gap is real.

**Acceptance Criteria:**

- [ ] `evidence/samples.md` records the sample task, the `builder` revision, and the brief of the worker before a commit changes `builder`.
- [ ] The skill of a fresh worker with `builder` at `9b3f288c` has no `disable-model-invocation: true`.

### US-002: Apply the rule to each side-effect step

**Description:** As an operator, I want one side-effect step to be enough for the manual-only rule so that a model cannot start that step without my request.

**Acceptance Criteria:**

- [ ] Dispatch in `SKILL.md` applies the manual-only rule to a skill with one side-effect step, for each typed type.
- [ ] No text in `references/` contradicts the rule.
- [ ] The typed type wins, and `builder` advises one time.
- [ ] `cat .agro/skills/builder/SKILL.md .agro/skills/builder/references/*.md | wc -w` prints a number below 5400.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.
- [ ] `CHANGELOG.md` has an entry under `### Fixed`.
- [ ] `/simplify` and `/code-review` leave no finding to repair.

### US-003: Prove the fix with fresh workers

**Description:** As an operator, I want samples from the fixed `builder` so that I know that the text changes the result.

**Acceptance Criteria:**

- [ ] On the task of US-001, the skill of a fresh worker with the fixed `builder` has `disable-model-invocation: true`.
- [ ] On a read-only task, the skill of a fresh worker with the fixed `builder` has no `disable-model-invocation: true`.
- [ ] `evidence/samples.md` records both results.

### US-004: Show no regression

**Description:** As an operator, I want the rubric score and the gates of the fixed `builder` so that I know that the fix breaks nothing.

**Acceptance Criteria:**

- [ ] `grades.md` records one round with 3 accepted graders against rubric v1. No criterion mean is below 1.000 without a recorded reason.
- [ ] `evidence/gates.md` records lint, typecheck, test, build, and the link check. The only failure is `antigravity-statusline`.
- [ ] `evidence/manual-review.md` has a command transcript for the PR.

## Lessons

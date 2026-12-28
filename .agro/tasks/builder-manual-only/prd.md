# PRD: `builder` becomes `skill-builder`, with one manual-only rule

Issue: #1877. Branch: `bug/1877-builder-manual-only`. Base: `development` at `9b3f288c`.

## Summary

PR #1876 left a gap. If the operator types `/builder skill` for guidance with one mutating step, `builder` can classify the request as reference content. The new skill then has no `disable-model-invocation: true`. The cause is the condition "the request is a procedure with side effects" in Dispatch step 4 of `.agro/skills/builder/SKILL.md`.

During the run, the operator replaced the scope (YAGNI): `builder` is for skills only. The rule type and the command type go away. One rule replaces the type routing. The operator then approved a new name, `skill-builder`, because one artifact type remains. In this plan, `builder` is the skill before the rename.

## Contract

- **S1:** `builder` has no path-scoped rule type. `references/rule.md` and each route, trigger, and description text about rules are gone.
- **S2:** `builder` has no command type. A command is a skill with a side effect. A skill sets `disable-model-invocation: true` when its procedure has a mutating, destructive, or outward-facing step, also for a single step. Other skills do not set the field. The typed-type-wins text is gone.
- **S3:** The description and the triggers match S1 and S2. No tracked document or skill refers to `/builder command`, `/builder rule`, or `references/rule.md`. Task records and released changelog sections are history and stay as they are.
- **S4:** The skill is `.agro/skills/skill-builder/` with `name: skill-builder`. No tracked file outside `.agro/tasks/` and released changelog sections refers to `/builder` or `.agro/skills/builder`, except the retire entry in `.agro/manifest.json` and the changelog entry of the rename. The samples and the grade round of the fixed skill run after the rename.
- **D2:** A fresh worker with the old `builder` makes a skill without the rule. A second fresh worker with the fixed `builder` makes a skill with the rule, on the same task. A read-only task does not get the rule from the fixed `builder`.
- **D3:** One `/grade` round runs against `.agro/tasks/builder-rubric/rubric.md` v1 with the default council. No criterion is below 1.000 without a recorded reason. A criterion part that measures only the rule route or the command route is not applicable, and `grades.md` records the reason. `builder` has fewer than 5400 words. The gates pass, except the known `antigravity-statusline` failure. CI is green.
- **D4:** `/simplify` and `/code-review` run on the diff. The PR maps the contract to evidence and is ready on green CI. The operator merges.

## Scope limits

- The task edits only the renamed skill, `.agro/manifest.json`, `CHANGELOG.md`, this task folder, and each document with the old name or a removed type.
- A needed rubric change, a decision outside this contract, or a criterion or gate that fails two times stops the task as `blocked`.
- No session of this task sends a Herdr or Slack message to the supervisor. The state is in `prd.json` and the PR body.

## Stories

### US-001: Show the failure with the old `builder`

**Description:** As an operator, I want a failing sample before the fix so that I know that the gap is real.

**Acceptance Criteria:**

- [x] `evidence/samples.md` records the sample task, the `builder` revision, and the brief of the worker.
- [x] The skill of a fresh worker with `builder` at `9b3f288c` has no `disable-model-invocation: true`, and the worker ran before a commit changed `builder`.

### US-002: Reduce `builder` to skills with one manual-only rule, and rename it

**Description:** As an operator, I want one artifact type and one side-effect rule so that a model cannot start a side effect without my request.

**Acceptance Criteria:**

- [ ] `references/rule.md` does not exist, and no text in `.agro/skills/skill-builder/` offers a rule type or a command type.
- [ ] One rule sets `disable-model-invocation: true` for a skill with one side-effect step or more, and only for such a skill. No text in `.agro/skills/skill-builder/` contradicts the rule.
- [ ] The description and the usage text match the single type.
- [ ] `git grep` finds no reference to `/builder command`, `/builder rule`, or `references/rule.md` outside `.agro/tasks/` and released changelog sections.
- [ ] `.agro/skills/skill-builder/SKILL.md` has `name: skill-builder`, `.agro/skills/builder` does not exist, and `.agro/manifest.json` retires `skills/builder/**`.
- [ ] `git grep` finds no reference to `/builder` or `skills/builder` outside `.agro/tasks/`, released changelog sections, the retire entry, and the changelog entry of the rename.
- [ ] `cat .agro/skills/skill-builder/SKILL.md .agro/skills/skill-builder/references/*.md | wc -w` prints a number below 5400.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.
- [ ] The `[Unreleased]` section of `CHANGELOG.md` describes the change and does not describe the removed routing.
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

- [ ] `grades.md` records one round with 3 accepted graders against rubric v1. The file gives a reason for each criterion mean below 1.000 and for each part that is not applicable.
- [ ] `evidence/gates.md` records lint, typecheck, test, build, and the link check. The only failure is `antigravity-statusline`.
- [ ] `evidence/manual-review.md` has a command transcript for the PR.

## Lessons

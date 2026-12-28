# PRD: Hillclimb the `builder` skill against the frozen rubric

Issue: #1875. Branch: `task/1875-builder-hillclimb`. Base: `task/1873-builder-rubric` (PR #1874).

## Summary

The task improves `.agro/skills/builder/` in measured `/grade` rounds. The rubric is `.agro/tasks/builder-rubric/rubric.md` version 1, and it stays frozen. The baseline mean is 0.518, from Round 0 in `.agro/tasks/builder-rubric/grades.md`. Each round has 10 graders: `--workers 5 --batches 2`.

## Contract

- **D1:** `.agro/tasks/builder-hillclimb/` records each round: the scores, the mean, the spread, the outliers, and the gaps addressed.
- **D2:** The run stops on `/grade` convergence. The record compares the final mean with 0.518 for each criterion.
- **D3:** No criterion mean is below its baseline without a recorded reason. The repository gates pass. CI passes.
- **D5:** A fresh worker with no rubric access writes one sample skill with the revised `builder`. The record has the validation result against the agentskills.io specification. The supervisor added this check after round 1, because a gain from 0.518 to 0.997 in one round can mean that the edits only fit the rubric.
- **D4:** The PR stacks on #1874. The PR is ready when CI is green. The operator merges.

## Scope limits

- The task edits only `.agro/skills/builder/`, `CHANGELOG.md`, and this task folder.
- The task does not edit the rubric, its weights, or a provider mirror.
- A needed rubric change, a decision outside this contract, or a criterion or gate that fails twice stops the task as `blocked`.

## Stories

### US-001: Improve `builder` until convergence

**Description:** As an operator, I want `builder` to teach the practices of the rubric so that the skills it builds are valid, tested, and usable.

**Acceptance Criteria:**

- [x] Each improvement round has a fix brief, 10 accepted grader reports, and a section in `grades.md`.
- [x] `stats.mjs` prints `decision: stop` for the last improvement round.
- [x] `bash .agro/scripts/link-providers.sh --check` exits 0 after each edit of `builder`.

### US-003: Check the `builder` on a real task

**Description:** As an operator, I want a sample skill that a worker writes with the revised `builder` so that I know that the edits help on a task, and do not only fit the rubric.

**Acceptance Criteria:**

- [x] A fresh worker with no rubric access writes one sample skill with the revised `builder`, in a scratch directory outside the repository.
- [x] The validation against the agentskills.io specification fails on a broken copy and is recorded for the sample skill: frontmatter fields, name and description limits, and directory layout.
- [x] `evidence/real-task.md` records the task, the result, and the issues. No sample skill is in `.agro/skills/`.

### US-002: Compare the result with the baseline

**Description:** As an operator, I want a comparison for each criterion so that I can see each gain and each regression.

**Acceptance Criteria:**

- [x] `grades.md` compares the final mean with the baseline for each criterion.
- [x] No criterion mean is below its baseline, or `grades.md` records the reason.
- [x] `CHANGELOG.md` has an entry for the change.
- [x] The repository lint, test, typecheck, build, and link check commands exit 0, or each failure also occurs on `task/1873-builder-rubric` without the edits of this task.

## Lessons

- **A rubric score is not proof of a better skill.** The score went from 0.518 to 1.000. Evidence: the control sample from the baseline `builder` was also valid and correct (`evidence/real-task.md`). Outcome: dropped, because one task for each revision cannot measure quality. The PR body states the limit.
- **Use and review found defects that the graders did not name.** Evidence: the real task found 3 contradictions, and the code review found 4 defects in the test and validation steps. Outcome: fixed in this PR (`9c77db18`, `39370e90`).
- **Code review: a baseline run can load the new skill from the same checkout.** Evidence: `.claude/skills` and `.agents/skills` link to `.agro/skills/`. Outcome: fixed in this PR (`39370e90`).
- **Code review: a skill run can read its expected output in `evals/`.** Evidence: step 6 gave the run the path of the skill directory. Outcome: fixed in this PR (`39370e90`).
- **Code review: the validator exception failed an update of a skill with an existing client field.** Evidence: `builder` itself has `argument-hint`. Outcome: fixed in this PR (`39370e90`).
- **Code review: a trigger test of a skill with `paths:` needs a matching file.** Evidence: step 5 gave only queries. Outcome: fixed in this PR (`39370e90`).
- **Guard workaround, disclosed.** A sample worker got a denial from the secret-exposure guard, because the advisor chose a task about an environment example file. The worker then wrote two of the planned files with the Write tool. Evidence: `evidence/real-task.md`, "First attempt, discarded". Outcome: fixed in this PR. The advisor stopped the worker, discarded the files, chose a new task, and gave the new workers an explicit stop rule. No secret was read or written.
- **Two other denials had no workaround.** The permission system denied a command of the first control worker, and that worker stopped as `BLOCKED`. The safety hook denied an optional `git rm` in a temporary repository of the fix worker, and the worker dropped that step. Outcome: dropped, because each worker followed the rule.
- **`gh pr checks --watch` can exit 0 before CI registers its jobs.** Evidence: the first watch returned only the skipped "Proof" check while two jobs were still queued. Outcome: dropped, because it is tooling friction. The advisor waited for the named jobs instead.
- **The file mode test fails under umask 002.** Evidence: `antigravity-statusline.test.ts` fails on `task/1873-builder-rubric` with no edits of this task, and passes in CI. Outcome: dropped, because the cause is the sandbox umask and not a defect of this change.
- **Close-out: a routing rule had more effects than its two sentences showed.** The operator decided that the typed type wins. Evidence: four code reviews found 11 defects to fix in the side-effect cases, and 3 findings that need no fix (`grades.md`, "Close-out edits"). Outcome: fixed in this PR (`219bd272` to `61de6f02`). A reference to the full `command.md` closed the gaps that a list of excerpts kept open.
- **Close-out: the trim cut a safety rule.** Evidence: `2338cd1c` lost the manual-only instruction for a destructive command skill, and 5 of 5 graders still gave 1.000. Outcome: fixed in this PR (`469aa130`).
- **Close-out: the advisor started graders before the code review, two times.** Evidence: Rounds 5 and 6 stopped after batch 1. Outcome: dropped, because it cost only grader runs. The review belongs before the graders.
- **Close-out: guidance with one mutating step, typed as `skill`, can miss the manual-only rule.** Evidence: the last code review. The gap is older than the close-out. Outcome: dropped from this PR and listed in the PR body as a known limit.
- **"Proof" is not a workflow of this repository.** Evidence: the check run on #1874 and #1876 belongs to the GitHub App `blacksmith-sh`, and its output says "Proof is set to run only when asked". Outcome: dropped, because it is a setting of that app.
- **The safety hook denied `git stash drop`.** Evidence: the entry `builder-hillclimb-pause-1875` holds only the `blocked` line. The hook names no other way to drop it. Outcome: dropped. The advisor did not work around the guard, and the operator can drop the entry.

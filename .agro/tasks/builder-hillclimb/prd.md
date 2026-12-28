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

- [ ] Each improvement round has a fix brief, 10 accepted grader reports, and a section in `grades.md`.
- [ ] `stats.mjs` prints `decision: stop` for the last improvement round.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0 after each edit of `builder`.

### US-003: Check the `builder` on a real task

**Description:** As an operator, I want a sample skill that a worker writes with the revised `builder` so that I know that the edits help on a task, and do not only fit the rubric.

**Acceptance Criteria:**

- [ ] A fresh worker with no rubric access writes one sample skill with the revised `builder`, in a scratch directory outside the repository.
- [ ] The validation against the agentskills.io specification fails on a broken copy and is recorded for the sample skill: frontmatter fields, name and description limits, and directory layout.
- [ ] `evidence/real-task.md` records the task, the result, and the issues. No sample skill is in `.agro/skills/`.

### US-002: Compare the result with the baseline

**Description:** As an operator, I want a comparison for each criterion so that I can see each gain and each regression.

**Acceptance Criteria:**

- [ ] `grades.md` compares the final mean with the baseline for each criterion.
- [ ] No criterion mean is below its baseline, or `grades.md` records the reason.
- [ ] `CHANGELOG.md` has an entry for the change.
- [ ] The repository lint, test, typecheck, build, and link check commands exit 0, or each failure also occurs on `task/1873-builder-rubric` without the edits of this task.

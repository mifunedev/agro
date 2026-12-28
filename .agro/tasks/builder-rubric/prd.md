# PRD: Consensus rubric and baseline grade for the `builder` skill

Status: DRAFT

Issue: #1873. Branch: `task/1873-builder-rubric`.

## Summary

The task builds a weighted rubric that grades the `builder` skill. The rubric takes its criteria from https://agentskills.io and from repository rules. Ten independent graders review the draft before the freeze. One baseline `/grade` round then measures `builder` at commit `eae6f0bfa56fa1ed787b462b053cfc0350108f19`.

## Contract

- **D1:** A frozen, versioned, weighted rubric exists in `.agro/tasks/builder-rubric/`. Each criterion has score anchors. Each criterion cites its agentskills.io source or has the label "repository criterion".
- **D2:** Ten independent graders reviewed the draft. The consensus record gives the objections, the changes, and the final agreement per criterion. No criterion keeps a majority objection.
- **D3:** The task records one baseline `/grade` round with N = 10. The record gives the mean, the spread, the outliers, and the gaps per criterion.
- **D4:** The PR maps D1 to D4 to evidence. The PR gives the baseline score and the top 3 gaps.

## Scope limits

- The task does not edit `.agro/skills/builder/` or another skill.
- The task records proposed fixes and applies none of them.
- The task runs the baseline round only. It runs no improvement round.

## Stories

### US-001: Draft the rubric

**Description:** As an operator, I want a sourced draft rubric so that graders can review concrete criteria.

**Acceptance Criteria:**

- [ ] `rubric-draft.md` has 15 criteria, and the weights sum to 1.00.
- [ ] Each criterion has a 1, a 0.5, and a 0 anchor, and a source link or the label "Repository criterion".
- [ ] `sources.md` gives the URL, the fetch date, and the sha256 of each source page.
- [ ] Each quote in `sources.md` occurs verbatim in its source.

### US-002: Reach consensus and freeze the rubric

**Description:** As an operator, I want ten independent reviews of the draft so that the frozen rubric has broad agreement.

**Acceptance Criteria:**

- [ ] `consensus.md` records ten independent reviews, with the objections and the resulting changes.
- [ ] `consensus.md` gives the final agreement per criterion, and no criterion has a majority objection.
- [ ] `rubric.md` has the line `Rubric version: 1.`, and its commit precedes the baseline round.

### US-003: Record the baseline round

**Description:** As an operator, I want one baseline score so that a later task can measure an improvement of `builder`.

**Acceptance Criteria:**

- [ ] `reports/r0/` holds ten grader reports, and `reports.mjs` exits 0 on them.
- [ ] `grades.md` gives the mean, the spread, the outliers, and the gaps per criterion.
- [ ] `grades.md` lists the proposed fixes for the verified gaps.
- [ ] `git diff --name-only origin/development...HEAD -- .agro/skills` prints nothing.

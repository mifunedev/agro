# PRD: Consensus rubric and baseline grade for the `builder` skill

Status: DONE (all stories accepted, issue #1873)

Issue: #1873. Branch: `task/1873-builder-rubric`.

## Summary

The task builds a weighted rubric that grades the `builder` skill. The rubric takes its criteria from https://agentskills.io and from repository rules. Ten independent graders review the draft before the freeze. The draft had 15 criteria. The frozen version 1 has 14, because the supervisor rule removed C7 after round 3. One baseline `/grade` round then measures `builder` at commit `eae6f0bfa56fa1ed787b462b053cfc0350108f19`.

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

- [x] `rubric-draft.md` has 15 criteria, and the weights sum to 1.00.
- [x] Each criterion has a 1, a 0.5, and a 0 anchor, and a source link or the label "Repository criterion".
- [x] `sources.md` gives the URL, the fetch date, and the sha256 of each source page.
- [x] Each quote in `sources.md` occurs verbatim in its source.

### US-002: Reach consensus and freeze the rubric

**Description:** As an operator, I want ten independent reviews of the draft so that the frozen rubric has broad agreement.

**Acceptance Criteria:**

- [x] `consensus.md` records ten independent reviews, with the objections and the resulting changes.
- [x] `consensus.md` gives the final agreement per criterion, and no criterion has a majority objection.
- [x] `rubric.md` has the line `Rubric version: 1.`, and its commit precedes the baseline round.

### US-003: Record the baseline round

**Description:** As an operator, I want one baseline score so that a later task can measure an improvement of `builder`.

**Acceptance Criteria:**

- [x] `reports/r0/` holds ten grader reports, and `reports.mjs` exits 0 on them.
- [x] `grades.md` gives the mean, the spread, the outliers, and the gaps per criterion.
- [x] `grades.md` lists the proposed fixes for the verified gaps.
- [x] `git diff --name-only origin/development...HEAD -- .agro/skills` prints nothing.

## Lessons

1. **Guard denial.** The Secret-exposure guard denied one early advisor command. The end of that combined command piped the full environment to a count of one variable name. The guard blocked the whole command before it ran, so the command read no value. The advisor removed the environment check, because nothing needed it, and ran the other checks. The advisor bypassed no guard. The session transcript and the worker transcripts of this task show one guard denial, and no other. Do not combine an environment read with other checks.
2. **Reviewer isolation.** In round 2 all reviewers shared one scratch directory. Four reviewers (G2, G4, G7, G10) wrote helper files there, against a read-only brief. Isolation was by instruction, not by structure. A scan of each tool call found no read of another report. Round 3 and the baseline used one directory for each agent. The scans of both found no read of another report. This task fixed the problem from round 3 on.
3. **Three rounds.** Consensus needed three rounds, because early drafts did not define the counting unit or partial credit.
4. **C7 removal.** Scoring ambiguity caused the removal of C7, not a weak source. The gap stays in the rubric. The redistributed weights have no reviewer vote.
5. **Open minority objections.** The objections on C4 (b), C4 (c), and C8 (h) stay open.
6. **Anchors that name builder wording.** Reviewers read `builder` to test the anchors, so some scoring rules name wording that `builder` uses.
7. **One model family.** All graders run one model family. The low sd shows consistent use of the rubric, not a correct rubric.
8. **Late prose check.** `ste-check` exits 1 on the frozen `rubric.md`. Run the check before the freeze next time.

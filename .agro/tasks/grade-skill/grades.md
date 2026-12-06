# Grades — `/grade` skill self-grade

Rubric: [`rubric.md`](rubric.md). Continuous 0–1 per criterion, weighted sum, 3 decimals.
Rubric versions: **v1** (committed in `4d1eaad`, criteria C1–C9) grades every round below. No rubric change so far.
Council shape: 10 independent graders per round, two batches of 5, identical briefs, fresh contexts, read-only. Each grader reads the skill files at the round's artifact SHA and the rubric and PR body file at the round's body SHA, only through `git show <sha>:<path>`, and the evidence base in `ryaneggz/pages` at `8918a1e`.
Statistics: mean, min, max and sample standard deviation (n − 1) of the 10 totals, to 3 decimals.
Stop rule: stop when `delta <= spread`, where `delta` is the mean gain over the previous round under the same rubric version and `spread` is the larger sample SD of the two rounds; or when the remaining gaps need an operator decision; or at 3 improvement rounds (STOP-OPERATOR).
Raw reports: [`reports/`](reports/), one file per grader.

Discarded dispatches: none.

## Round 0 — baseline (rubric v1)

Artifact: skill files at `0d7040b11ad242637bfe6a853ac49387007b7efe` (PR #1737 head before any round-2 edit). PR body: `pr-body.md` at `4d1eaad` (the live PR body at `0d7040b`, copied verbatim). Rubric: `4d1eaad`.
Edits since the previous round: none (baseline).

| Grader | Batch | Total |
| --- | --- | ---: |
| R0-G1 | 1 | 0.729 |
| R0-G2 | 1 | 0.715 |
| R0-G3 | 1 | 0.693 |
| R0-G4 | 1 | 0.712 |
| R0-G5 | 1 | 0.712 |
| R0-G6 | 2 | 0.714 |
| R0-G7 | 2 | 0.702 |
| R0-G8 | 2 | 0.694 |
| R0-G9 | 2 | 0.723 |
| R0-G10 | 2 | 0.699 |

| Mean | Min | Max | SD |
| ---: | ---: | ---: | ---: |
| 0.709 | 0.693 | 0.729 | 0.012 |

Arithmetic check: every stated total is within 0.001 of Σ weight × criterion score (largest difference 0.0005, R0-G6 and R0-G8). No report rejected.

Mean per criterion: C1 0.932 · C2 0.515 · C3 0.962 · C4 0.264 · C5 0.923 · C6 0.949 · C7 0.947 · C8 0.867 · C9 0.370.

First-gap counts: C4 10/10. Second: C2 10/10. Third: C9 10/10.

Top gaps by weight × missing score: C4 (0.18 × 0.736 = 0.132), C2 (0.18 × 0.485 = 0.087), C9 (0.05 × 0.630 = 0.032), C8 (0.09 × 0.133 = 0.012).

Verified findings (advisor checked each in source before the fix brief):

- C4: L2, L3, L5, L6, L8 and L10 are absent from SKILL.md at `0d7040b`, and L1, L4, L7, L9 and L11 are partial (10/10). This matches the lessons file's own "PR #1737:" lines.
- C2: no `git show <sha>:<path>` read rule, no rule for a mid-round change, no fix-worker brief contents, no outlier definition, no definition of `<slug>` for a PR artifact or of "beside the artifact", no batch column in the round table (each named by 3 or more graders; confirmed in SKILL.md §§ 0, 2, 3, 4).
- C9: the PR body has no open-decisions section (10/10; confirmed, no such heading).
- C8: "The source run had no `grades.md` yet" (`pr-body.md:52`, `:84`) is stale; `grades.md` exists at `ryaneggz/pages@8918a1e` (R0-G3).
- C8: "`/delegate` dispatches each grader" (`pr-body.md:22`) overstates: `/delegate` runs `prd.json` stories, and graders are not stories (R0-G7).
- C1: `/code-review` is in the description but not in the body Boundaries table (R0-G7; confirmed).
- C3: SKILL.md does not say that `delta` uses the rounded means (R0-G3, R0-G8, R0-G10; confirmed in `stats.mjs`).

Rejected findings:

- C1: "the `/council` boundary uses 'distinct lenses', which is in council's body but not its description" (R0-G1, R0-G5, R0-G8). Not a defect: the council description says "independent perspectives", and its body defines those perspectives as lenses (`council/SKILL.md:38`). No contradiction.
- C1: "the `/audit` 'pass/fail verdict' is narrower than audit's eight-target description" (R0-G6). Not a defect: each audit target returns a verdict; the boundary names the verdict type, not the targets.

Decision: continue (baseline). The fix goes to story US-002 (E1–E12 plus the verified findings above).

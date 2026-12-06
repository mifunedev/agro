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

## Round 1 (rubric v1)

Artifact: skill files and `pr-body.md` at `1c6626b4df8573799db97ce34012eea7d3f504a8`. Rubric: v1 at `4d1eaad`.
Edits since the previous round: story US-002 (`423d8a2e`): E1–E12 and the round 0 verified findings. New `scripts/reports.mjs`; `stats.mjs` uses the two-round sample-SD spread.

| Grader | Batch | Total |
| --- | --- | ---: |
| R1-G1 | 1 | 0.919 |
| R1-G2 | 1 | 0.914 |
| R1-G3 | 1 | 0.932 |
| R1-G4 | 1 | 0.924 |
| R1-G5 | 1 | 0.918 |
| R1-G6 | 2 | 0.928 |
| R1-G7 | 2 | 0.921 |
| R1-G8 | 2 | 0.936 |
| R1-G9 | 2 | 0.937 |
| R1-G10 | 2 | 0.921 |

```text
$ node .agro/skills/grade/scripts/stats.mjs --prev-scores 0.729,0.715,0.693,0.712,0.712,0.714,0.702,0.694,0.723,0.699 0.919 0.914 0.932 0.924 0.918 0.928 0.921 0.936 0.937 0.921
n: 10
mean: 0.925
min: 0.914
max: 0.937
sd: 0.008
mean_prev: 0.709
sd_prev: 0.012
spread: 0.012
delta: 0.216
decision: continue
```

Arithmetic check: `reports.mjs rubric.md reports/r1/*.txt` exit 0, 10 ok, largest difference 0.000.
Mean per criterion: C1 0.947 · C2 0.819 · C3 0.987 · C4 0.964 · C5 0.952 · C6 0.929 · C7 0.944 · C8 0.898 · C9 0.915.
First-gap counts: C2 10/10.
Top gaps: C2 (0.18 × 0.181 = 0.033), C8 (0.09 × 0.102 = 0.009), C6 (0.10 × 0.071 = 0.007), C4 (0.18 × 0.036 = 0.006), C1 (0.10 × 0.053 = 0.005), C7 (0.08 × 0.056 = 0.004), C9 (0.05 × 0.085 = 0.004).

Verified findings:

- C2: `§ 4` item 7 sends the fix worker "through `/delegate`", but `/delegate` runs `prd.json` stories, and the skill does not say to write one; the grader dispatch tool is unstated (R1-G4, G5, G6, G7, G10; `delegate/SKILL.md` § Dispatch record).
- C2: a PR body is not a git file, so `git show` cannot pin it (R1-G2, G3, G5, G8, G10).
- C2: no rule for a rejected report file left in `reports/r<k>/`, for replacement naming, or for re-running `reports.mjs` after a replacement (R1-G1, G2, G3, G6, G7).
- C2: Rule 4 "dispatch the round again" conflicts with Rule 2 after a rubric change (R1-G1, G10); no round name for a baseline re-grade under a new version (R1-G4, G7, G9, G10).
- C2: "reasons break the rubric" (outlier) and "needs an operator decision" are undefined; no rule for choosing a graded round or an ungraded post-final edit (R1-G2, G3, G5, G6, G8).
- C8: "No guard blocked an action in round 2" (`pr-body.md:153`) names a round that `grades.md` does not have (8 graders).
- C8: "The grading run showed" (`pr-body.md:148`) overstates L4, which argues a risk (R1-G1, G2; confirmed in `grade-lessons.md` L4).
- C8: "Lesson-versus-operator-method conflicts: none" (`pr-body.md:62`) understates that the `--rounds` cap adds a stop condition (R1-G5, G6, G9, G10).
- C8: the checklist ticks "lint, typecheck, test, and build pass" with 7 local herdr failures listed elsewhere (R1-G1, G5, G9).
- C6: no test for the `duplicate grader line` and `duplicate score line` rejections (`reports.mjs:65,68`; 9 graders), and no explicit case where the current sd is the larger (R1-G1, G2, G3).
- C4: L9's practice (draft the fix brief from batch 1, dispatch after batch 2) and L8's operator route for a post-stop defect are not stated (R1-G1, G3, G4, G5, G9).
- C7: the hedge "you can add" (`rubric-template.md:18`), the phrase "gets a fix also after" (SKILL.md § Correctness channel), and the long § 2 "Check each report" item 1 (R1-G1, G2, G6, G7, G10).
- C9: choices that are not listed as open decisions: one replacement then `BLOCKED`, the `pr-<number>` folder, the first-gap preference (R1-G6, G7, G9, G10).
- C1: "a PR" in the trigger overlaps `/audit`'s "audit PR N", with no tie-break (R1-G10).

Rejected findings:

- C1: the `/council` "distinct lenses" and `/audit` "pass/fail" wordings (R1-G1, G2, G3, G4, G5, G6, G7, G8, G9). Rejected in round 0 for the same reason: no contradiction with the neighbour's description.
- C8: "Results is a placeholder" (8 graders). Not a defect of the fix round: the final means exist only after the last round. The final results go into `pr-body.md` through a worker after the last round, recorded below as an ungraded post-final edit.
- C7: "ste-check not confirmed" (R1-G10). The grader brief allows only `node`; the advisor ran ste-check (exit 0) at `1c6626b4`.

Decision: continue (delta 0.216 > spread 0.012). Fix round 2 goes to story US-003.

## Round 2 (rubric v1)

Artifact: skill files and `pr-body.md` at `73be264901af20a40dbdf8a18b95d57f2fb99ef5`. Rubric: v1 at `4d1eaad`.
Edits since the previous round: story US-003 (`b68eb733`): the round 1 verified findings (dispatch and PR-body pinning, rejected-report handling, Rule 4 versus Rule 2, definitions, L8/L9 details, two tests, STE fixes, PR body fixes, three open decisions).

| Grader | Batch | Total |
| --- | --- | ---: |
| R2-G1 | 1 | 0.918 |
| R2-G2 | 1 | 0.941 |
| R2-G3 | 1 | 0.917 |
| R2-G4 | 1 | 0.879 |
| R2-G5 | 1 | 0.927 |
| R2-G6 | 2 | 0.914 |
| R2-G7 | 2 | 0.934 |
| R2-G8 | 2 | 0.933 |
| R2-G9 | 2 | 0.929 |
| R2-G10 | 2 | 0.927 |

```text
$ node .agro/skills/grade/scripts/stats.mjs --prev-scores 0.919,0.914,0.932,0.924,0.918,0.928,0.921,0.936,0.937,0.921 0.918 0.941 0.917 0.879 0.927 0.914 0.934 0.933 0.929 0.927
n: 10
mean: 0.922
min: 0.879
max: 0.941
sd: 0.017
mean_prev: 0.925
sd_prev: 0.008
spread: 0.017
delta: -0.003
decision: stop
```

Arithmetic check: `reports.mjs rubric.md reports/r2/*.txt` exit 0, 10 ok, largest difference 0.000.
Outliers: none. The median total is 0.927; R2-G4 (0.879) is 0.048 from it, inside the 0.050 threshold.
Mean per criterion: C1 0.952 · C2 0.854 · C3 0.988 · C4 0.968 · C5 0.950 · C6 0.954 · C7 0.937 · C8 0.750 · C9 0.932.
First-gap counts: C2 8/10, C8 2/10.
Top gaps: C2 (0.18 × 0.146 = 0.026), C8 (0.09 × 0.250 = 0.023), C7 (0.08 × 0.063 = 0.005), C4 (0.18 × 0.032 = 0.006), C6 (0.10 × 0.046 = 0.005).

Verified findings:

- C8 (defect: false claim): `pr-body.md:52` puts the one-replacement rule at "Check each report" item 2; at `73be264` it is item 3 (10/10). US-003 renumbered the items and left the locator.
- C8 (defect: false claim): `pr-body.md:53` cites "§ 2 item 4" for finding verification; that item is the pinned-read note, and verification is "Check each report" item 7, Rule 9 and § 4 (10/10).
- C8 (defect: false claim): E1 cites "§ 2 items 1–3" for the fix-worker sentence, which is item 4 (R2-G9).
- C8 (defect: contradiction): `pr-body.md:62` "conflicts: one addition" lists three additions (R2-G5, G6, G7, G8, G10).
- C8 (defect: stale claim): "What remains unverified" says the rounds after round 0 are still to run; `grades.md` at `73be264` records round 1 (R2-G1, G4, G6).
- C8 (defect: false claim): Stories lists US-001 and US-002, but `prd.json` has US-003 with `passes: true`, and Verification cites the US-003 commit (R2-G7, G8).
- C2 (defect: apparent contradiction): Rule 6 says the advisor never edits the artifact, while § 4 item 7 has the advisor publish `pr-body.md` with `gh pr edit` (R2-G3).
- C2 (not a defect): the `prd.json` slug for a fix story on an artifact outside a task folder, the round-folder names for `Round 0-v<n>`, a verbatim grader-brief template, commit-and-pin of an uncommitted `--rubric`, and the `--rounds` reset on a non-scope version change (several graders). These are completeness gaps, not false claims; the run stopped, so they go to the PR Lessons.

Rejected findings:

- C1: the `/council` "distinct lenses" and `/audit` wordings (several graders). Same reason as rounds 0 and 1.
- C1: "the PR tie-break is only in the body table, not the description" (R2-G2, G4, G6, G10). Not a defect: the description already sends a pass/fail promotability verdict to `/audit`; the table adds the PR wording.
- C8: "Results is a placeholder" (several graders). Same reason as round 1; the correctness fix below adds the rounds 0–2 results.

Decision: stop — STOP-CONVERGED (delta −0.003 ≤ spread 0.017, two consecutive rounds under rubric v1). Final graded mean under v1: 0.922 (baseline 0.709).

Correctness channel: the verified defects above are false claims or contradictions. The `--rounds` cap (3) allows one more round, so the correctness-only fix (story US-004) is graded in round 3.

## Round 3 (rubric v1) — correctness-channel round

Artifact: skill files and `pr-body.md` at `934062b27553fa75eeaa514fc31c19c1d8a281f1`. Rubric: v1 at `4d1eaad`.
Edits since the previous round: story US-004 (`bda97796`), correctness only: the E1/E6/E7 locators, the conflicts count, the stale "What remains unverified" line, Stories US-003/US-004, the Self-grade results for rounds 0–2, the Rule 6 publication sentence in SKILL.md § 4 item 7, and a Lessons bullet for the unfixed round 2 gaps.

| Grader | Batch | Total |
| --- | --- | ---: |
| R3-G1 | 1 | 0.916 |
| R3-G2 | 1 | 0.937 |
| R3-G3 | 1 | 0.936 |
| R3-G4 | 1 | 0.936 |
| R3-G5 | 1 | 0.930 |
| R3-G6 | 2 | 0.921 |
| R3-G7 | 2 | 0.936 |
| R3-G8 | 2 | 0.937 |
| R3-G9 | 2 | 0.927 |
| R3-G10 | 2 | 0.929 |

```text
$ node .agro/skills/grade/scripts/stats.mjs --prev-scores 0.918,0.941,0.917,0.879,0.927,0.914,0.934,0.933,0.929,0.927 0.916 0.937 0.936 0.936 0.930 0.921 0.936 0.937 0.927 0.929
n: 10
mean: 0.931
min: 0.916
max: 0.937
sd: 0.007
mean_prev: 0.922
sd_prev: 0.017
spread: 0.017
delta: 0.009
decision: stop
```

Arithmetic check: `reports.mjs rubric.md reports/r3/*.txt` exit 0, 10 ok, largest difference 0.001 (R3-G4).
Outliers: none (median 0.930; the farthest total, R3-G1 0.916, is 0.014 away).
Mean per criterion: C1 0.950 · C2 0.830 · C3 0.990 · C4 0.972 · C5 0.953 · C6 0.956 · C7 0.939 · C8 0.876 · C9 0.936.
First-gap counts: C2 10/10.
Top gaps: C2 (0.18 × 0.170 = 0.031), C8 (0.09 × 0.124 = 0.011), C7 (0.08 × 0.061 = 0.005), C4 (0.18 × 0.028 = 0.005), C1 (0.10 × 0.050 = 0.005).

Verified findings:

- C8 (defect: contradiction): `pr-body.md` method item 7 says "The advisor fixes each verified defect"; SKILL.md Rule 6 and § 4 Correctness channel item 2 assign the fix to a worker (R3-G1, G2, G4, G6, G10).
- C8 (defect: contradiction): the Self-grade Results line says round 3 is graded and that its mean becomes an "ungraded post-final line" (R3-G1, G9, G6). The advisor brief for US-004 caused this wording.
- C8 (defect: stale evidence): the Verification block ran at the US-003 commit, before the US-004 SKILL.md edit (8 graders).
- C2 (not a defect): the same completeness gaps as round 2, which the PR Lessons already list (10/10).

Rejected findings:

- C1: the `/council` "distinct lenses" wording and the body-only PR tie-break (several graders). Same reason as rounds 0–2.
- C8: "CI is green cannot be confirmed at the pinned SHA" (R3-G5, G7, G8, G9, G10). Not a defect of the artifact: CI evidence lives on GitHub, not in git; the advisor checks it with `gh pr checks` and quotes it in the PR body.

Decision: stop — STOP-CONVERGED (delta 0.009 ≤ spread 0.017). This is the third improvement round under rubric v1, so the `--rounds` cap (3) is also reached. Final graded mean: **0.931** (baseline 0.709, gain +0.222 under rubric v1).

Correctness channel: the three verified defects above are fixed by story US-005 and recorded below as an ungraded post-final edit, because the cap allows no further round.

## Post-final edits (ungraded)

Revision: `fa183f5e` (story US-005). Defects: the three round 3 verified defects in `pr-body.md` — method item 7 named the advisor as the fixer (against SKILL.md Rule 6); the Self-grade Results line called round 3 both graded and ungraded; the Verification block predated the US-004 SKILL.md edit. The edit also writes the round 3 result into the Self-grade section and adds US-005 to Stories.
Revision: `9ca21b72` (story US-006). Change: two bullets in the `pr-body.md` Lessons section (the outcome-precedence gap and the records disclosure).
Revision: `8d029bd0` (story US-007). Change: the "Advisor gate run" block at the end of the `pr-body.md` Verification section.
Revision: story US-008 (this disclosure fix). Change: this list and the matching sentence in the `pr-body.md` Self-grade section.
Reason for no graded round for these edits: round 3 used the third and last improvement round that the `--rounds` cap (3) allows under rubric v1.

Outcome note: at round 3 two stop conditions held at once: `decision: stop` (STOP-CONVERGED) and the `--rounds` cap (STOP-OPERATOR). The advisor records STOP-CONVERGED because the stop rule held at round 2 and held again at round 3; the cap did not cut the run short. SKILL.md does not state which outcome wins when both hold; the PR Lessons record this.

## Summary

| Round | Revision | Rubric | Mean | SD | Delta | Spread | Decision |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| 0 | `0d7040b` | v1 | 0.709 | 0.012 | — | — | baseline |
| 1 | `1c6626b` | v1 | 0.925 | 0.008 | +0.216 | 0.012 | continue |
| 2 | `73be264` | v1 | 0.922 | 0.017 | −0.003 | 0.017 | stop (STOP-CONVERGED) |
| 3 | `934062b` | v1 | 0.931 | 0.007 | +0.009 | 0.017 | stop (STOP-CONVERGED; cap reached) |

40 graded reports, 0 rejected, 0 replacements, 0 discarded dispatches. One rubric version (v1); no delta crosses versions. Final mean 0.931 against baseline 0.709 (+0.222).

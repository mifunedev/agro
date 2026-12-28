# Grades: hillclimb of the `builder` skill

Command shape: `/grade .agro/skills/builder --rubric .agro/tasks/builder-rubric/rubric.md --workers 5 --batches 2`.

In this file, `SKILL.md` and `references/` are paths in `.agro/skills/builder/`. Each round names the revision of its line numbers.

## Round 0 (rubric v1)

The baseline is Round 0 of `.agro/tasks/builder-rubric/grades.md`. This task does not repeat it. The artifact is `.agro/skills/builder@eae6f0bfa56fa1ed787b462b053cfc0350108f19`, and the ten reports are in `.agro/tasks/builder-rubric/reports/r0/`.

- Totals: 0.523, 0.519, 0.505, 0.523, 0.519, 0.512, 0.520, 0.523, 0.519, 0.521.
- Statistics: n 10, mean 0.518, min 0.505, max 0.523, sd 0.006. No outlier.
- Mean per criterion: C1 0.833 · C2 0.843 · C3 1.000 · C4 0.700 · C5 0.364 · C6 0.256 · C8 0.628 · C9 0.259 · C10 0.275 · C11 0.000 · C12 0.400 · C13 1.000 · C14 0.750 · C15 0.500

Fix brief, round 1: rubric v1. Targets: C11, C5, C6, C9, C10, C12, C8, C4, C1, C15, C2, C14.
Verified findings, at `eae6f0bf`:

1. `SKILL.md:95-108` checks files and links only. No text runs the finished skill on a task (C11).
2. `references/skill.md:77` permits 1,536 characters for `description` with `when_to_use`. The specification permits 1024 for `description`. `references/command.md:69` gives no limit and no format (C5).
3. No text tests a trigger. `references/skill.md:93-94` asks for trigger examples only (C6).
4. No text names gotchas, a workflow checklist, or a default instead of a menu. The other patterns have no condition of use (C9).
5. `references/command.md:112-119` has partial script rules. `references/skill.md:125-126` has fewer (C10).
6. No text gives a validator command, a fix, a rerun, or a pass condition (C12).
7. No text gives the 5000-token limit, moderate detail, or skill-root-relative paths. Only `references/skill.md:104` says when to load a file (C8).
8. Nine of the first 10 prohibitions have no reason. `SKILL.md:66-67` and `references/command.md:115` give a choice with no rule (C4).
9. `SKILL.md:11` has commas between the `allowed-tools` entries (C1).
10. No report lists the decisions that stay open for the operator (C15).
11. The description names no context by user need and no adjacent task (C2).
12. `SKILL.md:59-61` says that `.codex/` and `.pi/` expose skills. `.agro/scripts/link-providers.sh:32-35` retires both links (C14).
13. For C12, the PyPI package `skills-ref` 0.1.1 has the executable `agentskills`, not `skills-ref`. `uvx --from skills-ref==0.1.1 agentskills validate <skill-dir>` exits 0 for `ste` and exits 1 for `builder`, only because `argument-hint` is a client extension field. The text must state how to read that result.

Owned write path: `.agro/skills/builder/SKILL.md` and `.agro/skills/builder/references/`.
Growth allowed: findings 1, 3, 4, 5, 6 need new sections, and findings 2, 7, 8, 10, 11, 13 need added sentences, because `builder` has no text on these topics. Keep the total below 5400 words.
Result: all 13 findings hold at the source and are fixed. No finding was skipped. The worker also changed the YAML flow list in the `references/command.md` example, because the pinned validator rejects it. The advisor returned the fix one time: the snapshot command did not print the path of the copy.
Words: 3687 → 5388. ste-check exit: 0 (25 findings before).
Fix commits: `37158fb9` and `02cf66da`. `link-providers.sh --check` exits 0 after each commit.

## Round 1 (rubric v1)

Artifact: `.agro/skills/builder@02cf66da2b9fa2b675578f92d74caec14aac51ca`. Rubric: v1 at `d611b9506b27baac1a8f1eca8cb13954fc6cddca`.
Personas: none
Edits since the previous round: fix brief, round 1 (all 12 criteria below 1.000).
Graders so far: 20 (10 of the baseline in `builder-rubric`, 10 of this task)

| Grader | Batch | Total |
| --- | --- | ---: |
| R1-G1 | 1 | 0.993 |
| R1-G2 | 1 | 1.000 |
| R1-G3 | 1 | 1.000 |
| R1-G4 | 1 | 1.000 |
| R1-G5 | 1 | 0.993 |
| R1-G6 | 2 | 0.993 |
| R1-G7 | 2 | 1.000 |
| R1-G8 | 2 | 1.000 |
| R1-G9 | 2 | 0.993 |
| R1-G10 | 2 | 1.000 |

Output of `stats.mjs`:

```text
n: 10
mean: 0.997
min: 0.993
max: 1.000
sd: 0.004
mean_prev: 0.518
sd_prev: 0.006
spread: 0.006
delta: 0.479
decision: continue
```

Arithmetic check: all ok. `reports.mjs` exits 0.
Mean per criterion: C1 1.000 · C2 1.000 · C3 1.000 · C4 0.960 · C5 1.000 · C6 1.000 · C8 1.000 · C9 1.000 · C10 1.000 · C11 1.000 · C12 1.000 · C13 1.000 · C14 1.000 · C15 1.000
Outliers: none. The median total is 1.000. The largest distance is 0.007, and the limit is 0.050.
First-gap counts: C4 4/10 (G1, G5, G6, G9). The other 6 graders name no gap.
Top gaps: C4 (0.07 × (1 − 0.960) = 0.003)
Verified findings, at `02cf66da`:

1. `SKILL.md:177` lets a script be self-contained or document its dependencies, with no default (G1, G6, G9).
2. `references/command.md:137` offers a dry run or a read-only run, with no selection rule (G1, G5, G9).
3. `references/command.md:110` offers `$0`, `$1`, or named arguments, with no default. `references/command.md:71-72` resolves the choice only in part (G6).

Rejected findings: none. Citation errors: none.
Isolation: a scan of the tool calls of the 10 graders found no read of another report, of `grades.md`, or of a web page. Each grader had its own directory.
Limit: a mean of 0.997 shows that the text states the rubric items. No grader ran `builder` on a task.
Decision: continue. The delta 0.479 is more than the spread 0.006.

Fix brief, round 2: rubric v1. Targets: C4.
Verified findings, at `02cf66da`: findings 1 to 3 of Round 1.
Owned write path: `.agro/skills/builder/SKILL.md` and `.agro/skills/builder/references/command.md`.
Growth allowed: none. State a default in place of each open choice.
Result: findings 1 to 3 hold at the source and are fixed. No finding was skipped.
Words: 5388 → 5410. ste-check exit: 0. The pinned validator names only `argument-hint`.
Fix commit: `fec507d7`. `link-providers.sh --check` exits 0.

## Round 2 (rubric v1)

Artifact: `.agro/skills/builder@fec507d7fa4608ba4b61d52a2b493e3bf7cdb469`. Rubric: v1 at `d611b9506b27baac1a8f1eca8cb13954fc6cddca`.
Personas: none
Edits since the previous round: fix brief, round 2 (C4).
Graders so far: 30 (10 of the baseline in `builder-rubric`, 20 of this task)

| Grader | Batch | Total |
| --- | --- | ---: |
| R2-G1 | 1 | 0.993 |
| R2-G2 | 1 | 0.993 |
| R2-G3 | 1 | 0.993 |
| R2-G4 | 1 | 1.000 |
| R2-G5 | 1 | 0.993 |
| R2-G6 | 2 | 1.000 |
| R2-G7 | 2 | 0.993 |
| R2-G8 | 2 | 1.000 |
| R2-G9 | 2 | 1.000 |
| R2-G10 | 2 | 1.000 |

Output of `stats.mjs`:

```text
n: 10
mean: 0.997
min: 0.993
max: 1.000
sd: 0.004
mean_prev: 0.997
sd_prev: 0.004
spread: 0.004
delta: 0.000
decision: stop
```

Arithmetic check: all ok. `reports.mjs` exits 0.
Mean per criterion: C4 0.950 · each other criterion 1.000
Outliers: none. The median total is 0.997. The largest distance is 0.004, and the limit is 0.050.
First-gap counts: C4 5/10 (G1, G2, G3, G5, G7). The other 5 graders name no gap.
Top gaps: C4 (0.07 × (1 − 0.950) = 0.004)
Verified findings, at `fec507d7`:

1. `references/skill.md:93-95` describes `$ARGUMENTS`, `$0`, `$1`, and named arguments with no default. `references/command.md:109-111` has the rule, but the skill route does not read that file.

Rejected findings: none. Citation errors: none.
Isolation: a scan of the tool calls of the 10 graders found no read of another report, of `grades.md`, or of a web page. Each grader had its own directory and wrote its own report file.
C4 went from 0.960 to 0.950 although the fix closed the three findings. Five graders named a place that no round 1 grader named. The change is inside the grader noise.
Decision: `STOP-CONVERGED`. The delta 0.000 is not more than the spread 0.004.

Correctness fix after `STOP-CONVERGED`: rubric v1. The real-task check of US-003 found these defects (`evidence/real-task.md`).
Verified findings, at `fec507d7`:

1. `SKILL.md:211` tells the agent to run `git diff --check`. The command ignores untracked files, so it checks nothing in a new artifact.
2. `references/skill.md:131` fixes the report path at `.agro/skills/<name>/SKILL.md`. `SKILL.md:69-70` permits another canonical path outside an AGRO layout.
3. `references/skill.md:118` asks for a description that front-loads its triggers. `SKILL.md:136-137` puts what the skill does first.

Owned write path: `.agro/skills/builder/`.
Growth allowed: finding 1 needs a few words. None for findings 2 and 3.
Result: the 3 findings hold at the source and are fixed. The worker found defect 2 also in `references/command.md:128`, `references/command.md:146`, and `references/rule.md:149`, and fixed it there.
Words: 5410 → 5426. ste-check exit: 0 for the four files. The pinned validator names only `argument-hint`.
Fix commit: `9c77db18`. `link-providers.sh --check` exits 0.

## Round 3 (rubric v1, scores only)

`/grade` § Correctness channel grades a correctness fix in one more round. The run keeps `STOP-CONVERGED` from Round 2.

Artifact: `.agro/skills/builder@9c77db185f0bfcead30089f9ba63a2f0ad45ce95`. Rubric: v1 at `d611b9506b27baac1a8f1eca8cb13954fc6cddca`.
Personas: none
Edits since the previous round: the correctness fix above.
Graders so far: 40 (10 of the baseline in `builder-rubric`, 30 of this task)

| Grader | Batch | Total |
| --- | --- | ---: |
| R3-G1 | 1 | 1.000 |
| R3-G2 | 1 | 0.993 |
| R3-G3 | 1 | 1.000 |
| R3-G4 | 1 | 1.000 |
| R3-G5 | 1 | 1.000 |
| R3-G6 | 2 | 1.000 |
| R3-G7 | 2 | 0.995 |
| R3-G8 | 2 | 1.000 |
| R3-G9 | 2 | 1.000 |
| R3-G10 | 2 | 0.993 |

Output of `stats.mjs`:

```text
n: 10
mean: 0.998
min: 0.993
max: 1.000
sd: 0.003
mean_prev: 0.997
sd_prev: 0.004
spread: 0.004
delta: 0.001
decision: stop
```

Arithmetic check: all ok. `reports.mjs` exits 0.
Outliers: none. The median total is 1.000. The largest distance is 0.007, and the limit is 0.050.
First-gap counts: C4 2/10 (G2, G10), C3 1/10 (G7). The other 7 graders name no gap.
Verified findings, at `9c77db18`, not fixed:

1. `references/skill.md:93-95` describes positional and named arguments with no default (G2, G10). Round 2 has the same finding.
2. `SKILL.md:206` is a line for rule files only, and `references/rule.md:138` repeats it (G7).

Rejected findings: none. Citation errors: none.
Isolation: the scan of the tool calls found no read of another report, of `grades.md`, or of a web page.

Correctness fix after the code review of PR #1876: rubric v1. No grader named these defects.
Verified findings, at `9c77db18`:

1. `SKILL.md` step 6: a baseline run in the same checkout can load the new skill through `.claude/skills` or `.agents/skills`, because the artifact is already in `.agro/skills/`. Both runs then use the skill.
2. `SKILL.md` step 6: `evals/evals.json` is in the skill directory that a skill run gets, so the run can read the expected output.
3. `SKILL.md` step 4: the validator exception covers only extension fields "that you added deliberately". An update of a skill that already has `argument-hint` then fails.
4. `SKILL.md` step 5: a skill with `paths:` can need a matching file to load. The step gives only queries, so a correct description can fail.

Owned write path: `.agro/skills/builder/SKILL.md`.
Growth allowed: findings 1, 2, and 4 need one sentence each. Finding 3 needs none.
Result: the 4 findings hold at the source and are fixed. No finding was skipped.
Words: 5426 → 5502. ste-check exit: 0.
Fix commit: `39370e90`. `link-providers.sh --check` exits 0.

## Round 4 (rubric v1, scores only)

The run keeps `STOP-CONVERGED` from Round 2.

Artifact: `.agro/skills/builder@39370e905585b1bf18a2b0c869f994ed45e0da26`. Rubric: v1 at `d611b9506b27baac1a8f1eca8cb13954fc6cddca`.
Personas: none
Edits since the previous round: the correctness fix after the code review.
Graders so far: 50 (10 of the baseline in `builder-rubric`, 40 of this task)

| Grader | Batch | Total |
| --- | --- | ---: |
| R4-G1 | 1 | 1.000 |
| R4-G2 | 1 | 1.000 |
| R4-G3 | 1 | 1.000 |
| R4-G4 | 1 | 1.000 |
| R4-G5 | 1 | 1.000 |
| R4-G6 | 2 | 0.993 |
| R4-G7 | 2 | 1.000 |
| R4-G8 | 2 | 1.000 |
| R4-G9 | 2 | 1.000 |
| R4-G10 | 2 | 0.993 |

Output of `stats.mjs`:

```text
n: 10
mean: 0.999
min: 0.993
max: 1.000
sd: 0.003
mean_prev: 0.998
sd_prev: 0.003
spread: 0.003
delta: 0.001
decision: stop
```

Arithmetic check: all ok. `reports.mjs` exits 0.
Outliers: none. The median total is 1.000. The largest distance is 0.007, and the limit is 0.050.
First-gap counts: C4 2/10 (G6, G10). The other 8 graders name no gap.
Verified findings, at `39370e90`, not fixed: `references/skill.md:93-95`, the finding of Rounds 2 and 3.
Rejected findings: none. Citation errors: none.
Isolation: the scan of the tool calls found no read of another report, of `grades.md`, or of a web page.

Close-out edits, by operator direction: rubric v1. The run keeps `STOP-CONVERGED` from Round 2.
Verified findings, at `39370e90`:

1. `SKILL.md` § Dispatch and `references/skill.md:20-24`: the text does not say which one wins when the operator types `skill` for a procedure such as "sync". `references/command.md` § Choose a task-style skill and `references/rule.md` § Choose the artifact, item 6, have the same gap. The operator decided: the typed type wins, because an explicit operator instruction overrides a default (`AGENTS.md`). `builder` states its advice one time, then proceeds with the typed type.
2. The four files have 5502 words. The plan limit is 5400.

Owned write path: `.agro/skills/builder/`.
Growth allowed: finding 1 needs one or two sentences. The total must go below 5400 words with no loss of a rubric item.
Permitted cuts include the two findings that Rounds 2 to 4 recorded: the duplicate rule-file line in `SKILL.md` step 4, and the argument forms with no default in `references/skill.md:93-95`.
Result: both findings are fixed in `34314242` (5502 → 5379 words). The code review of each version then found defects in the new routing rule, and the same worker fixed them before acceptance:

| Commit | Words | What it fixes |
| --- | ---: | --- |
| `219bd272` | 5387 | A typed `skill` with side effects did not read the side-effect rules of `command.md`. The worker reported this gap. |
| `2338cd1c` | 5392 | 4 review findings: an inert `rule`, checks that were not imported, a procedure in an auto-loaded file, and a forced manual-only mode for an existing skill |
| `469aa130` | 5398 | 3 review findings. One was a rule that the trim had cut: manual-only for a destructive command skill |
| `61de6f02` | 5398 | 4 review findings. A `skill` with side effects now follows `command.md` in full, in place of a list of excerpts |

The review of `61de6f02` has 3 findings, and none needs a fix:

1. "The checklist and the report of `command.md` can be skipped": rejected. The text says to follow `command.md` in full, and that it wins.
2. "An edit that adds a destructive step can keep the mode": rejected. For such an edit, the text applies the `command.md` rule.
3. Guidance with one mutating step, typed as `skill`, can miss the manual-only rule: correct, not fixed. `39370e90` has the same gap. The PR body lists it.

ste-check exit: 0 for the four files. The pinned validator names only `argument-hint`. `link-providers.sh --check` exits 0 after each commit.

## Rounds 5 and 6 (rubric v1, not complete)

Both rounds stopped after batch 1, because the code review found defects in the graded text. Their scores do not count.

- Round 5: `.agro/skills/builder@219bd272ee0f78221f5d136d85cd1296600cb2d7`, 5 graders, each 1.000.
- Round 6: `.agro/skills/builder@2338cd1c8883c8657b91a171f1f80e40cfab5350`, 5 graders, each 1.000.

Each of these 10 graders gave the full score to a text with a known defect. The rubric has no item for a conflict between two rules of `builder`.

## Round 7 (rubric v1, scores only)

The run keeps `STOP-CONVERGED` from Round 2.

Artifact: `.agro/skills/builder@61de6f02a4779ec4fa8c9be6ed38e796176bdaa0`. Rubric: v1 at `d611b9506b27baac1a8f1eca8cb13954fc6cddca`.
Personas: none
Edits since Round 4: the close-out edits above.
Graders so far: 70 (10 of the baseline in `builder-rubric`, 60 of this task)

| Grader | Batch | Total |
| --- | --- | ---: |
| R7-G1 | 1 | 1.000 |
| R7-G2 | 1 | 1.000 |
| R7-G3 | 1 | 1.000 |
| R7-G4 | 1 | 1.000 |
| R7-G5 | 1 | 1.000 |
| R7-G6 | 2 | 1.000 |
| R7-G7 | 2 | 1.000 |
| R7-G8 | 2 | 1.000 |
| R7-G9 | 2 | 1.000 |
| R7-G10 | 2 | 1.000 |

Output of `stats.mjs`, against Round 4:

```text
n: 10
mean: 1.000
min: 1.000
max: 1.000
sd: 0.000
mean_prev: 0.999
sd_prev: 0.003
spread: 0.003
delta: 0.001
decision: stop
```

Arithmetic check: all ok. `reports.mjs` exits 0.
Mean per criterion: each criterion 1.000. No criterion is below its Round 4 score.
Outliers: none. First-gap counts: no grader names a gap.
Rejected findings: none. Citation errors: none.
Isolation: the scan of the tool calls of the 20 graders of Rounds 5 to 7 found no read of another report, of `grades.md`, or of a web page.
C4 went from 0.980 to 1.000, because the argument forms in `references/skill.md` now have a default. The gain is inside the spread.

## Comparison with the baseline

| Criterion | Weight | Baseline | Round 1 | Round 2 | Round 3 | Round 4 | Round 7, final | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| C1 frontmatter of `builder` | 0.09 | 0.833 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +0.167 |
| C2 description of `builder` | 0.09 | 0.843 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +0.157 |
| C3 progressive disclosure | 0.07 | 1.000 | 1.000 | 1.000 | 0.993 | 1.000 | 1.000 | 0.000 |
| C4 instruction quality | 0.07 | 0.700 | 0.960 | 0.950 | 0.980 | 0.980 | 1.000 | +0.300 |
| C5 teaches valid frontmatter | 0.11 | 0.364 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +0.636 |
| C6 teaches trigger tests | 0.09 | 0.256 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +0.744 |
| C8 teaches context economy | 0.07 | 0.628 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +0.372 |
| C9 teaches instruction patterns | 0.08 | 0.259 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +0.741 |
| C10 teaches scripts | 0.07 | 0.275 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +0.725 |
| C11 teaches output evals | 0.10 | 0.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +1.000 |
| C12 validator and fix loop | 0.06 | 0.400 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +0.600 |
| C13 canonical source | 0.04 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0.000 |
| C14 accurate claims | 0.03 | 0.750 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +0.250 |
| C15 dispatch and open decisions | 0.03 | 0.500 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | +0.500 |
| **Mean total** | 1.00 | **0.518** | **0.997** | **0.997** | **0.998** | **0.999** | **1.000** | **+0.482** |

No final criterion mean is below its baseline.

C3 was 0.993 in Round 3, below its baseline of 1.000. One grader scored 0.929 for `SKILL.md:206`, a line that Rounds 1, 2, and 4 also have. The other 49 reports of the complete rounds give C3 the full score, so the difference is grader noise.

The score measures the text against the rubric. Two checks show its limit. `evidence/real-task.md` has a control in which the baseline `builder` also gives a valid skill. The code reviews found defects that no grader named: 4 before the close-out, and 11 in the close-out edits.

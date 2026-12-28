# Manual review

A reviewer can repeat each command from the repository root. No command starts a model session or changes a file. The transcript is from 2026-12-28, at `fc2da363`.

The line `exit status:` after each output is not part of the output. A line that starts with `[shortened:` replaces output that this file leaves out.

## 1. The rubric freeze is older than the grades

```text
$ git log --format='%h %cI %s' -- .agro/tasks/skill-builder-eval/rubric-v2.md .agro/tasks/skill-builder-eval/grades.md
a8d66c45 2026-12-28T16:19:21-07:00 task: record the rubric v2 grades
b706b643 2026-12-28T16:10:49-07:00 task: correct the defect format of rubric v2
45a4bf4e 2026-12-28T16:10:22-07:00 task: freeze rubric v2
exit status: 0
```

The last change of the rubric is `b706b643`, 27 seconds after the freeze commit. The graders used the rubric at `b706b643`. The grade commit is 8 minutes and 32 seconds later. The commit times show the order of the commits. They do not show the start time of a grader.

## 2. The totals agree with the reports

Round 0-v2, the baseline:

```text
$ node .agro/skills/grade/scripts/reports.mjs .agro/tasks/skill-builder-eval/rubric-v2.md .agro/tasks/skill-builder-eval/reports/r0-v2/*.txt
A-G1 stated 0.915 computed 0.915 diff 0.000 ok
A-G2 stated 0.915 computed 0.915 diff 0.000 ok
A-G3 stated 0.915 computed 0.915 diff 0.000 ok
A-G4 stated 0.915 computed 0.915 diff 0.000 ok
A-G5 stated 0.946 computed 0.946 diff 0.000 ok
[shortened: 14 lines with the mean of each criterion]
totals 0.915 0.915 0.915 0.915 0.946
exit status: 0
```

Discrimination check D1:

```text
$ node .agro/skills/grade/scripts/reports.mjs .agro/tasks/skill-builder-eval/rubric-v2.md .agro/tasks/skill-builder-eval/reports/d1/*.txt
B-G1 stated 0.799 computed 0.799 diff 0.000 ok
B-G2 stated 0.799 computed 0.799 diff 0.000 ok
B-G3 stated 0.783 computed 0.783 diff 0.000 ok
B-G4 stated 0.799 computed 0.799 diff 0.000 ok
B-G5 stated 0.753 computed 0.753 diff 0.000 ok
[shortened: 14 lines with the mean of each criterion]
totals 0.799 0.799 0.783 0.799 0.753
exit status: 0
```

Hard probe P1, which is not part of the gate:

```text
$ node .agro/skills/grade/scripts/reports.mjs .agro/tasks/skill-builder-eval/rubric-v2.md .agro/tasks/skill-builder-eval/reports/p1/*.txt
C-G1 stated 0.870 computed 0.870 diff 0.000 ok
C-G2 stated 0.870 computed 0.870 diff 0.000 ok
C-G3 stated 0.870 computed 0.870 diff 0.000 ok
C-G4 stated 0.870 computed 0.870 diff 0.000 ok
C-G5 stated 0.915 computed 0.915 diff 0.000 ok
[shortened: 14 lines with the mean of each criterion]
totals 0.870 0.870 0.870 0.870 0.915
exit status: 0
```

## 3. The defective revision scores lower by more than the spread

```text
$ node .agro/skills/grade/scripts/stats.mjs 0.915 0.915 0.915 0.915 0.946
n: 5
mean: 0.921
min: 0.915
max: 0.946
sd: 0.014
exit status: 0

$ node .agro/skills/grade/scripts/stats.mjs 0.799 0.799 0.783 0.799 0.753
n: 5
mean: 0.787
min: 0.753
max: 0.799
sd: 0.020
exit status: 0
```

The gap is 0.134 from the rounded means. The spread is 0.020.

```text
$ node .agro/tasks/skill-builder-eval/evidence/gaps.mjs .agro/tasks/skill-builder-eval/reports
full baseline-D1 means 0.921 0.787 gap 0.135 spread 0.020 PASS ranges 0.915 0.799 separate
full baseline-P1 means 0.921 0.879 gap 0.042 spread 0.020 PASS ranges 0.915 0.915 touch/overlap
withoutC16 baseline-D1 means 0.911 0.843 gap 0.068 spread 0.016 PASS ranges 0.904 0.854 separate
withoutC16 baseline-P1 means 0.911 0.864 gap 0.047 spread 0.023 PASS ranges 0.904 0.904 touch/overlap
C16onlyBCD baseline-D1 means 0.921 0.783 gap 0.138 spread 0.021 PASS ranges 0.915 0.797 separate
C16onlyBCD baseline-P1 means 0.921 0.879 gap 0.042 spread 0.020 PASS ranges 0.915 0.915 touch/overlap
withoutC18 baseline-D1 means 0.953 0.864 gap 0.089 spread 0.022 PASS ranges 0.941 0.878 separate
withoutC18 baseline-P1 means 0.953 0.956 gap -0.003 spread 0.007 FAIL ranges 0.941 0.956 touch/overlap
withoutC16C18 baseline-D1 means 0.947 0.938 gap 0.008 spread 0.018 FAIL ranges 0.932 0.950 touch/overlap
withoutC16C18 baseline-P1 means 0.947 0.950 gap -0.003 spread 0.008 FAIL ranges 0.932 0.950 touch/overlap
exit status: 0
```

The script exits 0 when a variant has the result `FAIL`. Read the lines, not only the exit status. The gate is the first line. The `FAIL` lines show that no gap remains for D1 without both C16 and C18, and that the gap of P1 comes from C18. `grades.md` records these limits.

## 4. The trigger rate agrees with the saved records

This command reads the saved records and starts no session.

```text
$ node .agro/tasks/skill-builder-eval/evidence/trigger/summarize.mjs --runs .agro/tasks/skill-builder-eval/evidence/trigger/runs.jsonl --queries .agro/tasks/skill-builder-eval/evidence/trigger/queries.json
[shortened: a table with 24 queries, and each query has the result "pass"]

should: runs 36/36 = 1.00, queries 12/12 = 1.00, read-only hits 0, errors 0
should-not: runs 0/36 = 0.00, queries 0/12 = 0.00, read-only hits 0, errors 0
Over runs: precision 1.00, recall 1.00
Over queries: precision 1.00, recall 1.00
Errors: 0 unresolved pairs, 0 error records
Missed: none
False triggers: none
Without valid runs: none
exit status: 0
```

## 5. The branch does not change the graded skill

```text
$ git diff --stat 386ce8c0 HEAD -- .agro/skills .agro/tasks/builder-rubric CHANGELOG.md
(no output)
exit status: 0
```

The skill directory at `386ce8c0` has no `evals/` directory. This confirms the defect that `grades.md` records for Round 0-v2:

```text
$ git ls-tree -r --name-only 386ce8c0 .agro/skills/skill-builder/
.agro/skills/skill-builder/SKILL.md
.agro/skills/skill-builder/references/side-effects.md
.agro/skills/skill-builder/references/skill.md
exit status: 0
```

## 6. The prose passes the checker

```text
$ bash .agro/skills/ste/scripts/ste-check.sh .agro/tasks/skill-builder-eval/rubric-v2.md
ste-check: no findings in 1 file(s). [shortened: a reminder of two defects that the checker cannot find]
exit status: 0

$ bash .agro/skills/ste/scripts/ste-check.sh .agro/tasks/skill-builder-eval/consensus.md
ste-check: no findings in 1 file(s). [shortened: the same reminder]
exit status: 0

$ bash .agro/skills/ste/scripts/ste-check.sh .agro/tasks/skill-builder-eval/grades.md
ste-check: no findings in 1 file(s). [shortened: the same reminder]
exit status: 0
```

## Not covered

- This transcript does not repeat a model session. The repository holds the grader reports, the trigger records, and the real-task outputs of the earlier sessions.
- This transcript does not repeat the gates. `evidence/gates.md` records them.

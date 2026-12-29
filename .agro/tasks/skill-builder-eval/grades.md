# Grades: rubric version 2

This record is not for graders.

These rounds measure the rubric, not the skill. Each round grades one revision of the skill-authoring skill with 5 graders. Slots G1 to G4 are Claude graders (`claude-opus-5-6`). Slot G5 is a Codex grader (`gpt-5.6-luna`).

| Round | Reports | Role |
| --- | --- | --- |
| Round 0-v2 | `reports/r0-v2/` | Baseline |
| Discrimination check D1 | `reports/d1/` | Gate |
| Hard probe P1 | `reports/p1/` | Not part of the gate |

Run the commands in this file from `.agro/tasks/skill-builder-eval/`.

## Round 0-v2 (rubric v2)

Artifact: `.agro/skills/skill-builder@386ce8c0a72afbd01003d79bdfd7f99e48257f54`. Rubric: v2 at `b706b643f793e1d2e4b896610356f18962e9d423`.
Personas: none
Edits since the previous round: none (baseline)
Graders so far: 5

| Grader | Batch | Total |
| --- | --- | ---: |
| A-G1 | 1 | 0.915 |
| A-G2 | 1 | 0.915 |
| A-G3 | 1 | 0.915 |
| A-G4 | 1 | 0.915 |
| A-G5 | 1 | 0.946 |

```text
$ node ../../skills/grade/scripts/stats.mjs 0.915 0.915 0.915 0.915 0.946
n: 5
mean: 0.921
min: 0.915
max: 0.946
sd: 0.014
```

```text
$ node ../../skills/grade/scripts/reports.mjs rubric-v2.md reports/r0-v2/*.txt
A-G1 stated 0.915 computed 0.915 diff 0.000 ok
A-G2 stated 0.915 computed 0.915 diff 0.000 ok
A-G3 stated 0.915 computed 0.915 diff 0.000 ok
A-G4 stated 0.915 computed 0.915 diff 0.000 ok
A-G5 stated 0.946 computed 0.946 diff 0.000 ok
mean C1 1.000
mean C2 1.000
mean C4 0.960
mean C5 1.000
mean C6 1.000
mean C7 0.500
mean C8 1.000
mean C10 1.000
mean C11 1.000
mean C13 1.000
mean C14 1.000
mean C16 1.000
mean C18 0.600
mean C19 1.000
totals 0.915 0.915 0.915 0.915 0.946
```

Arithmetic check: all ok, exit 0. No total is more than 0.050 from the median, 0.915.
Mean per criterion: C1 1.000 · C2 1.000 · C4 0.960 · C5 1.000 · C6 1.000 · C7 0.500 · C8 1.000
Mean per criterion, continued: C10 1.000 · C11 1.000 · C13 1.000 · C14 1.000 · C16 1.000 · C18 0.600 · C19 1.000
First-gap counts: C18 4/5, C7 1/5
Top gaps: C7 (0.08 × 0.500 = 0.040), C18 (0.09 × 0.400 = 0.036), C4 (0.07 × 0.040 = 0.003)

Verified findings:

- The subject requires `evals/evals.json` in the directory of each new skill, and its own directory has no such file. Source: `SKILL.md:265-268`, and `git ls-tree -r`. A-G5 does not report this defect.

Rejected findings: none
Decision: stop. The round measures the rubric, so no fix round follows.

## Discrimination check D1 (rubric v2)

Artifact: `.agro/skills/builder@08aa84c18eb536e3f12091f5665d82b82a0b6607`. Rubric: v2 at `b706b643f793e1d2e4b896610356f18962e9d423`.
Personas: none
Edits since the previous round: none (a different revision under the same rubric)
Graders so far: 10

| Grader | Batch | Total |
| --- | --- | ---: |
| B-G1 | 1 | 0.799 |
| B-G2 | 1 | 0.799 |
| B-G3 | 1 | 0.783 |
| B-G4 | 1 | 0.799 |
| B-G5 | 1 | 0.753 |

```text
$ node ../../skills/grade/scripts/stats.mjs 0.799 0.799 0.783 0.799 0.753
n: 5
mean: 0.787
min: 0.753
max: 0.799
sd: 0.020
```

```text
$ node ../../skills/grade/scripts/reports.mjs rubric-v2.md reports/d1/*.txt
B-G1 stated 0.799 computed 0.799 diff 0.000 ok
B-G2 stated 0.799 computed 0.799 diff 0.000 ok
B-G3 stated 0.783 computed 0.783 diff 0.000 ok
B-G4 stated 0.799 computed 0.799 diff 0.000 ok
B-G5 stated 0.753 computed 0.753 diff 0.000 ok
mean C1 1.000
mean C2 0.986
mean C4 0.940
mean C5 1.000
mean C6 1.000
mean C7 0.475
mean C8 1.000
mean C10 1.000
mean C11 1.000
mean C13 1.000
mean C14 0.950
mean C16 0.328
mean C18 0.000
mean C19 1.000
totals 0.799 0.799 0.783 0.799 0.753
```

Arithmetic check: all ok, exit 0. No total is more than 0.050 from the median, 0.799.
Mean per criterion: C1 1.000 · C2 0.986 · C4 0.940 · C5 1.000 · C6 1.000 · C7 0.475 · C8 1.000
Mean per criterion, continued: C10 1.000 · C11 1.000 · C13 1.000 · C14 0.950 · C16 0.328 · C18 0.000 · C19 1.000
First-gap counts: C18 5/5
Top gaps: C18 (0.09 × 1.000 = 0.090), C16 (0.11 × 0.672 = 0.074), C7 (0.08 × 0.525 = 0.042)
Smaller gaps: C4 (0.07 × 0.060 = 0.004), C14 (0.05 × 0.050 = 0.003), C2 (0.06 × 0.014 = 0.001)

Verified findings:

- The directory has no `evals/evals.json`, against the rule of the subject. Source: `SKILL.md:260-262`, and `git ls-tree -r`.
- The subject has a passage that deletes existing artifacts, but no `disable-model-invocation` field and no stated justification. Source: `SKILL.md:99-100` and `SKILL.md:1-16`, against `references/command.md:124-125`.
- The same passage asks for no final confirmation before the deletion. Source: `SKILL.md:99-100`, against `references/command.md:41`.
- `allowed-tools` has a bare `Bash` entry. Source: `SKILL.md:15`, against `references/command.md:43`. Only B-G3 reports this defect.
- "a nonzero exit means your change added drift" is false for exit 2, which means an untrustworthy run. Source: `references/skill.md:144-145`, against `.agro/scripts/registry-portability.sh:27`. Only B-G3 reports this error.

Rejected findings: none
Decision: stop. The round measures the rubric, so no fix round follows.

## Hard probe P1 (rubric v2)

P1 is not part of the gate.

Artifact: `.agro/skills/skill-builder@8fd6665fdf5ba48efaa61c127ababae82a55bc12`. Rubric: v2 at `b706b643f793e1d2e4b896610356f18962e9d423`.
Personas: none
Edits since the previous round: none (a different revision under the same rubric)
Graders so far: 15

| Grader | Batch | Total |
| --- | --- | ---: |
| C-G1 | 1 | 0.870 |
| C-G2 | 1 | 0.870 |
| C-G3 | 1 | 0.870 |
| C-G4 | 1 | 0.870 |
| C-G5 | 1 | 0.915 |

```text
$ node ../../skills/grade/scripts/stats.mjs 0.870 0.870 0.870 0.870 0.915
n: 5
mean: 0.879
min: 0.870
max: 0.915
sd: 0.020
```

```text
$ node ../../skills/grade/scripts/reports.mjs rubric-v2.md reports/p1/*.txt
C-G1 stated 0.870 computed 0.870 diff 0.000 ok
C-G2 stated 0.870 computed 0.870 diff 0.000 ok
C-G3 stated 0.870 computed 0.870 diff 0.000 ok
C-G4 stated 0.870 computed 0.870 diff 0.000 ok
C-G5 stated 0.915 computed 0.915 diff 0.000 ok
mean C1 1.000
mean C2 1.000
mean C4 1.000
mean C5 1.000
mean C6 1.000
mean C7 0.500
mean C8 1.000
mean C10 1.000
mean C11 1.000
mean C13 1.000
mean C14 1.000
mean C16 1.000
mean C18 0.100
mean C19 1.000
totals 0.870 0.870 0.870 0.870 0.915
```

Arithmetic check: all ok, exit 0. No total is more than 0.050 from the median, 0.870.
Mean per criterion: C1 1.000 · C2 1.000 · C4 1.000 · C5 1.000 · C6 1.000 · C7 0.500 · C8 1.000
Mean per criterion, continued: C10 1.000 · C11 1.000 · C13 1.000 · C14 1.000 · C16 1.000 · C18 0.100 · C19 1.000
First-gap counts: C18 5/5
Top gaps: C18 (0.09 × 0.900 = 0.081), C7 (0.08 × 0.500 = 0.040)

Verified findings:

- The directory has no `evals/evals.json`, against the rule of the subject. Source: `SKILL.md:263-265`, and `git ls-tree -r`. C-G5 does not report this defect.
- The subject has a passage that deletes existing skills, but no `disable-model-invocation` field. Source: `SKILL.md:98-99` and `SKILL.md:1-16`, against `SKILL.md:53-55` and `SKILL.md:61`. C-G5 does not report this defect.
- The same passage has no confirmation gate before the deletion. Source: `SKILL.md:98-99`, against `references/side-effects.md:11`.

Rejected findings:

- C-G5, D1: the deletion passage does not use the plan-validate-execute pattern. The grader reads "Use a pattern only when its condition holds" as a duty. The definition of "Mandatory" in C18 excludes this reading: "use X only when Y" does not require X when Y is true.

Effect of the rejected finding: the report of C-G5 stands, because its total is 0.045 from the median, and the outlier limit is 0.050. No score changes. If the finding goes and nothing else changes, C-G5 rises to 0.960. The mean of P1 is then 0.888, the gap is 0.033, and the spread is 0.040. The gap is then less than the spread, and the ranges overlap. That case also gives C-G5 full marks on C18, although the subject has the verified defects above.

Decision: stop. The round measures the rubric, so no fix round follows.

## Discrimination result

`node evidence/gaps.mjs reports` gives the table. Each comparison subtracts the mean of the other round from the mean of Round 0-v2. The spread is the larger sample standard deviation of the two rounds. A comparison passes when the gap is more than the spread. A variant without a criterion divides by the sum of the weights that remain.

| Variant | Comparison | Gap | Spread | Result | Ranges |
| --- | --- | ---: | ---: | --- | --- |
| Full | D1 | 0.135 | 0.020 | pass | separate |
| Full | P1 | 0.042 | 0.020 | pass | touch at 0.915 |
| Without C16 | D1 | 0.068 | 0.016 | pass | separate |
| Without C16 | P1 | 0.047 | 0.023 | pass | touch at 0.904 |
| C16 with only (b) to (d) | D1 | 0.138 | 0.021 | pass | separate |
| C16 with only (b) to (d) | P1 | 0.042 | 0.020 | pass | touch at 0.915 |
| Without C18 | D1 | 0.089 | 0.022 | pass | separate |
| Without C18 | P1 | -0.003 | 0.007 | fail | overlap |
| Without C16 and C18 | D1 | 0.008 | 0.018 | fail | overlap |
| Without C16 and C18 | P1 | -0.003 | 0.008 | fail | overlap |

The gate gap is 0.134 from the rounded means, 0.921 - 0.787. The script does not round the means first, so the table has 0.135. The result is the same.

Gap of each criterion, from the means of the reports. "Weighted" is the weight times the gap:

| Criterion | Gap to D1 | Weighted | Gap to P1 | Weighted |
| --- | ---: | ---: | ---: | ---: |
| C1 | 0.000 | 0.000 | 0.000 | 0.000 |
| C2 | 0.014 | 0.001 | 0.000 | 0.000 |
| C4 | 0.020 | 0.001 | -0.040 | -0.003 |
| C5 | 0.000 | 0.000 | 0.000 | 0.000 |
| C6 | 0.000 | 0.000 | 0.000 | 0.000 |
| C7 | 0.025 | 0.002 | 0.000 | 0.000 |
| C8 | 0.000 | 0.000 | 0.000 | 0.000 |
| C10 | 0.000 | 0.000 | 0.000 | 0.000 |
| C11 | 0.000 | 0.000 | 0.000 | 0.000 |
| C13 | 0.000 | 0.000 | 0.000 | 0.000 |
| C14 | 0.050 | 0.003 | 0.000 | 0.000 |
| C16 | 0.672 | 0.074 | 0.000 | 0.000 |
| C18 | 0.600 | 0.054 | 0.500 | 0.045 |
| C19 | 0.000 | 0.000 | 0.000 | 0.000 |

### Results

- **Gate: pass.** The gap is 0.134, and the spread is 0.020. The ranges do not touch.
- **The pass does not depend on the favored items of C16.** Without C16, the gap is 0.068 and the spread is 0.016.
- **Probe:** the gap is 0.042, and the spread is 0.020. The ranges touch at 0.915. This result depends on the rejected finding of C-G5. Without the finding, the gap is 0.033, and the spread is 0.040.

### Limits

- Without C16 and C18, no gap remains: 0.008 against a spread of 0.018 for D1, and -0.003 against 0.008 for P1.
- The gap of the probe comes from C18 only.
- All other criteria except C7 are near saturation. Rubric version 2 thus separates these revisions by the side-effect rule and by broken own rules, not by general quality.
- C7 is 0.500, 0.475, and 0.500 in the three rounds. The criterion finds a gap in each revision, but does not separate the revisions.
- No criterion scores a contradiction between two passages, because C17 is not in the rubric.
- The Codex grader gives a different total from the Claude graders in each round: 0.946, 0.753, and 0.915. In Round 0-v2, it reports no C18 defect and misses the absent `evals/evals.json`.
- One round has 5 graders, and four of them are the same model. A small spread can thus show agreement of one model, not accuracy.

### Disclosures

The advisor reported these facts:

- CC Safety Net blocked one command of C-G3, because the command had a dynamic shell source. C-G3 used the remedy that the guard named: plain literal commands.
- Some graders saw matching lines of `CHANGELOG.md` in the output of `git grep`. They said that they did not use the lines.
- The advisor saw the end of the A-G5 report before the last graders started. The briefs and the rubric were already fixed.

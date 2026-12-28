# Grades of `skill-builder` against rubric v1

This file records one regression round after the rename and the skills-only change. The baseline is Round 7 of `.agro/tasks/builder-hillclimb/grades.md`, with mean 1.000.

## Round 1 (rubric v1)

Artifact: `.agro/skills/skill-builder@faab692e4101111cf8102f91b456545a61d86453`. Rubric: `.agro/tasks/builder-rubric/rubric.md`, v1 at `d611b9506b27baac1a8f1eca8cb13954fc6cddca`, not edited.
Personas: none
Edits since the previous round: the skills-only change, the rename, and the review repairs.
Graders so far: 3

| Grader | Batch | Total |
| --- | --- | ---: |
| R1-G1 | 1 | 1.000 |
| R1-G2 | 1 | 1.000 |
| R1-G3 | 1 | 1.000 |

Output of `stats.mjs`, against Round 7 of builder-hillclimb (10 graders):

```text
n: 3
mean: 1.000
min: 1.000
max: 1.000
sd: 0.000
mean_prev: 1.000
sd_prev: 0.000
spread: 0.000
delta: 0.000
decision: stop
```

Arithmetic check: all ok. `reports.mjs` exits 0.
Mean per criterion: C1 to C6 and C8 to C15 are each 1.000. No criterion is below 1.000.
Outliers: none.
Decision: stop. The contract asks for one round.

## Parts that are not applicable

The operator removed the command type and the rule type. The rubric stays frozen, so the grader brief had these applicability notes:

| Rubric part | Treatment | Reason |
| --- | --- | --- |
| Command route of C5, C6, and C8 to C11 (item rule 4) | Not applicable. The item value is the value of the skill route alone. | `references/command.md` does not exist. |
| Contradictions in `references/rule.md` (C5) | Not applicable. | `references/rule.md` does not exist. |
| "Each artifact type" in C2, C3, C4, and C15 | Read as the one type, a skill. | The skill accepts one type. |
| "The three reference files" in C3, C4, C13, C14, and C15 | Read as the two that exist. | `references/side-effects.md` replaces the command reference. |
| The path `.agro/skills/builder/` | Read as `.agro/skills/skill-builder/`. | The rename is an operator decision. |

Text in `references/side-effects.md` alone earned no credit on the skill route.

## Limits

- The score measures the text against the rubric. The rubric has no criterion for the manual-only rule. The samples in `evidence/samples.md` test that rule.
- The mean is not fully comparable with Round 7, because the command route no longer enters the score.
- The graders saved their reports to disk, and the advisor read only the aggregates. `/grade` tells a grader to return its report as text.

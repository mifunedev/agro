# Grades — skill-prune

One round uses 3 graders in 1 batch. Each grader scores each subject of the round in a separate block. `evidence/split-reports.mjs` splits the blocks and runs `reports.mjs` and `stats.mjs` for each subject. No improvement round runs, because the score gives a verdict and not a fix target.

## Round 0 — baseline (rubric v1)

Artifact: 10 kept skills that #1887 changed, at `5d1a8977`. Rubric: `rubric.md` v1 at `89222fa0`. The cutoff 0.500 is in the same commit.
Personas: none. Edits since the previous round: none (baseline). Graders so far: 3.

| Subject | G1 | G2 | G3 | Mean | SD | Mean per criterion C1 to Cn |
|---|---:|---:|---:|---:|---:|---|
| compact-handoff | 0.500 | 0.455 | 0.508 | 0.488 | 0.029 | 0.000 · 0.167 · 0.500 · 0.633 · 0.617 · 1.000 · 1.000 · 1.000 |
| delegate | 0.975 | 0.975 | 0.975 | 0.975 | 0.000 | 1.000 · 1.000 · 1.000 · 1.000 · 1.000 · 1.000 · 1.000 · 0.500 |
| git | 0.925 | 0.925 | 0.925 | 0.925 | 0.000 | 1.000 · 1.000 · 1.000 · 1.000 · 1.000 · 1.000 · 0.000 · 0.500 |
| prd | 0.985 | 1.000 | 1.000 | 0.995 | 0.009 | 1.000 · 1.000 · 1.000 · 0.967 · 1.000 · 1.000 · 1.000 · 1.000 |
| recover | 0.680 | 0.695 | 0.725 | 0.700 | 0.023 | 0.000 · 1.000 · 0.500 · 0.900 · 0.933 · 1.000 · 1.000 · 1.000 |
| recover-execute | 0.665 | 0.650 | 0.680 | 0.665 | 0.015 | 0.000 · 1.000 · 0.500 · 0.667 · 0.933 · 1.000 · 1.000 · 1.000 |
| release | 0.655 | 0.655 | 0.678 | 0.663 | 0.013 | 0.500 · 0.683 · 0.500 · 0.867 · 0.700 · 1.000 · 0.000 · 1.000 |
| rsi | 0.405 | 0.375 | 0.398 | 0.393 | 0.016 | 0.000 · 0.167 · 0.000 · 0.900 · 0.550 · 0.500 · 1.000 · 1.000 |
| skill-builder | 0.570 | 0.578 | 0.578 | 0.575 | 0.005 | 0.000 · 0.500 · 0.500 · 0.983 · 0.850 · 0.500 · 1.000 · 1.000 |
| supervisor | 0.875 | 0.875 | 0.875 | 0.875 | 0.000 | 1.000 · 1.000 · 0.500 · 1.000 · 1.000 · 0.500 · 1.000 · 1.000 |

Arithmetic check: all 30 blocks ok. Outliers more than 0.050 from the median: none.

Verified findings:

- `git/SKILL.md:233-234` and `:252`, and `release/SKILL.md:28`, `:44`, and `:50` name `.agro/cli/legacy/` and `version-parity.sh`. Neither path exists at `5d1a8977`. `version-parity-contract.test.ts:50` rejects a return of the folder.
- `compact-handoff` (0.488) and `rsi` (0.393) score below the cutoff. Both are on the keep list, so neither gets the verdict remove. No repair of the text can raise C1 to C3, which measure role, callers, and use. The result is a recorded finding.

Limit: `skill-builder` had the name `builder` before 2026-12-28, so its C3 allowance for a new skill is generous. Without that allowance its mean is 0.500.

Decision: the rubric separates the workflow skills from the rest, so the candidate round uses it without a change.

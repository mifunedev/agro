# Grades — hand-shell-provider-list PRD

Operator limits: 3 graders per round, at most 2 rounds. The council has 3 graders, not 10.

## Round 0 (rubric v1)

Artifact: `.agro/tasks/hand-shell-provider-list/prd.md@0972d4055f767b8849b030a3679d21820378d1d7`. Rubric: v1 at `0972d4055f767b8849b030a3679d21820378d1d7`.
Edits since the previous round: none (baseline)

| Grader | Batch | Total |
| --- | --- | ---: |
| R0-G1 | 1 | 0.839 |
| R0-G2 | 1 | 0.845 |
| R0-G3 | 1 | 0.836 |

n: 3 · mean: 0.840 · min: 0.836 · max: 0.845 · sd: 0.005

Arithmetic check: all ok
Mean per criterion: C1 0.917 · C2 0.417 · C3 0.883 · C4 0.800 · C5 0.950 · C6 0.933 · C7 0.967 · C8 0.750 · C9 0.983 · C10 0.683
First-gap counts: C2 3/3
Top gaps: C2 (0.058), C8 (0.025), C10 (0.022), C3 (0.014), C4 (0.014)
Verified findings:
- Summary says `.zshrc` comes from the `base` stage. It comes from stage `home` — `.devcontainer/Dockerfile:123,144` at e049fc78.
- Summary current-state claims lack file:line citations — `docker-provider.ts:30,363,603`, `Dockerfile:69`, `provider.ts:34-43,64`, `lifecycle.ts:247,255`, `hands.ts:141`, `mifunetu-image.test.ts:76`.
- No-match `agro shell` case has no exit code (US-005).
- Breaking `hands list` text output, the `hands.provider` default ignored by `list`, and exit 0 on partial failure are not recorded as decisions.
- Criteria do not cite matrix IDs; "behaves as before" is not binary; US-006 docs/changelog and US-007 have no test-plan row.
- Console has no preflight function; failure of `openConsole` (`hands.ts:1309`) is its failure signal.
Rejected findings: none
Decision: continue

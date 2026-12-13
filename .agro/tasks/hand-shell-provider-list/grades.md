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

## Round 1 (rubric v1)

Artifact: `.agro/tasks/hand-shell-provider-list/prd.md@faff8ab999b9e1057b36d89b1cf36f935a32fed9`. Rubric: v1 at `0972d4055f767b8849b030a3679d21820378d1d7`.
Edits since the previous round: Summary citations and `home` stage fix, settled decisions, matrix tags, binary US-005 checks, test-plan rows for US-005/US-006/US-007, console failure rule, goal statement.

| Grader | Batch | Total |
| --- | --- | ---: |
| R1-G1 | 1 | 0.918 |
| R1-G2 | 1 | 0.948 |
| R1-G3 | 1 | 0.938 |

n: 3 · mean: 0.935 · min: 0.918 · max: 0.948 · sd: 0.015 · mean_prev: 0.840 · sd_prev: 0.005 · spread: 0.015 · delta: 0.095 · decision: continue

Arithmetic check: all ok
Mean per criterion: C1 1.000 · C2 0.800 · C3 0.917 · C4 0.983 · C5 0.927 · C6 0.973 · C7 0.950 · C8 0.900 · C9 0.973 · C10 0.950
First-gap counts: C2 3/3
Top gaps: C2 (0.020), C3 (0.010), C8 (0.010), C5 (0.009), C7 (0.007)
Verified findings:
- Contradiction: US-003 `describe` uses the selected provider (prd.md:44); Architectural Decisions excludes `describe` from `hands.provider` selection (prd.md:145). Correctness defect.
- Uncited: exit 2 on `--provider` preflight failure (`hands.ts:1376-1379`), console has no preflight, current `docker exec` argv of `runShell`.
- Unspecified: `agro shell` hand lookup when a provider is down or `sshDest` is null; stale `wx` lock recovery.
Rejected findings: none
Decision: STOP-OPERATOR — operator cap of 2 rounds reached; remaining top gaps listed above.

## Post-final edit (ungraded)

Revision: b850fa75963ce919a4c118cedacdd72e82be0430. Defect: `describe` provider contradiction between prd.md:44 and prd.md:145; line 145 now excludes only `list`.
Reason for no graded round: the operator cap of 2 rounds is reached.

## Round 2 (rubric v1)

Operator raised the cap by one round on 2026-12-13.
Artifact: `.agro/tasks/hand-shell-provider-list/prd.md@b9d2203a8fe6b854e61cae60475d610abef9fc95`. Rubric: v1 at `0972d4055f767b8849b030a3679d21820378d1d7`.
Edits since the previous round: `b850fa75` describe contradiction; `b9d2203a` citations for exit 2, console preflight, shell argv, store path; shell lookup with a failed provider and a null `sshDest`; lock timeout and stale lock; `SANDBOX_NAME` path into `START_SCRIPT`; 15 s `list()` limit; binary docs, changelog, and skill checks; exe.dev user and no-seed decisions.

| Grader | Batch | Total |
| --- | --- | ---: |
| R2-G1 | 1 | 0.963 |
| R2-G2 | 1 | 0.966 |
| R2-G3 | 1 | 0.968 |

n: 3 · mean: 0.966 · min: 0.963 · max: 0.968 · sd: 0.003 · mean_prev: 0.935 · sd_prev: 0.015 · spread: 0.015 · delta: 0.031 · decision: continue

Arithmetic check: all ok
Mean per criterion: C1 1.000 · C2 0.883 · C3 0.917 · C4 1.000 · C5 0.967 · C6 1.000 · C7 1.000 · C8 0.927 · C9 0.983 · C10 1.000
First-gap counts: C3 2/3, C2 1/3
Top gaps: C2 (0.012), C3 (0.010), C8 (0.007)
Verified findings:
- "A hand uses the `mifunetu` image stage" cites `Dockerfile:69`; the image choice is `mifunetuImageRef` at `docker-provider.ts:649`. The claim is true; the citation is incomplete.
- The `[vfy]` prompt depends on `SANDBOX_NAME` in `.agro/install/.zshrc:16-17`; the PRD does not cite it.
- `HOME=/home/sandbox` on a hand has only the US-007 transcript as proof.
- Test plan omits cases for `--count` descriptions, the `--help` listing, unresolved `describe`, and the skill "choose by DESC" text.
Rejected findings:
- sshd `SetEnv` support (R2-G1 C5): the rubric anchor does not require a version check; the US-007 `[vfy]` observation covers it.
Decision: STOP-OPERATOR — operator cap of 3 rounds reached. No correctness defect remains.

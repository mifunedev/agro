# Grades — spec-agro-skill.md

Artifact: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md` on branch `task/grade-sandbox-spec`. Evidence base: `fd4ad46e9d261e67677c35f9644dbb305d2db107`. Council: 5 workers × 1 batch, `--persona`, `--rounds 3`.

## Round 0 (rubric v1)

Artifact: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md@74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`. Rubric: v1 at `74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`.
Personas: G1 skill author · G2 routing and eval engineer · G3 operator who must accept the design · G4 E10 implementer · G5 citation auditor from `personas.md` at `74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`
Edits since the previous round: none (baseline). The pinned revision holds the approved decisions and the trigger-eval decision (commit `6e1e372d`).
Graders so far: 5

| Grader | Batch | Total |
| --- | --- | ---: |
| R0-G1 | 1 | 0.753 |
| R0-G2 | 1 | 0.726 |
| R0-G3 | 1 | 0.730 |
| R0-G4 | 1 | 0.771 |
| R0-G5 | 1 | 0.729 |

```
n: 5
mean: 0.742
min: 0.726
max: 0.771
sd: 0.020
```

Arithmetic check: all ok. No outlier (median 0.730; the largest distance is R0-G4 at 0.041).
Mean per criterion: C1 0.950 · C2 0.684 · C3 0.770 · C4 0.845 · C5 0.530 · C6 0.640 · C7 0.780 · C8 0.904 · C9 0.730 · C10 0.720
First-gap counts: C5 3/5, C2 2/5
Top gaps: C5 (0.12 × 0.470 = 0.056), C2 (0.16 × 0.316 = 0.051), C6 (0.12 × 0.360 = 0.043), C3 (0.12 × 0.230 = 0.028), C4 (0.12 × 0.155 = 0.019), C10 (0.07 × 0.280 = 0.020), C7 (0.09 × 0.220 = 0.020)
Verified findings:
- V1 C2: `link-providers.sh:29-32` defines `retired_links` (`.pi/skills`, `.codex/skills`), which the script retires; the spec cites them as live links — link-providers.sh:23-32 at fd4ad46e.
- V2 C8/C2: the one-release alias is decision 4 (spec-agro.md:127), not decision 14 — spec-agro-skill.md:62.
- V3 C2: Shared safety source cited as `validate-agro/SKILL.md:22-36` and `24-36`; line 22 is the heading — validate-agro/SKILL.md:22-23 at fd4ad46e.
- V4 C5: files that restate `agro hands` have no fate: AGENTS.md (4 lines), README.md (3), 17 `docs/*.md` files besides lifecycle-commands.md, `.agro/scripts/__tests__/remote-sandbox-adapters.test.ts:50-55, 133-153` (asserts the console.sh calls that E10 renames), `hooks.test.ts`, `tier-banner.test.ts`, `install.test.ts`, `provision-python.test.ts`, and CLI tests — `git grep -c 'agro hands' fd4ad46e -- AGENTS.md README.md 'docs/*.md' '.agro/scripts/__tests__/*.ts' '.agro/cli/src/**/*.test.ts'`. Also `validate-agro/references/rationale.md:46` (`agro shell`, decision 16) and `ste/SKILL.md:134` (`agro restart`).
- V5 C10/C3: the route `hands` and owner `agro-hands` rename in `sandbox-routing/cases.json` is left open ("unless E10 renames them") — spec-agro-skill.md:181; helpers/sandbox-routing.ts:18-19.
- V6 C6: criteria 2 and 8 are not runnable commands; no criterion runs the changed vitest suites (agro-skill, validate-agro-skill, skill-triggers, remote-sandbox-adapters).
- V7 C7: the routing replay has no call cap or cost cap of its own; precedent costs 9.2444, 9.2968, 10.1073 USD for 17 cases — tiered-nodes/evidence/replay.md:3, replay-2.md:3, phase-2-replay.md:3; helpers/sandbox-routing.ts:20 (R1-R17).
- V8 C4: the trigger "an agro CLI command" also catches `agro tool`, `agro harness`, `agro auth`, `agro config`, which Out of scope leaves with other skills; the draft neither excludes nor routes them. The draft is not checked against the builder name form and the 1,536 listing limit (builder/references/skill.md:76-77).
- V9 C3: skill decisions 2 and 5 name no rejected alternative; skill decision 3 says "deletes" while Retirement uses `git mv`; the Status line says the operator approved each item while item 6 is settled from the sources.
- V10 C9: the eval size, cap, and near-miss rows repeat across skill decision 6, Validation, the replay section, and Tradeoffs.
- V11 C8: decision 16 (`agro shell` and `agro destroy` aliases) is not addressed in the skill scope.
Rejected findings: none
Decision: continue

Fix brief, round 1: rubric v1. Targets: C5, C2, C6, C3, C10, C7, C4, C9.
Verified findings: V1–V11 above, with their source locations.
Owned write path: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md` (and the E10 row of `spec-agro.md` only if a change there is needed for consistency).
Growth allowed: V4 (an inventory of the omitted files and their fate), V6 (runnable criteria), V7 (replay caps). Offset growth with V10 (remove repetition).
Result: commit `b46da887`. V1–V11 done; no finding skipped. New skill decision 7 (fixture names: route `hands` stays, owner `agro-hands` becomes `agro-node`, trigger-fixture key `hands` becomes `agro`). Criteria 2 and 8 runnable; criteria 9 and 10 added. Replay caps: 17 calls, 12 USD, one run. Draft description 768 characters, scoped to `agro node`, `agro app`, `agro domain`.
Words: 3708 → 4342. Growth beyond V4, V6, V7 comes from V5 (a new decision the brief asked for) and V8 (the exclusion clause and the limit check); the advisor accepted it as mapped to brief targets. ste-check exit: 0.

## Round 1 (rubric v1)

Artifact: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md@b46da88790c9ab53cc978630cf476fe272a6afcf`. Rubric: v1 at `74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`.
Personas: G1 skill author · G2 routing and eval engineer · G3 operator who must accept the design · G4 E10 implementer · G5 citation auditor from `personas.md` at `74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`
Edits since the previous round: fix round 1 (`b46da887`): V1–V11.
Graders so far: 10

| Grader | Batch | Total |
| --- | --- | ---: |
| R1-G1 | 1 | 0.870 |
| R1-G2 | 1 | 0.869 |
| R1-G3 | 1 | 0.873 |
| R1-G4 | 1 | 0.880 |
| R1-G5 | 1 | 0.900 |

```
n: 5
mean: 0.878
min: 0.869
max: 0.900
sd: 0.013
mean_prev: 0.742
sd_prev: 0.020
spread: 0.020
delta: 0.136
decision: continue
```

Arithmetic check: all ok. No outlier (median 0.873; the largest distance is R1-G5 at 0.027).
Mean per criterion: C1 0.958 · C2 0.934 · C3 0.878 · C4 0.922 · C5 0.736 · C6 0.804 · C7 0.920 · C8 0.944 · C9 0.790 · C10 0.880
First-gap counts: C5 4/5, C6 1/5
Top gaps: C5 (0.12 × 0.264 = 0.032), C6 (0.12 × 0.196 = 0.024), C3 (0.12 × 0.122 = 0.015), C2 (0.16 × 0.066 = 0.011), C4 (0.12 × 0.078 = 0.009), C9 (0.04 × 0.210 = 0.008), C10 (0.07 × 0.120 = 0.008), C7 (0.09 × 0.080 = 0.007)
Verified findings:
- W1 C5: files with `agro hands` or `agro shell` outside the inventory: `.agro/cli/README.md:26, 41, 48-50, 78` (ships through `cli/**`, manifest.json:3); `.github/ISSUE_TEMPLATE/bug.md:52`; `CHANGELOG.md:28-37` (history); `.agro/hooks/deny-env-dump.sh:32, 347, 351` (only :82 listed); `validate-agro/references/validation.md:153` ("a hands HTTP 403"); the CLI source under `.agro/cli/src` (18 files under `.agro/cli` hold `agro hands`); `.devcontainer/mifunetu` (1 file). Measure: `git grep -l 'agro hands' fd4ad46e -- . ':!.agro/tasks'`.
- W2 C6: no criterion proves: no `skills/hands` link in `docs/`, `AGENTS.md`, `README.md`, and `.agro/scripts`; the docs noun rename (`agro hands` gone from docs, AGENTS.md, README.md, `.agro/cli/README.md`, `.github`); 3 or more bare-word near-miss rows; the `agro-node` owner rename; the replay cost cap. Criterion 8 holds an undefined `<e10-task-slug>` placeholder.
- W3 C7: Order inside E10 step 3 renames only the links in `docs/lifecycle-commands.md` (a hashed file); the noun rename of that file and the other docs has no step before the replay.
- W4 C3: skill decisions 3 and 4 name a rejected alternative only through the options table or a reason; Retirement restates skill decision 3; the Status line cites an uncited "supervisor brief" (the brief is `.agro/tasks/graduation-walkthrough/brief-agro-skill.md` § 2 step 2 at the artifact commit).
- W5 C3: the route set of § Select where work runs (host, base, hand) against the test table `host`, `hands` (hands-skill.test.ts:49) and the route enum (helpers/sandbox-routing.ts:18) is not decided.
- W6 C4: the draft drops the `/hands` clause "Does not own persistent workspace lifecycle" (hands/SKILL.md:9-10); the exclusion of `agro tool`, `harness`, `auth`, `config` names no owner.
- W7 C2: "`/hands` names no profile, no `base`" has no citation (checkable: `git grep -nwE 'profile|base' fd4ad46e -- .agro/skills/hands` prints nothing); `phase-2-replay.md:44` only weakly supports "one fresh call for each case".
- W8 C9: Tradeoffs repeats the options table; the Verification test list overlaps skill decision 7 and Order inside E10; Retirement repeats skill decision 3.
Rejected findings: "spec-agro-website.md:188 supports no epic only loosely" (R1-G2) — line 188 says `spec-agro.md` does not define the verbs and no release implements them; the claim holds. "dev server against dev environment" (R1-G5) — the grader states the meaning matches; no defect.
Decision: continue

Fix brief, round 2: rubric v1. Targets: C5, C6, C3, C2, C4, C7, C9, C10.
Verified findings: W1–W8 above, with their source locations.
Owned write path: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md`.
Growth allowed: W1 (rows for the omitted files), W2 (new criteria), W5 (one decision). Offset with W8.
Result: commit `dda4970b`. W1–W8 done; none skipped. W1: measurement `git grep -lE 'agro (hands|shell)' fd4ad46e -- . ':!.agro/tasks'` lists 63 files, each group with a fate. W2(d) narrowed to `fixtures/sandbox-routing` and `helpers`, because `tier-banner.test.ts:77, 94-96` names the Docker network `agro-hands`, which no spec renames. W5: new skill decision 8 (routes `host` and `hands`). W6: description 924 characters.
Words: 4342 → 4830. Growth maps to W1, W2, W5 and the W6 description clauses; the advisor accepted it. ste-check exit: 0.

## Round 2 (rubric v1)

Artifact: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md@dda4970b1e5a3ec7205c9111e98e87fa335fb039`. Rubric: v1 at `74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`.
Personas: G1 skill author · G2 routing and eval engineer · G3 operator who must accept the design · G4 E10 implementer · G5 citation auditor from `personas.md` at `74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`
Edits since the previous round: fix round 2 (`dda4970b`): W1–W8.
Graders so far: 15

| Grader | Batch | Total |
| --- | --- | ---: |
| R2-G1 | 1 | 0.924 |
| R2-G2 | 1 | 0.876 |
| R2-G3 | 1 | 0.900 |
| R2-G4 | 1 | 0.875 |
| R2-G5 | 1 | 0.927 |

```
n: 5
mean: 0.900
min: 0.875
max: 0.927
sd: 0.025
mean_prev: 0.878
sd_prev: 0.013
spread: 0.025
delta: 0.022
decision: stop
```

Arithmetic check: all ok. No outlier (median 0.900; the largest distance is R2-G5 at 0.027).
Mean per criterion: C1 0.968 · C2 0.934 · C3 0.900 · C4 0.954 · C5 0.808 · C6 0.864 · C7 0.912 · C8 0.924 · C9 0.842 · C10 0.870
First-gap counts: C5 3/5, C6 1/5, C3 1/5
Top gaps: C5 (0.12 × 0.192 = 0.023), C6 (0.12 × 0.136 = 0.016), C3 (0.12 × 0.100 = 0.012), C2 (0.16 × 0.066 = 0.011), C10 (0.07 × 0.130 = 0.009), C7 (0.09 × 0.088 = 0.008)
Verified findings (defects for the correctness channel):
- D1: the Status line cites `brief-agro-skill.md` § 2 step 2 as directing skill decisions 6 to 8; the step directs only the trigger eval (skill decision 6) — brief-agro-skill.md § 2 step 2.
- D2: criterion 8 and skill decision 6 expect 20 rows and 60 calls, but `run.mts` runs and grades every row of `cases.json` (the `calls` and `results` maps over `cases`), so after E10 the unchanged runner makes 120 calls and 40 rows — split-sandbox-skill/evidence/trigger-eval/run.mts at fd4ad46e.
- D3: criterion 4 says the `agro hands` grep finds lines in each `/validate-agro` file of Current state; `validate-agro/SKILL.md` and `references/exedev.md` hold none.
- D4: the inventory omits `.agro/scripts/install.sh:304` (`agro shell`).
Other verified completeness findings (not defects; no further improvement round): files that restate the top-level `agro destroy` (decision 16 alias), for example `docs/harnesses/hermes.md:140`, `docs/integrations/langfuse.md:133`, `destroy.test.ts`; no fate for the file name `docs/hands-auto-pause.md`; uncited premises "the bare word occurs in nearly every task" and "no script calls a skill"; Retirement partly restates skill decision 3.
Rejected findings: "C8 edits the hashed docs/lifecycle-commands.md without an order before the replay" (R2-G2) — the spec places C8 with E10 and its order step finalizes every hashed file before the replay, so the order holds; recorded as no defect.
Decision: stop: STOP-CONVERGED (delta 0.022 ≤ spread 0.025). The correctness channel fixes D1–D4; the `--rounds 3` cap allows one more round, which records scores only.

Fix brief, round 3 (correctness only): rubric v1. Targets: defects D1–D4.
Verified findings: D1–D4 above.
Owned write path: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md`.
Growth allowed: the sentences each defect needs.
Result: commit `ec0f94d6`. D1–D4 fixed; none skipped. D2: skill decision 6 states that the E10 runner filters `cases.json` to the `agro` rows (run.mts:7-9), so the run makes 60 calls; the unchanged runner (run.mts:18, 79) would make 120.
Words: 4830 → 4922. ste-check exit: 0.

## Round 3 (rubric v1)

Artifact: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md@ec0f94d65f1c896994cf062d8177ce90cac66385`. Rubric: v1 at `74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`.
Personas: G1 skill author · G2 routing and eval engineer · G3 operator who must accept the design · G4 E10 implementer · G5 citation auditor from `personas.md` at `74c7e3a45ad1c53a49cd3665dfd3ba81999ee6d6`
Edits since the previous round: correctness fix (`ec0f94d6`): D1–D4.
Graders so far: 20

| Grader | Batch | Total |
| --- | --- | ---: |
| R3-G1 | 1 | 0.927 |
| R3-G2 | 1 | 0.911 |
| R3-G3 | 1 | 0.924 |
| R3-G4 | 1 | 0.921 |
| R3-G5 | 1 | 0.912 |

```
n: 5
mean: 0.919
min: 0.911
max: 0.927
sd: 0.007
mean_prev: 0.900
sd_prev: 0.025
spread: 0.025
delta: 0.019
decision: stop
```

Arithmetic check: all ok. No outlier (median 0.921; the largest distance is R3-G2 at 0.010).
Mean per criterion: C1 0.962 · C2 0.944 · C3 0.904 · C4 0.956 · C5 0.914 · C6 0.876 · C7 0.928 · C8 0.932 · C9 0.846 · C10 0.872
First-gap counts: C6 5/5
Top gaps: C6 (0.12 × 0.124 = 0.015), C3 (0.12 × 0.096 = 0.012), C5 (0.12 × 0.086 = 0.010), C10 (0.07 × 0.128 = 0.009), C2 (0.16 × 0.056 = 0.009)
Verified findings (defects for the correctness channel):
- D5: skill decision 7 and the Status line say decision 15 of `spec-agro.md` settles the owner rename `agro-hands` to `agro-node`; decision 15 states only the CLI refusal after the alias — spec-agro.md decision 15.
- D6: skill decision 6 names only the case filter (run.mts:7-9), but `run.mts:6` hard-codes the split-sandbox evidence path and `run.mts:88` hard-codes the skill list `['hands', 'validate-agro']`, so the record does not land under `$E10` as criterion 8 expects — run.mts at fd4ad46e.
Other verified completeness findings (no improvement round remains): no criterion proves that the `/validate-agro` Shared safety copy and route lines (validate-agro/SKILL.md:11-13, 20, 24-36, 48) become pointers; no fate for the file name `docs/hands-auto-pause.md`; uncited premises "the bare word occurs in nearly every task" and "no script calls a skill"; the E1/E8 owners for `deny-env-dump.sh`, `install.sh`, and `tier-banner.sh` are not in the `spec-agro.md` epic rows.
Rejected findings: none
Decision: scores only. The run keeps STOP-CONVERGED (round 2). The `--rounds 3` cap leaves no graded round, so the D5–D6 fix is an ungraded post-final edit.

## Post-final edit (ungraded)

Revision: `1f5fe0ac16ed951672256964daa4dab5e2982e21`. Defect: D5 (skill decision 7 and the Status line credited decision 15 of `spec-agro.md` with the owner rename; decision 15 names no fixture owner) and D6 (the E10 runner now changes `run.mts:6`, `:7-9`, and `:88`, so the record lands under `$E10/evidence/trigger-eval` as criterion 8 expects). Words: 4922 → 4994. ste-check exit: 0.
Reason for no graded round: the `--rounds 3` cap is reached (rounds 1 to 3 under rubric v1).

## Outcome

STOP-CONVERGED at round 2 (delta 0.022 ≤ spread 0.025). Final graded mean: 0.919 (round 3, scores only, after the correctness fix). Rubric v1. Rounds: baseline plus 3. Graders: 20.

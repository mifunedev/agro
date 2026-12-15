# Grades — sandbox noun and profiles specs

Artifact set: `spec-agro.md` and `spec-agro-console.md` in this folder, on branch `task/grade-sandbox-spec`.
Source: `.agro/tasks/graduation-walkthrough/` in the main checkout (gitignored, uncommitted), copied at the start of the run.
Council: 3 graders × 1 batch. Rounds cap: 3 (the operator raised it from 2 after round 0). Personas: none.

## Rubric versions

- v1 (`rubric.md`): never graded. Its evidence-base line named a wrong full SHA.
- v2 (`rubric-v2.md`): v1 with the correct full SHA `fd4ad46e9d261e67677c35f9644dbb305d2db107`.

## Round 0 (rubric v2)

Artifact: `spec-agro.md` and `spec-agro-console.md` @ `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`. Rubric: v2 at `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`.
Personas: none
Edits since the previous round: none (baseline)
Graders so far: 3

| Grader | Batch | Total |
| --- | --- | ---: |
| R0-G1 | 1 | 0.489 |
| R0-G2 | 1 | 0.464 |
| R0-G3 | 1 | 0.491 |

n: 3 · mean: 0.481 · min: 0.464 · max: 0.491 · sd: 0.015

Arithmetic check: all ok. No outlier: the median is 0.489, and each total is within 0.050 of it.
Mean per criterion: C1 0.717 · C2 0.200 · C3 0.450 · C4 0.717 · C5 0.533 · C6 0.683 · C7 0.433 · C8 0.183 · C9 0.617 · C10 0.367
First-gap counts: C2 3/3
Top gaps: C2 (0.120), C3 (0.066), C8 (0.065), C7 (0.057), C5 (0.056), C10 (0.044), C6 (0.035), C4 (0.034), C1 (0.023), C9 (0.019)
Verified findings:
- `--memory` and `--cpus` "stay as docker-only overrides", but `agro hands create` has no such flags at fd4ad46e — `.agro/cli/src/commands/hands.ts:217`, `:808-819`; `.agro/cli/src/lib/hands/docker-provider.ts:831`.
- exe.dev refuses `--operator` today, so "`--profile brain` needs `--operator` on exe.dev" is an unflagged change — `docs/lifecycle-commands.md:738-739`.
- Console decision 1 is "decided" while "Facts to confirm" leaves the `agro` mapping open — `spec-agro-console.md`, Decisions item 1 and both fact lists.
- `spec-agro-console.md` lists facts to confirm twice, with different text — lines 86 and 112.
- The console spec presents sizes as decided and does not flag the docker scale conflict that `spec-agro.md` flags.
- The rule "hand → brain only from the host or the brain that created it" has no epic and no enforcement point.
Rejected findings:
- "The banner tiers `sandbox`, `hand`, `brain` are unsupported" (R0-G2): false. `.devcontainer/mifunetu/tier-banner.sh:26`, `:33`, `:36` at fd4ad46e set the three tiers. R0-G3 confirmed the same lines.
Decision: continue

Fix brief, round 1: rubric v2. Targets: C2, C3, C8, C7, C5, C10, C6, C9.
Verified findings: the six verified findings of round 0.
Owned write path: `spec-agro.md` and `spec-agro-console.md` in this folder.
Growth allowed: C2 citations; new "ADR inputs" (C8), "Migration" (C7), and consolidated "Open decisions" (C10) sections; C5 enforcement points.
Result: commit `e9f040b7`. All six verified findings done, none skipped. Decision 6 (the noun) and the one-line reasons add text outside the growth list; accepted because each maps to target C3. The worker dropped two uncitable claims ("about seven meanings", "about 10 USD") and marked the creator check a PROPOSAL, because `agro.hand.owner` is a random value, not the creating brain (`docker-provider.ts:684`, `:846`).
Words: 2284 → 2938 (spec-agro.md 1197 → 1991, spec-agro-console.md 1087 → 947). ste-check exit: 0 on both files.

## Round 1 (rubric v2)

Artifact: `spec-agro.md` and `spec-agro-console.md` @ `e9f040b7`. Rubric: v2 at `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`.
Personas: none
Edits since the previous round: fix round 1 (citations, decision reasons, ADR inputs, Migration, one Open decisions table, Safety enforcement points).
Graders so far: 6

| Grader | Batch | Total |
| --- | --- | ---: |
| R1-G1 | 1 | 0.754 |
| R1-G2 | 1 | 0.742 |
| R1-G3 | 1 | 0.797 |

n: 3 · mean: 0.764 · min: 0.742 · max: 0.797 · sd: 0.029 · mean_prev: 0.481 · sd_prev: 0.015 · spread: 0.029 · delta: 0.283 · decision: continue

Arithmetic check: all ok. No outlier: the median is 0.754, and each total is within 0.050 of it.
Mean per criterion: C1 0.833 · C2 0.667 · C3 0.683 · C4 0.817 · C5 0.767 · C6 0.817 · C7 0.800 · C8 0.800 · C9 0.850 · C10 0.700
First-gap counts: C2 2/3, C3 1/3
Top gaps: C2 (0.050), C3 (0.038), C5 (0.028), C4 (0.022), C10 (0.021), C6 (0.020), C7 (0.020), C8 (0.016), C1 (0.013), C9 (0.008)
Verified findings:
- `CHANGELOG.md:21` (the LANG and TERM fix) does not mention `docker exec`; only `CHANGELOG.md:15` supports the claim.
- E4 says `recreate` takes only `--docker-socket`; `docs/lifecycle-commands.md:87` also lists `--discard-container-changes`.
- The typed-name citation `docs/lifecycle-commands.md:1256-1258` is off by about one line.
- The replay cap "15 USD" is uncited; `.agro/tasks/tier-model/brief.md:27` at fd4ad46e records 12 USD per run and OQ-14 A at 15 USD.
- The #1756 decision numbers are uncited.
- Decision 3 is "decided" while the scale is open in O1. Both O1 options give 2 CPUs and 4 GB as the default, so only the size name is open.
- PROPOSAL items (alias end, new refusal text, creator label) sit outside the Open decisions table.
- No rule covers a docker brain that creates or destroys another brain; the console forbids a brain to create a brain. The exe.dev brain rule has no enforcement point.
- E9 and C1 describe the same console API change with different dependencies and no cross-reference.
- Console decisions 2 and 3 have no ADR inputs row.
- Migration has no path for `agro hands create --docker-socket` during the alias window, the top-level `agro shell` and `agro destroy`, docker `--spec` users under O1(b), or scripts that parse `list` text.
Rejected findings:
- "Console `n4` = 2 CPUs is supported at `.agro/tasks/microvm-validation/prd.md:96`" (R1-G3): not confirmed. Line 96 at fd4ad46e describes the console node model and names no CPU count.
Decision: continue

Fix brief, round 2: rubric v2. Targets: C2, C3, C5, C4, C10, C6, C7, C8.
Verified findings: the eleven verified findings of round 1, plus O3 with one option only.
Owned write path: `spec-agro.md` and `spec-agro-console.md` in this folder.
Growth allowed: new open items (PROPOSAL items, brain-to-brain rule, migration paths), two ADR inputs rows, enforcement points.
Result: commit `efab9a78`. All twelve verified findings and the O3 fix done, none skipped. No tracked file at fd4ad46e holds the #1756 decisions, so the heading labels them "from issue #1756". The overlay2/ext4 claim had no source and was replaced by the cited "Docker hands have no disk or IO caps" (lifecycle-commands.md:1219). PROPOSAL items became O4–O6; O7 (brain-to-brain) and O8 (top-level `agro shell` and `agro destroy`) were added. Growth in the decision 3 reason and the E4, E10, C1 and O1 cells comes from added citations (target C2); accepted.
Words: 2938 → 3300 (spec-agro.md 1991 → 2326, spec-agro-console.md 947 → 974). ste-check exit: 0 on both files.

## Round 2 (rubric v2)

Artifact: `spec-agro.md` and `spec-agro-console.md` @ `efab9a78a43e4e5225e0cb87315c348fcb25fb9b`. Rubric: v2 at `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`.
Personas: none
Edits since the previous round: fix round 2 (citation corrections, decision 3 split, open items O1–O8, ADR rows for console decisions 2–3, E9 folded into C1, migration paths).
Graders so far: 9

| Grader | Batch | Total |
| --- | --- | ---: |
| R2-G1 | 1 | 0.822 |
| R2-G2 | 1 | 0.828 |
| R2-G3 | 1 | 0.838 |

n: 3 · mean: 0.829 · min: 0.822 · max: 0.838 · sd: 0.008 · mean_prev: 0.764 · sd_prev: 0.029 · spread: 0.029 · delta: 0.065 · decision: continue

Arithmetic check: all ok. No outlier: the median is 0.828, and each total is within 0.050 of it.
Mean per criterion: C1 0.767 · C2 0.833 · C3 0.767 · C4 0.850 · C5 0.800 · C6 0.833 · C7 0.883 · C8 0.883 · C9 0.783 · C10 0.900
First-gap counts: C3 2/3, C5 1/3
Top gaps: C3 (0.028), C2 (0.025), C5 (0.024), C1 (0.019), C6 (0.018), C4 (0.018), C7 (0.012), C9 (0.011), C8 (0.009), C10 (0.007)
Verified findings:
- Console decisions 2 and 3 are "decided" (spec-agro-console.md:77-78), while O7 (spec-agro.md:178) leaves brain-to-brain authority open; console decision 2's reason states the O7 rule as settled.
- Decision 3 says one `--spec` flag on every provider (spec-agro.md:106), while O3 recommends that exe.dev `--spec` refuses (spec-agro.md:174).
- The command map moves `agro shell X` to `agro sandbox shell X` (spec-agro.md:60) as settled, while O8 leaves it open (spec-agro.md:179).
- The O7 rule repeats in Safety rules, O6, O7 and the console Authority table.
- The claim "`base` has no `agro` and no sshd" (spec-agro.md:98) is uncited.
- The proposed in-brain CLI refusal names no detection method, and the spec does not state that a socket holder can bypass a CLI refusal with raw `docker run` (#1756 decision 8, guards are not a security boundary).
- Console decision 1 has no ADR inputs row.
- C1 cites the CLI `--profile` doc (lifecycle-commands.md:774) for a console API claim.
- The in-scope surfaces are not listed together, and the non-goals are thin.
Rejected findings: none
Decision: continue (cap 3 allows one more round)

Fix brief, round 3: rubric v2. Targets: C3, C2, C5, C1, C6, C9.
Verified findings: the nine verified findings of round 2, plus the size-fact repetition.
Owned write path: `spec-agro.md` and `spec-agro-console.md` in this folder.
Growth allowed: one sentence on brain detection and the guard-not-boundary rule (C5); one ADR inputs row for console decision 1 (C8); a short Scope section (C1).
Result: commit `a8291781`. All nine findings and the size-repetition fix done, none skipped. Finding 5 was reworded: docker `create` starts sshd (docker-provider.ts:51-60) and installs agro (docker-provider.ts:961) today, so "`base` skips both" is now labeled a proposal. One change beyond the brief, accepted as a contradiction fix: O7 option (a) now says "only the host", because docker refuses `--operator` (lifecycle-commands.md:738-739).
Words: 3300 → 3371 (spec-agro.md 2326 → 2397, spec-agro-console.md 974 → 974). Growth is inside the allowed items. ste-check exit: 0 on both files.

## Round 3 (rubric v2)

Artifact: `spec-agro.md` and `spec-agro-console.md` @ `a8291781f63078daf5248eab6c34de98e8bc80ef`. Rubric: v2 at `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`.
Personas: none
Edits since the previous round: fix round 3 (contradictions with O3, O7 and O8 resolved, O7 rule stated once, brain detection and guard-not-boundary sentence, `base` claim cited and labeled a proposal, ADR row for console decision 1, Scope section, size facts moved to O1).
Graders so far: 12

| Grader | Batch | Total |
| --- | --- | ---: |
| R3-G1 | 1 | 0.887 |
| R3-G2 | 1 | 0.860 |
| R3-G3 | 1 | 0.893 |

n: 3 · mean: 0.880 · min: 0.860 · max: 0.893 · sd: 0.018 · mean_prev: 0.829 · sd_prev: 0.008 · spread: 0.018 · delta: 0.051 · decision: continue

Arithmetic check: all ok. No outlier: the median is 0.887, and each total is within 0.050 of it.
Mean per criterion: C1 1.000 · C2 0.893 · C3 0.783 · C4 0.860 · C5 0.823 · C6 0.890 · C7 0.900 · C8 0.950 · C9 0.833 · C10 0.917
First-gap counts: C3 2/3, C5 1/3
Top gaps: C3 (0.026), C5 (0.021), C4 (0.017), C2 (0.016), C6 (0.012), C7 (0.010), C9 (0.008), C10 (0.006), C8 (0.004), C1 (0.000)
Verified findings (not fixed; the cap leaves no round):
- Console decision 1 is "decided, conditional on O2" (spec-agro-console.md:76); its reason depends on O2, and lifecycle-commands.md:779-780 shows the `agro` profile request sends the tools `docker` and `desktop` only. O2 owns the answer.
- The List example shows O1(b) size names while O1 is open.
- O6 and O7 leave the docker enforcement points for brain-to-brain and recreate-to-brain open.
- The `hand` default profile and the `--harness claude` default have no labeled decision.
- Some epics lack owners: legacy profile derivation in `list`, the `--spec` notice, `--json` fields, `destroy --keep-volume`.
- Uncited: E4 "No verb removes the socket or agro"; C6 "Operator authority creates each profile"; E10 hands SKILL.md usage (no line).
Rejected findings: none
Correctness channel: no verified false claim, contradiction, or security hole needs a fix. The console decision 1 reason is conditional on O2 and states no false fact.
Decision: stop: STOP-OPERATOR — the `--rounds 3` cap is reached. Remaining top gaps: C3, C5, C4. C3 and C5 need operator decisions (O1, O2, O6, O7, and the `hand` and `--harness claude` defaults).

## Operator direction after round 3

The operator raised the target: continue rounds until the mean is at least 0.920. The rounds cap no longer applies. The run continues from round 3 under rubric v2 (Rule 3: deltas stay under one version). New stop condition: mean ≥ 0.920, or STOP-OPERATOR when the remaining gaps need operator decisions, or BLOCKED.

Fix brief, round 4: rubric v2. Targets: C3, C5, C4, C2, C9, C6, C7, C10.
Verified findings: the round 3 findings, plus: `--operator` on docker is refused today (lifecycle-commands.md:738-739); E9 is missing from the docker order; the console brain rule repeats in four places; the retired-verbs refusal repeats in E1 and Migration; Migration does not cover console nodes after the API mapping ends, `--docker-socket` after the alias ends, or existing exe.dev nodes.
Owned write path: `spec-agro.md` and `spec-agro-console.md` in this folder.
Growth allowed: open items for the `hand` and `--harness claude` defaults and for the operator-credential rule (C3, C10); enforcement points per option in O6 and O7 (C5); three Migration lines (C7). Other edits must not grow the files.
Result: commit `519aa866`. All eleven findings done, none skipped. Advisor amendment: finding 7 (epic owners, C4) needs added text in E1, E5 and E6, and the brief omitted it from the growth line. That was an advisor error, so the growth is accepted as a named C4 gap rather than returned. E4 dropped "or agro", which the evidence does not support. The worker disclosed one guard block (a `python3 -` heredoc), not retried.
Words: 3371 → 3727 (spec-agro.md 2397 → 2741, spec-agro-console.md 974 → 986). ste-check exit: 0 on both files.

## Round 4 (rubric v2)

Artifact: `spec-agro.md` and `spec-agro-console.md` @ `519aa866cab2e214c294d915b6471c8ca7d3c922`. Rubric: v2 at `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`.
Personas: none
Edits since the previous round: fix round 4 (console decision 1 into O2, O9 and O10 added, per-option enforcement in O6 and O7, epic owners, citations, repetition cuts, three Migration lines).
Graders so far: 15

| Grader | Batch | Total |
| --- | --- | ---: |
| R4-G1 | 1 | 0.854 |
| R4-G2 | 1 | 0.879 |
| R4-G3 | 1 | 0.887 |

n: 3 · mean: 0.873 · min: 0.854 · max: 0.887 · sd: 0.017 · mean_prev: 0.880 · sd_prev: 0.018 · spread: 0.018 · delta: -0.007 · decision: stop

Arithmetic check: all ok. No outlier: the median is 0.879, and each total is within 0.050 of it.
Mean per criterion: C1 0.983 · C2 0.890 · C3 0.817 · C4 0.867 · C5 0.823 · C6 0.863 · C7 0.827 · C8 0.933 · C9 0.867 · C10 0.927
First-gap counts: C3 1/3, C5 1/3, C7 1/3
Top gaps: C3 (0.022), C5 (0.021), C7 (0.017), C2 (0.016), C6 (0.015), C4 (0.016), C9 (0.007), C8 (0.005), C10 (0.005), C1 (0.001)
Verified findings:
- The 0.51.0 refusals for `stop` and `ps` point to `agro hands` (retired-verbs.ts:31, 41 at fd4ad46e); no epic or migration step updates them.
- Console decision numbers 2 and 3 collide with docker decisions 2 and 3; "(decision 3)" in the console Authority table is ambiguous.
- Console examples use `--spec n4`/`n8` while O1 is open; Migration and the ADR row apply the O2 recommendation.
- exe.dev operator authority has no detection or enforcement point; no spec rule for destroying a brain on console or exe.dev.
- E1 omits `exec` and `fetch`; old `agro sandbox install`/`upgrade` callers have no stated outcome.
Rejected findings: none
Decision: stop: STOP-CONVERGED — delta −0.007 ≤ spread 0.018. The operator target 0.920 is not reached. The best round is round 3 (0.880). The largest remaining gaps (C3, C5, C6) come from open items that only the operator can decide: O1, O2, O6, O7, and exe.dev operator authority.

## Operator decisions after round 4

The operator decided, so the run continues toward 0.920 under rubric v2:
- O1: console size names. `n4` = 2 CPUs and 4 GB is the default on every provider with sizes; docker `--spec` changes meaning, with a one-release notice.
- O6 and O7: host only. Only the host creates, upgrades to, or destroys a docker brain. The CLI refuses inside a brain; the refusal guards against mistakes and is not a boundary.
- O2: `sandbox` and `agro` both map to `hand` for one release; the console team confirms the install.
- O9: default profile `hand`, default harness `claude`.
- exe.dev: `--profile brain` requires `--operator` with `agro auth login` credentials, else exit 1.

Fix brief, round 5: rubric v2. Targets: C3, C5, C7, C6, C4, C2.
Verified findings: the round 4 findings, plus the operator decisions above.
Owned write path: `spec-agro.md` and `spec-agro-console.md` in this folder.
Growth allowed: two migration and epic items for the `stop` and `ps` refusals and old `agro sandbox install`/`upgrade` callers (C7, C4); the exe.dev enforcement point (C5). Moving decided items from Open decisions to Decisions must shrink the files.
Result: commit `5dc88cb7`. All operator decisions applied (decisions 3, 7, 8; K1, K3); open items renumbered O1–O5. All ten findings done. Finding 2 adjusted to the real pointers at retired-verbs.ts:10-16. Finding 6 labeled a proposal: no fd4ad46e doc names a console dockerd. Net growth +106 against a brief that asked for a shrink; accepted, because each addition maps to a finding or to a new decision that needs an ADR inputs row (the brief omitted that row growth, an advisor error).
Words: 3727 → 3833 (spec-agro.md 2741 → 2753, spec-agro-console.md 986 → 1080). ste-check exit: 0 on both files.

## Round 5 (rubric v2)

Artifact: `spec-agro.md` and `spec-agro-console.md` @ `5dc88cb7830a54d0104a334ecf9662b27fd4388f`. Rubric: v2 at `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`.
Personas: none
Edits since the previous round: fix round 5 (operator decisions applied as decisions 3, 7, 8 and K1–K3; open items renumbered O1–O5; refusal-text epics; decision 5 meanings; citations).
Graders so far: 18

| Grader | Batch | Total |
| --- | --- | ---: |
| R5-G1 | 1 | 0.855 |
| R5-G2 | 1 | 0.871 |
| R5-G3 | 1 | 0.796 |

n: 3 · mean: 0.841 · min: 0.796 · max: 0.871 · sd: 0.040 · mean_prev: 0.873 · sd_prev: 0.017 · spread: 0.040 · delta: -0.032 · decision: stop

Arithmetic check: all ok. Outlier: R5-G3 (0.796) is 0.059 below the median 0.855. Its reasons do not break the rubric: its citation error is confirmed, so the report stands.
Mean per criterion: C1 0.983 · C2 0.817 · C3 0.783 · C4 0.850 · C5 0.850 · C6 0.867 · C7 0.877 · C8 0.933 · C9 0.837 · C10 0.600
First-gap counts: C10 2/3, C2 1/3
Top gaps: C10 (0.028), C3 (0.026), C2 (0.027), C4 (0.018), C5 (0.018), C6 (0.015), C7 (0.012), C9 (0.008), C8 (0.005), C1 (0.001)
Verified findings:
- Defect: spec-agro.md:143 says #1756 decision 1's tier `sandbox` "runs sshd and `agro` today", citing docker-provider.ts:51-60, 961. Those lines show only that `hands create` adds sshd and agro; #1756 decision 1 defines the tier `sandbox` without agro, and tier-banner.sh:25-26 sets tier `sandbox` when agro is absent.
- Regression caused by the round 5 brief: facts to confirm moved out of the Open decisions table into E5, C1, C4, K1 and the console Authority table, so C10 fell from 0.927 to 0.600.
- The `base` without sshd and agro proposal is neither decided nor open.
- Decision 3 states n4 = 2 CPUs while E5 and C4 list console CPUs as a fact to confirm.
- Decision 7's "the console already refuses brain-to-brain" needs a citation: lifecycle-commands.md:780-782 (brain authority forces the profile `sandbox`).
- The SIZE that `list` shows for docker nodes created under the old nN meaning is unstated.
- The console order omits C4's dependency on C1.
Rejected findings: none
Decision: stop: STOP-CONVERGED by the stats rule (delta −0.032 ≤ spread 0.040). The operator target 0.920 stands, and a verified defect exists, so the correctness channel and the operator direction allow one more round (round 6) that fixes the defect and the round 5 regression.

Fix brief, round 6: rubric v2. Targets: C10, C2, C3, C6, C7, C4.
Verified findings: the round 5 findings above.
Owned write path: `spec-agro.md` and `spec-agro-console.md` in this folder.
Growth allowed: none. Moving facts into the Open decisions table must replace their text elsewhere with pointers.
Result: commit `360fbd3f`. All six findings done, none skipped. Facts to confirm and proposals are now O6–O10 in the one table, with pointers at the old places. The console Sizes and List sections were removed as repetition.
Words: 3833 → 3833 (spec-agro.md 2753 → 2863, spec-agro-console.md 1080 → 970). ste-check exit: 0 on both files.

## Round 6 (rubric v2)

Artifact: `spec-agro.md` and `spec-agro-console.md` @ `360fbd3fcfa00c75e8815d82d4e984463a716341`. Rubric: v2 at `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`.
Personas: none
Edits since the previous round: fix round 6 (citation defect fixed; facts to confirm and proposals moved into O6–O10; decision 3 and 7 reasons; E6 SIZE; console order).
Graders so far: 21

| Grader | Batch | Total |
| --- | --- | ---: |
| R6-G1 | 1 | 0.878 |
| R6-G2 | 1 | 0.863 |
| R6-G3 | 1 | 0.887 |

n: 3 · mean: 0.876 · min: 0.863 · max: 0.887 · sd: 0.012 · mean_prev: 0.841 · sd_prev: 0.040 · spread: 0.040 · delta: 0.035 · decision: stop

Arithmetic check: all ok. No outlier: the median is 0.878, and each total is within 0.050 of it.
Mean per criterion: C1 0.983 · C2 0.917 · C3 0.800 · C4 0.867 · C5 0.850 · C6 0.833 · C7 0.883 · C8 0.917 · C9 0.833 · C10 0.893
First-gap counts: C3 2/3, C6 1/3
Top gaps: C3 (0.024), C6 (0.018), C5 (0.018), C4 (0.016), C2 (0.012), C7 (0.012), C9 (0.008), C10 (0.007), C8 (0.007), C1 (0.001)
Verified findings (not fixed; run stopped):
- The Profiles diagram, E2 and the Safety rules present O9 option (a) (`base` without sshd and agro, `docker exec`) as settled while O9 is open.
- Decision 3 and E5 do not flag the docker default change from `n2` (lifecycle-commands.md:1092) to `n4`.
- The console order line disagrees with C5's dependencies.
- O5 (operator credentials on a brain) and O8 (console brain destroy) have no decided enforcement point.
- lifecycle-commands.md:865-867 only weakly supports "exe.dev itself has no check".
Rejected findings: none
Decision: stop: STOP-CONVERGED. Rounds 3–6 plateau at 0.841–0.880 under rubric v2; the operator target 0.920 is not reached. The top gaps C3 and C5 rest on open items O5, O8 and O9, which need operator decisions. Best revision: round 3 (`a8291781`, 0.880); latest revision: round 6 (`360fbd3f`, 0.876) carries the operator decisions.

## Operator direction after round 6

The operator approved the advisor recommendation: decide O5, O8 and O9 by their recommendations, fix the small findings, and measure one more round under rubric v2.
- O5 → decided (a): a documented rule only; no CLI refusal, because a CLI refusal inside a socket holder is not a boundary (#1756 decision 8).
- O8 → decided (a): the console API refuses destroy of an operator-created brain with a brain token. Confirming today's API behavior becomes part of epic C6.
- O9 → decided (a): `base` skips sshd and `agro`; `shell` and `exec` use `docker exec`.

Fix brief, round 7: rubric v2. Targets: C3, C6, C5, C4, C2.
Verified findings: the round 6 findings.
Owned write path: `spec-agro.md` and `spec-agro-console.md` in this folder.
Growth allowed: one ADR inputs row each for the three new decisions (C8). Moving O5, O8 and O9 out of Open decisions must offset that growth.
Result: commit `455386b9`. O5, O8, O9 became decisions 9, 10, 11 with ADR rows; open items renumbered O1–O7. Findings 1, 2, 3, 5 done; finding 4 skipped (the Command shape already says "providers with sizes").
Words: 3833 → 3892 (spec-agro.md 2863 → 2881, spec-agro-console.md 970 → 1011), inside the 60-word limit. ste-check exit: 0 on both files.

## Round 7 (rubric v2)

Artifact: `spec-agro.md` and `spec-agro-console.md` @ `455386b91387ab1d3b74c32697bcd231132058a9`. Rubric: v2 at `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`.
Personas: none
Edits since the previous round: fix round 7 (O5, O8, O9 decided as decisions 9–11; n2 → n4 default flagged; console order aligned; exe.dev citation reworded; decision 7 restatements cut).
Graders so far: 24

| Grader | Batch | Total |
| --- | --- | ---: |
| R7-G1 | 1 | 0.883 |
| R7-G2 | 1 | 0.878 |
| R7-G3 | 1 | 0.857 |

n: 3 · mean: 0.873 · min: 0.857 · max: 0.883 · sd: 0.014 · mean_prev: 0.876 · sd_prev: 0.012 · spread: 0.014 · delta: -0.003 · decision: stop

Arithmetic check: all ok. No outlier: the median is 0.878, and each total is within 0.050 of it.
Mean per criterion: C1 0.983 · C2 0.917 · C3 0.840 · C4 0.860 · C5 0.857 · C6 0.833 · C7 0.837 · C8 0.933 · C9 0.817 · C10 0.840
Change from round 6: C3 +0.040, C5 +0.007, C4 −0.007, C6 0, C7 −0.046, C9 −0.016, C10 −0.053, C8 +0.016.
First-gap counts: C3 1/3, C6 1/3, C7 1/3
Verified findings:
- Defect: spec-agro.md:108 merges the `shell`/`exec` on `base` row and the `--desktop` row ("exit 1. ||").
- Defect: spec-agro.md's status line says Open decisions lists every open item of both files, but the console C6 fact to confirm (the API meets decision 10 today) is not in O1–O7.
- Gap: decision 7 moves graduation to the host, but host-mode recreate of a hand that a brain created exits 1 today (lifecycle-commands.md:986-988); no migration path or epic covers it.
- The safety row says "upgrade" where decision 7 says recreate.
Rejected findings: none
Decision: stop: STOP-CONVERGED. Measured result of the advisor recommendation: no improvement (0.876 → 0.873, inside the spread 0.014). Deciding O5, O8 and O9 raised C3, but the graders found new C7, C10 and C9 gaps of similar weight. The correctness channel fixes the two verified defects as an ungraded post-final edit.

## Post-final edit (ungraded)

Revision: `51af3ac30962ea7765e7751d51a022ff845df4a6`. Defect: spec-agro.md:108 merged two Safety rows; the Open decisions table omitted the console C6 fact to confirm while the status line claims it lists every open item (now O8); the safety row said "upgrade" where decision 7 says recreate.
Reason for no graded round: the run stopped at STOP-CONVERGED after round 7; the operator target 0.920 is not reachable under rubric v2 (rounds 3–7 plateau at 0.841–0.880). Words: 3892 → 3929. ste-check exit: 0 on both files.

## Post-final edit (ungraded)

Revision: `acfdb6d5`. Operator decision applied (decision 12): the host recreates a docker hand of either mode; this closes the round 7 gap where decision 7 made graduation host-only while host `recreate` refused a brain-created hand (lifecycle-commands.md:986-988). Added: decision 12, ADR row 12, E7 spec state, one Migration line.
Reason for no graded round: the operator accepted the advisor recommendation to stop grading at the rubric v2 plateau. Words: 3929 → 4020. ste-check exit: 0 on both files.

## Post-final edit (ungraded)

Revision: `266a724f`. Operator decision: the CLI noun is `agro sbx`, not `agro sandbox`. `agro sandbox` stays on the retired list; its refusal now names `agro sbx`. Decision 6 and ADR row 6 record the reason and the #1710 `agro shell` supersession. Words: 4020 → 4101. ste-check exit: 0 on both files.

## Post-final edit (ungraded)

Revision: `86c886c7`. Operator decision: adopt the advisor recommendation for each open item. O1–O8 became decisions 13–20; the facts to confirm became preconditions in C1, C3, C4 (E5 points to it), C6 and C7. No open operator decision remains. Words: 4101 → 4311. ste-check exit: 0 on both files.

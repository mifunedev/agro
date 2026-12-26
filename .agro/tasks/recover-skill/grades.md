# Grades — `/recover` skill

## Round 0 (rubric v1)

Artifact: `.agro/skills/recover/SKILL.md@1b437eb8052dafa79ca87e198e0d910fdd29d820`. Rubric: v1 at `d6772fbb1143cbfb66882af492aed2e265c4fce4`.
Personas: none
Edits since the previous round: none (baseline)
Graders so far: 3

| Grader | Batch | Total |
| --- | --- | ---: |
| R0-G1 | 1 | 0.944 |
| R0-G2 | 1 | 0.923 |
| R0-G3 | 1 | 0.933 |

```text
n: 3
mean: 0.933
min: 0.923
max: 0.944
sd: 0.011
```

Arithmetic check: all ok (`reports.mjs` exit 0, diff 0.000 on all 3 reports; no outliers).
Mean per criterion: C1 1.000 · C2 1.000 · C3 1.000 · C4 0.967 · C5 0.908 · C6 0.983 · C7 0.550 · C8 0.883
First-gap counts: C7 3/3
Top gaps: C7 (0.08 × 0.450 = 0.036), C5 (0.16 × 0.092 = 0.015), C8 (0.08 × 0.117 = 0.009), C4 (0.15 × 0.033 = 0.005), C6 (0.12 × 0.017 = 0.002)
Verified findings:
- C7: `.agro/skills/recover/SKILL.md` omitted degraded-environment fallback (`herdr`, `gh`, harness binary unavailable) and `cwd` guidance for resume commands.
- C5: `.agro/skills/recover/SKILL.md` omitted earlier-transcript fallback and in-worktree Git status/log checks.
- C8: `ste-check.sh` reported 1 finding on line 106; vague pronouns and long sentences needed tightening; examples covered only `agy` for exact-ID recovery.
- C4: Missing bounded-window widening confirmation and explicit `transcript.jsonl` grep inside `agy` brain directories.
- C6: Session summary omitted original `cwd`.
Rejected findings: none
Decision: continue — baseline recorded; operator steering also added explicit harness-filtered + search-string lookup, requiring `rubric-v2.md` and `Round 0-v2`.

## Round 0-v2 (rubric v2)

Artifact: `.agro/skills/recover/SKILL.md@1b437eb8052dafa79ca87e198e0d910fdd29d820`. Rubric: v2 at `a1b271626b1f623c45dc33847a77e0d18df783db`.
Personas: none
Edits since the previous round: none (baseline re-grade under v2)
Graders so far: 6

| Grader | Batch | Total |
| --- | --- | ---: |
| R0v2-G1 | 1 | 0.889 |
| R0v2-G2 | 1 | 0.891 |
| R0v2-G3 | 1 | 0.891 |

```text
n: 3
mean: 0.890
min: 0.889
max: 0.891
sd: 0.001
```

Arithmetic check: all ok (`reports.mjs` exit 0, diff 0.000 on all 3 reports; no outliers).
Mean per criterion: C1 1.000 · C2 1.000 · C3 1.000 · C4 0.533 · C5 1.000 · C6 1.000 · C7 0.600 · C8 0.900
First-gap counts: C4 3/3
Top gaps: C4 (0.15 × 0.467 = 0.070), C7 (0.08 × 0.400 = 0.032), C8 (0.08 × 0.100 = 0.008)
Verified findings:
- C4: Baseline omitted `--harness` / named-harness filtering with search-string matching, all-harness fallback, and widening confirmation.
- C7: Baseline omitted degraded-environment fallback (`herdr`/`gh`/harness binary unavailable) and `cwd` guidance.
- C8: Baseline had minor STE pronoun/sentence issues and no non-`agy` harness-filtered example.
Rejected findings: none
Decision: continue — proceed to grade Round 1 fix (`34bec811`) under rubric v2.

Fix brief, round 1: rubric v2. Targets: C4, C7, C5, C8, C6.
Verified findings:
- C4: Add `--harness <agy|claude|codex|pi>` or named-harness filtering + search-string lookup, fallback to all installed harnesses when omitted, `agy` `transcript.jsonl` grep, and operator confirmation before widening — `.agro/skills/recover/SKILL.md` Procedure § 1–2.
- C7: Add degraded-environment fallback (`herdr`/`gh`/harness binary unavailable -> `<unknown: ...>`) and `cwd` guidance (`cd <cwd> &&` / `-C <cwd>`) — `.agro/skills/recover/SKILL.md` Procedure § 4–5.
- C5: Add earlier-transcript fallback (`head -n 20` / targeted `grep`) and in-worktree `git -C <worktree> status --short` / `log -1 --oneline` checks — `.agro/skills/recover/SKILL.md` Procedure § 3–4.
- C6: Include original `cwd` in Session summary — `.agro/skills/recover/SKILL.md` Procedure § 5.
- C8: Fix STE findings (`ste-check.sh` exit 0), tighten prose, update `argument-hint`, add `claude` harness-filtered example — `.agro/skills/recover/SKILL.md`.
Owned write path: `.agro/skills/recover/SKILL.md`.
Growth allowed: C4, C7, C5, and C8 additions listed above.
Result: Committed at `34bec81150f0edb8b2b9416b2f58f54b0b76beb9`; all targets completed.
Words: 1081 → 1366. ste-check exit: 0.

## Round 1 (rubric v2)

Artifact: `.agro/skills/recover/SKILL.md@34bec81150f0edb8b2b9416b2f58f54b0b76beb9`. Rubric: v2 at `a1b271626b1f623c45dc33847a77e0d18df783db`.
Personas: none
Edits since the previous round: `34bec811` — added `--harness` + search-string lookup, degraded-mode fallback, `cwd` handling, worktree Git checks, earlier-transcript fallback, and STE fixes.
Graders so far: 9

| Grader | Batch | Total |
| --- | --- | ---: |
| R1-G1 | 1 | 0.983 |
| R1-G2 | 1 | 0.992 |
| R1-G3 | 1 | 0.988 |

```text
n: 3
mean: 0.988
min: 0.983
max: 0.992
sd: 0.005
mean_prev: 0.890
sd_prev: 0.001
spread: 0.005
delta: 0.098
decision: continue
```

Arithmetic check: all ok (`reports.mjs` exit 0, diff 0.000 on all 3 reports; no outliers).
Mean per criterion: C1 1.000 · C2 1.000 · C3 1.000 · C4 0.975 · C5 1.000 · C6 1.000 · C7 0.942 · C8 0.950
First-gap counts: C7 2/3, C4 1/3
Top gaps: C7 (0.08 × 0.058 = 0.005), C4 (0.15 × 0.025 = 0.004), C8 (0.08 × 0.050 = 0.004)
Verified findings:
- C7: Cross-harness permission-bypass mapping (`--dangerously-skip-permissions` -> `codex`'s `--dangerously-bypass-approvals-and-sandbox` or omit+note for `pi`) and missing/deleted `cwd` fallback not explicitly stated.
- C4: Bounded text search used `grep -l` without `-F --` for literal error strings; unsupported `--harness` value not explicitly rejected.
- C8: 44-word conditional in Step 4.4 and minor duplication of absent-binary fallback note.
Rejected findings: none
Decision: continue — `delta (0.098) > spread (0.005)`; dispatch surgical Round 2 polish.

Fix brief, round 2: rubric v2. Targets: C7, C4, C8.
Verified findings:
- C7: Map bypass requests across `agy`/`claude`/`codex`/`pi` in Procedure § 1; handle missing/deleted `cwd` in Procedure § 5.2 — `.agro/skills/recover/SKILL.md`.
- C4: Use `grep -Fl --` in bounded text search; reject unsupported `--harness` values with supported list and stop — `.agro/skills/recover/SKILL.md` Procedure § 1–2.
- C8: Split Step 4.4 long conditional, deduplicate absent-binary fallback, tighten "step ... steps" — `.agro/skills/recover/SKILL.md`.
Owned write path: `.agro/skills/recover/SKILL.md`.
Growth allowed: C7 and C4 polish (<= 1420 words total).
Result: Committed at `03e0db50b981bd1f04e1eb29f153ed6cac40c2dd`; all targets completed.
Words: 1366 → 1417. ste-check exit: 0.

## Round 2 (rubric v2)

Artifact: `.agro/skills/recover/SKILL.md@03e0db50b981bd1f04e1eb29f153ed6cac40c2dd`. Rubric: v2 at `a1b271626b1f623c45dc33847a77e0d18df783db`.
Personas: none
Edits since the previous round: `03e0db50` — added cross-harness bypass mapping, missing/deleted `cwd` fallback, `grep -Fl --`, unsupported `--harness` check, and STE tightening.
Graders so far: 12

| Grader | Batch | Total |
| --- | --- | ---: |
| R2-G1 | 1 | 0.998 |
| R2-G2 | 1 | 0.989 |
| R2-G3 | 1 | 0.991 |

```text
n: 3
mean: 0.993
min: 0.989
max: 0.998
sd: 0.005
mean_prev: 0.988
sd_prev: 0.005
spread: 0.005
delta: 0.005
decision: stop
```

Arithmetic check: all ok (`reports.mjs` exit 0, diff 0.000 on all 3 reports; no outliers).
Mean per criterion: C1 0.992 · C2 1.000 · C3 1.000 · C4 0.992 · C5 1.000 · C6 0.992 · C7 0.992 · C8 0.958
First-gap counts: C8 3/3
Top gaps: C8 (0.08 × 0.042 = 0.003), C4 (0.15 × 0.008 = 0.001), C1 (0.12 × 0.008 = 0.001)
Verified findings: none (no defects; only minor stylistic polish within noise margin).
Rejected findings: none
Decision: stop: STOP-CONVERGED — `delta (0.005) <= spread (0.005)` under rubric v2 at mean 0.993.

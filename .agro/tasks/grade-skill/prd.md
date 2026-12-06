# PRD: /grade skill for rubric-based completeness grading

Status: DONE (draft PR #1737, issue #1736; self-grade STOP-CONVERGED, final mean 0.931)

## User Stories

### US-001: Add the canonical `/grade` skill

**Description:** As an operator, I want one `/grade` skill that grades any artifact (a spec page, a PRD, a doc, a PR) for completeness against a weighted rubric and drives measured improvement rounds, so that artifact quality is measured the same way every time.

**Acceptance Criteria:**

- [x] `.agro/skills/grade/SKILL.md` exists. Its frontmatter has `name: grade` and a `description` with `TRIGGER when:` and `Do NOT trigger` clauses that name `/council`, `/rsi`, `/audit`, and `/spec`.
- [x] `SKILL.md` encodes the method: rubric before grading (weights sum to 1.00, 0 / 0.5 / 1 anchors per criterion); continuous criterion scores in [0, 1] with at most 3 decimals; page score = weighted sum with at most 3 decimals; a council of 10 independent graders in two batches of 5, each returning per-criterion scores, the total, and top gaps; a baseline round before any edit; a round record with each grader score, mean, min, max, and standard deviation to 3 decimals; fixes ordered by weight x missing score; the same rubric and council shape each round; the stop rule (mean gain no more than the grader spread, or remaining gaps need an operator decision).
- [x] `SKILL.md` assigns grading to read-only bounded workers through `/delegate` mechanics and assigns each fix edit to a bounded worker. The advisor never grades or edits the artifact.
- [x] `.agro/skills/grade/references/rubric-template.md` holds the rubric and grader-output template, and `SKILL.md` links it.
- [x] `.agro/skills/grade/scripts/stats.mjs` prints `n`, `mean`, `min`, `max`, and `sd` to 3 decimals for 2 or more grader scores, rejects a score outside [0, 1] or with more than 3 decimals with a nonzero exit, and with `--prev <mean>` prints `delta` and `decision: stop` when `delta <= sd`, otherwise `decision: continue`. `SKILL.md` links it.
- [x] `pnpm exec vitest run .agro/skills/grade` exits 0 and covers the statistics, the input rejection, and both decisions.
- [x] `git diff origin/development...HEAD -- .agro/skills/grade` adds no explanatory comment line in `stats.mjs` or its test.
- [x] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/grade/SKILL.md .agro/skills/grade/references/rubric-template.md` exits 0.
- [x] `CHANGELOG.md` `## [Unreleased]` has one new `### Added` line for the `grade` skill, 250 characters or less, with the issue #1736 link.
- [x] `git diff --name-only origin/development...HEAD` lists no path under `.claude/`, `.agents/`, `.codex/`, `.pi/`, or `docs/`.

### US-002: Apply the grading-run lessons E1-E12 to /grade

**Description:** As an operator, I want /grade to encode the lessons of the 70-report Mifune grading run (grade-lessons.md L1-L11, brief E1-E12) so that pinned reads, rubric versions, a two-round spread, an arithmetic check, finding verification and a correctness channel are part of the procedure.

**Acceptance Criteria:**

- [x] E1: SKILL.md step 2 tells graders to read the artifact and the rubric only at the pinned revision with `git show <sha>:<path>` (or the PR head SHA), never from a working tree, and states that a fix worker may run while the previous revision is graded.
- [x] E2: SKILL.md Rules: a scale or rubric change during an open round stops the round; grades.md records the discarded dispatch; the advisor re-dispatches.
- [x] E3: SKILL.md Rules and step 3, and rubric-template.md: a rubric change creates a new rubric version; the original baseline revision is re-graded with the new version; every round in grades.md names its rubric version; no delta across versions; the stop rule needs two consecutive rounds under one version; the template has a version line and the change from the previous version.
- [x] E4: stats.mjs takes `--prev-scores <s>,<s>,...`, uses the sample SD (n - 1), prints `sd_prev`, `sd`, `spread` (= max of both), `delta`, `decision`, and decides `stop` when `delta <= spread`; `--prev <mean>` is removed; SKILL.md step 3 documents this and its example values are recomputed.
- [x] E5: SKILL.md step 1 and rubric-template.md allow 6 to 15 criteria.
- [x] E6: a new `scripts/reports.mjs <rubric.md> <report>...` recomputes each total from the rubric weights and per-criterion scores, rejects a report whose stated total differs by more than 0.002 (exit 1), exits 2 on invalid input; SKILL.md step 2 'Check each report' uses it and keeps the one-replacement rule.
- [x] E7: SKILL.md steps 2 and 4: a finding is verified in the evidence base before it enters a fix brief; the fix brief tells the worker to verify each finding and report skipped false findings with the reason; grades.md records rejected findings.
- [x] E8: SKILL.md step 4 and Outcomes: a correctness channel fixes a verified defect (false claim, contradiction, security hole) even after STOP-CONVERGED, graded in one more round or disclosed in grades.md as an ungraded post-final edit.
- [x] E9: SKILL.md step 4: the fix is dispatched only after both batches report; reports.mjs prints the mean per criterion; grades.md records it per round and it picks fix targets with first-gap counts.
- [x] E10: SKILL.md step 4: the fix brief limits growth (precision edits, no new section unless a gap needs one); rubric-template.md offers an optional concision or readability criterion.
- [x] E11: SKILL.md steps 0 and 4: `--rounds` counts improvement rounds per rubric version; an operator scope change resets the count only with operator consent.
- [x] Verified baseline gaps: SKILL.md defines an outlier total, what 'beside the artifact' means, the action after a confirmed citation error, and that delta uses the rounded means.
- [x] E12: `.agro/tasks/grade-skill/pr-body.md` updates 'Where it diverged' (each declined change with a reason, and each lesson-versus-operator-decision conflict), 'Lessons', 'What remains unverified' (no 'No end-to-end grading run' line, no stale 'no grades.md' claim), 'Manual review' (new example values), and adds an 'Open operator decisions' section with each default and its alternative.
- [x] `pnpm exec vitest run .agro/skills/grade` exits 0 and covers stats stop and continue, the two-round spread, boundary equality, invalid input exit 2, and reports.mjs ok, reject (diff > 0.002), weight-sum and format errors.
- [x] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/grade/SKILL.md .agro/skills/grade/references/rubric-template.md` exits 0.
- [x] No explanatory comment lines in `.agro/skills/grade/scripts/`; `bash .agro/scripts/link-providers.sh --check` exits 0; no path under `.claude/`, `.agents/`, `.codex/`, `.pi/`, or `docs/` changes.

**Final test:** run `/grade` on this skill with `.agro/tasks/grade-skill/rubric.md` (v1): baseline at `0d7040b`, then rounds after US-002 until the stop rule, an operator decision, or 3 improvement rounds. Records: `grades.md` and `reports/` in this folder.

### US-003: Fix round 2 of the /grade self-grade

**Description:** As an operator, I want the round 1 verified findings fixed with precision edits so that the self-grade can converge.

**Acceptance Criteria:**

- [x] C2: SKILL.md states the dispatch: graders run as read-only workers through the harness worker tool and are not prd.json stories; each fix round is one story that the advisor writes in .agro/tasks/<slug>/prd.json and dispatches with /delegate.
- [x] C2: SKILL.md pins a PR body: the advisor copies it to pr-body.md in the grading directory and commits it; graders read it with git show; the fix worker edits pr-body.md; the advisor publishes it with gh pr edit --body-file.
- [x] C2: SKILL.md moves a rejected report to reports/r<k>/rejected/, names the replacement R<k>-G<j>b, and re-runs reports.mjs before stats.mjs.
- [x] C2: Rule 4 defers to Rule 2 after a rubric change; the baseline re-grade under version n is named Round 0-v<n>.
- [x] C2: SKILL.md defines when outlier reasons break the rubric, when a gap needs an operator decision, and when a correctness fix gets a graded round versus an ungraded post-final edit.
- [x] C4: SKILL.md step 4 drafts the fix brief from batch 1 while batch 2 runs and dispatches only after both (L9); the correctness channel routes a defect that needs an operator choice to the operator decisions list (L8).
- [x] C6: reports.test.mjs covers the duplicate grader line and duplicate score line rejections; stats.test.mjs covers a spread taken from the current round.
- [x] C7: no 'you can add' hedge in rubric-template.md; the Correctness channel opening is plain STE; § 2 'Check each report' item 1 is split into short items.
- [x] C8/C9/C1: pr-body.md fixes the 'round 2' wording, the 'showed' claim, the conflicts line (the --rounds cap adds a stop condition), the checklist test line (7 local herdr failures, CI green), updates Verification, and adds open decisions for the replacement rule, the pr-<number> folder and the first-gap preference; SKILL.md Boundaries states the /audit tie-break for a PR.
- [x] vitest .agro/skills/grade exits 0; ste-check on SKILL.md and rubric-template.md exits 0; link-providers --check exits 0; no comment lines in scripts.

### US-004: Correctness-channel fix after STOP-CONVERGED

**Description:** As an operator, I want the verified false claims in the PR body and the Rule 6 contradiction fixed after the stop, so that the PR states only true claims.

**Acceptance Criteria:**

- [x] pr-body.md 'Where it diverged' E1, E6 and E7 cite the SKILL.md items that hold each change at the new head.
- [x] pr-body.md conflicts line counts the additions it lists.
- [x] pr-body.md 'What remains unverified' has no stale round line; Stories lists US-003 and US-004.
- [x] pr-body.md Self-grade states rounds 0-2 (means 0.709, 0.925, 0.922), STOP-CONVERGED at round 2, and that round 3 grades this correctness fix.
- [x] SKILL.md states that publishing the fix worker's pr-body.md with gh pr edit is not an advisor edit of the artifact.
- [x] pr-body.md Lessons lists the round 2 completeness gaps that were not fixed (prd.json slug outside a task folder, Round 0-v<n> folder names, verbatim grader brief, uncommitted --rubric, --rounds reset on a non-scope version change).
- [x] No other change. vitest .agro/skills/grade exits 0; ste-check on SKILL.md and rubric-template.md exits 0; link-providers --check exits 0.

### US-005: Ungraded post-final correctness edit of the PR body

**Description:** As an operator, I want the three round 3 defects in the PR body fixed after the cap, so that the PR states only true claims.

**Acceptance Criteria:**

- [x] pr-body.md method item 7 assigns the defect fix to a correctness-only worker, in line with SKILL.md Rule 6.
- [x] pr-body.md Self-grade Results states rounds 0-3 (means 0.709, 0.925, 0.922, 0.931), STOP-CONVERGED at round 2 and again at round 3, the --rounds cap reached, and US-005 as an ungraded post-final edit.
- [x] pr-body.md Verification shows the gate commands re-run at the US-005 commit with their output, plus reports.mjs/stats.mjs output for round 3.
- [x] No other change. vitest .agro/skills/grade exits 0; ste-check on SKILL.md and rubric-template.md exits 0; link-providers --check exits 0.

### US-006: Record two run lessons in the PR body

**Description:** As an operator, I want the outcome-precedence gap and the records disclosure in the PR Lessons.

**Acceptance Criteria:**

- [x] pr-body.md Lessons has a bullet: at round 3 the stop rule and the --rounds cap held together; SKILL.md does not say which outcome wins; the run recorded STOP-CONVERGED because the stop rule held in rounds 2 and 3. Dropped: open for operator direction.
- [x] pr-body.md Lessons has a bullet disclosing that the advisor wrote only the run records (rubric.md, grades.md, reports/, prd.md, prd.json, and the verbatim PR-body snapshot in pr-body.md at 4d1eaad); workers made every other tracked edit.
- [x] No other change.

### US-007: Quote the advisor gate run in the PR body

**Description:** As an operator, I want the advisor's own gate run and CI result quoted in the PR body.

**Acceptance Criteria:**

- [x] pr-body.md Verification gains an 'Advisor gate run' block that quotes the advisor's gate commands and results at ab4c6882 and the CI result, verbatim from the brief.
- [x] No other change.

### US-008: Disclose every ungraded post-final edit

**Description:** As an operator, I want grades.md and the PR body to list every edit made after round 3, so that the disclosure is complete.

**Acceptance Criteria:**

- [x] grades.md 'Post-final edit (ungraded)' section lists fa183f5e (US-005), 9ca21b72 (US-006) and 8d029bd0 (US-007), and this disclosure fix (US-008), each with its change.
- [x] pr-body.md Self-grade Results names US-005, US-006 and US-007 (and US-008) as ungraded post-final edits that grades.md records.
- [x] No other change. No re-grade.

## Summary

The Mifune HTTP aliases scope graded a spec page with a weighted completeness rubric (`mifune-http-aliases/rubric.md` on branch `page/mifune-http-aliases-scope` of `ryaneggz/pages`) and a council of independent graders. This task turns that method into one reusable canonical skill.

## Key Integration Points

| File | Role |
| --- | --- |
| `.agro/skills/grade/SKILL.md` | Procedure and boundary |
| `.agro/skills/grade/references/rubric-template.md` | Rubric and grader-output template |
| `.agro/skills/grade/scripts/stats.mjs` | Round statistics and stop decision |
| `.agro/skills/grade/scripts/__tests__/stats.test.mjs` | Script test (matched by `vitest.config.ts` include `.agro/skills/**/__tests__/**/*.test.mjs`) |
| `CHANGELOG.md` | `### Added` entry |

## Interface Integration Points

| Surface | Change Type | Description |
| --- | --- | --- |
| `/grade` | New | Exposed through the directory symlinks `.claude/skills` and the Pi and Codex links |

## Storage

- **Persistence layer**: files.
- **Location / schema**: `rubric.md` and `grades.md` beside the graded artifact; for a PR or a task artifact, in `.agro/tasks/<slug>/`.

## Architectural Decisions

- **Source of truth**: `.agro/skills/grade/`.
- **Spread**: the stop rule uses the population standard deviation of the current round as the grader spread.
- **Boundary**: `/council` deliberates with distinct lenses and forbids scores as evidence; `/grade` measures with identical briefs. `/rsi` needs an external metric command and a holdout; `/grade` uses a judged council metric. `/audit` returns pass/fail verdicts; `/grade` returns a completeness score. `/spec` writes a spec page; `/grade` scores it.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
| --- | --- | --- |
| `.agro/skills/grade/scripts/__tests__/stats.test.mjs` | statistics to 3 decimals; out-of-range, too-precise, non-numeric, and single-score input rejected; `decision: stop`; `decision: continue` | `stats.mjs` |

## Design Principles

- YAGNI: SKILL.md, one reference, one script with one test.
- Compose with `/delegate` for worker mechanics. Do not copy its dispatch schema.

## Out of Scope

- Changes to `/council`, `/rsi`, `/audit`, `/spec`.
- A grading run on a real artifact.
- `docs/`: no user-facing skill list names individual skills.

## Open Questions

None.

## Acceptance Criteria

- [x] US-001 passes.
- [x] `bash .agro/scripts/link-providers.sh --check` exits 0 and `.claude/skills/grade/SKILL.md` resolves.
- [x] `pnpm run typecheck` and `pnpm test:scripts` exit 0.
- [x] Draft PR `FROM skill/1736-grade-skill TO development` is open.

## Lessons

- **"Spread" needed one definition.** Claim: the operator method says "the spread between graders" without a statistic. Evidence: `stats.mjs` uses the population standard deviation of the current round and stops when `delta <= sd`. Outcome: fixed in this PR. The operator can change the statistic to max − min in one line of `stats.mjs` and its test.
- **An unattended loop needs a cap.** Claim: the stop rule alone can run many rounds when graders disagree little. Evidence: `--rounds` defaults to 3 and ends with `STOP-OPERATOR`. Outcome: fixed in this PR.
- **Task folders ignore new files.** Claim: `.gitignore` ignores `.agro/tasks/*/*` except `prd.md` and `prd.json`. Evidence: SKILL.md tells the advisor to stage `rubric.md` and `grades.md` in a task folder with `git add -f`. Outcome: fixed in this PR.
- **No live `grades.md` existed at authoring time.** Claim: the source run on hand `agro-sbx-dev-001` had `rubric.md` but no `grades.md`. Evidence: `cat mifune-http-aliases/grades.md` printed "No such file or directory". The round record shape follows the operator method, not a live record. Outcome: dropped; the next `/grade` run validates the shape.
- **The host has no zsh.** Claim: 7 tests in `.agro/scripts/__tests__/herdr-default.test.ts` fail on this host before and after the change. Evidence: `spawnSync zsh ENOENT`; CI installs zsh. Outcome: dropped; not caused by this change.
- **The PR stays in draft.** Claim: `/delegate` ends with `gh pr ready`, but the operator contract asks for a draft PR and no merge. Outcome: dropped the ready step for this task.

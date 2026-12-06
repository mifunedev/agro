Closes #1736

## Stories

- [x] US-001: Add the canonical /grade skill
- [x] US-002: Apply the grading-run lessons E1-E12 to /grade
- [x] US-003: Fix round 2 of the /grade self-grade
- [x] US-004: Correctness-channel fix after STOP-CONVERGED
- [x] US-005: Ungraded post-final correctness edit of the PR body

## What the issue asked for

One canonical `/grade` skill that grades any artifact (a spec page, a PRD, a doc, a PR) for completeness against a weighted rubric. A council of 10 graders scores the artifact, and the skill drives measured improvement rounds with a stop rule. The skill encodes the grading method of the Mifune HTTP aliases scope.

## What was built

- `.agro/skills/grade/SKILL.md`: the procedure and the TRIGGER / Do NOT trigger boundary. It also holds rubric versions, the pinned-read rule, the report checks, the correctness channel, and three outcomes (`STOP-CONVERGED`, `STOP-OPERATOR`, `BLOCKED`).
- `.agro/skills/grade/references/rubric-template.md`: construction rules (6 to 15 criteria, a version line, an optional concision criterion), the rubric template, and the grader output format.
- `.agro/skills/grade/scripts/stats.mjs` and `scripts/__tests__/stats.test.mjs` (30 tests): the round statistics, the two-round spread, and the stop decision.
- `.agro/skills/grade/scripts/reports.mjs` and `scripts/__tests__/reports.test.mjs` (25 tests): the arithmetic and format check of each grader report, the mean per criterion, and the accepted totals.
- `CHANGELOG.md`: one `### Added` line.

### The method (default contract)

1. Build the rubric before any grading: 6 to 15 weighted criteria, weights sum to 1.00, and each criterion has 0, 0.5, and 1 anchors. Commit and freeze each rubric version. A rubric change creates a new version and re-grades the original baseline revision.
2. A criterion score is any value from 0 to 1 with at most 3 decimals, for example 0.725. The artifact score is the weighted sum, from 0 to 1, with at most 3 decimals.
3. A council of 10 independent graders scores the artifact in two batches of 5. Each grader is a bounded worker under the `/delegate` worker rules: read-only, and it returns only its report. A grader is not a `prd.json` story. Every grader gets the same brief and reads the artifact only through `git show <sha>:<path>`. Each grader returns per-criterion scores, the total, and its top gaps.
4. `reports.mjs` rejects a report whose stated total differs from Σ weight × criterion score by more than 0.002, or that breaks the output format. One replacement grader runs for each rejected report.
5. Record each round in `grades.md`: the rubric version, each grader total with its batch, and the `stats.mjs` output (mean, min, max, sample SD to 3 decimals). Also record the mean per criterion, the first-gap counts, and the verified and rejected findings. Record round 0, the baseline, before any edit.
6. After both batches report, fix the gaps with the highest weight × (1 − criterion mean) through one bounded worker. The fix brief carries only verified findings and asks for precision edits. Grade again with the same rubric version and council shape. Stop when `delta <= spread`, where spread is the larger sample SD of the two rounds. Also stop when the remaining gaps need an operator decision, or at the `--rounds` cap (default 3 for each rubric version).
7. A correctness-only fix worker fixes each verified defect (a false claim, a contradiction, or a security hole), also after `STOP-CONVERGED` (SKILL.md Rule 6 and § 4 Correctness channel). One more round grades the fix when the `--rounds` cap allows it. Otherwise `grades.md` discloses the fix as an ungraded post-final edit. A defect whose fix needs an operator choice goes to the open decisions.

The advisor never grades and never edits the artifact.

### Boundary

| Skill | Owns | Why `/grade` differs |
| --- | --- | --- |
| `/council` | A decision between options, with distinct lenses | Council forbids numeric scores as a substitute for evidence. `/grade` gives identical briefs and scores against a rubric. `/grade` reuses only the independent-context rule. |
| `/rsi` | Loops that keep or reject one edit against an external metric command and a holdout | `/grade` has no metric command. Its metric is a judged council, and its stop rule uses grader spread in place of a noise margin. |
| `/audit` | Pass/fail promotability and integrity verdicts | `/grade` returns a completeness score, not a verdict. |
| `/spec`, `/prd` | Writing the artifact | `/grade` scores the artifact and does not write the artifact. |
| `/code-review` | Correctness review of a code diff | `/grade` scores completeness against a rubric, not the correctness of a diff. |
| `/delegate` | Worker rules, dispatch, and acceptance | Graders follow its worker rules and are not stories. The fix worker runs through `/delegate`. `/grade` does not copy its dispatch schema. |

## Where it diverged

Changes applied from the grading-run brief (`grade-skill-brief.md` at `ryaneggz/pages@8918a1e`):

- E1 (L1): SKILL.md § 2 items 1–3: graders read only through `git show <sha>:<path>` or the PR head SHA. SKILL.md § 2 item 4: a fix worker can edit while graders grade the previous revision.
- E2 (L2): SKILL.md Rule 4 and the "Discarded dispatch" note shape in § 3.
- E3 (L3): SKILL.md Rules 1–3, § 1 items 8–9, the round heading `(rubric v<n>)` in § 3; `rubric-template.md` has the `Rubric version` and `Change from version` lines and the re-grade rule.
- E4 (L4): `stats.mjs --prev-scores`, sample SD (n − 1), `spread` = max(`sd_prev`, `sd`), `decision: stop` when `delta <= spread`. The script no longer accepts `--prev <mean>` and has no fallback. SKILL.md § 3 documents the rule and gives recomputed example values.
- E5 (L5): 6 to 15 criteria in SKILL.md § 1 and in `rubric-template.md`.
- E6 (L6): new `scripts/reports.mjs`; SKILL.md § 2 "Check each report" item 1 runs it, item 3 keeps the one-replacement rule, and item 4 runs it again after each replacement.
- E7 (L7): SKILL.md Rule 9, § 2 "Check each report" item 7, and § 4 items 3, 5, and 8. The advisor verifies each finding before a fix brief. The worker reports skipped false findings. `grades.md` records rejected findings.
- E8 (L8): SKILL.md § 4 "Correctness channel" and the `STOP-CONVERGED` row in Outcomes.
- E9 (L9): SKILL.md § 4 items 1–2; `reports.mjs` prints `mean C<k>`; the round template records the mean per criterion and the first-gap counts.
- E10 (L10): SKILL.md § 4 item 6; `rubric-template.md` offers an optional concision and readability criterion.
- E11 (L11): SKILL.md § 0: `--rounds` counts improvement rounds for each rubric version, and an operator scope change resets the count only with operator consent.
- E12: this PR body.

Declined changes: none.

Lesson-versus-operator-method conflicts: three additions. The operator method says "stop when the mean gain is no more than the spread between graders" and names no statistic. L4 names the statistic (the larger sample SD of the two rounds) and keeps the rule. The `--rounds` cap adds a stop condition that the operator method does not have. The cap is listed as an open decision ("Round cap"). The 15-criteria cap adds a construction limit.

Other divergences:

- Added the `--rounds` cap (default 3) so that an unattended run ends.
- The PR stays in draft per the operator contract. The task skips the `/delegate` ready step.

## Open operator decisions

Each item gives the default in this PR and the alternative.

| Decision | Default | Alternative |
| --- | --- | --- |
| Spread statistic | The larger sample SD (n − 1) of the two compared rounds | The population SD of the current round, or max − min of the current round |
| Round cap | `--rounds` 3 improvement rounds for each rubric version | Another cap, or one cap for the whole run across rubric versions |
| Outlier threshold | A total more than 0.050 from the round median | Another distance, or a multiple of the round SD |
| Criteria cap | 15 criteria | 12 criteria, with an exception for an operator scope addition |
| Arithmetic tolerance | Reject a report when the stated total differs from the computed total by more than 0.002 | 0.001 (rounding only), or a larger tolerance |
| Failed replacement | One replacement grader for each rejected report; a failed replacement stops the run with `BLOCKED` | Two or more replacements before `BLOCKED` |
| Grading folder for a PR without a task | `.agro/tasks/pr-<number>/` | A folder next to the changed files, or a folder outside `.agro/tasks/` |
| Fix target order | Weight × (1 − criterion mean), with a preference for the criteria that most graders name as their first gap | Weight × (1 − criterion mean) only |

## Manual review

1. Run `node .agro/skills/grade/scripts/stats.mjs --prev-scores 0.880,0.905,0.871,0.912,0.899,0.893,0.884,0.917,0.902,0.889 0.901 0.915 0.894 0.920 0.906 0.899 0.911 0.925 0.903 0.908`. Expected: `mean: 0.908`, `sd: 0.010`, `mean_prev: 0.895`, `sd_prev: 0.015`, `spread: 0.015`, `delta: 0.013`, `decision: stop`. The spread comes from the previous round: a rule on the current SD alone would continue.
2. Run `node .agro/skills/grade/scripts/stats.mjs 1.5 0.2`. Expected: a `stats:` error and the usage line on stderr, and exit 2.
3. Run `node .agro/skills/grade/scripts/reports.mjs .agro/tasks/grade-skill/rubric.md .agro/tasks/grade-skill/reports/r0/*.txt`. Expected: 10 `ok` lines, `mean C1 0.932` to `mean C9 0.370`, the `totals` line, and exit 0.
4. Run `test -f .claude/skills/grade/SKILL.md`. Expected: exit 0.

## What remains unverified

- On this host, 7 tests in `herdr-default.test.ts` fail because zsh is absent. They also fail on `origin/development`. CI installs zsh.
- Test-first order for `stats.mjs` and `reports.mjs`: each script and its test arrived in one commit.

## Self-grade

The skill grades itself. Rubric: `.agro/tasks/grade-skill/rubric.md` (version 1, committed before the baseline), 9 criteria:

| ID | Criterion | Weight |
| --- | --- | ---: |
| C1 | Trigger and boundary clarity | 0.10 |
| C2 | Procedure completeness and executability | 0.18 |
| C3 | `stats.mjs` correctness against its documented rule | 0.14 |
| C4 | Fidelity to the lessons in `grade-lessons.md` | 0.18 |
| C5 | Fidelity to the operator method contract | 0.08 |
| C6 | Test coverage | 0.10 |
| C7 | STE and repository conventions | 0.08 |
| C8 | PR body accuracy and verification evidence | 0.09 |
| C9 | Open operator decisions | 0.05 |

Round record: `.agro/tasks/grade-skill/grades.md`. Round 0 graded head `0d7040b` (mean 0.709, SD 0.012).

Results: round 0 (baseline, `0d7040b`) mean 0.709; round 1 mean 0.925 (continue); round 2 mean 0.922, delta −0.003 ≤ spread 0.017, STOP-CONVERGED; round 3 (correctness-channel round for US-004) mean 0.931, delta 0.009 ≤ spread 0.017, STOP-CONVERGED, and the `--rounds` cap of 3 is reached. Final mean 0.931; gain +0.222 over the baseline under rubric v1. US-005, US-006, US-007 and US-008 are ungraded post-final edits that `grades.md` records.

The live record of the source run is at `ryaneggz/pages@8918a1e` (`mifune-http-aliases/grades.md`).

## Verification

Each command below ran in the task worktree at the US-005 commit, after the US-004 SKILL.md edit:

```
$ pnpm exec vitest run .agro/skills/grade
 Test Files  2 passed (2)
      Tests  55 passed (55)                                  exit 0
$ bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/grade/SKILL.md .agro/skills/grade/references/rubric-template.md
ste-check: no findings in 2 file(s). (plus the reminder to run the 10-question check)   exit 0
$ bash .agro/scripts/link-providers.sh --check
note: cc-safety-net not on PATH (enforced only where CC_SAFETY_NET_STRICT=1, i.e. inside the sandbox)
Providers OK: .agents/.claude skills -> .agro/skills (vendored pack present)   exit 0
$ grep -nE '^\s*(//|/\*|\*)' .agro/skills/grade/scripts/*.mjs .agro/skills/grade/scripts/__tests__/*.mjs
(no output)                                                  exit 1
$ git diff --check                                           exit 0
$ node .agro/skills/grade/scripts/stats.mjs --prev-scores 0.880,0.905,0.871,0.912,0.899,0.893,0.884,0.917,0.902,0.889 0.901 0.915 0.894 0.920 0.906 0.899 0.911 0.925 0.903 0.908
n: 10 / mean: 0.908 / min: 0.894 / max: 0.925 / sd: 0.010 / mean_prev: 0.895 / sd_prev: 0.015 / spread: 0.015 / delta: 0.013 / decision: stop   exit 0
$ node .agro/skills/grade/scripts/stats.mjs 1.5 0.2
stats: score must be a number from 0 to 1 with at most 3 decimals: 1.5
usage: stats.mjs [--prev-scores <s>,<s>,...] <score> <score> [...]   exit 2
$ node .agro/skills/grade/scripts/reports.mjs .agro/tasks/grade-skill/rubric.md .agro/tasks/grade-skill/reports/r0/*.txt
10 lines "R0-G<n> stated <x> computed <x> diff 0.000 ok"
mean C1 0.932 / C2 0.515 / C3 0.962 / C4 0.264 / C5 0.923 / C6 0.949 / C7 0.947 / C8 0.867 / C9 0.370
totals 0.729 0.699 0.715 0.693 0.712 0.712 0.714 0.702 0.694 0.723   exit 0
$ node .agro/skills/grade/scripts/stats.mjs 0.729 0.699 0.715 0.693 0.712 0.712 0.714 0.702 0.694 0.723
n: 10 / mean: 0.709 / min: 0.693 / max: 0.729 / sd: 0.012     exit 0
$ node .agro/skills/grade/scripts/reports.mjs .agro/tasks/grade-skill/rubric.md .agro/tasks/grade-skill/reports/r1/*.txt
10 lines "R1-G<n> stated <x> computed <x> diff 0.000 ok"
mean C1 0.947 / C2 0.819 / C3 0.987 / C4 0.964 / C5 0.952 / C6 0.929 / C7 0.944 / C8 0.898 / C9 0.915
totals 0.919 0.921 0.914 0.932 0.924 0.918 0.928 0.921 0.936 0.937   exit 0
$ node .agro/skills/grade/scripts/reports.mjs .agro/tasks/grade-skill/rubric.md .agro/tasks/grade-skill/reports/r3/*.txt
10 lines "R3-G<n> stated <x> computed <x> diff <d> ok"; largest diff 0.001 (R3-G4 stated 0.936 computed 0.937)
mean C1 0.950 / C2 0.830 / C3 0.990 / C4 0.972 / C5 0.953 / C6 0.956 / C7 0.939 / C8 0.876 / C9 0.936
totals 0.916 0.929 0.937 0.936 0.936 0.930 0.921 0.936 0.937 0.927   exit 0
$ node .agro/skills/grade/scripts/stats.mjs --prev-scores 0.918,0.941,0.917,0.879,0.927,0.914,0.934,0.933,0.929,0.927 0.916 0.937 0.936 0.936 0.930 0.921 0.936 0.937 0.927 0.929
n: 10 / mean: 0.931 / min: 0.916 / max: 0.937 / sd: 0.007 / mean_prev: 0.922 / sd_prev: 0.017 / spread: 0.017 / delta: 0.009 / decision: stop   exit 0
```

The `reports.mjs` totals follow file name order (G1, G10, G2, ..., G9). The `reports.mjs` and `stats.mjs` output for rounds 0, 1, and 3 matches the values in `grades.md` § Round 0, § Round 1, and § Round 3.

### Advisor gate run

The advisor re-ran each gate at `ab4c6882` (the head after US-006):

```text
$ pnpm exec vitest run .agro/skills/grade
Test Files  2 passed (2) / Tests  55 passed (55)                  exit 0
$ bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/grade/SKILL.md .agro/skills/grade/references/rubric-template.md
ste-check: no findings in 2 file(s).                              exit 0
$ bash .agro/scripts/link-providers.sh --check
Providers OK: .agents/.claude skills -> .agro/skills (vendored pack present)   exit 0
$ test -f .claude/skills/grade/SKILL.md                           exit 0
$ grep -nE '^\s*(//|/\*|\*)' .agro/skills/grade/scripts/*.mjs .agro/skills/grade/scripts/__tests__/*.mjs
(no output)                                                       exit 1
$ git diff --check origin/development...HEAD                      exit 0
$ pnpm run typecheck                                              exit 0
$ git diff --name-only origin/development...HEAD | grep -E '^(\.claude|\.agents|\.codex|\.pi|docs)/'
(no output)                                                       exit 1
$ gh pr checks 1737   (head ab4c6882)
Boot Path Lint (shellcheck + hadolint)   pass
Typecheck, Build & Test                  pass
```

## Lessons

- Spread needed a definition. The first version used the population SD of the current round. L4 argues the risk: one tight round can then declare convergence after a noisy round. The skill now uses the larger sample SD of the two rounds. Fixed in this PR.
- An unattended loop needs a cap: `--rounds` defaults to 3 for each rubric version and ends with `STOP-OPERATOR`. Fixed in this PR.
- Grader arithmetic needed a check. `reports.mjs` recomputes each total; round 0 had no arithmetic error. Fixed in this PR.
- `.gitignore` ignores new files in a task folder, so SKILL.md stages `rubric.md` and `grades.md` there with `git add -f`. Fixed in this PR.
- Round 2 completeness gaps left unfixed after the stop: the `prd.json` slug for a fix story on an artifact outside a task folder, the folder and grader names for `Round 0-v<n>`, a verbatim grader-brief template, commit-and-pin of an uncommitted `--rubric`, and the `--rounds` reset on a rubric version change that is not a scope change. Dropped: the run stopped with `STOP-CONVERGED`, and these gaps are not defects.
- The host has no zsh, which causes 7 baseline test failures. Dropped: this change did not cause them.
- At round 3, the stop rule (`decision: stop`) and the `--rounds` cap held at the same time. SKILL.md does not say which outcome wins. The run records `STOP-CONVERGED`, because the stop rule held in round 2 and again in round 3. Dropped: open for operator direction.
- The advisor wrote only the run records: `rubric.md`, `grades.md`, `reports/`, `prd.md`, `prd.json`, and the verbatim snapshot of the live PR body in `pr-body.md` at `4d1eaad`. Bounded workers made every other tracked edit.
- No guard blocked an action during this task's second supervisor brief (US-002, US-003 and the self-grade), and this task used no workaround. This task sent no supervisor message and used no Slack relay.

## Checklist

- [x] Title is `FROM <source-branch> TO <target-branch>`
- [x] Base branch is the repository's integration branch
- [x] Closing keyword links every issue this PR completes
- [x] Every acceptance criterion in the linked issue is met
- [ ] Tests written **before** implementation (TDD): each script and its test arrived in one commit; test-first order is unverified
- [x] The repository's lint, typecheck, test, and build commands pass: CI is green; on this host, 7 tests in `herdr-default.test.ts` fail because zsh is missing
- [x] No new dependencies, or each one is justified above
- [x] Changelog and user-facing documentation updated, or this is a pure chore

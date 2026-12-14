# PRD: /grade council flags and run lessons

Status: DRAFT

## User Stories

### US-001: Council flags and run lessons in the grade skill

**Description:** As the operator, I want `/grade` to default to a council of 3 graders in 1 batch, set by `--workers` and `--batches`. I want the run to loop until the stop rule holds when `--rounds` is absent. Then a grading run costs what I choose and follows the lessons of the tiered-nodes run.

**Acceptance Criteria:**

- [ ] `git grep -n "10 graders\|batches of 5\|council of 10\|G10\|/10\|10 totals\|10 grader contexts" -- .agro/skills/grade` prints no line.
- [ ] The frontmatter `description` of `.agro/skills/grade/SKILL.md` says that the default council is 3 graders in 1 batch, set by `--workers` and `--batches`.
- [ ] The `argument-hint` value and the § 0 usage line both start with `<artifact-path-or-PR> [--rubric <path>] [--workers <n>] [--batches <n>] [--rounds <n>]` after the `/grade` command name. US-003 appends `[--persona]`.
- [ ] The § 0 input table has rows for `--workers <n>` (graders for each batch, default 3, from 1 to 5, the wave cap of `/delegate`), `--batches <n>` (default 1), and `--rounds <n>` (optional hard cap, no default). The text says that without `--rounds` the run loops until `STOP-CONVERGED`, `STOP-OPERATOR`, or `BLOCKED`.
- [ ] § 0 defines the council size N as `--workers` × `--batches`, stops with the usage line when N is less than 2, and states the cost of one round as N grader contexts plus one context for each replacement grader.
- [ ] A rule says that `/grade` runs inline in the active session, and that a forked subagent cannot start graders, so a forked run stops with `BLOCKED`.
- [ ] § 2 says how to pin an artifact that is not at a commit, or that is in a gitignored task folder: commit it with `git add -f` on the advisor's task branch, or commit a copy in the grading directory, pin that commit SHA, and record the source of the copy in `grades.md`. US-004 sets the exact rule.
- [ ] § 2 names graders `R<k>-G1` to `R<k>-G<N>` and assigns graders to batches by `--workers`.
- [ ] § 2 says to save each report byte for byte except for the harness escapes `&lt;`, `&gt;`, and `&amp;`, which the advisor restores to `<`, `>`, and `&`, and says that `reports.mjs` accepts either form.
- [ ] § 2 says that the advisor verifies the findings of a rejected report (a failed report or a rejected outlier) and keeps each verified finding. Only the score of a rejected report is discarded.
- [ ] § 4 records each fix brief in `grades.md` in a `Fix brief, round <k>` block after the round section, and dispatches one bounded fix worker under the worker rules of `/delegate`. The skill no longer writes a fix round as a `prd.json` story.
- [ ] § 4 measures growth: the fix worker reports `wc -w` of the artifact before and after the fix, `grades.md` records `Words: <before> → <after>`, and the word count after the fix is not more than before unless the brief allows growth for a named gap, for example a new section or added citations.
- [ ] The § 3 stats example uses 3 graders: previous totals 0.880, 0.905, 0.871; current totals 0.901, 0.915, 0.894; output `mean: 0.903`, `sd: 0.011`, `mean_prev: 0.885`, `sd_prev: 0.018`, `spread: 0.018`, `delta: 0.018`, `decision: stop`.
- [ ] § 4 keeps the correctness channel and the `## Post-final edit (ungraded)` record, and the correctness channel grades the fix in one more round when `--rounds` is absent or allows that round.
- [ ] The Outcomes table states that `STOP-OPERATOR` covers the `--rounds` cap only when `--rounds` is set.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/grade/SKILL.md` exits 0.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` › `### Changed` of 250 characters or less that names the new `/grade` defaults and flags and links the task issue.

### US-002: Measured-claim citations and small-council script tests

**Description:** As an advisor who runs `/grade`, I want the rubric template to accept a reproducible command as the citation of a measured claim. I also want tests that prove the scripts for a 3-grader council and for harness-escaped reports. Then graders stop flagging method-only claims, and the scripts match the new defaults.

**Acceptance Criteria:**

- [ ] Scoring rule 3 and the C2 anchors of `.agro/skills/grade/references/rubric-template.md` let a measured claim cite the reproducible command that produces the measurement in place of a file and line range.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/grade/references/rubric-template.md` exits 0.
- [ ] `stats.test.mjs` has a test for the 3-grader example of US-001 that expects exactly `mean: 0.903`, `sd: 0.011`, `mean_prev: 0.885`, `sd_prev: 0.018`, `spread: 0.018`, `delta: 0.018`, `decision: stop`.
- [ ] `stats.test.mjs` has a test that a list of 2 scores passes and a list of 1 score exits 2.
- [ ] `reports.test.mjs` has a test that a report with `&lt;`, `&gt;`, and `&amp;` in its reason lines prints `ok` and exit 0, with the same totals as the unescaped report.
- [ ] `pnpm vitest run .agro/skills/grade/scripts/__tests__` exits 0.

### US-003: Opt-in grader personas

**Description:** As the operator, I want a `--persona` flag that gives each grader slot one persona chosen for the artifact and the rubric. Then graders examine the artifact from distinct angles, and the default run stays neutral.

**Acceptance Criteria:**

- [ ] The `argument-hint` value and the § 0 usage line both read `<artifact-path-or-PR> [--rubric <path>] [--workers <n>] [--batches <n>] [--rounds <n>] [--persona]` after the `/grade` command name.
- [ ] The § 0 input table has a `--persona` row: optional, no value, off by default.
- [ ] Without `--persona`, every grader gets the same neutral brief, and the brief has no lens and no persona. With `--persona`, the advisor maps each grader slot `G1` to `G<N>` to one persona chosen for the artifact and the rubric, for example a skeptical implementer, an operator who must decide, or a citation auditor.
- [ ] `SKILL.md` says that a persona changes only what the grader examines. Every persona scores with the same frozen rubric, the same anchors, and the same output format.
- [ ] `SKILL.md` says that the persona-to-slot mapping stays fixed for all rounds of one rubric version, that `grades.md` records the mapping, and that a mapping change counts as a rubric change: Rule 2 applies, with a re-graded baseline before the stop rule compares rounds.
- [ ] `SKILL.md` says that personas widen the spread, and that a wider spread loosens the stop rule.
- [ ] `SKILL.md` says that the outlier rule still applies with `--persona`, and that a persona focus alone does not break the rubric.
- [ ] The Boundaries table keeps `/grade` to a numeric completeness score and keeps decisions between options in `/council`. The `/grade` row names optional personas, and the `/council` row says that personas in `/grade` do not choose between options.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/grade/SKILL.md` exits 0.
- [ ] The `CHANGELOG.md` `## [Unreleased]` entry of US-001 names the `--persona` flag and stays at 250 characters or less.

### US-004: Supervisor-directed review repairs

**Description:** As the operator, I want the review pass 3 findings fixed as the supervisor directed. Then a PR re-grade reads the fixed body, and a small council keeps a stable outlier rule. A pinned artifact cannot drift, and the cost of a run without `--rounds` stays visible.

**Acceptance Criteria:**

- [ ] The § 3 round template has one line with the cumulative grader count of the run, replacement graders included.
- [ ] § 4 says that, for a PR, the advisor pushes the accepted fix commit to the advisor's task branch before the re-grade, and graders read `pr-body.md` at the pinned commit of the grading directory.
- [ ] "Check each report" keeps the outlier rule (a total more than 0.050 from the median) for a council of 3 or more graders, and skips the outlier rule for a council of 2 graders. With 2 graders, `reports.mjs` and the reasons check still apply.
- [ ] § 2 item 1 commits the artifact itself with `git add -f` when the artifact is on the advisor's task branch. It commits a copy only otherwise, and `grades.md` records the source path and the source SHA of the copy. § 4 item 10 matches this rule.
- [ ] No cap applies to a run without `--rounds`, and the stop statistic does not change with `--persona`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/grade/SKILL.md` exits 0.
- [ ] `pnpm vitest run .agro/skills/grade/scripts/__tests__` exits 0.

### US-005: Final review repairs for copies, grader reads, and rubric versions

**Description:** As the operator, I want the review pass 6 findings G4, G5, and G6 fixed as the supervisor directed. Then a copy run keeps each fix, graders cannot read earlier rounds through commit history, and a new rubric version never overwrites a frozen rubric.

**Acceptance Criteria:**

- [ ] § 2 item 1 says that, in a copy run, each later round pins the grading copy as the fix worker left it, and that the advisor never refreshes the copy from the source during the run.
- [ ] The read rule in § 2 item 3 lets a grader use only `git show`, `git ls-tree`, and `git grep`. `git grep -n "git log" -- .agro/skills/grade/SKILL.md` prints no line.
- [ ] Rule 2, § 1, § 2, and the `--rubric` row write each rubric version after v1 as `rubric-v<n>.md` in the grading directory, and `rubric.md` stays version 1.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/grade/SKILL.md` exits 0.
- [ ] `pnpm vitest run .agro/skills/grade/scripts/__tests__` exits 0.

### US-006: One grader command list and named SHAs

**Description:** As the operator, I want the final review findings H1, H2, and H3 fixed as the supervisor directed. Then every grader uses one command list, reads a full PR diff, and checks each citation at the right SHA.

**Acceptance Criteria:**

- [ ] `SKILL.md` and `references/rubric-template.md` list the same allowed grader commands: `git show`, `git ls-tree`, `git grep`, and, for a PR artifact only, `git diff <base-sha>...<head-sha>`. Neither file names `git log`.
- [ ] § 2 pins the PR base SHA with the PR head SHA, and the read rule allows exactly `git diff <base-sha>...<head-sha>` for a PR artifact.
- [ ] The read rule names the four SHAs at which a grader can run the allowed commands: the artifact SHA, the rubric SHA, the grading-directory SHA, and the evidence-base SHA.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` exits 0 for `SKILL.md` and `references/rubric-template.md`.
- [ ] `pnpm vitest run .agro/skills/grade/scripts/__tests__` exits 0, and `bash .agro/scripts/link-providers.sh --check` exits 0.

## Summary

The canonical `/grade` skill (`.agro/skills/grade/SKILL.md`) fixes the council at 10 graders in two batches of 5 (`SKILL.md` § 2). It sets `--rounds` to a default of 3 (§ 0). The operator wants a default council of 3 graders in 1 batch and the flags `--workers <n>` and `--batches <n>`. `--rounds <n>` becomes an optional hard cap. Without `--rounds`, the run loops until the stop rule holds.

The supervisor's `/grade` run on the tiered-nodes plan (4 rounds, record at `projects/ryaneggz/pages/.agro/tasks/tiered-nodes/grades.md`) gave 10 lessons. This task folds each behavior-changing lesson into the skill. The PR body lists each lesson with its disposition.

Verified current state at `670c04c9`:

- `stats.mjs` needs 2 scores or more in each list and prints `decision: stop` when `delta <= spread`. For the 3-grader example of US-001 it prints the values in the US-001 criterion.
- `reports.mjs` reads only the number after `grader:`, `score:`, and `C<n>:`. A reason that holds `&lt;` does not change the parse, so the script needs no change for lesson 6. US-002 adds a test that proves it.
- No file in `docs/` or in another skill quotes the council size. `git grep` finds the council size only in `.agro/skills/grade/`, in the released `CHANGELOG.md` entry for 0.48.0, and in the closed task record `.agro/tasks/grade-skill/`. The released changelog entry and the closed task record are history and stay unchanged.
- `.claude/skills` and `.agents/skills` are symlinks to `.agro/skills`. `bash .agro/scripts/link-providers.sh --check` exits 0.

Lesson dispositions:

| Lesson | Disposition |
|---|---|
| 1 Forked subagent cannot dispatch graders | Applied: US-001 inline-run rule. |
| 2 Cost scales with workers × rounds | Applied: US-001 cost per round from the flags. |
| 3 Pinning a gitignored or uncommitted artifact | Applied: US-001 pinning path. |
| 4 Fix brief in `grades.md`, one bounded fix worker | Applied: US-001 makes the `grades.md` brief the only fix record. |
| 5 Findings of a rejected report | Applied: US-001 keeps verified findings, discards only the score. |
| 6 Harness escaping of `<` | Applied: US-001 save rule; US-002 test proves `reports.mjs` tolerance. |
| 7 Fix workers inflate the artifact | Applied: US-001 word-count rule. |
| 8 Small councils and `stats.mjs` | Applied: US-001 example; US-002 tests. |
| 9 Correctness channel after `STOP-CONVERGED` | Kept: the channel stays; US-001 adjusts it for an absent `--rounds`. |
| 10 Measured claims cite a command | Applied: US-002 rubric template. |
| Supervisor addendum: `--persona` flag | Applied: US-003 opt-in personas; the neutral brief stays the default. |

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/grade/SKILL.md` | frontmatter, Rules, § 0–§ 4, Outcomes | Canonical procedure; owns council shape, flags, and stop rules |
| `.agro/skills/grade/references/rubric-template.md` | "How to score" rule 3, C2 anchors | Grader citation rule |
| `.agro/skills/grade/scripts/stats.mjs` | `parseArgs`, `summarize` | Round statistics and stop decision; unchanged |
| `.agro/skills/grade/scripts/reports.mjs` | `parseReport`, `firstNumber` | Report arithmetic check; unchanged |
| `.agro/skills/grade/scripts/__tests__/stats.test.mjs` | new tests | Prove the 3-grader example and the 2-score minimum |
| `.agro/skills/grade/scripts/__tests__/reports.test.mjs` | new test | Prove tolerance of harness escapes |
| `CHANGELOG.md` | `## [Unreleased]` | User-visible change entry |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `/grade` arguments | Changed | New `--workers <n>` and `--batches <n>`; `--rounds <n>` loses its default of 3 |
| `/grade` description | Changed | Default council of 3 graders in 1 batch |
| Rubric template | Changed | A measured claim may cite its reproducible command |
| `/grade` arguments | Added | `--persona` maps each grader slot to one persona |

## Storage

N/A. The skill writes `rubric.md`, `grades.md`, and `reports/` as before. The fix brief moves into `grades.md`, which already exists.

## Architectural Decisions

- `SKILL.md` stays the single source of truth for the council shape. No other file repeats the council size.
- `--workers` stays at 5 or less, because a batch is one `/delegate` wave and `/delegate` caps a wave at 5 workers. This task does not change the `/delegate` cap.
- `grades.md` is the only record of a fix brief. A fix round is not a `prd.json` story, the same as a grader.
- The scripts stay unchanged. Tests prove that they handle a 3-grader council and harness escapes.
- `--persona` is an opt-in exception to the neutral brief. The persona-to-slot mapping is part of the frozen grading setup of a rubric version, so a mapping change follows Rule 2.
- US-003 depends on US-001, because both stories edit `SKILL.md`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/skills/grade/scripts/__tests__/stats.test.mjs` | 3-grader example; 2 scores pass, 1 score exits 2 | Lesson 8 and the `SKILL.md` example |
| `.agro/skills/grade/scripts/__tests__/reports.test.mjs` | escaped reasons give `ok` and equal totals | Lesson 6 |

## Design Principles

- Keep one source of truth for each policy (root `AGENTS.md` § Taste).
- Edit the canonical `.agro/skills/grade/` files; never a provider mirror.
- Apply `/ste` to every changed prose file.
- Add no hidden cap and no new machinery.

## Out of Scope

- A safety cap for the loop without `--rounds` (open question for the operator).
- A change to the `/delegate` wave cap of 5 workers.
- A change to `stats.mjs` or `reports.mjs` behavior.
- The released `CHANGELOG.md` entry for 0.48.0 and the closed task record `.agro/tasks/grade-skill/`.
- A manual-review evidence story: the change has no user interface and no server, CLI, or API change. The change is skill prose and tests.

## Open Questions

None. Supervisor direction settled each item:

- D1: No safety cap. Without `--rounds`, the run loops until the stop rule holds. `STOP-OPERATOR` and `BLOCKED` are the only other exits. `grades.md` records the cumulative grader count for each round (US-004).
- D2: The stop statistic does not change with `--persona`. The note that personas widen the spread stays.

## Acceptance Criteria

- [ ] `pnpm vitest run .agro/skills/grade/scripts/__tests__` exits 0.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` exits 0 for `.agro/skills/grade/SKILL.md` and for each changed file under `.agro/skills/grade/references/`.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.
- [ ] `CHANGELOG.md` has the `## [Unreleased]` entry of US-001.
- [ ] The PR body lists each of the 10 lessons and the `--persona` flag with its disposition.
- [ ] CI is green per `/ci-status`.

## Lessons
- **Review-pass history.** Claim: code review of a procedure skill finds new edge cases on each pass. Evidence: 7 passes on PR #1751 gave 35 findings (6, 6, 5, 3, 5, 5, 5); the advisor dropped the repeated D1 and D2 findings and accepted 29 repairs in 7 repair commits; one rule in review pass 5 (every grading write happens on the advisor's task branch) removed a set of branch-ownership findings and cut 95 words. The supervisor stopped the loop after pass 7 and waived a review of US-006. Outcome: dropped, process observation.
- **D1, no cap without `--rounds`.** Claim: code review raised the unbounded cost of a run without `--rounds` in 4 passes. Evidence: review passes 1, 2, 3, and 6. Outcome: dropped by operator intent; `grades.md` records `Graders so far:` for each round.
- **D2, persona spread.** Claim: personas widen the spread and loosen the stop rule. Evidence: review passes 3 and 6. Outcome: dropped by supervisor direction (YAGNI); § 3 states the effect.
- **L1, `--rubric` pinning.** Claim: a `--rubric` file that is uncommitted or on a branch that another agent owns has no pinning path. Evidence: review pass 7. Outcome: dropped; the run ends `BLOCKED`, and no grade is wrong.
- **L2, fix worker in a worktree.** Claim: a fix worker that runs in a `/delegate` worktree commits on a worker branch, but § 4 item 10 requires a commit on the advisor's task branch. Evidence: review pass 7. Outcome: dropped; a single fix worker runs in the main checkout by `/worktrees` § DECIDE, and a worktree run ends `BLOCKED`, so no grade is wrong.
- **Safety Net heredoc blocks.** Claim: three workers tried a `python3 -` heredoc. Evidence: the hook blocked each attempt; no worker retried a variant, and each used the Edit tool. Outcome: dropped, the guard worked as designed.

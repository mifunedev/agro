Closes #1736

## Stories

- [x] US-001: Add the canonical /grade skill

## What the issue asked for

One canonical `/grade` skill that grades any artifact (a spec page, a PRD, a doc, a PR) for completeness against a weighted rubric. A council of 10 graders scores the artifact, and the skill drives measured improvement rounds with a stop rule. The skill encodes the grading method of the Mifune HTTP aliases scope.

## What was built

- `.agro/skills/grade/SKILL.md`: the procedure, the TRIGGER / Do NOT trigger boundary, and three outcomes (`STOP-CONVERGED`, `STOP-OPERATOR`, `BLOCKED`).
- `.agro/skills/grade/references/rubric-template.md`: construction rules, the rubric template, and the grader output format, generalized from `mifune-http-aliases/rubric.md`.
- `.agro/skills/grade/scripts/stats.mjs` and `scripts/__tests__/stats.test.mjs` (23 tests): the round statistics and the stop decision.
- `CHANGELOG.md`: one `### Added` line.

### The method (default contract)

1. Build the rubric before any grading: 6 to 12 weighted criteria, weights sum to 1.00, and each criterion has 0, 0.5, and 1 anchors. Commit and freeze the rubric. A changed rubric starts a new baseline.
2. A criterion score is any value from 0 to 1 with at most 3 decimals, for example 0.725. The artifact score is the weighted sum, from 0 to 1, with at most 3 decimals.
3. A council of 10 independent graders scores the artifact in two batches of 5. `/delegate` dispatches each grader as a read-only bounded worker. Every grader gets the same brief. Each grader returns per-criterion scores, the total, and its top gaps.
4. Record each round in `grades.md`: each grader total, and the mean, min, max, and standard deviation from `stats.mjs` to 3 decimals. Record round 0, the baseline, before any edit.
5. Fix the gaps with the highest weight × missing score through one bounded worker, then grade again with the same rubric and council shape. Stop when `delta <= sd`, when the remaining gaps need an operator decision, or at the `--rounds` cap (default 3).

The advisor never grades and never edits the artifact.

### Boundary

| Skill | Owns | Why `/grade` differs |
| --- | --- | --- |
| `/council` | A decision between options, with distinct lenses | Council forbids numeric scores as a substitute for evidence. `/grade` gives identical briefs and scores against a rubric. `/grade` reuses only the independent-context rule. |
| `/rsi` | Loops that keep or reject one edit against an external metric command and a holdout | `/grade` has no metric command. Its metric is a judged council, and its stop rule uses grader spread in place of a noise margin. |
| `/audit` | Pass/fail promotability and integrity verdicts | `/grade` returns a completeness score, not a verdict. |
| `/spec`, `/prd` | Writing the artifact | `/grade` scores the artifact and does not write the artifact. |
| `/delegate` | Worker dispatch and acceptance | `/grade` dispatches graders and fixers with `/delegate` and does not copy its schema. |

## Where it diverged

- Spread = the population standard deviation of the current round. The operator method did not name a statistic.
- Added the `--rounds` cap (default 3) so that an unattended run ends.
- The PR stays in draft per the operator contract. The task skips the `/delegate` ready step.

## Manual review

1. Run `node .agro/skills/grade/scripts/stats.mjs --prev 0.700 0.71 0.72 0.73 0.74 0.75 0.76 0.77 0.68 0.69 0.70`. Expected: `mean: 0.725`, `sd: 0.029`, `delta: 0.025`, `decision: stop`.
2. Run `node .agro/skills/grade/scripts/stats.mjs 1.5 0.2`. Expected: a `stats:` error on stderr and exit 2.
3. Run `test -f .claude/skills/grade/SKILL.md`. Expected: exit 0.

## What remains unverified

- No end-to-end grading run on a real artifact. The source run had no `grades.md` yet, so the round-record shape follows the operator method and not a live record.
- On this host, 7 tests in `herdr-default.test.ts` fail because zsh is absent. They also fail on `origin/development`. CI installs zsh.

## Verification

Each command below ran in the task worktree at the accepted commit:

```
$ pnpm exec vitest run .agro/skills/grade
 Test Files  1 passed (1)
      Tests  23 passed (23)                                  exit 0
$ bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/grade/SKILL.md .agro/skills/grade/references/rubric-template.md
ste-check: no findings in 2 file(s).                         exit 0
$ bash .agro/scripts/link-providers.sh --check
Providers OK: .agents/.claude skills -> .agro/skills (vendored pack present)   exit 0
$ readlink -f .claude/skills/grade/SKILL.md
…/.agro/skills/grade/SKILL.md
$ git diff --check origin/development...HEAD                 exit 0
$ pnpm run typecheck                                         exit 0
$ pnpm test:scripts
 Test Files  1 failed | 131 passed (132)
      Tests  7 failed | 4110 passed | 9 skipped (4126)       exit 1
 (all 7: .agro/scripts/__tests__/herdr-default.test.ts, spawnSync zsh ENOENT; same 7 at baseline before the change)
$ node .agro/skills/grade/scripts/stats.mjs --prev 0.700 0.71 0.72 0.73 0.74 0.75 0.76 0.77 0.68 0.69 0.70
n: 10 / mean: 0.725 / min: 0.680 / max: 0.770 / sd: 0.029 / delta: 0.025 / decision: stop   exit 0
```

## Lessons

- Spread needed a definition. The skill uses the population SD. The operator can switch to max − min with one line in `stats.mjs` and its test. Fixed in this PR.
- An unattended loop needs a cap: `--rounds` defaults to 3 and ends with `STOP-OPERATOR`. Fixed in this PR.
- `.gitignore` ignores new files in a task folder, so SKILL.md stages `rubric.md` and `grades.md` there with `git add -f`. Fixed in this PR.
- There was no live `grades.md` to ground the round record. Dropped: the first real `/grade` run checks the shape.
- The host has no zsh, which causes 7 baseline test failures. Dropped: this change did not cause them.
- No guard blocked an action, and this task used no workaround. The advisor and the worker sent no supervisor messages.

## Checklist

- [x] Title is `FROM <source-branch> TO <target-branch>`
- [x] Base branch is the repository's integration branch
- [x] Closing keyword links every issue this PR completes
- [x] Every acceptance criterion in the linked issue is met
- [ ] Tests written **before** implementation (TDD): the worker wrote the test with the script in one commit; test-first order is unverified
- [x] The repository's lint, typecheck, test, and build commands pass
- [x] No new dependencies, or each one is justified above
- [x] Changelog and user-facing documentation updated, or this is a pure chore


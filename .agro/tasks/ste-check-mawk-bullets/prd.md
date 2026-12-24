# PRD: ste-check examines bullet lines under mawk

Status: DRAFT

## User Stories

### US-001: Make the table-separator rule portable and test it under each awk

**Description:** As a writer, I want `ste-check.sh` to examine bullet lines under `mawk`, so that a run in the sandbox gives the findings of a `gawk` run.

**Acceptance Criteria:**

- [ ] `.agro/skills/ste/scripts/ste-check.sh:191` uses the portable pattern `/^[ \t]*\|?[ \t]*:?---+/` in place of `-{3,}`.
- [ ] The new test `.agro/skills/ste/scripts/__tests__/ste-check.test.mjs` runs the checker once for each of `mawk` and `gawk` that exists on `PATH`. The test puts the selected binary first on `PATH` under the name `awk`.
- [ ] The test fixture has a `HEDGE` bullet line, a `LONG` bullet line, and a numbered step with a `HEDGE` word. The fixture also has the table separator rows `| --- | --- |`, `|---|`, and `| :--- | ---: |`.
- [ ] The test runs once for each available awk. Each run expects a finding on each bullet line and on the numbered step. Each run expects no finding on a separator row.
- [ ] When both awk binaries exist, the test expects the same output from each run.
- [ ] The test fails under `mawk` on `origin/development`, and passes on the task branch.
- [ ] `CHANGELOG.md` has a Fixed entry under `## [Unreleased]` that links #1358.

### US-002: Record the manual review

**Description:** As the operator, I want a command transcript of the fixed checker, so that I can see the bullet-line findings under `mawk`.

**Acceptance Criteria:**

- [ ] `.agro/tasks/ste-check-mawk-bullets/evidence/manual-review.md` records `awk -W version`, then the checker run on a new temp fixture with a bullet line and a table separator row. The transcript shows the output and the exit status of each command.
- [ ] The transcript shows a finding on the bullet line and no finding on the separator row.
- [ ] The story deletes the temp fixture that it creates.

## Summary

The sandbox `awk` is `mawk 1.3.4 20250131`, and `gawk` is not installed. Line 191 of `ste-check.sh` skips table separator rows with `/^[ \t]*\|?[ \t]*:?-{3,}/`. Under this `mawk`, the interval `-{3,}` does not work as an interval, so the rule skips each line that starts with `-`. The checker therefore examines no bullet line. A probe confirms this: on the line `- Maybe it is good.` the checker reports no finding, and on the line `text maybe.` it reports `HEDGE`. Issue #1358 reports the same gap. Line 191 is the only interval pattern in the script. The fix replaces `-{3,}` with `---+`, which every POSIX awk reads the same way.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/ste/scripts/ste-check.sh` | the table-separator rule at line 191 | Skips separator rows before the detectors run |
| `vitest.config.ts` | `test.include` `.agro/skills/**/__tests__/**/*.test.mjs` | Runs the new test in `pnpm test:scripts` |
| `CHANGELOG.md` | `## [Unreleased]` | Holds the Fixed entry |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `ste-check.sh` output | Behavior fix | Bullet lines and numbered steps get findings under `mawk` |

## Storage

N/A. The checker keeps no state.

## Architectural Decisions

The test selects the awk binary through `PATH`. The script interface does not change. When an awk binary is absent, the test skips its case. The test installs no awk binary.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/skills/ste/scripts/__tests__/ste-check.test.mjs` | one case for each available awk; one case that compares the outputs when both exist | Bullet-line findings, separator skips, equal output |

## Design Principles

Make the smallest change that gives one result on each awk. Add no comment to tracked code.

## Out of Scope

- Fixes to existing documents. These documents can get new findings after this change.
- A CI job that runs `ste-check.sh`.
- The installation of `gawk` in the sandbox image.

## Open Questions

1. Does the PR need a `gawk` run? Answer (advisor recommendation): no. The `gawk` case runs when the CI runner has `gawk`, and skips otherwise. The PR states which case ran.

## Acceptance Criteria

- [ ] The new test fails under `mawk` on `origin/development` and passes on the task branch.
- [ ] CI is green on the PR head.
- [ ] No hashed routing file changes, so no paid replay runs.

## Lessons

- **Review.** Claim: `/code-review low 1839` read the PR diff and reported no finding. Evidence: the review result is empty at the reviewed commit. Outcome: dropped, because no finding needs a fix.
- **Root cause.** Claim: the `mawk` of the sandbox does not read the interval `-{3,}`, so the table-separator rule skipped each line that starts with `-`. Evidence: before the fix, the line `- Maybe it is good.` got no finding under `mawk`; the new test failed under `mawk` on `e5c6ecec` and passes on the branch. Outcome: fixed in this PR.
- **The `gawk` case.** Claim: the CI runner has both `mawk` and `gawk`. Evidence: CI run 51548840643 reports 3 passed tests in `ste-check.test.mjs` and no skipped test, so the equal-output test ran. Outcome: fixed in this PR.
- **Unchecked bullet lines in earlier documents.** Claim: documents that passed the checker under `mawk` before this fix can get new findings on bullet lines. Evidence: the sandbox checker examined no bullet line before this fix. Outcome: dropped, because no CI job runs the checker, and each document gets the fix at its next edit.

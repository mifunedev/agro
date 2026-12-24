# PRD: The secret-path guard denies the search filter `*.env`

Status: APPROVED

## User Stories

### US-001: Deny each search filter that selects an env file

**Description:** As an operator, I want the secret-path guard to deny the search filter `*.env` so that an agent cannot search the content of env files.

**Acceptance Criteria:**

- [x] The `deny-secret-paths.sh glob input` block of `.agro/scripts/__tests__/agy-hooks.test.ts` has `deny` cases for `"*.env"`, `["*.env"]`, `"**/*.env"`, `"*.env*"`, and `"{a,.env}"`. These cases fail on `41cc2f48` and pass after the change.
- [x] The same block has `allow` cases for `"*.example.env"` and `"*.environment.ts"`. These cases pass before and after the change.
- [x] Each existing case of the block keeps its result.
- [x] `hooks.test.ts` and `agy-hooks.test.ts` pass in full.
- [x] `CHANGELOG.md` has one entry under `## [Unreleased]` › `### Fixed` that links #1820.
- [x] Typecheck passes.

## Summary

Issue #1820: `DENY_PATH` in `.agro/hooks/deny-secret-paths.sh` starts with `(^|/)\.env([^/]*)?$`. The hook compares a search filter with the same pattern as a file path. In `*.env`, the character before `.env` is `*`, so the pattern does not match, and the hook allows the search.

The fix: let the first part of `DENY_PATH` also start after a glob character (`*`, `?`, `{`, or `,`). The `example`, `sample`, and `template` exemption stays.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
The selected approach changes the first part of `DENY_PATH`, so that the part also matches after a glob character (`*`, `?`, `{`, or `,`). The `example`, `sample`, and `template` exemption stays.
| `.agro/scripts/__tests__/agy-hooks.test.ts` | `deny-secret-paths.sh glob input` | The glob cases |
| `CHANGELOG.md` | `## [Unreleased]` | The entry |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `PreToolUse` hook of each coding harness | Fixed | Denies more search filters |

## Storage

N/A. The hook is stateless.

## Architectural Decisions

- Fix the canonical hook. Each harness calls the same file.
- Change only the first part of `DENY_PATH`. The other parts already match a glob such as `*.pem`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/agy-hooks.test.ts` | The new `deny` and `allow` glob cases | The fix and no new false denial |
| `.agro/scripts/__tests__/hooks.test.ts` | Existing cases | Path decisions stay the same |

## Design Principles

- Write the failing test first.
- Make the smallest change to the pattern.

## Out of Scope

- The guard for `Bash` commands.
- A docs change. `docs/security-considerations.md` already says that the guard denies reads of `.env*`.
- A manual review story. The PR gives the test command and one hook call.

## Open Questions

None.

## Acceptance Criteria

- [x] The hook denies `*.env` as a string and as a list item.
- [x] `pnpm typecheck`, `pnpm build:harness`, and the full `npx vitest run` show no failure that the baseline does not have.

## Lessons

1. **The planned pattern was too wide.**
   - Claim: a pattern that only lets `.env` start after a glob character also denies `*.environment.ts`.
   - Evidence: the worker found the conflict with the plan's allow case. The fix needs a character other than a letter or digit after `.env` in a glob.
   - Outcome: fixed in this PR.
2. **The code review found no defect.**
   - Claim: the review of PR #1831 at `dbd9f87b` gave no finding.
   - Evidence: `/code-review low 1831`.
   - Outcome: dropped, no action.

# PRD: Make the README, the node help summary, and the console adapter prose match the CLI

Status: DRAFT

## User Stories

### US-001: Correct the README, the node help summary, and the console user prose

**Description:** As an operator, I want the docs and the help to match the CLI so that each copied command works.

**Acceptance Criteria:**

- [ ] `README.md` has no `--docker-socket`. Lines 71 and 78 name `agro node create --provider docker --profile brain` (line 78 keeps `--name <name>`).
- [ ] The `node` line of the top-level help in `.agro/cli/src/cli.ts` lists each verb of `NODE_VERBS` in `.agro/cli/src/command-table.ts`, including `recreate`, `describe`, and `lifecycle`.
- [ ] A new case in `.agro/cli/src/__tests__/cli-first-help.test.ts` fails when a verb of `NODE_VERBS` is absent from the `node` line of the top-level help. The case fails on the parent commit and passes after the change.
- [ ] `.agro/skills/validate-agro/references/providers.md` and every other hashed routing file stay unchanged. The `/agro` skill PR changes the line 69 prose, because that PR carries the replay (amended 2026-12-26).
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` `### Fixed` that links this PR.
- [ ] `pnpm run typecheck` exits 0, and `pnpm exec vitest run .agro/cli/src/__tests__/cli-first-help.test.ts .agro/scripts/__tests__/validate-agro-skill.test.ts .agro/cli/src/__tests__/docs-reference.test.ts .agro/cli/src/__tests__/docs.test.ts` exits 0.

### US-002: Capture the manual review transcript

**Description:** As a reviewer, I want a transcript of the changed help so that I can see the new summary without a build.

**Acceptance Criteria:**

- [ ] `.agro/tasks/cli-help-docs-truth/evidence/manual-review.md` holds the output of `pnpm --dir .agro/cli run build` and `node .agro/cli/dist/agro.js --help`, run in the task worktree, with the `node` line that lists 14 verbs.
- [ ] The transcript holds the output of `git grep -n -- '--docker-socket' README.md` with exit status 1.

## Summary

Verified at origin/development 652f6e12:

- `README.md:71` and `README.md:78` name `--docker-socket`. The CLI removed the flag in v0.55.0, and a create with the flag exits 1. `docs/installation.md:112-115` uses `--profile brain`.
- `cli.ts:142` lists 11 node verbs. `NODE_VERBS` (`command-table.ts:10-11`) has 14: the line omits `recreate`, `describe`, and `lifecycle`.
- `validate-agro/references/providers.md:69` says that `console_exec` connects to `sandbox@<ip>` and that console nodes keep `sandbox`. `adapters/console.sh:21-28` takes the SSH target from the `ssh` field of `agro node create --json`. Console 1.30.0 returns `loginUser` `mifune` with `features.mifuneLoginUser` (end-to-end check, brief § 38 and § 41).

The approach edits the three texts. The help test derives the expected verbs from `NODE_VERBS`, so a new verb cannot drop out of the summary again.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `README.md` | lines 71, 78 | Quickstart brain create |
| `.agro/cli/src/cli.ts` | top-level help, line 142 | `node` summary |
| `.agro/cli/src/command-table.ts` | `NODE_VERBS` | Source of the verb list (read only) |
| `.agro/cli/src/__tests__/cli-first-help.test.ts` | new case | Pins the summary to `NODE_VERBS` |
| `.agro/skills/validate-agro/references/providers.md` | line 69 | Unchanged here: a hashed routing file. The `/agro` skill PR changes it with the replay |
| `CHANGELOG.md` | `## [Unreleased]` | Fixed entry |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro --help` | text | The `node` line lists 14 verbs |
| `README.md` | docs | Quickstart uses `--profile brain` |

## Storage

N/A: the change edits text only.

## Architectural Decisions

`NODE_VERBS` stays the one source of the verb list. The help line stays a literal string; the test checks it against `NODE_VERBS`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/cli-first-help.test.ts` | the node line lists every verb of `NODE_VERBS` | The summary is complete |
| `.agro/scripts/__tests__/validate-agro-skill.test.ts` | existing cases | The providers prose still passes the skill checks |

## Design Principles

The code is the source of truth. The task keeps one source for the verb list and changes only the wrong lines.

## Out of Scope

The `/agro` skill text, #1814, #1810, and the other docs pages. The § 40 sweep found no other `--docker-socket` use outside the removal notes.

## Open Questions

None

## Acceptance Criteria

- [ ] Each story passes.
- [ ] `pnpm run typecheck`, `pnpm run build:harness`, and `pnpm test` exit 0, except the baseline failures in `evidence/baseline.md`.
- [ ] No hashed routing file changes, so no replay runs.

## Lessons

- Claim: `.agro/skills/validate-agro/references/providers.md` is a hashed routing file, so the planned prose edit made `sandbox-routing.test.ts` fail with `stale source: instructionSha256`. Evidence: the advisor ran the test on 24c250a0 (1 failed); `decisions.json` lists the file in `provenance.instructionFiles`. The § 40 report claimed "no replay" for this PR without that check. Outcome: fixed in this PR; e8b08844 restores the file, and the `/agro` skill PR carries the prose change with its replay.
- Claim: the medium code review of #1859 found no important findings. Evidence: `/code-review medium 1859` returned an empty list. Outcome: dropped, nothing to fix.
- Claim: the full suite failed 3 tests, all in the two baseline files. Evidence: bundle-identity (port 3500 is busy) and slack-lock US-009 (SIGHUP and SIGINT); `slack-lock.test.ts` alone passed 28 of 28. Outcome: dropped, a baseline flake under load.
- Claim: the advisor ran one test command with `cd` into the task worktree, against the working rule. CC Safety Net also blocked two advisor commands that held paths in shell variables (`analysis.dynamic-shell-source`). Evidence: this session. Outcome: dropped, a process observation; the advisor returned to the harness root at once and used literal paths, the remedy that the guard names.

# PRD: Name a working remedy for NEEDS-IMAGE and check AGRO_REF in validate-agro R05

Status: DRAFT

## User Stories

### US-001: Make the NEEDS-IMAGE next step give the node a new image (#1814)

**Description:** As an operator, I want the NEEDS-IMAGE next step to give the node a new image so that the next update succeeds.

**Acceptance Criteria:**

- [ ] The NEEDS-IMAGE next step of `agro update` (`self-upgrade.ts:340`) and of `agro node update` (`hands.ts:1914`, the help at `hands.ts:314-315`) no longer names `node recreate` as the remedy.
- [ ] Each next step states that `agro node recreate` keeps the image of the node.
- [ ] For a brain, the `agro update` next step names `agro node destroy <name> --keep-volume`, then `agro node create --provider docker --name <name> --profile brain --volume <volume>`. The docs name the same commands at `docs/lifecycle-commands.md:158-159` and `runner.ts:66-68`.
- [ ] For a hand, each next step names `agro node fetch` for the projects, then `agro node destroy <hand>` and `agro node create`.
- [ ] `--json` of `agro node update` puts the new next step in the field `next`.
- [ ] `docs/lifecycle-commands.md` stays unchanged, because the file is a hashed routing file. The `/agro` skill PR copies the new next step into lines 428-434 and 818-820 with the replay (amended 2026-12-26).
- [ ] Updated cases in `.agro/cli/src/__tests__/self-upgrade.test.ts` and `.agro/cli/src/commands/__tests__/hands.test.ts` (lines 3656, 3706, 3735) fail on the parent commit and pass after the change.
- [ ] `CHANGELOG.md` has an entry under `## [Unreleased]` `### Fixed` that links #1814.

### US-002: Put the R05 brain workspace at AGRO_REF (#1810)

**Description:** As a release validator, I want R05 to check the brain workspace at `AGRO_REF` so that rows R05 to R07 test the requested ref.

**Acceptance Criteria:**

- [ ] In host mode, with `AGRO_REF` set, R05 of `.agro/skills/validate-agro/checks/agro-rows.sh` puts the workspace of the new brain at `AGRO_REF`. R05 does not run a second `agro workspace create`.
- [ ] R05 passes only when the brain workspace `HEAD` equals the commit of `AGRO_REF`. The PASS detail names the ref and the short SHA.
- [ ] With `AGRO_REF` unset, R05 keeps the workspace that the brain create made. R05 runs no git command on that workspace.
- [ ] A new case in `.agro/scripts/__tests__/remote-sandbox-suite.test.ts` fails on the parent commit and passes after the change. The case checks the R05 text for the `AGRO_REF` checkout and the `HEAD` check.
- [ ] `CHANGELOG.md` has an entry under `## [Unreleased]` `### Fixed` that links #1810.

### US-003: Capture the manual review transcript

**Description:** As a reviewer, I want a transcript of the NEEDS-IMAGE text and the R05 text so that I can check both fixes.

**Acceptance Criteria:**

- [ ] `.agro/tasks/needs-image-agro-ref/evidence/manual-review.md` holds the output of the two updated vitest files with exit status 0, and the printed NEEDS-IMAGE lines from those tests.
- [ ] The transcript holds `bash -n .agro/skills/validate-agro/checks/agro-rows.sh` with exit status 0 and the new R05 lines.

## Summary

Verified at origin/development 652f6e12:

- #1814: `self-upgrade.ts:340` prints `next (on the host): agro node recreate <name>`, and `hands.ts:1914` sets `next` to `agro node recreate <hand>`. `docs/lifecycle-commands.md:434` states that `agro node recreate` keeps the image of the node, so the remedy repeats the failure. `runner.ts:66-68` and `lifecycle-commands.md:158-159` already document the brain move to a new image.
- #1810: R05 (`agro-rows.sh:70-74`) creates the brain, and the create makes the workspace from the default branch. R05 then runs `agro workspace create --ref` in the brain. `AGRO_REF` has no effect. R06 and R07 check the same brain.

The approach changes the remedy text and its tests, and the R05 workspace step.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/commands/self-upgrade.ts` | NEEDS-IMAGE refusal, line 340 | `agro update` next step |
| `.agro/cli/src/commands/hands.ts` | `updateReport`, line 1914; help 314-315 | `agro node update` next step |
| `.agro/cli/src/lib/execution/runner.ts` | `recoveryRoute` | Existing brain move text (read only) |
| `docs/lifecycle-commands.md` | lines 428-434, 818-820 | Documented next step |
| `.agro/skills/validate-agro/checks/agro-rows.sh` | R05 | Brain workspace ref |
| `.agro/cli/src/__tests__/self-upgrade.test.ts` | NEEDS-IMAGE cases | Pins the next step |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | lines 3656, 3706, 3735 | Pins the next step |
| `.agro/scripts/__tests__/remote-sandbox-suite.test.ts` | new R05 case | Pins the R05 ref check |
| `CHANGELOG.md` | `## [Unreleased]` | Fixed entries |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro update` stderr | text | New NEEDS-IMAGE next step |
| `agro node update` text and `--json` `next` | text | New NEEDS-IMAGE next step |
| validate-agro R05 | behavior | Workspace at `AGRO_REF` |

## Storage

N/A: no stored state changes.

## Architectural Decisions

The remedy reuses the documented brain move. The task adds no recreate-onto-a-new-image path (deferred, brief § 40). R05 moves the brain workspace with git inside the brain, so the CLI needs no new `--ref` flag on `node create`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/self-upgrade.test.ts` | NEEDS-IMAGE next step | The next step names the brain move and no `node recreate` remedy |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | text and `--json` next step | The next step names the hand route and no `node recreate` remedy |
| `.agro/scripts/__tests__/remote-sandbox-suite.test.ts` | R05 with `AGRO_REF` | R05 has the checkout and the `HEAD` check |

## Design Principles

The remedy must work when the operator runs it. The task reuses existing commands and adds no flag.

## Out of Scope

A `node recreate --image` path, #1808, and live validation runs. No VM or live resource runs.

## Open Questions

None

## Acceptance Criteria

- [ ] Each story passes.
- [ ] `pnpm run typecheck`, `pnpm run build:harness`, and `pnpm test` exit 0, except the baseline failures in `evidence/baseline.md`.
- [ ] The PR states the root cause of #1814 and of #1810 and closes both issues.

## Lessons

# PRD: Release v0.42.0

Status: DRAFT

## User Stories

### US-001: Set the version to 0.42.0

**Description:** As the operator, I want `development` to name version 0.42.0 so that a release push publishes the merged work.

**Acceptance Criteria:**

- [ ] `package.json`, `.agro/cli/package.json`, and both `version` fields of `.agro/cli/package-lock.json` are `0.42.0`.
- [ ] `CHANGELOG.md` has an empty `## [Unreleased]` heading, then `## [0.42.0] - 2026-12-01` with the entries that were under `## [Unreleased]`.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/version-parity-contract.test.ts` exits 0.
- [ ] `git diff origin/development --stat` lists only the four version files and the task folder.

## Summary

`development` at `458d6d46` names 0.41.1. Tag `v0.41.1` exists. A release push now is the unchanged-version case of `/release`: the run is green and publishes nothing. Ten PRs merged since `v0.41.1` (#1685, #1687, #1689, #1691, #1693, #1695, #1696, #1697, #1701, #1703) sit under `## [Unreleased]`. The operator selected 0.42.0, a minor bump, because #1695 adds the `docker` provider to `agro hands`.

The bump follows `/release` § Version sites and `/git` § Releases. The format of `CHANGELOG.md` follows the v0.41.1 release commit `533ebe78`: the empty `## [Unreleased]` heading stays, and a dated heading goes below it.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `package.json` | `version` | Release version that `.github/workflows/release.yml` reads |
| `.agro/cli/package.json` | `version` | CLI version; must equal the root version |
| `.agro/cli/package-lock.json` | `version`, `packages[""].version` | Lockfile copy of the CLI version |
| `CHANGELOG.md` | `## [0.42.0] - 2026-12-01` | Release notes section that the workflow publishes |
| `.agro/scripts/__tests__/version-parity-contract.test.ts` | `parityViolations` | Checks the version match and the dated changelog heading |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| npm `@mifune/agro` | Version | The next release publishes 0.42.0 |
| GHCR `agro` and `mifunetu` | Version | The next release pushes the `0.42.0` tags |

## Storage
N/A. The change sets version strings only.

## Architectural Decisions
Root `package.json` is the source of truth for the release version. The release workflow reserves `v0.42.0` on the release push. This task creates no tag and no release branch.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/version-parity-contract.test.ts` | `holds for this checkout` | Root and CLI versions match, and `CHANGELOG.md` has a dated `0.42.0` heading |

## Design Principles
Make the smallest change. Change only the version sites that `/release` names. Do not change released sections of `CHANGELOG.md`.

## Out of Scope
- The release push to `main`. The operator runs `/release` after the merge.
- The shim at `.agro/cli/legacy/`.
- Test fixtures that pin `0.41.1` as a sample image version, for example `hands-docker.test.ts`. These fixtures do not read the package version.
- `/simplify`: skipped, because a version bump has no code to simplify.
- The manual review evidence story: the change has no user interface, server, CLI, or API behavior. The parity test is the proof.

## Open Questions
None

## Acceptance Criteria
- [ ] The parity test passes on the task branch.
- [ ] The `/release` pre-flight version checks pass on the task branch: the versions match, `CHANGELOG.md` has `## [0.42.0]`, and no `v0.42.0` tag exists.
- [ ] CI is green on the PR.

## Lessons

- Claim: the plan undercounted the shipped PRs. Evidence: `/code-review` pass 1 found that `git log v0.41.1..origin/development` lists ten PRs, not five. Outcome: fixed in this PR (commit `39bdcca2`; issue #1706 body updated).
- Claim: the `0.42.0` heading date can differ from the release day. Evidence: `/code-review` pass 2 nit; the release push happens after the merge. Outcome: dropped, because the brief sets today's date and the v0.41.1 cut used the same rule. The operator can correct the date before the `/release` push.
- Claim: `/simplify` does not apply. Evidence: the diff changes four version strings and adds one changelog heading. Outcome: dropped, skipped with that reason.
- Claim: test fixtures still pin `0.41.1`. Evidence: `hands-docker.test.ts` and `docker-provider.test.ts` define their own `VERSION` constant and do not read `package.json`; both review passes agree. Outcome: dropped, out of scope.

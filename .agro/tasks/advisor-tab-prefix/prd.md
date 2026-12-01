# PRD: Advisor tab prefix in the supervisor skill

Status: DRAFT

## User Stories

### US-001: Name advisor tabs with an `advisor-*` prefix

**Description:** As a supervisor, I want advisor tabs to carry an `advisor-*` prefix so that a tab label shows the advisor role. The label then agrees with the `herdr agent rename <pane> advisor-1` name.

**Acceptance Criteria:**

- [ ] The Duty 1 "Tab names" bullet in `.agro/skills/supervisor/SKILL.md` names `advisor-*` for an advisor tab, `agent-*` for another agent tab, and `dev-*` for a development environment tab.
- [ ] The Duty 1 `herdr tab create` example in `.agro/skills/supervisor/SKILL.md` uses `--label advisor-1`.
- [ ] `.agro/skills/supervisor/SKILL.md` still contains the line `herdr agent rename w7:p4 advisor-1`.
- [ ] `CHANGELOG.md` has exactly one new line under `## [Unreleased]` → `### Changed` that records the prefix change.
- [ ] `git grep -n "agent-advisor" -- . ':!.claude'` prints only the new `CHANGELOG.md` line.
- [ ] `git diff --name-only origin/development...HEAD` lists no path under `.claude/`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md` exits 0.

## Summary

The supervisor skill tells the supervisor how to start an advisor in a new Herdr tab. Duty 1 "Tab names" in `.agro/skills/supervisor/SKILL.md` requires an `agent-*` prefix for every agent tab. The Duty 1 example uses `--label agent-advisor-1`. The supervisor brief asks for an `advisor-*` prefix on advisor tabs.

Decision: each agent tab that is not an advisor tab keeps `agent-*`. The `dev-*` prefix stays the same. The brief changes only the advisor prefix. The `agent-*` mention in `.agro/skills/t3/references/sandbox-processes.md` names a different rule and stays correct.

A bounded worker made the edit in commit `30d7f116` before the operator amendment required this plan. The plan records commit `30d7f116` as the US-001 deliverable. The advisor verifies the commit against the US-001 criteria and does not dispatch the story again.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/supervisor/SKILL.md` | Duty 1 "Tab names" bullet, `herdr tab create` example, `herdr agent rename` example | Canonical source of the tab naming rule |
| `CHANGELOG.md` | `## [Unreleased]` → `### Changed` | User-facing change record |
| `.claude/skills/supervisor/SKILL.md` | Provider mirror | Resolves to the canonical source through a symlink. The task does not edit it |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Supervisor skill text | Rule change | The advisor tab prefix changes from `agent-advisor-*` to `advisor-*` |

## Storage

N/A. The change edits prose only and stores no state.

## Architectural Decisions

`.agro/skills/supervisor/SKILL.md` is the one source of truth for the tab naming rule. The provider mirror under `.claude/skills/` follows the canonical source.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| N/A | N/A | No test covers the supervisor skill text. The US-001 criteria use `git grep` and `ste-check.sh` as checks |

## Design Principles

- Change the canonical `.agro/` source. Do not patch a provider mirror.
- Make the smallest change that the brief asks for.
- Add no explanatory comments to tracked code.

## Out of Scope

- Renaming existing Herdr tabs.
- Changing the `agent-*` rule in `.agro/skills/t3/references/sandbox-processes.md`.
- A manual review evidence story. The change edits skill prose and changes no user interface, server, CLI, or API.

## Open Questions

None.

## Acceptance Criteria

- [ ] Each US-001 criterion passes on the task branch.
- [ ] Two `/code-review` passes on the full diff `origin/development...HEAD` leave no confirmed finding open.
- [ ] CI for the task PR is green.

## Lessons

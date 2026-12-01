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
- [ ] `git grep -n "agent-advisor" -- . ':!.claude' ':!.agro/tasks'` prints only the new `CHANGELOG.md` line.
- [ ] `git diff --name-only origin/development...HEAD` lists no path under `.claude/`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md` exits 0.

## Summary

The supervisor skill tells the supervisor how to start an advisor in a new Herdr tab. Duty 1 "Tab names" in `.agro/skills/supervisor/SKILL.md` requires an `agent-*` prefix for every agent tab. The Duty 1 example uses `--label agent-advisor-1`. The supervisor brief asks for an `advisor-*` prefix on advisor tabs.

Decision: a non-advisor agent tab keeps `agent-*`. The `dev-*` prefix stays the same. The brief changes only the advisor prefix. The `agent-*` mention in `.agro/skills/t3/references/sandbox-processes.md` names a different rule and stays correct.

A bounded worker made the first edit in commit `30d7f116` before the operator amendment required this plan. Review pass 1 reopened US-001. A second bounded worker repaired the story in commit `2e01843f`. The advisor accepted US-001 at commit `2e01843f`.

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

- **Pipeline deviation.** The first brief approved a tight path with no plan. A worker made commit `30d7f116`, and the advisor opened draft PR #1696 before the operator amendment required the full pipeline. The advisor kept that work, wrote this plan and `prd.json`, and recorded `30d7f116` as round 0 of US-001. Outcome: fixed in this PR.
- **No issue.** The brief says that the change needs no issue, and the amendment adds no issue step. The tracker rule in `.agro/skills/prd/references/tracker.md` requires `--issue <N>` and a `branchName` of `<prefix>/<N>-<slug>`. `next.sh` binds a task to the current branch by `branchName`, so `prd.json` uses `skill/advisor-tab-prefix`. Outcome: dropped. The brief decides the issue question.
- **Decision.** A non-advisor agent tab keeps `agent-*`, and a development environment tab keeps `dev-*`. The brief changes only the advisor prefix, and the `agent-*` rule in `.agro/skills/t3/references/sandbox-processes.md` stays correct. Outcome: fixed in this PR.
- **Grep result.** On `origin/development`, `git grep -n "agent-advisor" -- . ':!.claude'` found one match: the `--label agent-advisor-1` example in `.agro/skills/supervisor/SKILL.md`. This PR changes that match. Outcome: fixed in this PR.
- **Review pass 1, changelog format.** The first `CHANGELOG.md` line had two sentences and no link. `/git` § Changelog requires one imperative sentence with a PR or issue link. Worker commit `2e01843f` rewrote the line. Outcome: fixed in this PR.
- **Review pass 1, condition count.** Duty 1 said "Three conditions hold together." above four bullets. The "Tab names" bullet that this PR changes is the fourth bullet. Worker commit `2e01843f` changed the word to "Four". Outcome: fixed in this PR.
- **Review pass 1, plan splice.** An advisor edit of `prd.md` repeated one Summary paragraph and dropped the Decision paragraph. The advisor restored the Summary. Outcome: fixed in this PR.
- **Review passes 1 and 2, plan status.** `prd.md` keeps `Status: DRAFT` and empty checkboxes, and `prd.json` records `passes: true`. `.agro/tasks/AGENTS.md` keeps completion in `prd.json`, not in prose. Outcome: dropped. The repository convention covers the status.
- **Review pass 2, deliverable commit.** `prd.md` named `30d7f116` as the deliverable, but the accepted commit is `2e01843f`. The advisor corrected the Summary. Outcome: fixed in this PR.
- **Criterion 5 scope.** The task plan quotes `agent-advisor`, so the plan files matched the US-001 grep. The advisor added `':!.agro/tasks'` to the criterion, because the criterion checks canonical sources. Outcome: fixed in this PR.
- **Guard block.** The safety hook blocked a `python3 -` stdin heredoc that the advisor used to edit `prd.md`. The advisor used the remedy that the hook named: a quoted heredoc with `cat`. A `sleep` wait was also blocked. The advisor waited with an `until` loop, as the block message named. No session used a workaround. Outcome: dropped. The guards worked as designed.

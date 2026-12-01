# PRD: Advisor tab prefix in the supervisor skill

Status: DRAFT

## User Stories

### US-001: Name advisor tabs with an `advisor-*` prefix

**Description:** As a supervisor, I want advisor tabs to carry an `advisor-*` prefix so that a tab label shows the advisor role. The label then agrees with the `herdr agent rename <pane> advisor-1` name.

**Acceptance Criteria:**

- [ ] The Duty 1 "Tab names" bullet in `.agro/skills/supervisor/SKILL.md` names `advisor-*` for an advisor tab and `dev-*` for a development environment tab. US-002 criterion 1 replaces the original `agent-*` clause of this criterion.
- [ ] The Duty 1 `herdr tab create` example in `.agro/skills/supervisor/SKILL.md` uses `--label advisor-1`.
- [ ] `.agro/skills/supervisor/SKILL.md` still contains the line `herdr agent rename w7:p4 advisor-1`.
- [ ] The `### Changed` section under `## [Unreleased]` in `CHANGELOG.md` has exactly one new line, and the line records the prefix change.
- [ ] `git grep -n "agent-advisor" -- . ':!.claude' ':!.agro/tasks' ':!CHANGELOG.md'` prints no line.
- [ ] `git diff --name-only origin/development...HEAD` lists no path under `.claude/`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md` exits 0.

### US-002: Remove the `agent-*` tab rule

**Description:** As a supervisor, I want the "Tab names" bullet to name only the tab kinds that the supervisor creates. The rule then has no obsolete category.

**Acceptance Criteria:**

- [ ] The Duty 1 "Tab names" bullet in `.agro/skills/supervisor/SKILL.md` names `advisor-*` for an advisor tab and `dev-*` for a development environment tab, and does not contain `agent-*`.
- [ ] `grep -c 'agent-\*' .agro/skills/supervisor/SKILL.md` prints `0`.
- [ ] `.agro/skills/supervisor/SKILL.md` still contains `--label advisor-1` and `herdr agent rename w7:p4 advisor-1`.
- [ ] The US-001 line in `CHANGELOG.md` under `## [Unreleased]` → `### Changed` records the `advisor-*` prefix, the removal of the `agent-*` tab rule, and the `dev-*` prefix in one imperative sentence of 250 characters or less with the PR #1696 link.
- [ ] `git diff -U0 origin/development...HEAD -- CHANGELOG.md` removes no line and adds one bullet under `### Changed`. The US-003 `### Security` lines are the only other additions.
- [ ] `git diff --name-only origin/development...HEAD` lists no path under `.claude/`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md` exits 0.

### US-003: Clear the `terser` audit advisory with an override

**Description:** As a maintainer, I want the CI security audit to pass so that this PR can reach review. The operator decided to fix GHSA-6jpm-p5cq-9q44 in this PR.

**Acceptance Criteria:**

- [ ] `jq -r '.pnpm.overrides.terser' package.json` prints `^5.51.3`.
- [ ] `grep -c 'terser@5.46.1' pnpm-lock.yaml` prints `0`. `pnpm-lock.yaml` has no `terser` version below `5.51.3`. `terser` is an optional peer of `vite`, and the lockfile can omit `terser`.
- [ ] `git diff --name-only origin/development...HEAD` lists `package.json` and `pnpm-lock.yaml`. The `pnpm-lock.yaml` diff changes no version of a package that it keeps. The diff removes only `terser` and the optional packages that only `terser` uses.
- [ ] `pnpm install --frozen-lockfile` exits 0.
- [ ] `pnpm run security:audit` exits 0.
- [ ] `pnpm typecheck`, `pnpm run build:harness`, and `pnpm test` exit 0.
- [ ] `CHANGELOG.md` has a `### Security` section under `## [Unreleased]`, after `### Fixed`. The section has one imperative line of 250 characters or less that names the `terser` override, GHSA-6jpm-p5cq-9q44, and the PR #1696 link.
- [ ] CI for PR #1696 is green on the head that contains the US-003 commit.

## Summary

The supervisor skill tells the supervisor how to start an advisor in a new Herdr tab. Duty 1 "Tab names" in `.agro/skills/supervisor/SKILL.md` requires an `agent-*` prefix for every agent tab. The Duty 1 example uses `--label agent-advisor-1`. The supervisor brief asks for an `advisor-*` prefix on advisor tabs.

Decision (US-002 supersedes the US-001 decision): the supervisor skill drops the `agent-*` tab rule. The supervisor creates an agent tab only to start an advisor. The operator brief keeps the `dev-*` rule for development environment tabs. A worker runs as a native subagent of its advisor and gets no tab. No skill, doc, or script under `.agro/` or `docs/` creates an `agent-*` Herdr tab. The `agent-*` names in the `t3` skill and in `docs/connecting.md` are headless tmux sessions, which follow a different rule. The `dev-*` prefix stays.

A bounded worker made the first edit in commit `30d7f116` before the operator amendment required this plan. Review pass 1 reopened US-001. A second bounded worker repaired the story in commit `2e01843f`. The advisor accepted US-001 at commit `2e01843f`.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/supervisor/SKILL.md` | Duty 1 "Tab names" bullet, `herdr tab create` example, `herdr agent rename` example | Canonical source of the tab naming rule |
| `CHANGELOG.md` | `## [Unreleased]` → `### Changed` | User-facing change record |
| `package.json` | `pnpm.overrides` | Pins transitive dependency versions. The `vite` and `undici` overrides follow the same pattern |
| `pnpm-lock.yaml` | `terser` entries | Resolved dependency graph |
| `.claude/skills/supervisor/SKILL.md` | Provider mirror | Resolves to the canonical source through a symlink. The task does not edit it |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Supervisor skill text | Rule change | The advisor tab prefix changes from `agent-advisor-*` to `advisor-*` |
| Supervisor skill text | Rule removal | The skill drops the `agent-*` tab rule. The `dev-*` rule stays |
| `package.json` `pnpm.overrides` | Dependency resolution | The `terser` override `^5.51.3` removes `terser@5.46.1` and its optional dependencies from `pnpm-lock.yaml` |

## Storage

N/A. US-001 and US-002 edit prose. US-003 changes the dependency graph in `package.json` and `pnpm-lock.yaml`. No story stores application state.

## Architectural Decisions

`.agro/skills/supervisor/SKILL.md` is the one source of truth for the tab naming rule. The provider mirror under `.claude/skills/` follows the canonical source.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| N/A | N/A | No test covers the supervisor skill text. The US-001 and US-002 criteria use `git grep` and `ste-check.sh` as checks |
| Existing suite | `pnpm install --frozen-lockfile`, `pnpm run security:audit`, `pnpm typecheck`, `pnpm run build:harness`, `pnpm test` | US-003: the lockfile installs, the audit passes, and the test toolchain still works without `terser` |

## Design Principles

- Change the canonical `.agro/` source. Do not patch a provider mirror.
- Make the smallest change that the brief asks for.
- Add no explanatory comments to tracked code.

## Out of Scope

- Renaming existing Herdr tabs.
- Changing the `agent-*` tmux session names in the `t3` skill and in `docs/`.
- A manual review evidence story. The change edits skill prose and changes no user interface, server, CLI, or API.

## Open Questions

None.

## Acceptance Criteria

- [ ] Each US-001, US-002, and US-003 criterion passes on the task branch.
- [ ] Two `/code-review` passes on the full diff `origin/development...HEAD` leave no confirmed finding open.
- [ ] CI for the task PR is green.

## Lessons

- **Pipeline deviation.** The first brief approved a tight path with no plan. A worker made commit `30d7f116`, and the advisor opened draft PR #1696 before the operator amendment required the full pipeline. The advisor kept that work, wrote this plan and `prd.json`, and recorded `30d7f116` as round 0 of US-001. Outcome: fixed in this PR.
- **No issue.** The brief says that the change needs no issue, and the amendment adds no issue step. The tracker rule in `.agro/skills/prd/references/tracker.md` requires `--issue <N>` and a `branchName` of `<prefix>/<N>-<slug>`. `next.sh` binds a task to the current branch by `branchName`, so `prd.json` uses `skill/advisor-tab-prefix`. Outcome: dropped. The brief decides the issue question.
- **Decision (replaced by US-002).** US-001 kept `agent-*` for a non-advisor agent tab. The second assignment asked for an investigation. No skill, doc, script, or live tab on agro-sbx-local showed a non-advisor agent tab, so US-002 removed the `agent-*` tab rule. The `dev-*` prefix stays. The `agent-*` tmux session names in the `t3` skill stay. Live tabs on agro-supervisor stay unverified: SSH host key verification and the tailnet SSH policy blocked access. Outcome: fixed in this PR.
- **Grep result.** On `origin/development`, `git grep -n "agent-advisor" -- . ':!.claude'` found one match: the `--label agent-advisor-1` example in `.agro/skills/supervisor/SKILL.md`. This PR changes that match. Outcome: fixed in this PR.
- **Review pass 1, changelog format.** The first `CHANGELOG.md` line had two sentences and no link. `/git` § Changelog requires one imperative sentence with a PR or issue link. Worker commit `2e01843f` rewrote the line. Outcome: fixed in this PR.
- **Review pass 1, condition count.** Duty 1 said "Three conditions hold together." above four bullets. The "Tab names" bullet that this PR changes is the fourth bullet. Worker commit `2e01843f` changed the word to "Four". Outcome: fixed in this PR.
- **Review pass 1, plan splice.** An advisor edit of `prd.md` repeated one Summary paragraph and dropped the Decision paragraph. The advisor restored the Summary. Outcome: fixed in this PR.
- **Review passes 1 and 2, plan status.** `prd.md` keeps `Status: DRAFT` and empty checkboxes, and `prd.json` records `passes: true`. `.agro/tasks/AGENTS.md` keeps completion in `prd.json`, not in prose. Outcome: dropped. The repository convention covers the status.
- **Review pass 2, deliverable commit.** `prd.md` named `30d7f116` as the deliverable, but the accepted commit is `2e01843f`. The advisor corrected the Summary. Outcome: fixed in this PR.
- **Criterion 5 scope.** The task plan quotes `agent-advisor`, so the plan files matched the US-001 grep. The advisor added `':!.agro/tasks'` to the criterion, because the criterion checks canonical sources. Outcome: fixed in this PR.
- **CI security audit.** CI `Run pnpm security audit` failed twice on `6b40de32` (run 46736623453). `pnpm audit` reported the moderate advisory GHSA-6jpm-p5cq-9q44 in `terser@5.46.1` through `vitest>vite>terser`. The advisor set `blocked`. The operator decided to fix the advisory in this PR. Outcome: fixed in this PR.
- **Override, not ignore.** US-003 adds the `pnpm.overrides` entry `"terser": "^5.51.3"`. The repository already pins `esbuild`, `nanoid`, `postcss`, `undici`, and `vite` the same way. An override removes the vulnerable code. An audit ignore in the shape of PR #1666 keeps the vulnerable code. Outcome: fixed in this PR.
- **Lockfile drops `terser`.** `pnpm install` removed `terser@5.46.1` and 7 optional packages that only `terser` used, and installed no `terser` version. `terser` is an optional peer of `vite`, and the repository does not set `build.minify: 'terser'`. The worker stopped before the commit and reported the result. The advisor reworded US-003 criteria 2 and 3, and the same worker finished. Outcome: fixed in this PR.
- **Review of the US-003 head, pass 1.** The pass found no code defect. The pass found 6 stale entries in the task record: US-001 criteria 1 and 4, US-002 criterion 5, the Lessons decision, the `prd.json` description, the US-003 CI note, and the interface table. The advisor fixed each entry in commit `647acf9b`. Outcome: fixed in this PR.
- **Review of the US-003 head, pass 2.** The `CHANGELOG.md` line named `agent-advisor-*` as the old rule, but the old rule was `agent-*`. Worker commit `6b540e02` corrected the line. The advisor updated the plan Test Plan, the Storage section, and the Decision paragraph, and reworded US-001 criterion 5. Outcome: fixed in this PR.
- **Pass 2, `dev-*` rule.** The pass proposed to remove the `dev-*` rule. The first operator brief keeps `dev-*`. Outcome: dropped. The operator decided.
- **Pass 2, `rounds` on US-003.** The pass proposed `rounds: 1` on US-003. `rounds` counts reopened stories, and the advisor did not reopen US-003. Outcome: dropped.
- **Confirming pass.** `/code-review low 1696` on `c6148e1e` found no finding. The advisor wrote `reviewed`. Outcome: none to fix.
- **Guard block.** The safety hook blocked a `python3 -` stdin heredoc, a `sleep` wait, and a read of `~/.ssh/config`. The advisor used the remedies that the hooks named: a quoted heredoc with `cat` and an `until` loop. The advisor did not retry the `~/.ssh/config` read. The US-003 worker hit the same heredoc block and edited its owned `CHANGELOG.md` with the Edit tool. That edit is the normal write path for an owned file and does not reach a blocked effect. No session used a workaround. Outcome: dropped. The guards worked as designed.
- **No `/escalate` at `blocked`.** `/delegate` § Task lifecycle says to run `/escalate` one time at `blocked`. The brief forbids `/escalate` to the supervisor, so the PR body and the advisor output carried the blocker. Outcome: dropped. The brief takes precedence.

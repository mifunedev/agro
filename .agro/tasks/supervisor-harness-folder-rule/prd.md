# PRD: Harness folder and operator rules

Status: DRAFT

## User Stories

### US-001: Add the agro-supervisor harness folder rule

**Description:** As the operator, I want a standing harness folder rule in the supervisor skill so that no supervised work on `agro-supervisor` starts from another directory. The rule covers every session, advisor spawn, and workspace operation on that machine.

**Acceptance Criteria:**

- [ ] `.agro/skills/supervisor/SKILL.md` has a `### Harness folder rule on agro-supervisor` subsection inside `## Role boundary`, after the behavior table and before `## Monitor capabilities`. US-002 retitles the subsection to `### Harness folder and operator rules` at the same place.
- [ ] The subsection states that the rule applies only on the `agro-supervisor` machine, and that the rule does not apply on `agro-sbx-local` or on any other machine.
- [ ] The subsection states that on `agro-supervisor` every session, every advisor spawn, and every workspace operation starts from `~/.agro/workspaces/harness`, and that an action that does not start from that folder is a violation.
- [ ] The subsection gives a machine check that uses `hostname`, and a working-directory check that compares the resolved pane directory from `herdr pane get` with the harness folder.
- [ ] `git grep -c "~/.agro/workspaces/harness" -- .agro/skills/supervisor/SKILL.md` prints a count of 1 or more.
- [ ] `.agro/skills/delegate/SKILL.md` has exactly one new line, and the line points to the supervisor subsection by its heading without a copy of the rule text.
- [ ] `CHANGELOG.md` has exactly one new line under `## [Unreleased]` in `### Changed`, and the line links the task PR.
- [ ] `git diff --name-only origin/development...HEAD` lists no path under `.claude/`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md` exits 0.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/delegate/SKILL.md` exits 0.
- [ ] Review pass 1 repair: the subsection states that the machine check runs on the `agro-supervisor` VM host, where `$HOME/.agro/workspaces/harness` exists.
- [ ] Review pass 1 repair: the subsection states that a worktree, a project clone, or another path below the harness folder starts from the harness folder.
- [ ] Review pass 1 repair: the subsection compares the resolved pane directory with the expanded absolute path, before the harness launches.
- [ ] Review pass 1 repair: after a second mismatch, the subsection stops the launch and sends the blocker to Duty 5.

### US-002: Add the operator rule and the glossary entries

**Description:** As the operator, I want each session to call the human in the loop "operator" so that no output uses a personal name. I also want the glossary to name both standing rules.

**Acceptance Criteria:**

- [ ] The supervisor subsection that holds the harness folder rule also holds the operator rule. The heading names both rules.
- [ ] The operator rule applies to every supervisor and advisor session, prompt, and output, on every machine. The rule calls the human in the loop "operator", never a personal name.
- [ ] The harness folder rule in the same subsection still states the `agro-supervisor`-only scope and the `agro-sbx-local` exclusion.
- [ ] `AGENTS.md` `## A small glossary` has exactly one `**operator**` entry, and the entry states the operator rule.
- [ ] `AGENTS.md` `## A small glossary` has one new entry for the harness folder rule, and the entry states that the rule applies only on `agro-supervisor`.
- [ ] `docs/glossary.md` does not exist.
- [ ] The `CHANGELOG.md` line for #1697 covers both rules, and `### Changed` has exactly one line that links #1697.
- [ ] The delegate pointer links the current subsection heading, and the anchor matches the heading slug.
- [ ] The change lands as new commits after `d0117e29`. `git merge-base --is-ancestor d0117e29 HEAD` exits 0.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md AGENTS.md` exits 0.
- [ ] Review repair: the subsection requires each advisor tab to open at the exact harness folder root, and the `realpath` check compares for equality. Only work after launch, such as a worktree under `.worktrees/`, runs below the root. The subsection does not allow a tab in `projects/`.
- [ ] Review repair: Duty 1 points to the subsection for the harness folder path on `agro-supervisor`.
- [ ] Review repair: the delegate pointer is one line and states that the operator rule applies on every machine and the harness folder rule applies only on `agro-supervisor`.
- [ ] Review repair 2: the subsection names the harness folder path on the VM host and the path inside the sandbox, `/home/sandbox/harness`. The `.devcontainer/docker-compose.yml` bind mount sets the sandbox path.
- [ ] Review repair 2: the subsection states that `hostname -s` identifies the machine only on the VM host, and not inside the sandbox.
- [ ] Review repair 2: the violation sentence names only a session, an advisor spawn, or a workspace operation.
- [ ] Review repair 2: the Duty 1 sentence after the example no longer says to replace `/home/sandbox/harness` inside the sandbox.

### US-003: Apply the operator decisions on machine identity and the harness path

**Description:** As the operator, I want the rule to identify `agro-supervisor` by its Tailscale name so that a session in the sandbox can apply the rule. The rule keeps the fixed path.

**Acceptance Criteria:**

- [ ] The subsection names `tailscale status --self` as the source of truth for the machine, with the name `agro-supervisor` and the MagicDNS name `<MagicDNS name>`.
- [ ] The subsection names `hostname -s` on the host as a secondary signal, and states that a session inside a container uses the Tailscale identity.
- [ ] The subsection states that a session with neither signal does not guess, and confirms the machine before the session applies or skips the rule.
- [ ] The subsection keeps the fixed path `~/.agro/workspaces/harness`, and states that `harnessRoot` in `~/.agro/config.json` does not change the rule.
- [ ] The subsection states that `/home/sandbox/harness` is the harness folder only when the sandbox started from the harness folder.
- [ ] The retry step states what the session changes before the retry.
- [ ] The `CHANGELOG.md` line for #1697 names supervisor and advisor sessions for the operator rule, and `### Changed` has exactly one line that links #1697.
- [ ] The change lands as new commits after `6879a4b7`. No earlier commit changes.
- [ ] Review repair: the machine check reads only the local node with `tailscale status --self --peers=false`.
- [ ] Review repair: the subsection states that the check inside the sandbox cannot see the bind-mount source, so the sandbox must start from the harness folder.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md AGENTS.md` exits 0.

### US-004: Scope the harness folder rule by role, without a machine name

**Description:** As the operator, I want the harness folder rule scoped to the supervisor role. A machine name differs on each user's machine, so the repository names no machine.

**Acceptance Criteria:**

- [ ] `grep -rn "agro-supervisor\|ts\.net" .agro/skills AGENTS.md CHANGELOG.md` prints no line.
- [ ] The subsection contains no `agro-sbx-local`, no `exe.dev`, no `tailscale`, and no `hostname -s`.
- [ ] The harness folder rule applies to the supervisor role: every supervisor session, each advisor that the supervisor spawns, and their workspace operations start from `~/.agro/workspaces/harness`.
- [ ] The subsection keeps the fixed path, the `harnessRoot` sentence, the sandbox view, the exact-root tab sentence, the `herdr pane get` check, and the retry.
- [ ] The operator rule is unchanged, and `AGENTS.md` has exactly one `**operator**` entry.
- [ ] The `AGENTS.md` harness folder entry names no machine.
- [ ] The delegate pointer stays one line and names no machine. The `CHANGELOG.md` #1697 line names no machine, and `### Changed` has exactly one line that links #1697.
- [ ] The change lands as new commits after `436c784c`.
- [ ] Review repair: the first harness folder sentence qualifies `~/.agro/workspaces/harness` as the host path and points to the sandbox view.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md .agro/skills/delegate/SKILL.md AGENTS.md` exits 0.

### US-005: Start advisors only in the sandbox

**Description:** As the operator, I want advisors to start only in the sandbox so that the rule keeps `AGENTS.md` non-negotiable 1.

**Acceptance Criteria:**

- [ ] The subsection has no host branch for Herdr: no `realpath "$HOME/.agro/workspaces/harness"` and no instruction to open an advisor tab on the host.
- [ ] The subsection states that advisors start only in the sandbox, at `/home/sandbox/harness`.
- [ ] The subsection states that the in-sandbox working-directory check is best-effort and cannot see the bind-mount source.
- [ ] The `AGENTS.md` harness folder entry scopes the rule to the supervisor and the advisors it spawns.
- [ ] Delegate item 16 scopes the harness folder rule to the supervisor and the advisors it spawns, and no line of the item is longer than 90 characters.
- [ ] `grep -rn "agro-supervisor\|ts\.net" .agro/skills AGENTS.md CHANGELOG.md` prints no line.
- [ ] The change lands as new commits after `f02f853d`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md .agro/skills/delegate/SKILL.md AGENTS.md` exits 0.

### US-006: Treat an empty foreground_cwd as unknown

**Description:** As the operator, I want the pre-launch check to accept an empty `foreground_cwd` so that a fresh pane does not block an advisor launch.

**Acceptance Criteria:**

- [ ] The subsection requires `cwd` to equal `/home/sandbox/harness`.
- [ ] The subsection requires a non-empty `foreground_cwd` to equal `/home/sandbox/harness`, and states that an empty `foreground_cwd` is unknown, not a mismatch.
- [ ] The `CHANGELOG.md` #1697 line names no host path for advisor spawns, and `### Changed` has exactly one line that links #1697.
- [ ] The change lands as new commits after `3065621b`.
- [ ] Review repair: the `AGENTS.md` harness folder entry states that `/home/sandbox/harness` is the harness folder only in a sandbox started from the harness folder.
- [ ] Review repair: the first harness folder sentence requires supervisor sessions and advisor spawns to start in the sandbox at `/home/sandbox/harness`, with no host start.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/supervisor/SKILL.md` exits 0.

## Summary

The operator decided to add a standing harness folder rule. The first direction scoped the rule to one named machine. A later operator direction replaced that scope with the supervisor role, because a machine name differs on each user's machine (US-004). Every supervisor session, advisor spawn, and workspace operation must start from the harness folder `~/.agro/workspaces/harness`. A start from another folder is a violation.

Verified current state:

- `.agro/skills/supervisor/SKILL.md` Duty 1 has only a sandbox example `herdr tab create --workspace w7 --cwd /home/sandbox/harness` and an instruction to confirm the resolved working directory with `herdr pane get`. That text is not this rule.
- `.agro/skills/delegate/SKILL.md` § Waves item 14 has only a parallel-shell working-directory rule. That text is not this rule.
- `agro-supervisor` is the exe.dev brain VM name. `.agro/cli/src/commands/__tests__/hands-exedev.test.ts` uses `hostname: () => "agro-supervisor"` and `"agro-supervisor.exe.xyz"`.
- `~/.agro/workspaces/harness` is the default harness root in `.agro/cli/src/cli.ts` and `.agro/cli/src/commands/hands.ts`.

Selected approach: put the full rule in `## Role boundary` of the supervisor skill. The rule governs all duties, not only tab creation in Duty 1. The delegate skill gets one pointer line. The changelog gets one entry.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/supervisor/SKILL.md` | `## Role boundary` | Holds the role-scoped harness folder rule and the operator rule |
| `.agro/skills/delegate/SKILL.md` | `## Waves` | Holds one pointer line to the supervisor rule |
| `CHANGELOG.md` | `## [Unreleased]` `### Changed` | Records the user-visible workflow change |
| `AGENTS.md` | `## A small glossary` | Holds the operator entry and the harness folder entry |

A second operator direction adds the operator rule to the same supervisor subsection. The operator rule applies on every machine. The glossary in `AGENTS.md` names both rules. The repository retired `docs/glossary.md`.

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Supervisor skill | Added rule | Role-scoped harness folder rule and the operator rule |
| Delegate skill | Added pointer | One line that names the supervisor rule |

## Storage

N/A. The change edits prose in skill files and stores no state.

## Architectural Decisions

- The supervisor skill is the only source of the rule. The delegate skill holds a pointer, not a copy.
- Edit only the canonical `.agro/` sources. The `.claude/` paths are mirrors.
- Placement: `## Role boundary`, because the rule constrains sessions and workspace operations across every duty. Duty 1 already holds the working-directory confirmation step, and the rule refers to that step instead of a second copy.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/skills/ste/scripts/ste-check.sh` | Run against both skill files | STE conformance of the new text |
| `pnpm test` | Existing skill and link suites | No regression in skill structure or mirrors |

## Design Principles

- One source of truth for each policy.
- Keep the change to the smallest realistic edit.
- Scope the rule by role, and name no machine.

## Out of Scope

- Changes to the code of the Duty 1 sandbox example `--cwd /home/sandbox/harness`. A prose sentence after the example points to the subsection.
- Changes to `.claude/` mirrors, `envctl`, any `.env` file, or the sandbox environment.
- A manual review evidence story: the change has no user interface, server, CLI, or API change.

## Open Questions

None

## Acceptance Criteria

- [ ] Every US-001 criterion passes on the task branch. A later US-002 repair criterion supersedes a conflicting US-001 criterion.
- [ ] Every US-002 criterion passes on the task branch.
- [ ] Every US-003 criterion passes on the task branch.
- [ ] Every US-004 criterion passes on the task branch. US-004 supersedes each earlier criterion that names a machine, a machine check, or a machine exclusion.
- [ ] Every US-005 criterion passes on the task branch.
- [ ] Every US-006 criterion passes on the task branch.
- [ ] `pnpm test` exits 0, or each failure also appears in `evidence/baseline.md`.

## Lessons

- Claim: a session inside the sandbox cannot identify `agro-supervisor`. Evidence: compose sets no `hostname:`, so `hostname -s` prints the container ID; review passes 1, 2, and 3 raised the gap. Outcome: fixed in this PR (`8bc4bd4a`, `7e51244a`) by operator decision 1: `tailscale status --self --peers=false` is the source of truth, `hostname -s` on the host is a secondary signal, and a session with neither signal confirms before it applies or skips the rule. The advisor checked that the in-container Tailscale machine name is the machine name: this sandbox reports `agro-sbx-local`.
- Claim: the rule ignores the `harnessRoot` override in `~/.agro/config.json`. Evidence: `.agro/cli/src/cli.ts:470` and `.agro/cli/src/commands/hands.ts:311`; review passes 1, 2, and 3 raised the gap. Outcome: dropped by operator decision 2: the rule keeps the fixed path, and the subsection states that `harnessRoot` does not change the rule (`8bc4bd4a`).
- Claim: the mismatch procedure looped without an exit. Evidence: review pass 1. Outcome: fixed in this PR (`63279df3`).
- Claim: the round 1 text allowed a tab in `projects/`, against the Duty 1 "The harness root" bullet. Evidence: the first review pass after the operator rule. Outcome: fixed in this PR (`6d898b70`).
- Claim: the delegate pointer said "On `agro-supervisor`" while the operator rule applies on every machine. Evidence: the worker report and the first review pass after the operator rule. Outcome: fixed in this PR (`6d898b70`).
- Claim: the rule compared host paths that do not exist inside the sandbox. Evidence: `.devcontainer/docker-compose.yml:13` bind mount; the second review pass after the operator rule. Outcome: fixed in this PR (`f92714f2`).
- Claim: the third review pass left nits: the changelog scope wording, the sandbox path in the glossary entry, the retry action, a definition of "workspace operation", the item 16 placement, and the bind-mount source condition. Evidence: the third review pass at `4dd649a9`. Outcome: US-003 fixed the changelog scope, the retry action, and the bind-mount source condition (`8bc4bd4a`, `7e51244a`). The glossary sandbox path, the "workspace operation" definition, and the item 16 placement are dropped: the glossary does not conflict, the subsection allows work below the root after launch, and the operator kept the pointer.
- Claim: `tailscale status --self` alone lists every peer. Evidence: `tailscale status --help` shows that `--peers` defaults to true; the review at `e26a7e3a`. Outcome: fixed in this PR (`7e51244a`).
- Claim: the operator-authorized repair round exceeded the 2-round cap of US-002. Evidence: `next.sh` blocks a story with more than 2 rounds. Outcome: dropped; the advisor tracked the round as the new story US-003.
- Claim: the final review at `995f08c6` repeats operator decisions and dropped nits: the in-container Tailscale node, `harnessRoot`, the MagicDNS name in a portable skill, the retry, the glossary, the item 16 placement, and the `prd.md` status. Evidence: the final review pass. Outcome: dropped; each one is an operator decision or an earlier drop, so the pass has no new finding.
- Claim: `prd.md` keeps `Status: DRAFT` while `prd.json` records acceptance. Evidence: `.agro/tasks/AGENTS.md` makes `prd.json` the state record. Outcome: dropped, by convention.
- Claim: a safety hook blocked a `python3` heredoc edit for the advisor and for the worker. Evidence: the CC Safety Net rule `analysis.unsupported-heredoc`. Outcome: dropped; both used the Edit tool, the remedy the guard allows, and neither used a workaround.
- Claim: the operator rejected a named machine in the repository. Evidence: an operator direction after the PR was ready; a machine name differs on each user's machine. Outcome: fixed in this PR (`e881e88b`). The rule applies to the supervisor role, with no machine identifier and no machine check. The advisor decided that the role scope needs no agro-console alias. That decision makes the Tailscale and hostname check of US-003 unnecessary. US-004 supersedes the machine criteria of US-001, US-002, and US-003.
- Claim: the task files kept the private tailnet ID. Evidence: the review at `6f7ee3e7`. Outcome: fixed in this PR; the advisor replaced the ID in `prd.md` and `prd.json` with a placeholder. Earlier commits on the PR branch still hold the ID, because the brief forbids a history rewrite. A squash merge keeps the ID out of the base branch, but GitHub keeps the PR commits in `refs/pull/1697/head`. The operator decides on a history rewrite or a tailnet rename.
- Claim: the first harness folder sentence gave the literal `~` path with no host qualifier. Evidence: the review at `71efd5b2`. Outcome: fixed in this PR (`abe8813b`).
- Claim: the review at `71efd5b2` repeats `harnessRoot`, the retry, the glossary sandbox view, "workspace operation", the item 16 placement, the "harness root" term in Duty 1, and machine names in the task files. Evidence: the review pass. Outcome: dropped; each one is an operator decision or an earlier drop, and the operator check excludes `.agro/tasks`.
- Claim: the review at `7e8b2a58` raised new points. The host branch of the path paragraph lets an advisor start on the host, against `AGENTS.md` non-negotiable 1. The glossary entry and delegate item 16 read as rules for every agent, not only the supervisor role. Evidence: the review pass at `7e8b2a58`. Outcome: fixed in this PR (`5a15e588`) by operator decisions 1 to 3. Advisors start only in the sandbox, the glossary entry and item 16 apply to the supervisor and the advisors it spawns, and the in-sandbox check is best-effort.
- Claim: the private tailnet ID stays in the PR branch history. Evidence: the ID came in through a supervisor brief, and commits before `71efd5b2` hold it in `refs/pull/1697/head`. Outcome: dropped by operator decision 4; the operator accepts the exposure with no history rewrite. If the operator treats the name as sensitive, the remedy is a tailnet rename.
- Claim: exe.dev test fixtures on `development` still use the machine name. Evidence: `.agro/cli/src/commands/__tests__/hands-exedev.test.ts` and `.agro/cli/src/commands/__tests__/fixtures/exedev-ls.json`. Outcome: dropped by operator decision; the fixtures stay unchanged.
- Claim: the pre-launch check failed on a fresh pane with an empty `foreground_cwd`, and the CHANGELOG line named the host path for advisor spawns. Evidence: the review at `7e8b2a58`, and operator decisions. Outcome: fixed in this PR (`9b8b3b46`).
- Claim: the glossary gave the sandbox view with no condition, and the first rule sentence allowed a host start. Evidence: the review at `f865a33d`. Outcome: fixed in this PR (`fb7dc47b`).
- Claim: the final review at `2a8d869f` has no new finding to repair. Evidence: the review repeats `harnessRoot` (operator decision 2), the retry, "workspace operation", the item 16 placement, machine names in the task files, and the `prd.md` status; an empty `cwd` already fails the equality check. Outcome: dropped; each one is an operator decision or an earlier drop.
- Claim: the review at `6f7ee3e7` repeats the `harnessRoot` decision, the retry, the glossary sandbox path, and the item 16 placement. Evidence: the review pass. Outcome: dropped; each one is an operator decision or an earlier drop.

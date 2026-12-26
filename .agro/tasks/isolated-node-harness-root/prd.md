# PRD: Isolated node boundary and harness repo root

Status: APPROVED

## User Stories

### US-001: State the isolation boundary as an isolated node

**Description:** As an operator, I want the docs to name an isolated node as the boundary so that a dedicated VM brain is valid.

**Acceptance Criteria:**

- [ ] `AGENTS.md` defines `isolated node` in the glossary as a Docker container sandbox or a dedicated remote VM that runs as a brain or a hand.
- [ ] `AGENTS.md` non-negotiable 1 states that agent work stays on an isolated node, and that unattended agents never run on a personal laptop host.
- [ ] `AGENTS.md` defines `harness folder` with both roots: `$HOME/harness` in a container sandbox and `$HOME/.agro/workspaces/harness` on a dedicated VM.
- [ ] `git grep -n "Agent work stays inside the sandbox" -- . ':!.agro/tasks' ':!CHANGELOG.md'` prints no line.
- [ ] `docs/security-considerations.md`, `docs/harnesses/antigravity-cli.md`, and `.agro/skills/git/SKILL.md` no longer name Docker as the only boundary.
- [ ] `docs/security-considerations.md` states that a dedicated VM has no container layer, and that the VM limits the damage to that VM.
- [ ] `ste-check.sh` exits 0 on `AGENTS.md`, `docs/security-considerations.md`, `docs/harnesses/antigravity-cli.md`, and `.agro/skills/git/SKILL.md`. The finding count of `.agro/skills/health-check/SKILL.md` does not increase from 50.

### US-002: Validate the exact harness repo root in the supervisor skill

**Description:** As a supervisor, I want `/supervisor` to resolve the harness repo root of the current node so that a VM brain starts advisors correctly.

**Acceptance Criteria:**

- [ ] § Harness folder and operator rules keeps its heading and holds one Bash block that prints the harness repo root.
- [ ] A test extracts that block and runs it with a temporary `HOME`. The block prints `$HOME/harness` for a container layout and `$HOME/.agro/workspaces/harness` for a VM layout.
- [ ] The same test proves that the block exits nonzero and prints no path when neither root holds the harness. A clone under `projects/` does not count as a root.
- [ ] The new test fails against `.agro/skills/supervisor/SKILL.md` of `origin/development`.
- [ ] The skill forbids supervision on a personal laptop host. When no container marker exists, the skill requires an operator statement that the machine is a dedicated VM.
- [ ] The skill keeps the exact-path check of `cwd` and `foreground_cwd`, the single retry, and the ban on a start inside `projects/`.
- [ ] The `herdr` examples in `/supervisor` and `/herdr` use the resolved root, not a literal `$HOME/harness`.
- [ ] `CHANGELOG.md` has one entry of 250 characters or less under `## [Unreleased]` § Fixed that links the PR or the issue.
- [ ] `ste-check.sh` exits 0 on `.agro/skills/supervisor/SKILL.md`. The finding count of `.agro/skills/herdr/SKILL.md` does not increase from 8.

### US-003: Map Antigravity CLI to the monitor capabilities

**Description:** As a supervisor on Antigravity CLI, I want the capability table to name the `agy` tools so that I can supervise with a bounded monitor.

**Acceptance Criteria:**

- [ ] The table in § Monitor capabilities has an Antigravity CLI column: `run_command` with `NotificationTimeoutSeconds`, `manage_task` `kill`, and `manage_task` `list`.
- [ ] The skill states that `NotificationTimeoutSeconds` uses seconds and does not stop the command, and names the stop action after a still-running notice.
- [ ] The skill frontmatter names the `agy` tools in `description` and `allowed-tools`. The description has 1024 characters or less.
- [ ] A test proves the three mapped cells and the description limit.
- [ ] `ste-check.sh` exits 0 on `.agro/skills/supervisor/SKILL.md`.

### US-004: Capture the review evidence

**Description:** As a reviewer, I want a command transcript from a VM brain so that I can confirm the fix.

**Acceptance Criteria:**

- [ ] `.agro/tasks/isolated-node-harness-root/evidence/manual-review.md` holds the commands and the observed output on this VM brain. The commands are the root block, the new test, and `link-providers.sh --check`.
- [ ] The transcript shows the root block of the skill printing `/home/exedev/.agro/workspaces/harness` on this VM brain.
- [ ] The transcript changes no file outside the evidence folder and starts no agent.

## Summary

`AGENTS.md` non-negotiable 1 and `/supervisor` § Harness folder and operator rules accept only a container sandbox. The supervisor skill states "Advisors start only in the sandbox" and compares the start folder with `$HOME/harness`. On a dedicated VM brain, `/etc/agro/sandbox`, `/.dockerenv`, and `$HOME/harness` do not exist, so the skill rejects a valid node. `/agro` already states "The node is the isolation boundary". This change aligns the other surfaces with that statement.

The operator approved the scope and the direct execution of this plan.

Verified facts:

- This machine has the harness at `/home/exedev/.agro/workspaces/harness` and has no container marker.
- A docker brain holds its workspace at `~/.agro/workspaces/harness` inside the container (`docs/lifecycle-commands.md`). The root block must therefore test both folders, not only the container marker.
- `agy` 1.6.4 describes `NotificationTimeoutSeconds` as a notice that the command "is still running". The parameter does not stop the command. `WaitMsBeforeAsync` accepts 500 to 10000 and sends the command to the background.

Affected surfaces from `AGENTS.md`:

| Surface | Status |
|---|---|
| Host and sandbox | Applied: the boundary definition changes |
| Lifecycle door | Not applicable: no `agro` verb changes |
| Canonical and provider surfaces | Applied: edits stay in `.agro/`, and the link check runs |
| Root and scaffold | Applied to the root. The scaffold has no copy of this text |
| Interactive and headless processes | Not applicable: Herdr stays the interactive workspace |
| Local and remote operation | Applied: a remote VM brain becomes valid |
| Parallel operation | Not applicable: the worktree rules do not change |
| Public documentation | Applied: two pages under `docs/` |
| Verification | Applied: one new test file, the STE checker, the link check, and CI |

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `AGENTS.md` | Non-negotiable 1, glossary | Owns the boundary definition |
| `.agro/skills/supervisor/SKILL.md` | § Harness folder and operator rules, § Monitor capabilities, § Duty 1 | Owns the root check and the harness tool mapping |
| `.agro/skills/herdr/SKILL.md` | `herdr agent start`, `herdr worktree open` examples | Uses the harness root |
| `.agro/skills/git/SKILL.md` | § Destructive git under the cc-safety-net guard | Names the security boundary |
| `.agro/skills/health-check/SKILL.md` | § Host-side Docker triage | Quotes the title of non-negotiable 1 |
| `docs/security-considerations.md` | Sections 3, 4, and 7 | Public boundary statement |
| `docs/harnesses/antigravity-cli.md` | § Permissions and zero-confirmation mode | Public boundary statement |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `/supervisor` | Changed rule | Accepts a dedicated VM and resolves the root |
| `/supervisor` frontmatter | Added tools | Names `run_command` and `manage_task` |

## Storage

N/A. The change is stateless.

## Architectural Decisions

- `AGENTS.md` owns the term `isolated node`. Other files use the term and link to `AGENTS.md`.
- `/supervisor` owns the only root block. `/herdr` refers to that block.
- No file on disk proves that a machine is a dedicated VM and not a laptop. The operator statement is the evidence. The skill does not guess.
- The root block tests for `.agro/skills/supervisor/SKILL.md` below each root. A `git` test would reject an image-seeded folder without `.git`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/supervisor-skill.test.ts` | container layout, VM layout, both layouts, no harness, `projects/` clone only | US-002 root block |
| `.agro/scripts/__tests__/supervisor-skill.test.ts` | Antigravity CLI column, description limit | US-003 |
| `.agro/scripts/__tests__/herdr-default.test.ts` | existing cases | `AGENTS.md` onboarding order stays valid |

## Design Principles

- Keep one source of truth for each policy.
- Preserve human judgment where automation cannot prove the decision.
- Keep both invariants: no unattended agent on a personal laptop, and no advisor start inside `projects/`.

## Out of Scope

- CLI code, Compose files, hooks, and the `${AGRO_PROJECT_ROOT:-$HOME/harness}` fallbacks in scripts.
- Harness pages that describe only the container sandbox: `codex.md`, `fx.md`, `prime-agent.md`, and `pi-roam.md`. Those statements stay true for that sandbox.
- Automatic detection of a personal laptop.
- A live Antigravity CLI session.

## Open Questions

None

## Acceptance Criteria

- [ ] `pnpm run typecheck`, `pnpm run build`, and `pnpm run test` exit 0, or each failure also occurs in the recorded baseline.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.
- [ ] Each local link in the changed Markdown files resolves.
- [ ] All CI checks of the PR pass.

## Lessons

- **A docker brain also uses the VM path.** Evidence: `docs/lifecycle-commands.md` puts its workspace at `~/.agro/workspaces/harness`. Outcome: fixed in this PR. The root block tests both folders, and the glossary names the docker brain.
- **`NotificationTimeoutSeconds` does not stop a command.** Evidence: the `run_command` schema in `agy` 1.6.4 describes only a notice that the command `is still running`. Outcome: fixed in this PR. The skill tells the supervisor to stop the task with `manage_task` `kill`.
- **A harness folder does not prove isolation.** Evidence: a laptop host has the same `~/.agro/workspaces/harness` folder. Outcome: fixed in this PR. Without a container marker, the skill requires an operator statement.
- **Seven `zsh` tests fail on a VM without `zsh`.** Evidence: `evidence/baseline.md` and `spawnSync zsh ENOENT`. Outcome: dropped, because CI installs `zsh` and runs these tests.
- **A typecheck beside two test shards exited with code 137.** Evidence: the VM has 4 GB of memory and no swap. The same command alone exited 0. Outcome: dropped, because the failure is tooling friction on one VM.
- **The code review found no defect to repair.** Evidence: the advisor read the full diff at `721a04b9`. Outcome: dropped, because no action remains.

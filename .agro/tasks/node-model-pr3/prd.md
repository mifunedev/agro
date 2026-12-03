# PRD: Node model PR 3 — verbs, unified shell, and host-surface retirement

Status: DRAFT

## User Stories

### US-001: `agro sandbox create` and `--docker-socket`

**Description:** As the operator, I want one creation verb with an explicit socket flag so that the first run asks no socket question.

**Acceptance Criteria:**

- [ ] `agro sandbox create [name]` creates a sandbox entry and starts the sandbox. The positional name and `--name <name>` set the same value. When both are given and differ, the command exits 1 and creates nothing.
- [ ] `agro sandbox install docker <flags>` runs the same code path as `agro sandbox create <flags>`. It prints one stderr line that names `agro sandbox create` and states that the alias goes away in the next release. A test pins that line.
- [ ] `agro sandbox install <other-runtime>` exits 1 with the existing unknown-runtime message.
- [ ] The wizard asks no Docker socket question. `git grep -n "Mount host Docker socket" -- .agro/cli/src` prints nothing.
- [ ] `--docker-socket` sets `access.dockerSocket` to `true`. It prints a warning that the socket gives the sandbox root access on the host. Without `--yes` on a TTY, it asks yes/no and a "no" exits 1 with no entry written. Without `--yes` and without a TTY, it exits 1 with no entry written.
- [ ] Without `--docker-socket`, `access.dockerSocket` keeps the value of the existing entry or the repository seed, and is `false` for a new entry.
- [ ] `agro sandbox --help` and `agro --help` show `sandbox create` and do not show `sandbox install docker` as the primary form.
- [ ] Unit tests in `.agro/cli/src/__tests__/sandbox.test.ts` cover the items above. `pnpm --dir .agro/cli test` and `pnpm --dir .agro/cli typecheck` pass.

### US-002: Unified `agro shell` for brains and hands

**Description:** As the operator, I want `agro shell <name>` to open any node as the user `sandbox` so that I use one verb for every node.

**Acceptance Criteria:**

- [ ] `agro shell [name] [--provider <p>]` resolves the name in this order: a docker container with the labels `agro.node=1` and `agro.name=<name>`, then a registry entry, then the hand provider from `--provider` or `hands.provider`. `--provider` skips the docker and registry steps.
- [ ] A docker node opens with `docker exec -it --user sandbox <container> sh -c '<entry>'`. A remote hand opens with `ssh -t sandbox@<host> '<entry>'`, through the SSH destination that the provider resolves. An exe.dev hand keeps its documented user.
- [ ] `<entry>` is one constant in the source. It changes to `~/.agro/workspaces/harness` when that folder exists, else to `~/harness` when that folder exists, else to `~`. Then it runs `exec <login shell of the user> -l`. The PR body states that PR 4 deletes the `~/harness` step.
- [ ] When no node matches, the command exits 1 and lists the node names that it found. When the docker node is paused, the message names `agro hands resume <name>`. When the docker node is stopped, the message names `agro restart <name>`.
- [ ] With no name and exactly one registry entry, the command opens that entry, as it does today.
- [ ] Unit tests pin the argv for a brain, a docker hand, and a remote hand, and the three refusal messages. `pnpm --dir .agro/cli test` and `pnpm --dir .agro/cli typecheck` pass.

### US-003: Retire `agro workspace`

**Description:** As the operator, I want no host workspace verb so that the harness folder lives only in a node.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/commands/workspace.ts`, `.agro/cli/src/lib/host-workspace.ts`, `.agro/cli/src/__tests__/workspace.test.ts`, and `.agro/cli/src/lib/__tests__/host-workspace.test.ts` do not exist.
- [ ] `agro workspace` exits 1 with the unknown-command message. `agro --help` does not list `workspace`.
- [ ] `git grep -n -e "host-workspace" -e "commands/workspace" -- .agro/cli/src` prints nothing.
- [ ] `pnpm --dir .agro/cli test` and `pnpm --dir .agro/cli typecheck` pass.

### US-004: Retire host harness installs; `hostCapable` becomes `hostOnly`

**Description:** As the operator, I want only host-only tools on the host so that agent work stays in the sandbox.

**Acceptance Criteria:**

- [ ] `agro harness install` and `agro harness uninstall` accept no `--host`, `--workspace`, or `--path`. Each of these flags exits 1 with the unknown-flag message. When no sandbox is reachable, the command exits 1 and names `agro shell`.
- [ ] `agro tool install` and `agro tool uninstall` accept no `--host` and no `--path`.
- [ ] The catalog field `hostCapable` and `notHostCapableReason` do not exist. The catalog field `hostOnly` is `true` for `docker-engine`, `desktop`, and `microsandbox`, and for no other tool. A test pins that set.
- [ ] On a host (no `/etc/agro/sandbox`), when no sandbox is reachable, a `hostOnly` tool installs after a yes/no confirmation or with `--yes`. Every other tool exits 1, and the message names `agro shell`.
- [ ] On a VM node (`/etc/agro/sandbox` exists and `/.dockerenv` does not exist), `agro tool install desktop --yes` runs the host install argv of `desktop`, and `agro tool install tailscale --yes` runs the install argv of `tailscale` on the node. Tests pin both argv.
- [ ] In a docker node (`/etc/agro/sandbox` and `/.dockerenv` exist), `agro tool install desktop` exits 1.
- [ ] The host config keeps no `harnessRoot` field and no `workspaceRoot` in a tool receipt. A host config file that still has these fields loads without an error.
- [ ] `pnpm --dir .agro/cli test` and `pnpm --dir .agro/cli typecheck` pass.

### US-005: `agro sandbox rename`

**Description:** As the operator, I want to rename a brain so that its container name, hostname, and registry entry change together.

**Acceptance Criteria:**

- [ ] `agro sandbox rename <old> <new>` takes a lock file in the registry. A second rename on the same entry exits 1 while the lock exists.
- [ ] The command refuses with exit 1 when `<new>` fails the name rule, when a registry entry or a docker container already uses `<new>`, or when it runs inside the node `<old>`.
- [ ] On success, the container and its hostname are `<new>`, the registry entry is `<new>`, and `agro.node.id`, the home volume, and `agro-net-<id>` are the same as before.
- [ ] When the recreate fails, the command removes the partial `<new>` container, restores the `<old>` entry, starts `<old>` again, and exits 1. A test forces this failure.
- [ ] The rename never runs `docker compose down -v`, removes no volume, and never removes `agro-net-<id>`. The real-Docker run changed this criterion: the first text said "no network", and the ADR keeps only the volume and the brain network.
- [ ] With `SANDBOX_NAME=other` in the environment, `create`, `rename`, and `destroy` of `agrotest-x` give Compose the project, container name, and hostname `agrotest-x` and never `other`. A test pins the child environment and argv for all three verbs.
- [ ] `pnpm --dir .agro/cli test` and `pnpm --dir .agro/cli typecheck` pass.

### US-009: Destroy after rename removes the brain volume and network

**Description:** As the operator, I want `agro destroy` to remove a renamed brain completely so that a rename leaves no orphan volume or network.

**Acceptance Criteria:**

- [ ] After `agro sandbox rename <old> <new>`, `agro destroy <new> --yes` removes the home volume and `agro-net-<id>`, although Compose labels both with the project `<old>`. A test pins a `docker volume rm <home volume>` and a `docker network rm agro-net-<id>` after `down -v` when each still exists, and no such call when each is gone.
- [ ] `agro destroy` removes only the home volume of its entry and the network `agro-net-<id>` of its entry. It never removes a volume or network of another node.
- [ ] After the old container is gone, `agro sandbox rename` removes each network that has the label `com.docker.compose.project=<old>`, except `agro-net-<id>`. A test pins those calls.
- [ ] The destroy confirmation text names the volume and the network that the command removes.
- [ ] `pnpm typecheck` passes, and `pnpm test` passes except the `docs-reference` failure that US-006 owns.

### US-006: Lifecycle documentation for PRs 1 to 3

**Description:** As the operator, I want the public docs to describe the node model so that no page names a retired verb, flag, or network.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` and `.agro/skills/sandbox/references/hands.md` apply every item of the "Deferred to PR3" sections of PR 1 and PR 2. `docs/lifecycle-commands.md` also documents `sandbox create`, `--docker-socket`, `sandbox rename`, `agro shell`, and the `hostOnly` rule.
- [ ] `git grep -n -e "agro workspace" -e "agro-hands" -e "hostCapable" -- docs README.md AGENTS.md .agro/skills .agro/scripts/install.sh` prints nothing.
- [ ] `git grep -n "sandbox install docker" -- docs README.md AGENTS.md .agro/scripts/install.sh` prints only lines that state the alias.
- [ ] `git grep -n -e "--host\b" -- docs README.md` prints only lines for `hostOnly` tools or for other commands that keep a `--host` flag.
- [ ] `CHANGELOG.md` `## [Unreleased]` has entries for `sandbox create`, `--docker-socket`, `sandbox rename`, `agro shell`, and the retirements.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` reports no new finding on each changed page compared with the base branch.
- [ ] `pnpm test` passes, except the sandbox-routing replay test, which US-007 repairs.

### US-007: One re-record of the sandbox-routing replay

**Description:** As the operator, I want the routing replay recorded against the final page so that the replay test passes.

**Acceptance Criteria:**

- [ ] The replay runs one time, after US-006 is accepted and after PR 2 changes no file under `.agro/skills/sandbox/`, with a copy of `.agro/tasks/docker-hand-provider/evidence/replay/replay.mts` rooted at this worktree (17 headless `claude -p` runs). The supervisor accepted that copy.
- [ ] `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` has the new `instructionSha256`. The raw outputs are under `.agro/tasks/node-model-pr3/evidence/replay/`.
- [ ] `pnpm vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` passes.
- [ ] If any case fails its oracle, the story sets `blocked` and runs no second replay.

### US-008: Manual review against real Docker

**Description:** As the operator, I want each new verb run against real Docker so that I see create, rename, destroy, and shell work.

**Acceptance Criteria:**

- [ ] Each container, volume, and network that the review creates has a name that starts with `agrotest-` or `agro-net-` and the node id of an `agrotest-` brain. Before and after, `docker ps -a`, `docker volume ls`, and `docker network ls` filtered on those names show nothing that the review left.
- [ ] Each command runs as `AGRO_EXECUTION_TARGET=docker-compose agro <verb>` through the CLI of this branch. No command runs `docker compose` in place of an `agro` verb.
- [ ] `agro sandbox create agrotest-a --yes` succeeds, and `hostname` in the container prints `agrotest-a`.
- [ ] `agro sandbox rename agrotest-a agrotest-b` succeeds. The node id, the home volume, and the network are the same before and after.
- [ ] A forced rename failure rolls back. Afterwards `agrotest-b` runs with its old node id and volume.
- [ ] `agro destroy agrotest-b` refuses while a hand is attached, and `--with-hands` removes the hand, the brain, the volume, and the network.
- [ ] `agro shell agrotest-b` opens `/home/sandbox/harness` (the brain harness folder until PR 4) as uid 1000. `agro shell <hand>` opens `~` as uid 1000.
- [ ] The transcript is in `.agro/tasks/node-model-pr3/evidence/manual-review.md`.

## Summary

ADR #1710 (Accepted) sections D4, D5, D6 and Migration step 3 define this PR. The PR stacks on `feat/1699-brain-network` (PR 2), which stacks on `feat/1710-node-identity` (PR 1).

Verified current state on `feat/1699-brain-network` `8ed9c57a`:

- `agro sandbox install docker` is the only creation verb (`controllers/sandbox.ts:21,137,225`). The wizard asks the socket question (`commands/sandbox.ts:163-167`).
- `runShell` resolves only registry entries and attaches `zsh` as `sandbox` (`commands/lifecycle.ts:259-277`).
- `agro workspace` lives in `commands/workspace.ts` and `lib/host-workspace.ts`. `tool.ts` and `harness.ts` call `resolveExistingWorkspace`.
- The catalog marks 10 tools `hostCapable` (`lib/tools/catalog.ts:19-20,604-606`). `runToolInstall` refuses a container-less tool inside any node that `/etc/agro/sandbox` marks (`commands/tool.ts:484-488`).
- Docker brains carry `agro.node=1`, `agro.node.id`, `agro.name`, `agro.role=brain`, and `agro.provider=docker` (`.devcontainer/docker-compose.yml:9-14`). Docker hands carry `agro.node=1`, `agro.name=<container>`, and `agro.role=hand` (`lib/hands/docker-provider.ts:633-641`). Hand containers keep the `agro-hand-` prefix (`docker-provider.ts:18`).
- PR 1 commit `ee266a33` names the compose home volume `${AGRO_HOME_VOLUME:-...}`. A rename changes the compose project, so US-005 needs that commit in its base. PR 2 now contains it.
- The routing replay hashes `docs/lifecycle-commands.md` and each file under `.agro/skills/sandbox/` (`.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:4-15`).

Selected approach: keep `sandbox install docker` as a thin alias of `sandbox create`. Resolve `shell` names through docker labels first. Replace `hostCapable` with `hostOnly` and delete the host workspace path. Rename recreates the brain under a lock with the explicit volume and network.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/controllers/sandbox.ts` | `parseSandboxArgs`, `printSandboxHelp`, `runSandboxCommand` | Parse `create`, `rename`, and the alias |
| `.agro/cli/src/commands/sandbox.ts` | `runSandboxInstall`, `runWizard` | Create path; socket flag; rename |
| `.agro/cli/src/commands/lifecycle.ts` | `runShell`, `resolveSandboxTarget` | Unified shell |
| `.agro/cli/src/cli.ts` | help text, `shell` dispatch, `workspace` dispatch, harness and tool flag parsing | Verb table and help |
| `.agro/cli/src/commands/tool.ts` | `runToolInstall`, `installOnHost` | `hostOnly` rule |
| `.agro/cli/src/commands/harness.ts` | host install path (~lines 420-590) | Retire host harness installs |
| `.agro/cli/src/lib/tools/catalog.ts` | `ToolEntry`, `hostCapableToolIds` | `hostOnly` field |
| `.agro/cli/src/lib/host-config.ts` | `harnessRoot`, `HostToolReceipt` | Retired fields |
| `.agro/cli/src/lib/execution/detect.ts` | `runningInsideSandbox` | VM node versus docker node |
| `.agro/cli/src/lib/execution/status.ts` | `uninstallFromHost`, `sandboxRefusal` | Host refusal text |
| `.agro/cli/src/lib/registry.ts` | `entryRoot`, `assertSandboxName` | Rename of the entry |
| `docs/lifecycle-commands.md` | whole page | Public reference |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` | provenance | Replay record |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| `agro sandbox create [name]` | New | Creation verb |
| `agro sandbox install docker` | Alias | Same path, one-line notice, removed in the next release |
| `--docker-socket` | New flag | Replaces the wizard socket question |
| `agro sandbox rename <old> <new>` | New | Recreate under a lock with rollback |
| `agro shell [name] [--provider p]` | Changed | Brains and hands, docker and remote |
| `agro workspace` | Removed | Unknown command |
| `harness install --host/--workspace/--path` | Removed | Unknown flags |
| `tool install --host/--path` | Removed | `hostOnly` tools install on a host after confirmation |

## Storage

The registry entry `~/.agro/sandboxes/<name>/` holds the node config. Rename moves the entry directory and rewrites `name`. The lock is a file in the registry root. The host config `~/.agro/config.json` drops `harnessRoot` and the receipt field `workspaceRoot`. A reader ignores both fields when they exist.

## Architectural Decisions

- Docker labels are the source of truth for docker node names. The registry is the source of truth for brain config.
- `hostOnly` is a catalog property. A VM node is a node where `/etc/agro/sandbox` exists and `/.dockerenv` does not exist. On a VM node, `hostOnly` tools install on the node.
- The console replacement for `agro workspace create harness` is `git clone https://github.com/mifunedev/agro.git ~/.agro/workspaces/harness`, with `--branch <ref>` for a pinned ref.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/sandbox.test.ts` | create, alias notice, `--docker-socket` yes/no/non-TTY, rename lock, refusal, rollback | US-001, US-005 |
| `.agro/cli/src/__tests__/lifecycle.test.ts` | shell argv for brain, docker hand, remote hand; refusals | US-002 |
| `.agro/cli/src/__tests__/cli-first-help.test.ts` | help lists `sandbox create`, not `workspace` | US-001, US-003 |
| `.agro/cli/src/__tests__/tool.test.ts`, `tool-catalog.test.ts` | `hostOnly` set; host, VM node, docker node | US-004 |
| `.agro/cli/src/__tests__/harness.test.ts` | removed flags; no-sandbox refusal | US-004 |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | provenance | US-007 |

## Design Principles

- Delete the retired paths. Keep no dormant alternative, except the one-release alias.
- One constant holds the shell entry script.
- Name the exact recovery command in each refusal.

## Out of Scope

Group C, egress for hands, the merge of `sandbox create` into `hands create`, agro-console changes, the harness path move (PR 4), and the `agro-hand-` container prefix (PR 2 surface).

## Open Questions

1. Resolved by supervisor direction (option A). The entry changes to `~/.agro/workspaces/harness` when it exists, else to `~/harness` (= `/home/sandbox/harness`) when it exists, else to `~`. PR 4 deletes the `~/harness` step. The PR 3 done criterion is "a brain opens its harness folder (`/home/sandbox/harness` until PR 4)".
2. Resolved. The PR 2 advisor rebased PR 2 onto PR 1 tip `46b2a92b`, which contains `ee266a33` (explicit home volume). The PR 3 advisor rebased this branch onto that PR 2 tip.

## Acceptance Criteria
- [ ] Every story in `prd.json` has `passes: true` with evidence.
- [ ] The PR body has per-story evidence, the US-008 transcript, a "Console migration" section, and a non-empty `## Lessons`.
- [ ] CI is PASS and `gh pr ready` ran.

## Lessons

- Incident, 2026-12-03T00:37:48Z: an advisor run recreated the real sandbox `agro-sbx-local`. Claim: a host lifecycle verb took the Compose project and container name from the inherited `SANDBOX_NAME`, not from its target node. Evidence: the advisor ran its own US-005 verification script (`review.sh`, no worker) with `AGRO_EXECUTION_TARGET=docker-compose`, the override that the supervisor authorized, and `agro sandbox create agrotest-a --yes`. The shell had `SANDBOX_NAME=agro-sbx-local`. Compose gives the shell environment precedence over `--env-file`, so `name:`, `container_name:`, and `hostname:` resolved to `agro-sbx-local`, and Compose replaced the running sandbox (label `com.docker.compose.replace=agro-sbx-local`). The CLI also prefers the process `SANDBOX_NAME` at `commands/lifecycle.ts:218,410`, and `.agro/scripts/docker-compose.sh:161` does the same. The leftovers carry the new entry id: container `049e5de883ae_agro-sbx-local`, volume `agro-home-659b50705154`, network `agro-net-659b50705154`. The supervisor handles them. Outcome: fixed in this PR. Host lifecycle verbs derive the project and container name from the target entry, and the Compose child process gets the entry values ahead of any inherited value. A regression test runs create, rename, and destroy of `agrotest-x` with `SANDBOX_NAME=other`. From that point, each Docker run by the advisor and the workers unsets `SANDBOX_NAME` and checks the resolved project and container name before each up, down, recreate, or destroy.
- Disclosure: the real-Docker acceptance runs used `AGRO_EXECUTION_TARGET=docker-compose`. Claim: this sandbox has no host CLI, so the override is the only way to run the host verbs here. Evidence: the supervisor authorized the override for the lifecycle acceptance runs only; `evidence/review.sh` sets it with a throwaway `AGRO_HOME`, unsets `SANDBOX_NAME`, and puts the guard `evidence/docker` first on `PATH`. The guard renders `docker compose config` and refuses each project or container name that does not start with `agrotest-`. Outcome: disclosed.
- Disclosure: two replay re-records ran, not one. Claim: code-review finding 5 (`hermes-home.sh` faked `AGRO_EXECUTION_TARGET=local`) needed an edit to the replay-hashed `references/validation.md`, which US-006 wrote. Evidence: the first re-record (`7c105624`, evidence `evidence/replay/`) ran after US-006. The task set `blocked`, and the operator chose option A: one more re-record after every remaining hashed-file edit. The docs worker made those edits in `97f586e4`, and the second re-record (`75e0d656`, evidence `evidence/replay2/`) ran once. Both used a replay copy rooted at this worktree, which the supervisor accepted. All 17 cases matched their oracles on each single run. Outcome: disclosed; no third re-record.
- Disclosure: the advisor once checked out `origin/feat/1699-brain-network` in this worktree (detached HEAD). Claim: a verification command contained `git checkout -q origin/feat/1699-brain-network`, which the contract forbids. Evidence: the advisor returned to `feat/1710-node-verbs` in the next command; the tree was clean, and nothing was edited, committed, or pushed on the parent. Outcome: disclosed; the advisor runs no checkout of another ref.
- The advisor resolved some rebase conflicts itself early in the task (a `lifecycle.ts` import union, `hands.ts` `dockerInContainer` plus `openSshProvider`, the destroy text) and removed a duplicate import that auto-merge left. One commit with conflict markers was autosquashed before push. Later rebases (PR 2 rewritten to `87a8ea1f`, then `e0ba39c6`) went to workers. Outcome: disclosed.
- Rebase onto the rewritten PR 2 tip: one PR 2 test expected that an old entry created under an inherited `SANDBOX_NAME` override records the override's volume (`old_workspace`). Claim: that contradicts the incident rule, which forbids a host verb to take the Compose identity from an inherited `SANDBOX_NAME`. Evidence: such an entry had the overriding name as its Compose project, which is another sandbox, so the entry never had a volume of its own. Outcome: the test now expects the entry-name volume (`configured_workspace`); judgment recorded.
- Rename changes the Compose project, and Compose ownership labels made `agro destroy` skip the renamed brain's home volume and `agro-net-<id>`. Evidence: the first real-Docker run found the leak. Outcome: fixed in this PR (US-009); destroy removes both by exact name.
- `agro hands` ignores `AGRO_EXECUTION_TARGET` and treats any container as a brain (PR 2 surface). Evidence: from this sandbox, `agro hands create` would act for the real brain. Outcome: dropped, because the override is test-only; the review creates the hand inside the test brain.
- Bind-mount caveat: Compose mounts the entry directory through the host daemon, so a test brain gets an empty `/home/sandbox/harness`, and the daemon creates that path on the host. Outcome: disclosed; the shell check still proves the brain opens its harness folder as uid 1000.
- Simplify findings not applied: pinning the Compose project to the node id would remove the rename teardown, the rollback, and the leftover cleanup, but it changes ADR D6 project naming. Outcome: dropped, outside the contract; recorded for the ADR owner. Other simplify candidates were pre-existing code, or refactors of behavior that real Docker had verified.
- Code-review finding 10 (console `profile` and `tools` payload) is PR 2 code that appeared only while the base was stale. Outcome: dropped, outside this diff.
- `bundle-identity.test.ts` clipboard case flaked once under full-suite load and passes alone. CI once failed in "Boot a legacy volume" when the npm install of `@openai/codex` into the published image timed out; the rerun passed. Outcome: dropped, external flakes.
- Workers met safety-net blocks (a `python3` heredoc, `perl`, a secret pattern, a `node -e` with a variable) and used the Edit tool or literal commands, the remedies the hook names. No block was bypassed.
- `agro-sbx-local` restarted at about 02:29Z, before the second review run. Evidence: its creation time is unchanged, and `guard.log` names no protected project. Outcome: recorded as an observation; not caused by a guarded run.

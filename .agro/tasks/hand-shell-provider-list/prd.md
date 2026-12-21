# PRD: Hand shell and cross-provider hands list

Status: DRAFT

## User Stories

### US-001: Brain-local hand description store

**Description:** As an agent on a brain, I want one file with a short description per hand so that I can pick a hand.

**Acceptance Criteria:**

- [ ] [B4] A new module `.agro/cli/src/lib/hands/descriptions.ts` reads and writes `hands.json` in the directory that `hostStateHome(env, home)` returns.
- [ ] Each key has the form `<provider>:<name>`, and each value is a string.
- [ ] A write goes to a temp file in the same directory, then `renameSync` replaces `hands.json`.
- [ ] [B4] Two writes that start at the same time both keep their keys. A unit test proves this with a lock file that the module creates with flag `wx`.
- [ ] When the lock file exists, the writer retries for up to 5 seconds. Then the writer exits 1 with an error that names the lock path.
- [ ] A lock file older than 30 seconds counts as stale. The writer deletes a stale lock one time and retries. A unit test proves this.
- [ ] A missing `hands.json` reads as an empty map. A malformed `hands.json` returns an error that names the path.
- [ ] [B5] `prune(provider, liveNames)` removes each key of `provider` whose name is not in `liveNames`, and keeps the keys of other providers.

### US-002: List hands across all providers

**Description:** As an agent on a brain, I want `agro hands list` to show every provider so that I see each hand of this brain.

**Acceptance Criteria:**

- [ ] [B1] Without `--provider`, `agro hands list` runs the preflight and `list()` of `console`, `exedev`, and `docker`, in that order.
- [ ] [B2] Each preflight stops after 5 seconds and counts as a failure.
- [ ] [B2] The `list()` of each provider stops after 15 seconds and counts as a failure.
- [ ] [B2] The console provider has no preflight function. When `openConsole` fails, for example with no sign-in, console counts as failed. The 5-second limit applies to console too.
- [ ] [B2] When a provider fails, stderr gets one line `skipped <provider>: <reason>`, and the other providers still print rows.
- [ ] [B2] [B3] When at least one provider answers, the command exits 0. When no provider answers, the command exits 1.
- [ ] [B1] The text output is one table with the columns `NAME`, `PROVIDER`, `STATUS`, and `DESC`. `DESC` shows `-` when no description exists.
- [ ] [B6] Each `--json` row keeps every key that the provider printed before this change, and adds the keys `provider` and `desc`.
- [ ] [B7] With `--provider <p>`, the command lists only provider `<p>`. A preflight failure of `<p>` exits 2, as before.
- [ ] [B5] After `docker` or `exedev` answers, the command calls `prune` for that provider. A provider that fails gets no prune.
- [ ] [B5] After `console` answers, the command removes only the `console:<name>` keys whose console rows all have status `destroyed`. The command keeps the keys of console hands that the listing does not return. A unit test proves that the description of an operator-created console hand that the brain-token listing does not return stays in `hands.json`.

### US-003: Set hand descriptions

**Description:** As an agent on a brain, I want to set and change a hand description so that the list stays useful.

**Acceptance Criteria:**

- [ ] [B4] `agro hands create --desc "<text>"` stores `<text>` under the key of the created hand for each provider.
- [ ] With `--count <N>`, each created hand gets the same description.
- [ ] [B4] A new verb `agro hands describe <hand> "<text>"` resolves `<hand>` through the selected provider and stores `<text>`. `HANDS_VERBS` in `.agro/cli/src/command-table.ts` includes `describe`.
- [ ] `agro hands describe` for a hand that the provider does not resolve exits 1 and writes nothing.
- [ ] `agro hands --help` lists `--desc` and `describe`.

### US-004: Docker hand shell theme and name

**Description:** As the operator, I want a docker hand to show the agro zsh prompt so that I know the node.

**Acceptance Criteria:**

- [ ] [A2] `create` and `fork` of the docker provider write the content of `.agro/install/.zshrc`, imported as `agro-asset:.agro/install/.zshrc`, to `/home/sandbox/.zshrc` as user `sandbox`.
- [ ] [A3] The write runs only when `/home/sandbox/.zshrc` is empty or missing. A unit test proves that a non-empty file stays unchanged.
- [ ] [A2] `docker run` of a hand passes `-e SANDBOX_NAME=<hand>`.
- [ ] [A2] `START_SCRIPT` writes `SetEnv SANDBOX_NAME=<hand>` to `/etc/ssh/sshd_config.d/agro.conf`.
- [ ] [A2] `START_SCRIPT` reads the hand name from the `SANDBOX_NAME` environment variable that `docker run -e` sets. `START_SCRIPT` reads `AGRO_HAND_PUBKEY` in the same way (`lib/hands/docker-provider.ts:32`).
- [ ] [A5] `.agro/scripts/__tests__/mifunetu-image.test.ts` passes without a change to the `mifunetu` stage of `.devcontainer/Dockerfile`.

### US-005: Attach to a hand with agro shell

**Description:** As the operator, I want `agro shell <hand>` to open a shell on a hand so that one command attaches to a sandbox or a hand.

**Acceptance Criteria:**

- [ ] When `<name>` matches a registered sandbox and no hand, the runner receives `docker exec -it -u sandbox <container> zsh`, the same argv as at `e049fc78`.
- [ ] When `<name>` matches no registered sandbox and exactly one hand across all providers, `agro shell <name>` runs `ssh -t` with the options of `sshOptions`, the `sshDest` of the resolved hand, and the remote command `zsh -l`.
- [ ] [A1] On the hand, the shell runs as user `sandbox` with `HOME=/home/sandbox`. A unit test asserts the `sandbox@<host>` destination in the ssh argv. The US-007 transcript shows `sandbox` and `/home/sandbox`.
- [ ] [A4] When `<name>` matches a registered sandbox and a hand, the command exits 1 with a message that contains `ambiguous`.
- [ ] [A4] When `<name>` matches hands of two providers, the command exits 1 and names each provider.
- [ ] [A4] When `<name>` matches nothing, the command exits 1. The error lists the registered sandboxes and the hand names.
- [ ] During hand lookup, `agro shell` uses the same fan-out as `agro hands list`. When a provider fails, stderr gets `skipped <provider>: <reason>`, and the lookup continues.
- [ ] When no hand matches and a provider failed, the no-match error names the failed provider.
- [ ] When the matched hand has a null `sshDest` (`lib/hands/provider.ts:74`), the command exits 1. The message names `agro hands resume <name>`.

### US-006: Documentation, skill, and changelog

**Description:** As an agent, I want the docs and the hands skill to describe the change so that I need not read code.

**Acceptance Criteria:**

- [ ] [D1] `docs/lifecycle-commands.md` documents `agro shell <sandbox|hand>`, the resolution order, `agro hands list` without `--provider`, `--desc`, and `agro hands describe`.
- [ ] [D1] `git grep -n` finds `agro shell <sandbox|hand>`, `hands describe`, and `--desc` in `docs/lifecycle-commands.md`.
- [ ] [D1] `.agro/skills/hands/SKILL.md` tells the agent to run `agro hands list`, to choose a hand by `DESC`, and to pass `--provider` from the `PROVIDER` column.
- [ ] [D1] A `hands-skill.test.ts` case asserts that `SKILL.md` contains `agro hands list` and `PROVIDER`.
- [ ] `## [Unreleased]` in `CHANGELOG.md` has entries that name `agro shell`, `agro hands list`, and `agro hands describe`.

### US-007: Manual review evidence

**Description:** As the operator, I want a command transcript so that I can verify the change before I merge.

**Acceptance Criteria:**

- [ ] The story writes `.agro/tasks/hand-shell-provider-list/evidence/manual-review.md` from a brain with a Docker socket.
- [ ] Before the story creates a hand, the story runs `agro hands list --provider docker`. If that command exits non-zero, the story sets `blocked` and creates nothing.
- [ ] The transcript runs `agro hands create --provider docker --name vfy --desc "verification hand"`, `agro hands list`, `agro hands list --json`, `agro shell vfy` with `id -un` and `pwd`, `agro hands destroy --provider docker vfy --yes`, and `agro hands list`.
- [ ] [A1] [A2] [B1] [B4] The transcript shows `sandbox`, `/home/sandbox`, the `[vfy]` prompt, the `vfy` row with `docker` and `verification hand`, and no `vfy` row after destroy.
- [ ] The story deletes hand `vfy` and its `hands.json` key.

### US-009: Probe the VS Code attach inputs

**Description:** As the advisor, I want primary-source evidence of what a container must carry so that a VS Code attach lands as `sandbox` in `/home/sandbox`.

**Acceptance Criteria:**

- [ ] The story writes `.agro/tasks/hand-shell-provider-list/evidence/vscode-attach-probe.md`.
- [ ] The evidence names the container-side input that sets the user for "Dev Containers: Attach to Running Container", for example a `devcontainer.metadata` label with `remoteUser`. Each claim cites a primary source: VS Code documentation, the Dev Containers specification, or the source of the Dev Containers extension or CLI.
- [ ] The evidence states, with a primary source, whether the container can set the attach `workspaceFolder`, and what VS Code opens when the container does not set it.
- [ ] The evidence records the exact label key and JSON value that US-010 sets.
- [ ] The evidence records `docker inspect` of `agro-hand-mifune` (`Config.User`, `Config.WorkingDir`, `Config.Labels`, `Config.Hostname`, mounts) and the output of `docker diff agro-hand-mifune`.
- [ ] The story changes no tracked file and no container.

### US-010: Docker hands carry the VS Code attach input

**Description:** As the operator, I want each new docker hand to carry the attach input so that a VS Code attach lands as `sandbox` in `/home/sandbox`.

**Acceptance Criteria:**

- [ ] `docker run` of `create` and `fork` of the docker provider passes the attach input that US-009 records.
- [ ] A unit test asserts the attach input in the `docker run` argv of `create` and of `fork`.
- [ ] `.agro/scripts/__tests__/mifunetu-image.test.ts` passes without a change to the `mifunetu` stage of `.devcontainer/Dockerfile`.
- [ ] Typecheck passes.

### US-011: Recreate an existing docker hand at the current spec

**Description:** As the operator, I want one agro command to bring an existing docker hand to the current spec so that the hand keeps its name and its data.

**Acceptance Criteria:**

- [ ] A new verb `agro hands recreate <hand>` replaces the container of an existing docker hand with a container from the current `docker run` spec of the provider. The spec includes the attach input, `SANDBOX_NAME`, and the theme seed.
- [ ] The new container keeps the hand name, the hand volume mounted at `/home/sandbox`, the hand labels, the spec caps, and the network mode of the old container.
- [ ] Before it removes the old container, the verb runs `docker diff` on it. When the diff shows a change outside `/home/sandbox` that the image does not hold, the verb exits 1, lists each path, and changes nothing.
- [ ] With the docker-only flag `--discard-container-changes`, the verb lists the same paths, then recreates the container. A unit test proves the refusal without the flag and the recreate with the flag. `--discard-container-changes` on a provider other than `docker` exits 1.
- [ ] The verb never deletes the hand volume. A unit test asserts that no `docker volume rm` runs.
- [ ] When the provider is not `docker`, the verb exits 1 and names the docker provider.
- [ ] `HANDS_VERBS` includes `recreate`. `agro hands --help` and `docs/lifecycle-commands.md` document the verb.
- [ ] After a recreate, `agro shell <hand>` connects. A unit test or the US-012 transcript proves this.
- [ ] Typecheck passes.

### US-012: Recreate the hand mifune

**Description:** As the operator, I want the existing hand `mifune` at the current spec so that VS Code and `agro shell` land as `sandbox` in `/home/sandbox` with the agro prompt.

**Acceptance Criteria:**

- [ ] The story runs after US-007 and before US-008.
- [ ] Before any change, the story runs `docker diff agro-hand-mifune` and records the paths outside `/home/sandbox`. When a path is not in the list that the operator approved on 2026-12-13 (Architectural Decisions), the story sets `blocked`, lists each new path, and stops.
- [ ] The story runs `agro hands recreate mifune --provider docker` from the branch build and records the refusal and its path list. Then it runs `agro hands recreate mifune --provider docker --discard-container-changes`. The hand name and the volume of `mifune` are the same before and after.
- [ ] `docker inspect agro-hand-mifune` shows the attach input that US-009 records and `SANDBOX_NAME=mifune`.
- [ ] `agro shell mifune` with `id -un` and `pwd` shows `sandbox`, `/home/sandbox`, and the `[mifune]` prompt. The transcript goes in `evidence/manual-review.md`.

### US-013: Operator reattaches VS Code to mifune

**Description:** As the operator, I want to reattach VS Code to `mifune` so that I confirm the attach user, folder, and prompt.

**Acceptance Criteria:**

- [ ] The operator closes VS Code and runs "Dev Containers: Attach to Running Container" on `agro-hand-mifune`.
- [ ] In the VS Code terminal, `id -un` prints `sandbox`, `pwd` prints `/home/sandbox`, and the prompt shows the agro theme with `[mifune]`.

### US-014: Hide inactive hands in agro hands list

**Description:** As the operator, I want `agro hands list` to show only running and paused hands by default so that destroyed hands do not fill the list.

**Acceptance Criteria:**

- [ ] The worker writes the tests first. At the head before US-014, each new test case fails.
- [ ] Without `--all`, the `agro hands list` table and `--json` omit each row whose status is `destroyed`, and show each row of any other status. A unit test proves that rows with status `running`, `paused`, `exited`, and `queued` stay visible.
- [ ] With `--all`, the table and `--json` show every row, `destroyed` rows included.
- [ ] No file in `instructionFiles` changes, and `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` does not change. `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.
- [ ] The [B5] prune decides from the unfiltered provider rows. A unit test proves that the default listing hides the `destroyed` rows and that console still removes only the names whose rows all have status `destroyed`.
- [ ] `--provider <p>` applies the same default filter, and `--provider <p> --all` shows every row of `<p>`.
- [ ] `agro hands --help` lists `--all`.
- [ ] `## [Unreleased]` in `CHANGELOG.md` names the default filter and `--all`.
- [ ] `npm --prefix .agro/cli run typecheck` and `pnpm test` exit 0.

### US-015: Docker hand hostname equals its container name

**Description:** As the operator, I want the internal hostname of a docker hand to equal its container name so that I can identify the hand from inside it.

**Acceptance Criteria:**

- [ ] The worker writes the tests first. At the head before US-015, each new test case fails.
- [ ] The `docker run` argv of `create`, `fork`, and `recreate` of the docker provider passes `--hostname agro-hand-<name>`. A unit test asserts this for each of the three verbs.
- [ ] The container name, the volume name, `SANDBOX_NAME`, and the `[<name>]` prompt do not change. The existing tests of these values pass unchanged.
- [ ] No file in `instructionFiles` changes, and `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` does not change. `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.
- [ ] `## [Unreleased]` in `CHANGELOG.md` names the docker hand hostname `agro-hand-<name>`.
- [ ] `npm --prefix .agro/cli run typecheck` and `pnpm test` exit 0.
- [ ] Live, the story runs `agro hands recreate mifune --provider docker` from the branch build without the flag. When the refusal lists only paths that the operator approved for discard (the US-012 list, `/run/motd.dynamic`, `/var/log/wtmp.db`, and `/tmp/sandbox-code-zsh` with its `.zlogin`, `.zprofile`, `.zshenv`, and `.zshrc`), the story runs it again with `--discard-container-changes`. When it lists another path outside `/home/sandbox`, the story sets `blocked`, lists each path, and stops. The volume of `mifune` stays the same.
- [ ] `docker inspect --format '{{.Config.Hostname}}' agro-hand-mifune` prints `agro-hand-mifune`. `hostname` inside `agro shell mifune` prints `agro-hand-mifune`, and the prompt still shows `[mifune]`. The transcript goes in `evidence/manual-review.md`.

### US-016: Describe a hand without naming its provider

**Description:** As the operator, I want `agro hands describe <hand> "<text>"` without `--provider` to find the hand on any provider so that I do not get a raw HTTP 404 from console for a docker or exe.dev hand.

**Acceptance Criteria:**

- [ ] The worker writes the tests first. At the head before US-016, each new test case fails.
- [ ] Without `--provider`, `describe` ignores `hands.provider` and runs the same fan-out as `agro shell <name>` (`listAllHands` over the console, exedev, and docker sources; `--operator` passes through to console). It matches rows by `handName`. When the matching rows are on exactly one provider, it stores `<text>` under that provider, prints `described <hand>`, and exits 0. A unit test proves this for a docker hand and an exedev hand while `hands.provider` is unset or `console`.
- [ ] When the matching rows are on two or more providers, `describe` exits 1, names each provider in stderr, and writes nothing. A unit test proves this.
- [ ] When no row matches, `describe` exits 1 with a message that names the hand as not found, lists the hand names it saw, and names each provider that failed (as `agro shell` does). The output contains no `HTTP` and no `404`, and nothing is written. A unit test proves this.
- [ ] With `--provider <p>`, `describe` behaves as before: it resolves the hand with `<p>` only. The existing `--provider` describe tests pass unchanged.
- [ ] `agro hands --help` says that `describe` without `--provider` finds the hand on any provider.
- [ ] `## [Unreleased]` in `CHANGELOG.md` names the cross-provider lookup of `agro hands describe`.
- [ ] No file in `instructionFiles` changes, and `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` does not change. `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.
- [ ] `npm --prefix .agro/cli run typecheck` and `pnpm test` exit 0.
- [ ] Live, after the branch build: `agro hands describe mifune "<text>"` without `--provider` exits 0, where `<text>` is the current description of `mifune` from `agro hands list --json`, so the operator's text stays the same. `agro hands list` then shows that description on the `mifune` row. The transcript goes in `evidence/manual-review.md` and the PR Manual review.

### US-017: Attach to a hand that has no zsh

**Description:** As the operator, I want `agro shell <hand>` to start a login shell on a hand without zsh so that the attach to an exe.dev VM does not end in `zsh: command not found`.

**Acceptance Criteria:**

- [ ] The worker writes the tests first. At the head before US-017, each new test case fails.
- [ ] `agro shell <hand>` still runs `ssh -t <ssh options> -- <ssh destination> <remote command>`. A unit test asserts `-t` and the remote command in the argv.
- [ ] The remote command is one POSIX `sh` command line. It runs `exec zsh -l` when `command -v zsh` finds zsh. Otherwise it runs the login shell of the user (`"${SHELL:-/bin/sh}" -l`).
- [ ] A unit test runs the remote command with `/bin/sh -c` and a `PATH` that has a stub `zsh`, and proves that the stub `zsh` runs with `-l`. A docker hand has zsh, so the attach keeps zsh and the agro theme.
- [ ] A unit test runs the remote command with `/bin/sh -c`, a `PATH` without `zsh`, and `SHELL` set to a stub shell. It proves that the stub shell runs with `-l`, that the exit status is the status of the stub shell, and that stderr does not contain `command not found`.
- [ ] `agro hands --help` or `agro --help` (where `agro shell <hand>` is described) names the fallback to the login shell, if it names `zsh -l` today.
- [ ] `## [Unreleased]` in `CHANGELOG.md` names the fallback.
- [ ] No file in `instructionFiles` changes, and `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` does not change. `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.
- [ ] `npm --prefix .agro/cli run typecheck` and `pnpm test` exit 0.
- [ ] Live, after the branch build: `agro shell mifune` still shows the `[mifune]` prompt, and `echo $0` prints a zsh login shell. The exe.dev attach `agro shell agro-sbx-dev-001`, run under a pseudo-terminal, prints a bash login shell, `exedev`, its home folder, and no `command not found` (transcript in the PR Manual review).

### US-008: Re-record the sandbox routing decisions

**Description:** As a maintainer, I want the routing replay fixture recorded against the final instruction files so that `sandbox-routing.test.ts` stays green.

**Acceptance Criteria:**

- [ ] US-008 starts after US-006, after US-012, after each story that edits a file in `instructionFiles`, and after the review step. No later commit changes a file in `instructionFiles`.
- [ ] Just before US-008, the task branch merges the current `origin/main`. If `origin/main` changes a file in `instructionFiles` later, the branch merges it again, and US-008 runs again one time within the cap.
- [ ] The run follows the replay pattern of `split-sandbox-skill` in an isolated worktree at the final head: frozen provenance, 17 fresh decision-only `claude -p` cases, a `--json-schema` driver, and a no-rerun guard.
- [ ] `git diff --exit-code` against the start of the task shows no change to `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` or `.agro/scripts/__tests__/helpers/sandbox-routing.ts`. The run adds no case.
- [ ] No hand edit sets `instructionSha256`. The provenance in `decisions.json` equals `sourceProvenance()` at the final head, and `kind` is `observed`.
- [ ] `decisions.json` holds 17 records. Each record has `freshContext: true`, `decisionOnly: true`, `executed: false`, and a real `observedModel`. All 17 match the oracle in `cases.json`.
- [ ] One rerun of a single flaky case is allowed, and the PR body discloses it. A second mismatch on the same case sets `blocked`.
- [ ] The live spend is about 9 USD per round, with a hard cap of 2 rounds. Past the cap, the story sets `blocked`.
- [ ] The raw JSON outputs of each round are committed as evidence.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.

## Summary

Goal: one command attaches to a sandbox or a hand, and one list shows every hand of the brain with a description.

Verified current state at `e049fc78`. Paths are under `.agro/cli/src/` unless a path starts with `.devcontainer/` or `.agro/scripts/`.

- `agro shell` resolves only registered sandboxes through `resolveSandboxTarget` (`commands/lifecycle.ts:247`). `runShell` (`commands/lifecycle.ts:255-261`) calls `target.attach({ argv: ["zsh"], user: "sandbox" })`. A hand is not a registered sandbox, so `agro shell <hand>` fails.
- `execArgv` (`lib/execution/docker-compose-target.ts:128-135`) builds `docker exec -it -u sandbox <container> zsh` for that attach.
- `runHands` runs a preflight only when `providerId !== "console"` (`commands/hands.ts:1362-1380`). Console has no preflight. A preflight failure exits 2 (`commands/hands.ts:1376-1379`).
- `hostStateHome` (`lib/host-config.ts:56-58`) calls `resolveUserStateHome` (`lib/layout.ts:90-96`). When `AGRO_HOME` is set, `resolveUserStateHome` returns `$AGRO_HOME`. Otherwise it returns `~/.agro`.
- The docker provider starts each hand with `--user root` (`lib/hands/docker-provider.ts:603`). `START_SCRIPT` (`lib/hands/docker-provider.ts:30`) runs as root and starts `sshd`. A bare `docker exec` into a hand runs as root.
- The `sshDest` of a docker hand is `sandbox@<host>` (`lib/hands/docker-provider.ts:363`). The `sshDest` of a console hand is `sandbox@<host>` (`lib/hands/console-provider.ts:210`). SSH to these hands logs in as `sandbox`.
- A hand uses the `mifunetu` image stage. That stage creates an empty `/home/sandbox/.zshrc` (`.devcontainer/Dockerfile:69`).
- The agro prompt comes from `.agro/install/.zshrc` in the `home` stage only. The stage starts at `.devcontainer/Dockerfile:123`, and the copy is at `.devcontainer/Dockerfile:144`.
- `.agro/scripts/__tests__/mifunetu-image.test.ts:76` forbids the string `AGRO_` in the `mifunetu` stage. The theme cannot go into that image.
- `agro hands list` uses one provider. `resolveHandProviderId` (`lib/hands/provider.ts:34-43`) takes `--provider`, then `hands.provider`, then the default `console`.
- The `Hand` type (`lib/hands/provider.ts:64`) has no description field.
- `sshOptions` (`commands/hands.ts:141`) builds the ssh options of a hand.

Selected approach: `agro shell` falls back to hands and attaches over SSH to the `sshDest` of the hand. Hand creation seeds the theme into the hand volume. `agro hands list` queries every provider, and a brain-local file holds the descriptions.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/descriptions.ts` | new: `readDescriptions`, `setDescription`, `prune` | description store |
| `.agro/cli/src/lib/host-config.ts` | `hostStateHome` | store directory |
| `.agro/cli/src/commands/hands.ts` | `runHands`, `runList`, `parseCreate`, `runCreate`, `handsHelp`, `sshOptions` | list fan-out, `--desc`, `describe` |
| `.agro/cli/src/command-table.ts` | `HANDS_VERBS` | verb registry |
| `.agro/cli/src/lib/hands/provider.ts` | `resolveHandProviderId`, `HandProvider` | provider selection |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `START_SCRIPT`, `start`, `create`, `fork`, `dockerPreflight` | theme seed, `SANDBOX_NAME` |
| `.agro/cli/src/lib/hands/exedev-provider.ts` | `exedevPreflight` | preflight in fan-out |
| `.agro/cli/src/lib/hands/console-provider.ts` | `list` | console rows in fan-out |
| `.agro/cli/src/commands/lifecycle.ts` | `runShell`, `resolveSandboxTarget` | hand fallback |
| `.agro/cli/src/cli.ts` | `shell` dispatch | passes hand dependencies |
| `.agro/install/.zshrc` | file | theme source |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| `agro shell <name>` | extend | attaches to a hand when no sandbox has the name |
| `agro hands list` | change | all providers when `--provider` is absent; one table |
| `agro hands list --json` | extend | adds `provider` and `desc` to each row |
| `agro hands create --desc` | new flag | stores a description |
| `agro hands describe` | new verb | sets a description |
| `${AGRO_HOME:-~/.agro}/hands.json` | new file | brain-local descriptions |

## Storage
`hands.json` in the directory of `hostStateHome`. The file holds one JSON object. Each key is `<provider>:<name>`, and each value is a description string. Writes use a temp file, `renameSync`, and a lock file created with flag `wx`. The provider `list()` stays the source of truth for which hands exist.

## Architectural Decisions
- The provider owns the existence of a hand. The brain owns only the description.
- `agro shell` uses SSH for every provider. `docker exec -u sandbox -w /home/sandbox` stays a recovery path.
- The `mifunetu` image does not change. The theme seed runs at hand creation and never replaces a non-empty `~/.zshrc`.
- Verbs other than `list` keep the provider selection of `--provider`, then `hands.provider`.
- The default text output of `agro hands list` changes to one table. The table is a breaking display change. The `--json` output only adds keys.
- `agro hands list` without `--provider` ignores `hands.provider` and queries every provider.
- When at least one provider answers and other providers fail, `agro hands list` exits 0.
- The `[A1]` user and home check applies to docker and console hands. An exe.dev hand attaches as the user in its `ssh_dest` (`lib/hands/exedev-provider.ts:76`).
- Console and exe.dev hands get no theme seed and no `SANDBOX_NAME`.
- Operator decision, 2026-12-13, through the supervisor: the edits to `.agro/skills/hands/SKILL.md` and `docs/lifecycle-commands.md` make the routing fixture stale. US-008 re-records `decisions.json` with live spend, at about 9 USD per round and at most 2 rounds. CI stays red on `sandbox-routing.test.ts` from US-003 until US-008. The direction says to rebase onto `origin/main`. The branch is published, so the advisor merges `origin/main` instead (`/git` § Catching Up Feature Branches). At the decision, `origin/main` and `origin/development` point at the same commit.
- Operator decision, 2026-12-13, through the supervisor: scope addition for VS Code attach and the existing hand `mifune` (US-009 to US-013). Supervisor facts: `agro-hand-mifune` has `Config.User=root`, `WorkingDir=/home/sandbox`, and no `devcontainer.metadata` label. It is not the brain (`agro-sbx-local`). The decision removes the old exclusion "Migration of existing hands" for `mifune` only.
- The container keeps `--user root`, because `START_SCRIPT` must start `sshd` as root. The attach user comes from a container-side input that VS Code reads (US-009), not from `Config.User`.
- `agro hands recreate` is docker only. The docker provider owns the container and the volume as separate objects, so a container swap keeps the data. Console and exe.dev hands are VMs, and the provider has no such swap. A verb is the smallest agro primitive: `create --name <existing>` refuses an existing name, and `fork` makes a new name. A raw `docker rm` and `docker run` procedure would duplicate the provider spec outside the code.
- Operator decision, 2026-12-13, through the supervisor (option A): `docker diff agro-hand-mifune` showed about 4450 changed paths outside `/home/sandbox`. They come from an earlier VS Code attach as root and from Docker `--init`: `/root/.vscode-server`, `/root/.copilot`, `/root/.cache`, the VS Code agent host under `/root`, `/root/.gnupg`, `/root/.ssh/known_hosts`, `/root/.docker/config.json`, `/root/.gitconfig`, `/etc/environment`, `/etc/profile`, `/etc/gitconfig`, `/var/devcontainer/*`, `/usr/local/bin/docker-credential-dev-containers-*`, and `/usr/sbin/docker-init`. The operator approves discarding them.
- The flag `--discard-container-changes` replaces the plan's earlier rule "A `--force` flag is not added". `recreate` still refuses by default and lists the paths, so a recreate never loses container changes silently. The flag names the exact loss. It is docker only, because only docker hands have a container layer apart from the volume.
- US-009 found that the `devcontainer.metadata` label with `remoteUser` sets the VS Code attach user, and that no container input sets the folder that attach opens. With no folder, VS Code opens an empty window, and its terminal starts in `$HOME` (`/home/sandbox`). A local attached-container configuration file that sets `remoteUser` overrides the label.
- Operator decision, 2026-12-13, through the supervisor (review finding 3, option A): the console listing depends on authority. A brain token does not return a console hand that `--operator` created, so the earlier [B5] rule deleted the description of that hand. For console, `agro hands list` removes a description only when the console rows of that name all have status `destroyed`, and keeps the keys of hands that the listing does not return. Docker and exe.dev keep [B5] as written.
- Operator decision, 2026-12-13, through the supervisor (US-012 diff check, within option A): the operator also approves discarding the 30 `/tmp` entries of the earlier VS Code attach (sockets, scripts, `.X11-unix`) and `/run/motd.dynamic`. They hold no user data. The files under `/etc/ssh` (host keys, `agro.conf`, `agro_authorized_keys/sandbox`, `agro-host`) and `/run/sshd.pid` are provider start-up state that `START_SCRIPT` writes again on each start. They are not container changes to keep.
- Operator decision, 2026-12-13, through the supervisor (scope change, US-014): `agro hands list` does not show destroyed hands unless an explicit filter asks for them. The filter flag is `--all`, as in `docker ps -a`. The prune keeps reading the unfiltered rows.
- Operator decision, 2026-12-13, through the supervisor (US-014 option A): provider status strings differ. A paused docker hand reports `exited`, and a starting console hand reports `queued`. The default list hides only rows with status `destroyed`, and `--all` adds them back. Every other status stays visible.
- Operator decision, 2026-12-13, through the supervisor (US-014 docs): no file in `instructionFiles` changes, so US-008 does not run again. `CHANGELOG.md` and `agro hands --help` name `--all`. `docs/lifecycle-commands.md` stays correct but does not name `--all`.
- Operator decision, 2026-12-13, through the supervisor (scope change, US-015): the internal hostname of a docker hand equals its container name `agro-hand-<name>`, through `docker run --hostname`. The container name, the volume name, `SANDBOX_NAME`, and the `[<name>]` prompt stay as they are. No file in `instructionFiles` changes, and US-008 does not run again. The live recreate of `mifune` may discard only the paths already approved (the US-012 list, `/run/motd.dynamic`, `/var/log/wtmp.db`).
- Operator decision, 2026-12-13, through the supervisor (US-015 block): the live recreate of `mifune` may also discard `/tmp/sandbox-code-zsh` and its `.zlogin`, `.zprofile`, `.zshenv`, and `.zshrc`. These are the zsh shell-integration files that VS Code writes when it attaches as `sandbox`. Any other new path still blocks.
- Operator report, 2026-12-13, through the supervisor (US-013): the VS Code reattach to `mifune` worked. `id -un` printed `sandbox`, `pwd` printed `/home/sandbox`, and the prompt showed `[mifune]`. The attach happened before the US-015 recreate of `mifune`.
- Operator decision, 2026-12-13, through the supervisor (scope change, US-016): the operator's branch-build run found that `agro hands describe mifune "..."` without `--provider` failed with HTTP 404 NOT_FOUND, because `describe` used the default provider console. `describe` is new in this PR, so the fix lands here: without `--provider` it resolves the hand across providers as `agro shell` does. Only code, help, and `CHANGELOG.md` change. No file in `instructionFiles` changes, and US-008 does not run again. `docs/lifecycle-commands.md` stays correct (its examples pass `--provider`) but does not name the lookup.
- Operator report, 2026-12-13, through the supervisor (US-013): the VS Code attach to the recreated `mifune` container worked too, so the US-013 evidence covers the new container.
- Operator decision, 2026-12-13, through the supervisor (scope change, US-017): `agro shell agro-sbx-dev-001` (branch build) connected and then failed with `/bin/bash: line 1: zsh: command not found`. The exe.dev VM has no zsh, and the attach always ran `zsh -l`. The fix lands in this PR: the remote command runs `zsh -l` when zsh exists, else the login shell of the user, and keeps `ssh -t`. Only code, help, and `CHANGELOG.md` change. No file in `instructionFiles` changes, and US-008 does not run again. `docs/lifecycle-commands.md` still names `zsh -l` in the attach table; that row is now incomplete, and the PR records it.
- Supervisor direction, 2026-12-13 (US-017 live check): the brain now reaches `agro-sbx-dev-001` with `ssh -o BatchMode=yes`, because the operator saved its host key. The advisor runs the exe.dev attach itself under a pseudo-terminal (`script`), read-only on the VM. Result, branch build `84be0e05`: `printf 'echo $0; id -un; pwd; exit\n' | script -qec 'agro shell agro-sbx-dev-001' /dev/null` exit 0; `echo $0` printed `/bin/bash`, `id -un` printed `exedev`, `pwd` printed `/home/exedev`, `exit` printed `logout` (a login shell), and no `command not found`. The PR Manual review holds the transcript. No code changed.
- US-013 is external: only the operator can attach VS Code. The PR `## Manual review` section holds its steps and expected results.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/descriptions.test.ts` | missing file, malformed file, concurrent writes, lock timeout, stale lock, prune | US-001 |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | fan-out, one provider fails, all fail, preflight timeout, `list()` timeout, `--provider` filter, `--json` keys, prune, `--desc`, `describe` | US-002, US-003 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | seed when empty, keep non-empty, `-e SANDBOX_NAME`, `SetEnv` | US-004 |
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | unchanged | US-004 |
| `.agro/cli/src/commands/__tests__/shell-hand.test.ts` | sandbox only, one hand, ssh argv with `sandbox@<host>` and `zsh -l`, ambiguous sandbox and hand, two providers, no match, skip, failed provider in no-match error, null `sshDest` | US-005 |
| `.agro/scripts/__tests__/hands-skill.test.ts` | `SKILL.md` contains `agro hands list` and `PROVIDER` | US-006 |
| `docs/lifecycle-commands.md`, `CHANGELOG.md` | `git grep -n` finds each string that US-006 names in each file | US-006 |
| `.agro/tasks/hand-shell-provider-list/evidence/manual-review.md` | the file exists and shows each value that US-007 names | US-007 |

## Design Principles
- Keep one source of truth for each fact: the provider for existence, `hands.json` for descriptions.
- Keep the `mifunetu` image free of agro strings.
- A failure of one provider never hides the hands of another provider.
- Add no comments to tracked code.

## Out of Scope
- Changes to the provider selection of `exec`, `fetch`, `fork`, `pause`, `resume`, and `destroy`.
- Changes to the default user of a bare `docker exec` into a hand.
- Migration of every existing hand. US-011 adds a docker-only recreate, and US-012 applies it to `mifune` only.
- Descriptions shared between brains.

## Open Questions
None

## Acceptance Criteria
- [ ] Each story in `prd.json` has `passes: true`.
- [ ] `pnpm test` at the repository root exits 0.
- [ ] `npm --prefix .agro/cli run typecheck` exits 0.
- [ ] CI on the task PR reports PASS.
- [ ] The PR `## Manual review` section holds the transcript of US-007.

## Lessons

- **Instruction edits couple to a paid replay.** Any edit to a file in `instructionFiles` (here `.agro/skills/hands/SKILL.md` and `docs/lifecycle-commands.md`) makes `sandbox-routing.test.ts` fail with `stale source: instructionSha256`. CI stayed red on that one test from US-003 until US-008. The plan did not foresee this. Outcome: US-008 was added by operator decision, with a spend cap, and it ran last.
- **Review finding 3 changed an acceptance row.** The console listing depends on the token, so the [B5] prune deleted the description of a console hand that `--operator` created. Outcome: fixed by operator decision (option A) in US-002 round 2. Console prunes only names whose rows are all `destroyed`.
- **Review finding 2 is dropped.** `agro shell <sandbox>` waits for the hand fan-out before it attaches. [A4] requires the ambiguity check between a sandbox and a hand of the same name, so the wait is the specified behavior.
- **The live run found two defects that unit tests missed.** Docker `--init` adds `/usr/sbin/docker-init`, so every hand refused `recreate` (US-011 round 1). A fresh hand after one SSH login wrote `/run/motd.dynamic` and `/var/log/wtmp.db`, so a second recreate refused (US-011 round 3). Outcome: both paths are in `RUN_WRITES`, each with a unit test.
- **The base-stage CLI build lacked `.zshrc`.** The `agro-asset:` import of `.agro/install/.zshrc` needs the file under `AGRO_ASSET_ROOT` in `.devcontainer/Dockerfile`. Outcome: one `COPY` line in the base stage, with the Dockerfile added to the US-004 files. The `mifunetu` stage is unchanged.
- **Scope widened with disclosure.** US-002 updated the existing docker and exe.dev hands tests, because the table output is a specified display change. US-005 ran after US-003 because both touch `sshOptions`. US-006 also edited `.agro/cli/README.md`.
- **The US-012 approved list was incomplete.** Architectural Decisions named the large path groups of the `mifune` diff but not the 30 `/tmp` entries, `/run/motd.dynamic`, or the provider `/etc/ssh` state. Outcome: blocked, then approved by the operator. A future list should come from the full diff, not from a summary.
- **`known_hosts` entries pile up.** `agro shell` connects with `StrictHostKeyChecking=accept-new` and the container id as the host key alias. Each create and each recreate adds an entry, and destroy removes none. Outcome: recorded, not fixed; it is outside this change.
- **The console list shows destroyed nodes.** The US-007 run printed 101 `destroyed` console rows. Outcome: recorded; the console provider owns that listing.
- **The skipped-provider path ran only in unit tests.** In the live runs every provider answered, so `skipped <provider>: <reason>` was not seen live.
- **Guards blocked these actions, and each block got the named remedy.** CC Safety Net blocked `python3 -` heredocs and a `jq --rawfile /dev/stdin` heredoc; the remedy was the Write and Edit tools and files passed by path. The operator-only path guard blocked prose that named a path under `/root`; the remedy was text in files passed with `jq --rawfile`. The container-inspect guard blocked a `docker inspect` template that read `Config.Env`; US-012 therefore reasons `SANDBOX_NAME=mifune` from the `[mifune]` prompt and a unit test instead of from inspect. The `secret.home.ssh` guard blocked an advisor read of `~/.ssh`; the advisor did not retry. No workaround was used.
- **The replay used its one single-case rerun.** In round 1, R4 returned route `hands` instead of `clarify`. The answer refused and asked the operator, as the oracle expects, but it used the wrong label. The rerun matched. `R4.mismatch-1.json` is committed. The whole replay was one round at 9.94 USD. R4 sits near the border between `hands` and `clarify`, so it is the case most likely to flip after a hands instruction edit.
- **A late scope change met provider status strings.** The operator asked that `agro hands list` show only running and paused hands. A paused docker hand reports `exited`, and a starting console hand reports `queued`, so a filter on those two strings would have hidden them. Outcome: blocked before delegation; the operator chose option A (hide only `destroyed`, `--all` shows every row). The prune still reads the unfiltered rows. No hashed instruction file changed, so `docs/lifecycle-commands.md` does not name `--all` and US-008 did not run again. The validate-agro console adapter treats an absent node as destroyed, so it stays correct under the default filter.
- **More guard blocks in US-014, each with the named remedy.** CC Safety Net blocked a stray `python3 -` heredoc of the advisor (nothing ran; the Edit tool was used) and a heredoc of the worker (the Edit tool was used). It also blocked `git checkout <ref> -- <path>` for the tests-first check. The brief forbids a bare `git stash`, so the advisor ran the check in a temporary detached worktree, which overwrites no working-tree file. No workaround reached a blocked effect.
- **Each VS Code attach user leaves its own `/tmp` files.** The US-012 list came from a root attach. The operator's attach as `sandbox` with zsh added `/tmp/sandbox-code-zsh` and its four zsh files, so the US-015 recreate refused and the story set `blocked` until the operator approved them. Outcome: approved; the refusal worked as designed. An approved list for `--discard-container-changes` is only valid for the attach history it was taken from.
- **The hostname is now stable across recreate.** Before US-015 the hostname was the container id, so every recreate changed it, and the prompt read `sandbox@<id>`. Now it reads `sandbox@agro-hand-mifune`. `known_hosts` still uses the container id as the alias, so the existing Lesson on piled-up entries still holds.
- **A new verb kept an old default.** `describe` inherited the default provider of the single-provider verbs, while `list` and `agro shell` search every provider. The operator's branch-build run hit HTTP 404 on a docker hand. Outcome: fixed in US-016. A verb that names a hand by name should look it up the way `agro shell` does.
- **ssh to the exe.dev hand failed host key verification.** From the brain, ssh to `agro-sbx-dev-001.exe.xyz` failed host key verification in the operator's session. The cause was a missing `known_hosts` entry, not a changed key: with `BatchMode` ssh cannot accept a new key. The operator checked the ED25519 fingerprint `SHA256:hKl7ytOK/C1HkneM+C3Y7F571sKpuXdNvvQ+C1WDi6I` and accepted it with `StrictHostKeyChecking=accept-new`. No one bypassed the check. Outcome: an operator step; not changed in this PR.
- **The attach assumed zsh on every hand.** `agro shell <hand>` ran `zsh -l` on the remote side, which holds for docker hands but not for the exe.dev VM. Unit tests asserted the argv string, not that the remote command runs on a host without zsh. Outcome: fixed in US-017, with tests that run the remote command under `/bin/sh`. `docs/lifecycle-commands.md` still says `zsh -l`, because it is a hashed instruction file.
- **The exedev provider lists VMs for the whole exe.dev account.** `agro hands list` on this brain shows `agro-sbx-dev-001`, but the exe.dev VM `agro-supervisor` is the brain that owns it. The provider does not filter by owning brain, so any brain with the account credentials lists, and can attach to, every VM of the account. Outcome: recorded, not changed in this PR (supervisor direction: no code change).
- **Guard blocks in US-016 and US-017, each with the named remedy.** CC Safety Net blocked a stray empty `python3 -` heredoc of each worker (nothing ran; the Edit tool was used). In US-017 it also blocked the worker's manual check of the remote command under bash and zsh (`analysis.dynamic-shell-source`); the worker did not retry it. So `/bin/sh` is proven by unit tests, zsh by the live `mifune` attach, and bash by the advisor's live exe.dev attach under `script` after the operator saved the host key. The US-017 worker also stopped at its file list for one `hands-docker.test.ts` argv; the advisor approved that edit.
- **Guard blocks in US-015, each with the named remedy.** CC Safety Net blocked a heredoc of the worker (the Edit tool was used) and one advisor command that built a `node -e` path from a shell variable (the rule `analysis.dynamic-shell-source`; the advisor reran it with a literal path). Nothing ran in either case.
- **`evidence/` is gitignored.** The manual review and probe files stay local, and their transcripts go into the PR body. Only the US-008 replay outputs are force-added, as the `split-sandbox-skill` precedent did.

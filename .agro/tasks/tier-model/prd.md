# PRD: Tiered nodes — Phase 2: tier model

Status: APPROVED. The operator approved the implementation, the merge, and the release on 2026-12-13 (OP-1). Phase 1 merged (PR #1753) and released in v0.50.0. The operator accepted ADR #1756 on 2026-12-13, which resolves K2. Operator brief: the replay cap is 12 USD for each run, at most two runs; this cap is stricter than OQ-14 A and applies. On 2026-12-14 the operator lifted the pause after the P2-US-011 incident and approved two additions: P2-US-012 (baselayer terminal) and P2-US-013 (guard from the start).

Goal: every docker node runs the one `mifunetu` image, gains its tier by installs, and states its tier at login. `agro` stays the only lifecycle door after `agro sandbox`, `stop`, `logs`, and `ps` retire.

Phase 1 (`prd.md`) delivers the pinned and verified install, the staged `agro update` with rollback, `agro hands update`, and the baselayer contract check. Phase 2 builds on Phase 1 and does not repeat that work.

This plan implements ADR #1756. ADR #1756 is ADR #1710 group C in part and supersedes #1635 for docker brains only. The record of the ADR is `.agro/tasks/tiered-nodes/adr-tier-model.md` (revision 2).

## User Stories

### P2-US-001: Probe the baselayer as every tier

**Description:** As the advisor, I want measurements of a `mifunetu` container in each tier so that each design story starts from facts.

**Depends on:** Phase 1.

**Acceptance Criteria:**

- [ ] `.agro/tasks/tiered-nodes/evidence/phase-2-probe.md` records the image digest of the `ghcr.io/mifunedev/mifunetu` image that the probe ran.
- [ ] Under `docker run --init`, `phase-2-probe.md` records the output of `pgrep -a herdr` and `tmux ls` after the operator's shell exits.
- [ ] The probe records the sudo state of user `sandbox` from `/etc/sudoers.d/sandbox`, and the output of `id sandbox`, which lists the group `docker` (F4).
- [ ] The probe records the exit code of `agro --version` from `/home/sandbox/.agro/cli/current` with no network.
- [ ] The probe copies the home volume of one `agro-sbx-*` brain to a new volume, mounts the copy in a `mifunetu` container at `/home/sandbox`, and records `id`, `ls -la /home/sandbox`, and `agro --version` as user `sandbox` (ADR #1756 Decision 11). The probe never mounts the live volume.
- [ ] The probe records each command, each exit code, and the removal of each container and volume that the probe created.

### P2-US-002: Inventory the callers of the retired verbs and of retire items 4 to 6

**Description:** As the advisor, I want every caller of the retired verbs and of retire items 4 to 6 listed before any removal. No removal then breaks an unknown path.

**Depends on:** Phase 1.

**Acceptance Criteria:**

- [ ] `.agro/tasks/tiered-nodes/evidence/retire-inventory.md` lists each caller of the three boot modes, `/opt/agro-seed`, and `/opt/home-seed`, with `file:line`.
- [ ] The inventory lists each user of `agro-bootstrap.service`, `agro-env-generator.sh`, and the systemd VM image mode, with `file:line`.
- [ ] The inventory lists each caller of `agro sandbox` (`install`, `list`, and `upgrade`), `agro stop`, `agro logs`, and `agro ps` in code, tests, skills, docs, root `AGENTS.md`, and the scaffold, with `file:line`.
- [ ] The inventory lists each caller of `agro hands exec` and `agro hands fetch` in code, tests, skills, and docs, with `file:line`.
- [ ] The inventory marks each caller as replaceable by the named replacement, or as blocked with the reason.
- [ ] The inventory marks each caller of `agro hands exec` and `agro hands fetch` as blocked: `agro shell <hand> -- <cmd>` does not exist on v0.50.0 (`evidence/manual-review.md` § 1).
- [ ] The story removes nothing and changes no tracked file outside `.agro/tasks/tiered-nodes/`.

### P2-US-003: Show the tier and the next step in a banner

**Description:** As the operator, I want each node to print its tier and its next step at login. I then know what the node is without a lookup.

**Depends on:** Phase 1, P2-US-001.

**Acceptance Criteria:**

- [ ] Each banner prints four lines in this order: the name, the tier, the volume and its mount, and the next step.
- [ ] A login shell on a container with no `agro` prints the tier `sandbox`, the sandbox name, the line `volume: <SANDBOX_VOLUME value> → /home/sandbox (persists across recreate)`, and the step `npm i -g @mifune/agro`. If the node has no `node`, the banner prints the fallback `curl -fsSL https://mifune.dev/install.sh | sh` in its place.
- [ ] The sandbox home volume has the name of the sandbox and keeps that name through each tier and each recreate (OQ-8 A).
- [ ] `agro hands create` sets `SANDBOX_VOLUME` on the hand to the name of the hand home volume.
- [ ] A login shell on a node with `agro`, `sshd`, the network `agro-hands`, and no workspace prints the tier `hand`, the volume line, and the step `agro workspace create`.
- [ ] A node with `agro` but without `sshd` or `agro-hands` prints the tier `sandbox` and the step `agro hands create <name> --provider docker` (on the brain).
- [ ] A login shell on a node with a workspace, a harness, and the Docker socket prints the four lines of the brain banner below.
- [ ] The banner reads the volume name from `SANDBOX_VOLUME` (OQ-9 A). A test that unsets the variable gets the line `volume: unknown → /home/sandbox`.
- [ ] No banner prints an install URL other than `https://mifune.dev/install.sh`.
- [ ] The `mifunetu` stage passes `.agro/scripts/__tests__/mifunetu-image.test.ts`.
- [ ] On a sandbox where `npm i -g @mifune/agro` exits non-zero, npm writes only inside its prefix, and the next login banner still prints the tier `sandbox` and the install step.
- [ ] On a `mifunetu` node, `agro --version` prints no line `/etc/agro/sandbox is missing`. The CLI detects the node from `/etc/mifunetu-contract` (ADR #1756 Decision 12).
- [ ] A unit test covers each tier and a node with a missing harness.

Brain banner:

```text
name: <name>
tier: brain
volume: <SANDBOX_VOLUME value> → /home/sandbox (persists across recreate)
next: agro hands create <hand> --provider docker
```

### P2-US-004: Graduate a hand to a brain

**Description:** As the operator, I want one documented path from hand to brain so that a brain never needs a separate image.

Guard scope: K1.

**Depends on:** Phase 1, P2-US-001.

**Acceptance Criteria:**

- [ ] `agro hands recreate <hand> --docker-socket` (OQ-3 A) starts the container with the host Docker socket mounted and keeps the name and the volume.
- [ ] The recreate runs before any root install. When the recreate refuses, for example for a change outside `/home/sandbox` (`docs/lifecycle-commands.md:826-839`), the graduation exits 1 and mounts no socket.
- [ ] The container spec installs `cc-safety-net` and the hooks as root at each start, before the socket is usable (OQ-12 B). A later `agro hands recreate <hand>` exits 0.
- [ ] After the graduation, a write to a guard file as user `sandbox` without `sudo` exits non-zero.
- [ ] The graduation leaves `/etc/sudoers.d/sandbox` unchanged (OQ-2 B).
- [ ] The graduation adds the harness and workspace versions to `/home/sandbox/.agro/install-set.json` (Phase 1, OQ-10 A), and `agro hands list --json` shows the install set.
- [ ] `agro workspace create` and `agro harness install <harness>` complete on the graduated node.

### P2-US-005: Boot a brain without the agro image

**Description:** As the operator, I want a brain on the baselayer to keep Herdr and tmux sessions alive. Remote and unattended work then survives a disconnect.

**Depends on:** Phase 1, P2-US-001, P2-US-004.

**Acceptance Criteria:**

- [ ] On a brain started from `mifunetu` with `docker run --init`, `ps -p 1 -o comm=` prints `docker-init`.
- [ ] A Herdr server and a named tmux session stay alive after every client disconnects.
- [ ] After `docker restart <brain>` on the host, `tmux ls` in the brain lists each gateway session that it listed before the restart.
- [ ] With no network, a brain boot runs the cached CLI at `/home/sandbox/.agro/cli/current` in the home volume (OQ-13 A), and `agro --version` exits 0 (X1).
- [ ] VM image mode and ADR #1393 stay (OQ-7 A). The story changes no file of the systemd VM image mode.

### P2-US-008: Guard the update floor and the brain volume

**Description:** As the operator, I want `agro update` to keep the rollback, and I want no hand verb to delete a brain home. A bad update and a wrong destroy then stay recoverable.

Decisions: ADR #1756 E1, F1, G1.

**Depends on:** Phase 1.

**Acceptance Criteria:**

- [ ] `agro update --version 0.49.0` exits 1, prints the floor `0.50.0`, and changes no file under `~/.agro/` or `~/.local/bin/` (E1).
- [ ] `agro update --version 0.50.0` and later targets keep the Phase 1 behavior.
- [ ] `agro hands update <hand>` takes no target version and updates the hand to the brain version (F1). `agro hands update <hand> --version 0.50.0` exits 1 with an unknown-flag error.
- [ ] `agro hands destroy <name>` on a docker node with the Docker socket mount exits 1, names the volume, names `agro destroy <name>`, and removes no container and no volume (G1).
- [ ] `agro hands destroy <hand>` on a docker node without the socket mount keeps the current behavior and removes the hand volume.
- [ ] `agro destroy <name>` on a `mifunetu` brain removes the container and the home volume after the confirmation policy of `agro destroy`.
- [ ] Unit tests cover each criterion.

### P2-US-009: Create a brain from the host

**Description:** As the operator, I want one `agro` command on the host that creates a `mifunetu` brain. `agro` then stays the only lifecycle door after `agro sandbox install docker` retires.

Decision: ADR #1756 D2. Guard scope: K1.

**Depends on:** Phase 1, P2-US-001, P2-US-004.

**Acceptance Criteria:**

- [ ] On the host, `agro hands create --provider docker --name <brain> --docker-socket` starts `mifunetu` in host mode with the host Docker socket mounted, the home volume at `/home/sandbox`, and `docker-init` as PID 1.
- [ ] The command installs `agro` with the Phase 1 install and writes `/home/sandbox/.agro/install-set.json`.
- [ ] The container spec installs `cc-safety-net` and the hooks as root before the socket is usable (OQ-12 B). A write to a guard file as user `sandbox` without `sudo` exits non-zero.
- [ ] `agro shell <brain>` opens a login shell as user `sandbox`. `agro workspace create` and `agro harness install <harness>` complete in the brain, and the next login prints the brain banner.
- [ ] `agro hands list` on the host lists the brain.

### P2-US-010: Move an `agro-sbx-*` brain to `mifunetu` with its home volume

**Description:** As the operator, I want to move a brain from the `agro` image to `mifunetu` and keep its home. The retirement of `agro sandbox upgrade` then strands no brain.

Decision: ADR #1756 I1.

**Depends on:** P2-US-001, P2-US-008, P2-US-009.

**Acceptance Criteria:**

- [ ] `agro destroy <name> --keep-volume` removes a registry brain container and its registry entry, keeps its home volume, and exits 0. Without `--keep-volume`, `agro destroy` removes the volume, as before.
- [ ] `agro hands create --provider docker --name <name> --docker-socket --volume <volume>` mounts the existing volume at `/home/sandbox` and exits 0.
- [ ] `agro hands create --volume <volume>` exits 1 and creates no container when a container uses the volume.
- [ ] A test brain `agro-sbx-<test>` moves with the three steps of ADR #1756 Decision 11. Every file under `/home/sandbox` that the story wrote before the move has the same SHA-256 after the move.
- [ ] `.agro/tasks/tiered-nodes/evidence/phase-2-migration.md` records the test move: each command, each exit code, and the cleanup.
- [ ] The story does not move the operator brain `agro-sbx-local`.
- [ ] `external` (operator-owned, OQ-15 A): after the Phase 2 release, the operator runs the three host steps of ADR #1756 Decision 11 to move `agro-sbx-local`. This criterion does not block the acceptance of the story.

### P2-US-011: Retire `agro sandbox`, `stop`, `logs`, and `ps`

**Description:** As the operator, I want the old brain verbs removed in the same release as the new doors. The CLI then has one node lifecycle and no deprecation window.

Decision: ADR #1756 C.

**Depends on:** P2-US-002, P2-US-008, P2-US-009, P2-US-010.

**Acceptance Criteria:**

- [ ] `agro sandbox`, `agro sandbox install`, `agro sandbox list`, `agro sandbox upgrade`, `agro stop`, `agro logs`, and `agro ps` each exit 1 and print the door of the ADR #1756 Decision 10 table.
- [ ] `agro shell`, `agro restart`, `agro destroy`, and `agro compose config` keep their behavior.
- [ ] Each caller of P2-US-002 changes to its door in the same PR.
- [ ] Root `AGENTS.md` lifecycle steps 1 and 5 name `agro hands create --provider docker --docker-socket` and `agro hands list`.
- [ ] `git grep -nE 'agro (sandbox|stop|logs|ps)\b'` lists no caller outside `CHANGELOG.md`, `.agro/tasks/`, and the refusal text and its tests.
- [ ] `agro --help` lists no retired verb.
- [ ] A unit test covers each retired verb.
- [ ] A vitest guard fails each test that starts `docker`, `docker compose`, or `.agro/scripts/docker-compose.sh` without a stub. The guard applies to every vitest configuration of the repository. One deliberate unstubbed read-only call (`docker version`) proves the guard before any other test run.
- [ ] Each P2-US-011 test stubs each `docker`, compose, and process call. The advisor reads each new test before the first run.

### P2-US-012: Give every tier a good terminal from the first shell

**Description:** As an end user, I want a colored prompt and colored `ls` and `grep` output in the first shell of every node, before any agro install.

**Depends on:** P2-US-003.

**Acceptance Criteria:**

- [ ] The `mifunetu` stage ships a system zsh default that contains no agro string. The default sets a colored prompt with the user, the node name, the path, and the git branch. It reuses the prompt of `.agro/install/.zshrc` lines 1 to 39.
- [ ] The default sets `ls` and `grep` colors through `dircolors`. It sets `TERM=xterm-256color` and `COLORTERM=truecolor` only when they are unset.
- [ ] A user `~/.zshrc` overrides the default. The agro `.zshrc` (`.agro/install/.zshrc`) keeps the agro banner on a hand and on a brain.
- [ ] `mifunetu-image.test.ts` covers the new file and checks that it contains no agro string.
- [ ] Live: a login shell in a bare locally built `mifunetu` container shows the colored prompt. The evidence records the command and the output.

### P2-US-013: Install the guard with the agro CLI

**Description:** As an end user, I want the guard on each node from the first agro install, so I never install the guard as a separate step.

**Depends on:** P2-US-004.

**Acceptance Criteria:**

- [ ] Each agro-managed install of the agro CLI on a node installs the pinned `cc-safety-net` in user space together with the CLI: `agro hands create`, the user-space install path, and the brain path.
- [ ] The brain root guard install of P2-US-004 stays.
- [ ] The pin stays in one place. The existing drift test covers each install path.
- [ ] Unit tests cover each install path. Live: a test hand created with `agro hands create` has the guard after the create, with no separate step.

### P2-US-006: Record the docs and the changelog

**Description:** As a maintainer, I want the docs to describe the tiers so that agents and operators use one model.

**Depends on:** P2-US-002 to P2-US-005, P2-US-008 to P2-US-013.

The operator brief sets a stricter replay cap than OQ-14 A: at most 12 USD for each run, and at most two runs.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` names the four tiers of the Target model table, `agro hands recreate <hand> --docker-socket`, and `agro hands recreate` for the baselayer.
- [ ] `docs/lifecycle-commands.md` holds the door table of ADR #1756 Decision 10, the host brain command (P2-US-009), and the move of an `agro-sbx-*` brain (P2-US-010). The docs name no deprecation window (X6).
- [ ] `docs/lifecycle-commands.md` names the rollback floor `0.50.0` and the refusal of `agro hands destroy` for a brain.
- [ ] `CHANGELOG.md` names the change under `## [Unreleased]`.
- [ ] `.agro/tasks/tiered-nodes/evidence/phase-2-replay.md` records one sandbox-routing replay with its cost at or below 12 USD for each run (operator brief; OQ-14 A said 15 USD), or the line `no hashed file changed`.
- [ ] If a replay run goes above 12 USD, or a third run is needed, the replay stops, and the story fails.

### P2-US-007: Capture the manual review

**Description:** As the operator, I want a command transcript of each tier so that I can verify the model end to end.

**Depends on:** P2-US-001 to P2-US-006, P2-US-008 to P2-US-013.

**Acceptance Criteria:**

- [ ] `.agro/tasks/tiered-nodes/evidence/phase-2-manual-review.md` holds a transcript from a fresh hand name: create, the hand banner, `agro hands recreate <hand> --docker-socket`, the brain banner, and a `docker restart` that keeps the tmux sessions.
- [ ] The transcript shows `agro hands create --provider docker --name <brain> --docker-socket` on the host and the brain banner after the workspace and harness installs.
- [ ] The transcript shows each retired verb exit 1 with its door, `agro update --version 0.49.0` exit 1, and `agro hands destroy <brain>` exit 1.
- [ ] The story runs one read-only Docker check before it creates a container, and it removes each container and volume it creates.
- [ ] The transcript holds an end-user walkthrough from an empty `mifunetu` node to a brain. The walkthrough uses only released verbs. It uses a raw `docker run` only where the released CLI has no verb. The colored prompt (P2-US-012) and the guard (P2-US-013) are present from the first agro install.

## Summary

### Current state at `670c04c9`

- **F1.** One image, `ghcr.io/mifunedev/agro`, carries the brain. `.devcontainer/Dockerfile` builds it in four stages: `mifunetu` (line 1), `base` (line 98; the CLI at `/opt/agro` at lines 113-120), `home` (line 124), and `final` (line 179; seeds and systemd units, retire items 4 and 5).
- **F2.** `mifunetu` sets the npm prefix to `/home/sandbox/.local` on the home volume and puts the prefix first on `PATH` (`.devcontainer/Dockerfile:52-53,59`).
- **F3.** `mifunetu` gives user `sandbox` the rule `sandbox ALL=(ALL) ALL` (`.devcontainer/Dockerfile:63-64`).
- **F4.** `mifunetu` adds user `sandbox` to the group `docker` (`.devcontainer/Dockerfile:65`). With the host socket mounted, that group is root on the host.
- **F5.** `agro update` is an alias of `agro self-upgrade` (`.agro/cli/src/cli.ts:1269`). Phase 1 changes it to a staged update with rollback and a contract check.
- **F6.** `agro sandbox upgrade <name> --version X.Y.Z` recreates the container and stops every session inside it (`docs/lifecycle-commands.md:146-158`).
- **F7.** A docker hand already gets `agro` at create: `installAgro` runs `npm i -g @mifune/agro@<version>` as user `sandbox` (`.agro/cli/src/lib/hands/docker-provider.ts:724-731,751-752`). A docker hand has no socket mount: `git grep docker.sock 670c04c9 -- .agro/cli/src/lib/hands/docker-provider.ts` returns nothing. The hand runs only on the network `agro-hands` (`docs/lifecycle-commands.md:930-934`).
- **F8.** Measured: of the 12 releases from v0.38.0 to v0.49.0, 5 changed `.devcontainer/` or `.agro/install/`, and 7 changed neither. Method: `git diff --name-only <prev> <tag> -- .devcontainer .agro/install` for each pair of consecutive tags.

### Delivered by Phase 1

- The pinned and verified hand install, with `/home/sandbox/.agro/install-set.json`.
- The staged `agro update` in `/home/sandbox/.agro/cli/<version>/`, with `--version` and `--rollback`.
- `agro hands update <hand>`.
- The contract check: `agro.baselayerContract` in `.agro/cli/package.json` against `/etc/mifunetu-contract`, with the NEEDS-IMAGE refusal.

### Target model

One image, `mifunetu`, and four tiers:

| Tier | Composition | Docker inside |
|---|---|---|
| baselayer | `mifunetu` | no |
| sandbox | baselayer under docker | no |
| hand | sandbox + `agro` CLI | no |
| brain | hand + workspace + harness + host Docker socket | socket only |

Reach of each tier. The baselayer image reaches nothing.

| Tier | Host Docker | Network and egress | Other nodes over SSH | The brain |
|---|---|---|---|---|
| sandbox | no: no socket mount | the network that `docker run` gives; open egress unless the host filters it | no: no key and no host entry | no |
| hand | no: no socket mount (F7) | only `agro-hands` (F7), with reach to each service of the brain and of other hands (`docs/lifecycle-commands.md:941-943`); open egress | no: the hand runs `sshd` and accepts the brain; the hand holds no key to other nodes | yes, by the network column |
| brain | yes: the socket gives host root (F4) | its own network and `agro-hands`; a brain in egress mode has only an internal network and cannot run docker hands (`docs/lifecycle-commands.md:944-948`) | yes: `sandbox@agro-hand-<name>` on port 22 | itself |

A node moves up a tier by an install. The move to hand also needs `agro-hands`, `sshd`, and a home volume, which only `agro hands create` gives (F7). Without them, the brain has no SSH path to the node, and the banner prints tier `sandbox` (P2-US-003). The move to brain also needs a recreate, because a socket mount exists only at container create. The tiers that carry `agro`, hand and brain, upgrade in place with the staged `agro update` of Phase 1. A sandbox has no `agro` and changes only by graduation or a baselayer recreate. Only a baselayer change recreates the container, with `agro hands recreate`, which keeps the name and the volume. On failure, the recreate restores the old container and exits 1. A rerun restores an interrupted swap, and no path removes the volume (`docs/lifecycle-commands.md:840-855`, `.agro/cli/src/lib/hands/docker-provider.ts:815-872`).

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.devcontainer/Dockerfile` | stages `mifunetu`, `base`, `home`, `final` (F1) | today's brain image; the target keeps only `mifunetu` |
| `.agro/scripts/__tests__/mifunetu-image.test.ts:76` | forbidden strings, including `cc-safety-net` and `AGRO_` | keeps the baselayer free of agro |
| `.agro/cli/src/services/sandbox-upgrade.ts` | sandbox upgrade | the recreate path for the image |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `createDockerProvider`, `START_SCRIPT`, `ZSHRC_SEED_SCRIPT`, `HAND_PREFIX` | hand create, recreate, the socket mount, and the guard install at start |
| `.devcontainer/entrypoint.sh` | `uid_reconcile_step` | today's boot path |
| `.agro/cli/src/commands/sandbox.ts`, `sandbox-list.ts` | `agro sandbox` | retired by P2-US-011 |
| `.agro/cli/src/commands/lifecycle.ts` | `stop`, `logs`, `ps`, `runDestroy` | `stop`, `logs`, and `ps` retire (P2-US-011); `runDestroy` gains `--keep-volume` (P2-US-010) |
| `.agro/cli/src/commands/update.ts`, `self-upgrade.ts` | the staged update | the rollback floor (P2-US-008) |
| `.agro/cli/src/commands/hands.ts` | `runDestroy`, create options | the brain refusal (P2-US-008), `--docker-socket` and `--volume` on create (P2-US-009, P2-US-010) |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| login banner | new | prints the tier and the next step |
| `agro hands create` | changed | sets `SANDBOX_VOLUME` on the hand |
| `agro hands recreate <hand> --docker-socket` | changed | mounts the socket for a brain (OQ-3 A) |
| `agro workspace create` | changed | exists for host workspaces (`.agro/cli/src/cli.ts:147`); runs on a hand to make the brain workspace |
| `agro hands create --docker-socket` | new | on the host, creates a `mifunetu` brain (ADR #1756 D2, P2-US-009) |
| `agro hands create --volume <name>` | new | mounts an existing home volume; refuses a volume in use (I1, P2-US-010) |
| `agro hands destroy` | changed | refuses a node with the Docker socket mount (G1, P2-US-008) |
| `agro destroy --keep-volume` | new | removes a registry brain and keeps its home volume (I1, P2-US-010) |
| `agro update --version <X.Y.Z>` | changed | refuses a target below `0.50.0` (E1, P2-US-008) |
| `agro hands update` | unchanged | takes no target version (F1) |
| `agro sandbox`, `agro stop`, `agro logs`, `agro ps` | removed | each exits 1 and prints its door (C, P2-US-011); `agro sandbox upgrade` retires with `agro sandbox`, and `agro hands recreate` replaces it |

## Storage

- The CLI lives in the staged user-space install of Phase 1, under `/home/sandbox/.agro/cli/`.
- Each node records its install set in `/home/sandbox/.agro/install-set.json` (Phase 1, OQ-10 A). The graduation adds the harness and workspace versions (P2-US-004).
- The variable `SANDBOX_VOLUME` passes the name of the home volume to the banner (OQ-9 A).
- An offline boot uses the cached CLI at `/home/sandbox/.agro/cli/current` in the home volume (OQ-13 A).

## Architectural Decisions

- `mifunetu` is the only image for docker nodes and stays free of agro. ADR #1756 (accepted 2026-12-13) records this decision and resolves K2. The `agro` image stays only for VM image mode, and #1755 tracks its end of life.
- The home folder `/home/sandbox` is a named volume on every tier. A docker hand already uses the volume `agro-hand-<name>` for `/home/sandbox` (`docs/lifecycle-commands.md:779`, `.agro/cli/src/lib/hands/docker-provider.ts:469`). A brain keeps the volume of the hand that it graduated from.
- The home volume of a sandbox has the name of the sandbox and moves with that name through each tier and each recreate (OQ-8 A).
- Related decisions: #1393 (Compose init as PID 1), #1698 (docker hands), #1710 (node model), #1721 (`agro run` retired). RFC #1070 (`agro workspace`) is closed.

### Resolved decisions

| ID | Decision | Consequence |
|---|---|---|
| OQ-1 | A | A hand holds no credentials. Phase 1 delivers the hand install. |
| OQ-2 | B | The graduation keeps the `sudo` rule of user `sandbox` (F3). |
| OQ-3 | A | The socket flag is `--docker-socket`. |
| OQ-4 | A | Phase 1 delivers `agro hands update`. |
| OQ-5 | A | Phase 1 delivers `agro.baselayerContract` and `/etc/mifunetu-contract`. |
| OQ-6 | A | The console provider and `agro auth` stay. Console VMs join the tiers in a later task. |
| OQ-7 | A | VM image mode and #1393 stay. Retire item 5 drops. |
| OQ-8 | A | The sandbox home volume keeps the sandbox name through each tier. |
| OQ-9 | A | `SANDBOX_VOLUME` passes the volume name to the banner. |
| OQ-10 | A | `/home/sandbox/.agro/install-set.json` in the home volume (Phase 1). |
| OQ-11 | Phased | Phase 1, the narrow slice, comes first. Option A, the full tier model, follows as Phase 2. |
| OQ-12 | B | The container spec installs the guards at each start. The socket never runs unguarded. |
| OQ-13 | A | An offline boot uses the cached CLI in the home volume. No second image. |
| OQ-14 | A | The replay cap is 15 USD. |
| ADR-A | A1 | The operator accepted ADR #1756 as drafted (revision 2). |
| ADR-B | B1 | The `agro` image stays only for VM image mode. #1755 tracks its end of life. |
| ADR-C | no window | `agro sandbox`, `stop`, `logs`, and `ps` retire in one release with the new brain door (P2-US-011). |
| ADR-D | D2 | `agro hands create --provider docker --name <brain> --docker-socket` on the host creates a brain (P2-US-009). |
| ADR-E | E1 | `agro update` refuses a target below `0.50.0` (P2-US-008). |
| ADR-F | F1 | `agro hands update` takes no target. A hand follows the brain version. |
| ADR-G | G1 | `agro hands destroy` refuses a node with the Docker socket mount (P2-US-008). |
| ADR-H | H1 | The advisor revised this plan to the accepted decisions. |
| ADR-I | I1 | `agro destroy --keep-volume` and `agro hands create --docker-socket --volume <name>` move an `agro-sbx-*` brain (P2-US-010). |
| OQ-15 | A | The operator runs the three host steps of ADR #1756 Decision 11 to move `agro-sbx-local` after the Phase 2 release, at a time the operator picks. The move stops every Herdr pane, tmux session, and agent on `agro-sbx-local`, so no agent owns the move. |

### Council findings

A council of 5 found the full tier model net negative as drafted. Each decisive finding and its answer:

| # | Finding | Answer |
|---|---|---|
| K1 | A brain with the socket is host-root through the group `docker` (F4). The removal of `sudo` adds no host boundary. `cc-safety-net` is not a boundary: a Claude Code hook runs it, and `CC_SAFETY_NET_OFF=1` skips it (`.claude/settings.json:104`). | Accepted, and still applies to Phase 2. The operator trusts the socket. The guards reduce accidents only. The guards do not protect the host. |
| K2 | The Non-Goals of ADR #1710 exclude "Group C: retiring the agro image, superseding #1635, installing agro at boot on the brain, and VM image mode". ADR #1710 D3 option 2 already defines "Brain = mifunetu + agro@V + harness folder. Hand = mifunetu (--profile sandbox) or mifunetu + agro@V (--profile agro)", with an `installAgro(V)` contract that the brain adopts in group C. | Resolved. The operator accepted ADR #1756 on 2026-12-13. ADR #1756 is #1710 group C in part and supersedes #1635 for docker brains only. |
| K3 | Reproducibility drops from an image digest to runtime installs. The first boot depends on the network. | Accepted as cost. X1 and X2 carry the mitigations. |
| K4 | A narrow slice is net positive. | Phase 1 (`prd.md`) is the narrow slice. OQ-11: phased. |

### Consolidation: retire

Estimate from retire items 1, 3, 4, and 5: 3 boot modes, 3 CLI kinds, 2 registries, and 2 PID-1 models. Line counts: `git show 670c04c9:<file> | wc -l`; `sandbox.ts`, `sandbox-list.ts`, and `lifecycle.ts` are in `.agro/cli/src/commands/`.

| # | Retire | Replaced by | Removes | Risk |
|---|---|---|---|---|
| 1 | The separate sandbox system: the `agro sandbox` registry, `stop`, `restart`, `logs`, `ps`, `destroy`, `compose config`, the `docker-compose.sh` wrapper, and the 5 compose files | One node lifecycle under `agro hands` (or `agro node`). Brain and hand are docker nodes with roles. | `sandbox.ts` and `sandbox-list.ts` (358 lines), most of `lifecycle.ts` (497 lines), `.agro/cli/src/lib/registry.ts` (219 lines), `entrypoint.sh` (577 lines), `docker-compose.sh` (193 lines), the 5 compose files (135 lines), and the sandbox-or-hand name ambiguity in `agro shell` | Medium. The first brain starts from the host. |
| 2 | The `agro` image, `agro sandbox upgrade`, and the GHCR `latest` promotion | `mifunetu` only. Graduation by install. Baselayer refresh by `agro hands recreate`. | The `base`, `home`, and `final` stages (`.devcontainer/Dockerfile:98-210`), the image push and promote steps (`.github/workflows/release.yml:189-197`), `.agro/scripts/promote-release-latest.sh`, and `.agro/cli/src/services/sandbox-upgrade.ts` | High: K2 (the new ADR first) and K3. |
| 3 | Three CLI install kinds: npm global, standalone `install.sh`, and the refused image `/opt/agro` | The staged user-space CLI of Phase 1. The standalone `install.sh` stays only as the fallback for a node without `node`. | Part of `self-upgrade.ts`: the standalone branch, if the fallback wraps npm. | Low |
| 4 | Three boot modes: image-only `/opt/agro-seed`, `--checkout` bind, and local build with `--image` or `--no-build`, plus `/opt/home-seed` | `agro workspace create` clones onto any node | The seed copies (`.devcontainer/Dockerfile:188,201-204`) and the `--checkout`, `--image`, and `--no-build` options of `agro sandbox install` (`docs/lifecycle-commands.md:35`) | Medium (X1). |
| 5 | Two PID-1 models: Compose init, and the systemd VM image mode (`agro-bootstrap.service`, `agro-env-generator.sh`, ADR #1393) | Dropped (OQ-7 A). VM image mode and #1393 stay. | Nothing. | None. |
| 6 | `agro hands exec` and `agro hands fetch` (`.agro/cli/src/commands/hands.ts:1751-1752`), which overlap `agro shell` over SSH | `agro shell <hand> -- <cmd>` and `scp` over the same `sshDest` | `runExec` and `runFetch` (`.agro/cli/src/commands/hands.ts:1234-1311`) and their dispatch | Low. Check the callers first (P2-US-002). |

Phase 2 scope of each retire item (ADR #1756):

- Item 1: Phase 2 retires `agro sandbox`, `stop`, `logs`, and `ps` (P2-US-011). `restart`, `destroy`, `compose config`, the registry, `docker-compose.sh`, and the compose files stay for a later plan.
- Item 2: out of scope. The `agro` image stays for VM image mode, and #1755 tracks its end of life. `agro sandbox upgrade` retires with `agro sandbox`.
- Item 6: blocked. `agro shell <hand> -- <cmd>` does not exist on v0.50.0 (`evidence/manual-review.md` § 1).

Keep these boundaries:

- The egress proxy limits the network reach of a node.
- The root-owned safety net stops accidental guard edits by user `sandbox`.
- The exe.dev provider runs hands off the host.
- The brain-only Docker socket keeps host root out of sandboxes and hands.
- `sshd` on hands is the only channel from the brain to a hand.

The model keeps 4 paths:

- BOOT: on the host, `agro hands create --provider docker --name <brain> --docker-socket`, then `agro shell <brain>`, `agro workspace create`, and `agro harness install`. The result is a brain (ADR #1756 D2). A raw `docker run` is not an operator path.
- HANDS: `agro hands create`, `list`, `shell`, `describe`, `pause`, `resume`, `recreate`, `update`, and `destroy`, over docker and exe.dev.
- UPGRADE: the staged `agro update` of Phase 1 on a hand or a brain. `agro hands recreate` for the baselayer.
- GUARD: the container spec installs the safety net and egress as root at each start (OQ-12 B). The `sudo` rule stays (OQ-2 B). Trust: K1.

### Efficiencies and drawbacks

Each figure comes from v0.49.0.

| # | Efficiency | Basis |
|---|---|---|
| E2 | One image for each release in place of two (`agro` and `mifunetu`), and no `latest` promotion step. | Image count: measured. Release time saved: unmeasured. |
| E3 | Less code. About 1.5k to 2k lines are retire candidates: the files that retire items 1 and 3 name. | Line counts: measured. Removable share: estimated. |
| E4 | The test surface goes from about 3 × 3 × 2 × 2 = 36 combinations (the retire estimate) to 4 success paths. | Estimated |
| E5 | One baselayer upgrade path for every tier (Target model). | Estimated (design property) |
| E6 | Docker nodes and exe.dev nodes use the same tier model. | Estimated (design property) |
| E7 | Each node describes itself in its banner (P2-US-003), so operators and agents take fewer wrong turns. | Unmeasured |

Phase 1 delivers E1: most upgrades recreate no container (F8).

| # | Drawback | Basis | Mitigation | Story |
|---|---|---|---|---|
| X1 | The first boot is slower and needs the network for npm, `git clone`, and the harness install. An offline or air-gapped boot fails (K3). | Unmeasured; P2-US-001 measures | The cached CLI in the home volume (OQ-13 A). | P2-US-005 |
| X2 | One image digest no longer fixes the state of a node (K3). | Estimated | The recorded install set, which `agro hands list --json` shows. | P2-US-004 |
| X4 | Host root (K1). | Measured (F4) | Accepted (K1). | P2-US-004 |
| X6 | Migration cost and breaking changes: existing `agro-sbx-*` brains, the `agro sandbox`, `stop`, `logs`, and `ps` verbs, the docs, and the tests. | Estimated | No deprecation window (ADR #1756 C). The verbs retire in one release with the host brain door and the brain move. | P2-US-009, P2-US-010, P2-US-011 |
| X7 | An edit to `docs/lifecycle-commands.md` or `.agro/skills/hands/SKILL.md` changes a hashed file. That change needs a paid sandbox-routing re-record for each round. | Measured: 9.94 USD observed in PR #1748 | One replay at the end, capped at 15 USD. | P2-US-006 |
| X9 | Graduation from hand to brain needs a recreate to add the socket. The recreate refuses container changes outside `/home/sandbox`. | Measured (`docs/lifecycle-commands.md:826-839`) | The guards install at each start (OQ-12 B), and the graduation refuses when the recreate refuses. | P2-US-004 |

Phase 1 carries X3, X5, X8, and X10.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | banner adds no forbidden string | P2-US-003 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | `SANDBOX_VOLUME` at create, socket at graduation, guard install at each start, later recreate exits 0 | P2-US-003, P2-US-004 |
| `<banner test file>` | each tier, missing harness, unset `SANDBOX_VOLUME`, no marker warning on `mifunetu` | P2-US-003 |
| `<update test file>` | target below `0.50.0` exits 1 and changes no file | P2-US-008 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | destroy refuses a socket node; create with `--docker-socket` on the host; create with `--volume`, and refusal of a volume in use | P2-US-008, P2-US-009, P2-US-010 |
| `<lifecycle test file>` | `agro destroy --keep-volume` keeps the volume; each retired verb exits 1 and prints its door | P2-US-010, P2-US-011 |

## Design Principles

- One image. Tiers come from installs, not images.
- Each node states its own tier.
- Phase 2 reuses the update path of Phase 1 and adds no second update path.

## Out of Scope

- The work of Phase 1: the pinned and verified install, the staged update with rollback, `agro hands update`, and the contract check.
- exe.dev and console VMs as baselayers (OQ-6 A, a later task).
- The move of the operator brain `agro-sbx-local`. P2-US-010 delivers and tests the move on a test brain. The operator runs the move on the host after the release (OQ-15 A).
- The rest of retire item 1: `agro restart`, `agro compose config`, the registry, `docker-compose.sh`, and the compose files.
- Retire item 2 (#1755), and retire items 3, 4, and 6. Each removal needs its own approved plan after P2-US-002 lists the callers.
- The network per brain (#1710 D2).
- Retire item 5 (OQ-7 A).
- The `agro --help` omission of `describe` and `recreate` (`.agro/cli/src/cli.ts:148`, `.agro/cli/src/command-table.ts:13`).

## Open Questions

None.

## Acceptance Criteria

- [x] `external`: Phase 1 merges (PR #1753, v0.50.0), and the operator accepts ADR #1756 (2026-12-13).
- [x] `external`: the operator approves the implementation of this plan before P2-US-001 starts (OP-1, 2026-12-13).
- [ ] One release ships P2-US-009, P2-US-010, and P2-US-011 together. No release removes a verb without its door.
- [ ] Each story passes its criteria.
- [ ] Each node prints its tier at login.
- [ ] A hand graduates to a brain with `agro hands recreate <hand> --docker-socket` and keeps its name and its volume.

## Lessons

- **Incident: an unstubbed test stopped the operator brain twice.** A worker's draft `retired-verbs.test.ts` ran the real `agro stop` inside `agro-sbx-local` at 07:43:54Z and 07:47:25Z on 2026-12-14. The advisor had not read the test before it ran. The fix is twofold. The vitest Docker guard (`8cf73399`) sets `DOCKER_HOST` to a dead socket, sets `DOCKER_CONFIG`, and puts a `docker` shim that exits 97 first on `PATH`. The advisor reads each new or changed test before its first run (two-phase rule). Keep both.
- **Guard-rule violation (step 0).** After the operator-only path guard blocked a `git grep`, the worker ran a narrower `git grep`. A guard block allows only the remedy that the guard names. Every later worker prompt said so.
- **Wave-1 workarounds.** Workers on P2-US-001 and P2-US-002 ran guard-blocked heredoc content from scratch script files (evidence only, no tracked effect). The worker rules were tightened at `0a86e9db`.
- **Chunk C `sed -i` slip.** After a heredoc block, the P2-US-011 chunk C worker made some edits with `sed -i` in place of the Edit tool. The supervisor ruled that it stands as disclosed.
- **Live read of the operator hand.** The P2-US-004 worker ran `agro hands list --json` as a pre-check. It ran a read-only `cat` inside `agro-hand-mifune`. The worker rules now forbid a live `agro hands list` with the docker provider.
- **Brain cleanup path.** `agro hands destroy` refuses a node with the Docker socket, and `agro destroy` refuses in a sandbox. The test cleanup used `docker rm -f` and `docker volume rm` on the worker's own `p2tm` resources only.
- **CI shellcheck glob gap.** The CI shellcheck glob does not cover every shell file that the change touches (R3). Run shellcheck on the changed files directly.
- **Gateway state (P2-US-005).** `gateway.sh --stop` keeps its state file, so a stopped gateway returns at the next start (the agro image behaves the same). An offline brain recreate fails at the guard npm install and rolls back. The openclaw state names the session `client-slack-openclaw`, but the real session is `client-openclaw`.
- **Advisor guard blocks.** The advisor hit CC Safety Net blocks on a heredoc in a command group and on note text (container-inspect, jq env). The remedy used was the Edit tool each time.
- **validate-agro rows not executed.** R05 and R15 were rewritten to `agro hands create`. They did not run on a provider VM in this task.
- **Rollback leaves a dangling guard link.** After `agro update --rollback` to a version before 0.51.0, `~/.local/bin/cc-safety-net` points to a missing file until the next `agro update`. A brain keeps its root guard. `docs/lifecycle-commands.md` states the caveat.
- **P2-US-007 guard blocks.** One block said to simplify the command; the worker ran plain literal commands. One block refused a read of `~/.ssh`; the worker did not retry. The `known_hosts` lines that `agro hands exec` added remain.
- **Provider default.** This brain's `hands.provider` is `console`, so every hands verb in the test runs needs `--provider docker`.
- **Image pull is tied to the CLI version.** `agro hands create` pulls `mifunetu:<cli version>` with no override. A branch CLI cannot show image-side changes on a CLI-created node before the release. Plan an image-side proof method before the work starts.
- **Code review found a banner step that fails.** The banner `next:` line named `agro hands create <hand>`, but `hands create` takes `--name`. Test each printed command against its parser. Fixed in `d4e5587e` with the guard `--ignore-scripts`, the 180 s brain sshd wait, the socket endpoint refusal, and the install-set removal on `harness uninstall`.
- **A brain start needs the npm registry.** The root guard install at each start (OQ-12 B) fails without registry access, and the recreate rolls back. The baselayer stays free of agro, so the guard is not in the image. The 180 s wait covers a slow registry, not an absent one.
- **Worker rules and the assignment disagreed on push.** `worker-rules.md` says "never push", but the repair and replay assignments said to push. The workers followed the assignment. Align the rules file with the advisor cadence in the next task.
- **Replay cost.** Phase 2 ran one replay: 17 of 17 matched, 10.1073 USD against the 12 USD cap.

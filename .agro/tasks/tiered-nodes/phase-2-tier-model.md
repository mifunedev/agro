# PRD: Tiered nodes — Phase 2: tier model

Status: BLOCKED on Phase 1. Phase 2 starts after Phase 1 (`prd.md`) merges and the operator accepts a new ADR that supersedes #1635 (K2).

Goal: every node runs the one `mifunetu` image, gains its tier by installs, and states its tier at login.

Phase 1 (`prd.md`) delivers the pinned and verified install, the staged `agro update` with rollback, `agro hands update`, and the baselayer contract check. Phase 2 builds on Phase 1 and does not repeat that work.

This plan is ADR #1710 group C, which ADR #1710 excludes as a non-goal (K2). The new ADR resolves K2 before any Phase 2 story starts.

## User Stories

### P2-US-001: Probe the baselayer as every tier

**Description:** As the advisor, I want measurements of a `mifunetu` container in each tier so that each design story starts from facts.

**Depends on:** Phase 1.

**Acceptance Criteria:**

- [ ] `.agro/tasks/tiered-nodes/evidence/phase-2-probe.md` records the image digest of the `ghcr.io/mifunedev/mifunetu` image that the probe ran.
- [ ] Under `docker run --init`, `phase-2-probe.md` records the output of `pgrep -a herdr` and `tmux ls` after the operator's shell exits.
- [ ] The probe records the sudo state of user `sandbox` from `/etc/sudoers.d/sandbox`, and the output of `id sandbox`, which lists the group `docker` (F4).
- [ ] The probe records the exit code of `agro --version` from `/home/sandbox/.agro/cli/current` with no network.
- [ ] The probe records each command, each exit code, and the removal of each container and volume that the probe created.

### P2-US-002: Inventory the callers of retire items 4 to 6

**Description:** As the advisor, I want every caller of retire items 4 to 6 listed before any removal. No removal then breaks an unknown path.

**Depends on:** Phase 1.

**Acceptance Criteria:**

- [ ] `.agro/tasks/tiered-nodes/evidence/retire-inventory.md` lists each caller of the three boot modes, `/opt/agro-seed`, and `/opt/home-seed`, with `file:line`.
- [ ] The inventory lists each user of `agro-bootstrap.service`, `agro-env-generator.sh`, and the systemd VM image mode, with `file:line`.
- [ ] The inventory lists each caller of `agro hands exec` and `agro hands fetch` in code, tests, skills, and docs, with `file:line`.
- [ ] The inventory marks each caller as replaceable by the named replacement, or as blocked with the reason.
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

### P2-US-006: Record the docs and the changelog

**Description:** As a maintainer, I want the docs to describe the tiers so that agents and operators use one model.

**Depends on:** P2-US-002 to P2-US-005.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` names the four tiers of the Target model table, `agro hands recreate <hand> --docker-socket`, and `agro hands recreate` for the baselayer.
- [ ] `docs/lifecycle-commands.md` names the deprecation window of the accepted ADR, in which `agro sandbox`, `stop`, `logs`, and `ps` alias to the node verbs (X6).
- [ ] `CHANGELOG.md` names the change under `## [Unreleased]`.
- [ ] `.agro/tasks/tiered-nodes/evidence/phase-2-replay.md` records one sandbox-routing replay with its cost at or below 15 USD (OQ-14 A), or the line `no hashed file changed`.
- [ ] If the replay cost goes above 15 USD, the replay stops, and the story fails.

### P2-US-007: Capture the manual review

**Description:** As the operator, I want a command transcript of each tier so that I can verify the model end to end.

**Depends on:** P2-US-001 to P2-US-006.

**Acceptance Criteria:**

- [ ] `.agro/tasks/tiered-nodes/evidence/phase-2-manual-review.md` holds a transcript from a fresh hand name: create, the hand banner, `agro hands recreate <hand> --docker-socket`, the brain banner, and a `docker restart` that keeps the tmux sessions.
- [ ] The story runs one read-only Docker check before it creates a container, and it removes each container and volume it creates.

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

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| login banner | new | prints the tier and the next step |
| `agro hands create` | changed | sets `SANDBOX_VOLUME` on the hand |
| `agro hands recreate <hand> --docker-socket` | changed | mounts the socket for a brain (OQ-3 A) |
| `agro workspace create` | changed | exists for host workspaces (`.agro/cli/src/cli.ts:147`); runs on a hand to make the brain workspace |
| `agro sandbox upgrade` | unchanged | stays in this plan; retires only when retire item 2 runs (out of scope); the recreate path then replaces it |

## Storage

- The CLI lives in the staged user-space install of Phase 1, under `/home/sandbox/.agro/cli/`.
- Each node records its install set in `/home/sandbox/.agro/install-set.json` (Phase 1, OQ-10 A). The graduation adds the harness and workspace versions (P2-US-004).
- The variable `SANDBOX_VOLUME` passes the name of the home volume to the banner (OQ-9 A).
- An offline boot uses the cached CLI at `/home/sandbox/.agro/cli/current` in the home volume (OQ-13 A).

## Architectural Decisions

- `mifunetu` stays the only image and stays free of agro. The new ADR that supersedes #1635 records this decision before Phase 2 starts (K2).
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

### Council findings

A council of 5 found the full tier model net negative as drafted. Each decisive finding and its answer:

| # | Finding | Answer |
|---|---|---|
| K1 | A brain with the socket is host-root through the group `docker` (F4). The removal of `sudo` adds no host boundary. `cc-safety-net` is not a boundary: a Claude Code hook runs it, and `CC_SAFETY_NET_OFF=1` skips it (`.claude/settings.json:104`). | Accepted, and still applies to Phase 2. The operator trusts the socket. The guards reduce accidents only. The guards do not protect the host. |
| K2 | The Non-Goals of ADR #1710 exclude "Group C: retiring the agro image, superseding #1635, installing agro at boot on the brain, and VM image mode". ADR #1710 D3 option 2 already defines "Brain = mifunetu + agro@V + harness folder. Hand = mifunetu (--profile sandbox) or mifunetu + agro@V (--profile agro)", with an `installAgro(V)` contract that the brain adopts in group C. | Accepted. This plan is ADR #1710 group C. The operator accepts a new ADR that supersedes #1635 before Phase 2 starts. |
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

Keep these boundaries:

- The egress proxy limits the network reach of a node.
- The root-owned safety net stops accidental guard edits by user `sandbox`.
- The exe.dev provider runs hands off the host.
- The brain-only Docker socket keeps host root out of sandboxes and hands.
- `sshd` on hands is the only channel from the brain to a hand.

The model keeps 4 paths:

- BOOT: on the host, `docker run mifunetu` with the socket, then install `agro`, then `agro workspace create`, then `agro harness install`. The result is a brain.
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
| X6 | Migration cost and breaking changes: existing `agro-sbx-*` brains, the `agro sandbox`, `stop`, `logs`, and `ps` verbs, the docs, and the tests. | Estimated | The deprecation window of the new ADR and the later migration plan. | P2-US-006 |
| X7 | An edit to `docs/lifecycle-commands.md` or `.agro/skills/hands/SKILL.md` changes a hashed file. That change needs a paid sandbox-routing re-record for each round. | Measured: 9.94 USD observed in PR #1748 | One replay at the end, capped at 15 USD. | P2-US-006 |
| X9 | Graduation from hand to brain needs a recreate to add the socket. The recreate refuses container changes outside `/home/sandbox`. | Measured (`docs/lifecycle-commands.md:826-839`) | The guards install at each start (OQ-12 B), and the graduation refuses when the recreate refuses. | P2-US-004 |

Phase 1 carries X3, X5, X8, and X10.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | banner adds no forbidden string | P2-US-003 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | `SANDBOX_VOLUME` at create, socket at graduation, guard install at each start, later recreate exits 0 | P2-US-003, P2-US-004 |
| `<banner test file>` | each tier, missing harness, unset `SANDBOX_VOLUME` | P2-US-003 |

## Design Principles

- One image. Tiers come from installs, not images.
- Each node states its own tier.
- Phase 2 reuses the update path of Phase 1 and adds no second update path.

## Out of Scope

- The work of Phase 1: the pinned and verified install, the staged update with rollback, `agro hands update`, and the contract check.
- exe.dev and console VMs as baselayers (OQ-6 A, a later task).
- A migration of existing `agro-sbx-*` brains.
- The removal of retire items 1 to 4 and 6. Each removal needs its own approved plan after P2-US-002 lists the callers.
- Retire item 5 (OQ-7 A).
- The `agro --help` omission of `describe` and `recreate` (`.agro/cli/src/cli.ts:148`, `.agro/cli/src/command-table.ts:13`).

## Open Questions

None.

## Acceptance Criteria

- [ ] `external`: Phase 1 merges, and the operator accepts the new ADR that supersedes #1635, before P2-US-001 starts.
- [ ] Each story passes its criteria.
- [ ] Each node prints its tier at login.
- [ ] A hand graduates to a brain with `agro hands recreate <hand> --docker-socket` and keeps its name and its volume.

## Lessons

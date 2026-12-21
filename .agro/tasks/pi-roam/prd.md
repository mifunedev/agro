# PRD: Pi Roam harness support

Status: DRAFT

## User Stories

### US-001: Probe Pi Roam in a fresh sandbox container

**Description:** As the advisor, I want a credential-free probe of the upstream Pi Roam installer in a fresh AGRO sandbox container. Later stories then use measured runtime facts instead of assumptions.

**Acceptance Criteria:**

- [ ] A probe script runs inside a fresh AGRO Debian Trixie sandbox container as user `sandbox` with no API keys, tokens, or `.env` files.
- [ ] The probe runs `curl -fsSL https://pi.dev/roam/install.sh | XDG_DATA_HOME="/home/sandbox/.local/share" sh -s -- --yes --no-enroll` and exits 0.
- [ ] The probe records the exact path from `command -v pi-roam`, confirming that the binary resolves under `/home/sandbox/.local/bin/pi-roam`.
- [ ] The probe records stdout, stderr, and exit code from `pi-roam --version`. The probe notes whether stdout matches `v?[0-9]+([.][0-9]+)+` in `.github/workflows/sandbox-compatibility.yml`.
- [ ] The probe records `pi-roam --help`, the default bind address, and the default port `<pi-roam-port>`. The probe also records whether `pi-roam` stays in the foreground or forks a background daemon.
- [ ] The probe checks whether `pi-roam` reads skills from `.agents/skills/` or only from `.pi/skills/`.
- [ ] The probe confirms `pi-env` skips Radius enrollment when `--no-enroll` runs.
- [ ] The probe records total disk usage of `/home/sandbox/.local/share/pi/install`.
- [ ] The probe runs `curl -fsSL https://pi.dev/roam/install.sh | XDG_DATA_HOME="/home/sandbox/.local/share" sh -s -- --uninstall --yes` and confirms that `command -v pi-roam` exits 1 while `/home/sandbox/.local/share/pi/pis` and `/home/sandbox/.config/pi/server` stay on disk.
- [ ] `.agro/tasks/pi-roam/evidence/probe.md` records every command, output, and exit code from the probe.

### US-002: Add Pi Roam to the harness catalog

**Description:** As an operator, I want `agro harness install pi-roam` to install and remove Pi Roam through the harness door. Pi Roam then lives in the sandbox home without Radius enrollment.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/lib/harnesses/catalog.ts` adds one entry with `id: "pi-roam"`, `title: "Pi Roam"`, `binary: "pi-roam"`, `installUser: "sandbox"`, `kind: "installable"`, and `docsPath: "docs/harnesses/pi-roam.md"`.
- [ ] The entry `installArgv` uses `["bash", "-lc", ...]` with `HARNESS_PREFIX_TOKEN`, runs `https://pi.dev/roam/install.sh` with `--yes --no-enroll` and `XDG_DATA_HOME="{{prefix}}/share"`, and links or confirms `{{prefix}}/bin/pi-roam`.
- [ ] The entry `verifyArgv` runs the verified version check from US-001 (`["pi-roam", "--version"]` or the measured equivalent).
- [ ] The entry `uninstallArgv` stops running Pi Roam instances and removes `{{prefix}}/bin/pi-roam` and `{{prefix}}/share/pi/install` without deleting `~/.local/share/pi/pis` or `~/.config/pi/server`.
- [ ] `.agro/cli/src/__tests__/harness-catalog.test.ts` adds `pi-roam` to the installable list, the shipped-argv table, the host-prefix test list, and one `toMatchObject` registration test.
- [ ] If US-001 shows `pi-roam --version` fails `v?[0-9]+([.][0-9]+)+`, `.github/workflows/sandbox-compatibility.yml` handles `<version-format>` without weakening checks on other harnesses.
- [ ] `pnpm test` exits 0.
- [ ] `pnpm typecheck` exits 0.

### US-003: Document Pi Roam and update catalog indexes

**Description:** As an operator, I want complete Pi Roam documentation and catalog links. I can then install, run, reach remotely, and remove Pi Roam safely.

**Acceptance Criteria:**

- [ ] `docs/harnesses/pi-roam.md` holds these sections in order: Install, Uninstall, Running Pi Roam, Remote access, Egress and security, Coexistence with Pi CLI, References.
- [ ] The Install section names `agro harness install pi-roam`, notes the Alpha status, and names the glibc Linux requirement (`x64` and `arm64`). The section also states that `--no-enroll` skips Radius enrollment.
- [ ] The Uninstall section names `agro harness uninstall pi-roam`, states that `~/.local/share/pi/pis` and `~/.config/pi/server` stay on disk, and gives the manual cleanup command for both directories.
- [ ] The Running Pi Roam section gives the verified start, status, list, restart, and stop commands from US-001. If Pi Roam runs in the foreground, the section specifies the `agent-pi-roam` tmux session.
- [ ] The Remote access section states that Pi Roam binds to container loopback (`127.0.0.1:<pi-roam-port>`) with no published host port. The section documents SSH/VS Code forwarding, Tailscale Serve, `/cloudflared <pi-roam-port>` with a public bearer-URL warning, and opt-in Radius enrollment (`curl -fsSL https://pi.dev/roam/install.sh | sh -s -- --machine`).
- [ ] The Egress and security section lists `pi.dev`, `dl.earendil.com`, and optional `radius.pi.dev` for `access.egressAllow` in `agro.json`. The section warns that Pi Roam plugins and agents with "Work on This device" run shell commands inside the sandbox.
- [ ] The Coexistence with Pi CLI section compares `pi` paths (`~/.pi/agent/`, `.pi/settings.json`) against `pi-roam` paths (`~/.local/share/pi/install/`, `~/.local/share/pi/pis/`, `~/.config/pi/server/`, `~/.config/pi/plugins/`). The section also records the US-001 skill-discovery result.
- [ ] `docs/harnesses/overview.md` adds **Pi Roam** to the install sentence, the Supported agents table, the Verifying installation block, and the Authentication list.
- [ ] `docs/harnesses/pi.md` adds a cross-link to `[Pi Roam](./pi-roam.md)` for browser and multiplayer server use.
- [ ] `docs/README.md` adds `[Pi Roam](harnesses/pi-roam.md)` under `## Harnesses`.
- [ ] `README.md` adds a `| [Pi Roam](docs/harnesses/pi-roam.md) | \`pi-roam\` | Install on demand |` row to the harness table.
- [ ] `docs/connecting.md` adds `## Reach Pi Roam` covering loopback `127.0.0.1:<pi-roam-port>`, VS Code/SSH forwarding, Tailscale Serve, `/cloudflared <pi-roam-port>`, and opt-in Radius. If US-001 shows foreground tmux use, `docs/connecting.md` also adds `agent-pi-roam` to the `agent-` tmux row.
- [ ] `docs/security-considerations.md` notes in the egress allowlist section that Pi Roam adds `pi.dev`, `dl.earendil.com`, and optional `radius.pi.dev` via `access.egressAllow` and links `docs/harnesses/pi-roam.md`.
- [ ] `CHANGELOG.md` adds one `### Added` entry under `## [Unreleased]` for Pi Roam.
- [ ] `git diff origin/development -- docs/lifecycle-commands.md` prints nothing, because `sandbox-routing.test.ts` hashes `docs/lifecycle-commands.md`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/harnesses/pi-roam.md` exits 0.
- [ ] `pnpm test` exits 0.

### US-004: Record manual review evidence in a fresh sandbox

**Description:** As a reviewer, I want a command transcript of the task-branch `agro harness install pi-roam` lifecycle from fresh state so that merge review has observed evidence before approval.

**Acceptance Criteria:**

- [ ] A fresh-state sandbox run builds the task-branch CLI and verifies `command -v pi-roam` exits 1 before installation.
- [ ] Running `agro harness install pi-roam` as user `sandbox` exits 0 and places `pi-roam` at `/home/sandbox/.local/bin/pi-roam`.
- [ ] Running `agro harness status pi-roam --json` exits 0 and reports `"installed": true` and `"location": "sandbox"`.
- [ ] Before starting Pi Roam, the run checks port `<pi-roam-port>` is free.
- [ ] Starting Pi Roam with the US-001 command listens on `127.0.0.1:<pi-roam-port>`, and stopping Pi Roam exits 0.
- [ ] Running `agro harness uninstall pi-roam` exits 0, `command -v pi-roam` exits 1, and `~/.local/share/pi/pis` and `~/.config/pi/server` stay intact if created.
- [ ] The run passes no API keys, tokens, or `.env` files into the sandbox, and leaves `git status --porcelain` unchanged in `/home/sandbox/harness`.
- [ ] `.agro/tasks/pi-roam/evidence/manual-review.md` records each command, its stdout/stderr excerpt, and its exit status.

## Summary

AGRO installs optional agent harnesses through one catalog in `.agro/cli/src/lib/harnesses/catalog.ts`. The `agro harness install <id>` command runs the catalog `installArgv` as user `sandbox` into `/home/sandbox/.local`, persisting across container recreates in the `workspace` volume.

Pi Roam (`https://pi.dev/roam`, Alpha) is Earendil's self-hosted agentic operating system built on Pi Durable. The official Linux installer at `https://pi.dev/roam/install.sh` supports glibc `linux-x64` and `linux-arm64`, downloads a bundled Node runtime, Pi Roam server build, and `pi-env` binaries from `https://dl.earendil.com/pi-roam/stable/manifest.json` into `${XDG_DATA_HOME:-$HOME/.local/share}/pi/install`, and links `~/.local/bin/pi-roam`. Passing `--yes --no-enroll` runs non-interactively and skips Radius machine enrollment.

This plan adds `pi-roam` to `HARNESS_CATALOG` as an installable harness. A mandatory probe story (`US-001`) measures version output, port, daemon behavior, and skill discovery on Debian Trixie first.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/harnesses/catalog.ts` | `HARNESS_CATALOG`, `resolveInstallArgv`, `resolveUninstallArgv` | Registers `pi-roam` install, verify, and uninstall commands |
| `.agro/cli/src/commands/harness.ts` | `runHarnessInstall`, `runHarnessUninstall`, `runHarnessStatus` | Runs catalog commands and manages sandbox install markers |
| `.agro/cli/src/__tests__/harness-catalog.test.ts` | `HARNESS_CATALOG` test suite | Pins installable IDs, argv shapes, user prefix, and docs paths |
| `.github/workflows/sandbox-compatibility.yml` | `optional-harness-install` job | Installs every `installable` harness and checks binary path and version |
| `docs/harnesses/pi-roam.md` | New guide | Documents install, runtime, remote access, egress, and security |
| `docs/harnesses/overview.md` | Install sentence, Supported agents, Verify, Auth | Lists Pi Roam beside Pi CLI and T3 Code |
| `docs/harnesses/pi.md` | Cross-link | Points Pi CLI readers to Pi Roam |
| `docs/README.md` | `## Harnesses` index | Links `harnesses/pi-roam.md` |
| `README.md` | Harness table | Adds the `pi-roam` install-on-demand row |
| `docs/connecting.md` | `## tmux session names`, `## Reach Pi Roam` | Documents loopback port, forwarding, Tailscale, Cloudflared, and opt-in Radius |
| `docs/security-considerations.md` | Egress allowlist section | Notes `access.egressAllow` hosts for Pi Roam without widening defaults |
| `CHANGELOG.md` | `## [Unreleased]` | Records the user-facing addition |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro harness list` / `status` | Extended | Adds `pi-roam` row (`kind: "installable"`, `binary: "pi-roam"`) |
| `agro harness install pi-roam` | Extended | Installs or upgrades Pi Roam non-interactively with `--yes --no-enroll` |
| `agro harness uninstall pi-roam` | Extended | Stops Pi Roam and removes binary and install folder while keeping Pi data |
| `docs/harnesses/pi-roam.md` | Added | Operator guide for Pi Roam in AGRO sandboxes and Linux hosts |
| `docs/harnesses/overview.md`, `docs/harnesses/pi.md`, `docs/README.md`, `README.md` | Extended | Harness catalog indexes, verification commands, and auth summaries |
| `docs/connecting.md`, `docs/security-considerations.md` | Extended | Remote access (`## Reach Pi Roam`) and opt-in `access.egressAllow` guidance |

## Storage

Pi Roam keeps all files inside the user's home directory, which maps to the persistent `workspace` Docker volume (`/home/sandbox`) in the sandbox:

- Binary symlink: `~/.local/bin/pi-roam`
- Managed install tree (bundled Node, Pi Roam builds, `pi-env`): `${XDG_DATA_HOME:-~/.local/share}/pi/install`
- Persistent Pi state (kept on uninstall): `${XDG_DATA_HOME:-~/.local/share}/pi/pis`
- Server config and user plugins (kept on uninstall): `${XDG_CONFIG_HOME:-~/.config}/pi/server` and `~/.config/pi/plugins`
- AGRO sandbox install marker: `/home/sandbox/.local/share/agro/harnesses/pi-roam.installed`

No `agro.json` schema field or database migration changes.

## Architectural Decisions

See `.agro/tasks/pi-roam/architecture.md` for the full Architecture Brief.

- **Single source of truth:** `.agro/cli/src/lib/harnesses/catalog.ts` owns the `pi-roam` install, verify, and uninstall definitions.
- **Catalog boundary:** `pi-roam` belongs in `HARNESS_CATALOG` alongside `pi`, `openclaw`, and `t3code`, not in `TOOL_CATALOG`.
- **Sandbox boundary:** Pi Roam installs as user `sandbox` into `/home/sandbox/.local`, never in `.devcontainer/Dockerfile`, with no published host ports.
- **Opt-in Radius:** `installArgv` passes `--yes --no-enroll` so no container enrolls with `https://radius.pi.dev` without explicit operator action.
- **Opt-in egress:** Default `.devcontainer/egress-policy.yaml` stays unchanged; operators running `--egress` add `pi.dev`, `dl.earendil.com`, and optional `radius.pi.dev` via `access.egressAllow` in `agro.json`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/harness-catalog.test.ts` | `pi-roam` in installable list, `toMatchObject` entry check, shipped-argv check, host-prefix check, docs path check | Catalog invariants, `HARNESS_PREFIX_TOKEN` substitution, non-root user, docs existence |
| `.agro/cli/src/__tests__/docs-reference.test.ts` | Existing repo-path link validation | All repo paths in `docs/harnesses/pi-roam.md` and index pages resolve |
| `.agro/tasks/pi-roam/evidence/probe.md` | Live probe in fresh Debian Trixie container (US-001) | Real `install.sh --yes --no-enroll`, `--version`, port, daemon mode, skill discovery, uninstall |
| `.agro/tasks/pi-roam/evidence/manual-review.md` | End-to-end `agro harness install/status/uninstall pi-roam` transcript (US-004) | Integrated CLI door and state preservation |

## Design Principles

- Keep agent work inside the sandbox and out of `.devcontainer/Dockerfile`.
- Keep one door (`agro harness install <id>`) for every coding and agent harness.
- Never enroll a sandbox with an external service (`radius.pi.dev`) without explicit operator consent.
- Apply YAGNI: avoid bespoke CLI verbs, `entrypoint.sh` autostart, or custom skills while Pi Roam is Alpha.
- Probe real runtime behavior first (`US-001`) before pinning assertions or documentation.

## Out of Scope

- Baking Pi Roam into `.devcontainer/Dockerfile` or publishing default host ports in `.devcontainer/docker-compose.yml`.
- Adding a dedicated `agro roam` verb, `/pi-roam` skill, `agro tool setup` target, or `entrypoint.sh` autostart script.
- Automatic Radius enrollment, Radius account management, or macOS/Windows desktop app packaging.
- Widening the default `.devcontainer/egress-policy.yaml` allowlist for all sandboxes.
- Changing existing `pi` CLI (`@earendil-works/pi-coding-agent`) behavior or `.pi/settings.json` pins.

## Open Questions

1. **Catalog placement (`agro harness` vs. `agro tool`):** The Architecture Brief recommends `HARNESS_CATALOG` (`agro harness install pi-roam`) to keep all agent runtimes under one door. Does the operator approve `agro harness install pi-roam`, or prefer `agro tool install pi-roam`?
2. **Unpinned Alpha channel in `optional-harness-install` CI:** `https://pi.dev/roam/install.sh` installs the latest `stable` channel build from `https://dl.earendil.com/pi-roam/stable/manifest.json` with no version-pin flag. Does the operator accept an unpinned install in `optional-harness-install` CI (matching `pi`, `claude`, `codex`, `opencode`), or want a pinned tarball URL / exclusion?
3. **Unmeasured runtime values (resolved by US-001):** `<pi-roam-port>` (default listening port) and `<version-format>` (`pi-roam --version` output format) are unknown until US-001 runs in a fresh container.
4. **GitHub issue number for `prd.json`:** `prd.json` uses placeholder `branchName: "feat/0-pi-roam"` until the operator approves the plan and opens the GitHub issue per `/prd` § 7.

## Acceptance Criteria

- [ ] `US-001` through `US-004` pass all story criteria.
- [ ] `pnpm test` and `pnpm typecheck` exit 0.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/harnesses/pi-roam.md` exits 0.
- [ ] No existing `pi` CLI test or `docs-reference.test.ts` check regresses.

## Lessons

- **Base-branch changelog conflict caught during code review.** Claim: `origin/development` advanced 36 commits while the task was open, creating a merge conflict in `CHANGELOG.md` under `## [Unreleased]` → `### Added`. Evidence: `git merge origin/development` reported a content conflict in `CHANGELOG.md` and `gh pr view 1826 --json mergeable` reported `CONFLICTING`; resolved in merge commit `aa634264`, after which all 4 PR CI checks passed. Outcome: fixed in this PR.
- **Unpinned upstream version string in `docs/harnesses/pi-roam.md`.** Claim: `docs/harnesses/pi-roam.md` records `pi-roam --version` printing `1.10.0`, which may drift on later upstream Alpha builds. Evidence: code-review optional finding on `docs/harnesses/pi-roam.md`. Outcome: dropped, because `1.10.0` is the verified US-001 probe output and no defect or broken check exists.
- **Ephemeral filename in `manual-review.md` directory listing.** Claim: `ls -la` output in `.agro/tasks/pi-roam/evidence/manual-review.md` shows a `.default.secrets-key-<hex>` filename created inside the temporary test container. Evidence: code-review optional finding on `.agro/tasks/pi-roam/evidence/manual-review.md`. Outcome: dropped, because the container was credential-free and destroyed immediately after US-004, so the filename holds no secret material.

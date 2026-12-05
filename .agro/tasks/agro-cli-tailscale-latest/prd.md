# PRD: agro tool install tailscale installs the latest stable and stays updatable

Status: DRAFT

## User Stories

### US-001: Resolve, verify, and refresh the latest stable Tailscale

**Description:** As an operator, I want `agro tool install tailscale` to install the latest stable Tailscale. I want a rerun of the command to update Tailscale, so that I can keep Tailscale current for security fixes.

**Acceptance Criteria:**

- [ ] The `tailscale` entry in `.agro/cli/src/lib/tools/catalog.ts` contains no pinned version and no pinned checksum. The string `1.102.3` does not occur in `.agro/cli/src`.
- [ ] The install script reads `TarballsVersion` from `https://pkgs.tailscale.com/stable/?mode=json`, downloads `tailscale_<version>_<arch>.tgz` for `amd64` or `arm64`, and checks it with `sha256sum -c` against the published `<tarball>.sha256`.
- [ ] When the version does not match `[0-9]+.[0-9]+.[0-9]+` on a fresh install, the script exits non-zero and names the JSON URL on stderr. The script downloads no tarball. When Tailscale is already in the prefix, the script keeps it and exits 0.
- [ ] When the published checksum is not 64 hex characters, the script exits non-zero. When the tarball does not match the checksum, the script exits non-zero. In both cases `$prefix/bin/tailscale` stays unchanged.
- [ ] When `$prefix/bin/tailscale --version` already prints the latest version, the script downloads no tarball and exits 0.
- [ ] A rerun of `agro tool install tailscale` runs the install script when Tailscale is already installed, in the sandbox and on the host. Other tools keep the `already installed` short-circuit.
- [ ] A test runs the rendered script under `bash` with stub `curl` and `dpkg` on `PATH`. The test covers six cases: fresh install, update from an older version, current version, checksum refusal, invalid checksum file, and unresolved version.
- [ ] `pnpm exec vitest run .agro/cli/src/__tests__/tool-catalog.test.ts .agro/cli/src/__tests__/tool.test.ts .agro/cli/src/__tests__/t3-mobile.test.ts` exits 0.
- [ ] `pnpm --dir .agro/cli exec tsc --noEmit` exits 0.
- [ ] `docs/installation.md` states that the tailscale install resolves the latest stable release, verifies the published checksum, and that a rerun of `agro tool install tailscale` updates it.
- [ ] `CHANGELOG.md` `## [Unreleased]` has a `### Changed` or `### Security` entry for the change.
- [ ] The changed tracked code adds no explanatory comments.

### US-002: Manual review evidence

**Description:** As a reviewer, I want a transcript of the real install script against the live Tailscale stable channel. The transcript shows the behavior outside the stubs.

**Acceptance Criteria:**

- [ ] `.agro/tasks/agro-cli-tailscale-latest/evidence/manual-review.md` holds a transcript of the rendered install script in a throwaway `ubuntu` container with a fresh `HOME` and `NPM_USER_PREFIX`. In the transcript, the first run installs the latest version and `tailscale --version` prints it. A second run downloads nothing.
- [ ] The transcript shows a refusal when `TarballsVersion` does not resolve.
- [ ] The run installs nothing on the host, starts no daemon, and removes the container.

## Summary

Verified current state:

- `.agro/cli/src/lib/tools/catalog.ts` lines 259–281: the `tailscale` entry pins `tailscale_1.102.3` with two checksums and installs `tailscale` and `tailscaled` into `${NPM_USER_PREFIX:-$HOME/.local}/bin`. Stable is 1.106.4 on 2026-12-05.
- `.agro/cli/src/commands/tool.ts` lines 425 and 525: `agro tool install` short-circuits with `already installed` when the binary answers. No verb updates an installed tool.
- `agro tool status` already prints the first line of `tailscale --version` (`probeVersion`, `versionArgv`).
- The `desktop` entry (lines 433–510) installs system Tailscale from the signed apt repository as root and already tracks the latest through apt.
- `https://pkgs.tailscale.com/stable/?mode=json` returns `"TarballsVersion": "1.106.4"`. `<tarball>.sha256` holds 64 hex characters and no newline.

Selected approach: one user-prefix path. The script resolves the latest stable version at install time, verifies the published checksum, and fails closed. A new catalog field marks tools whose install script is safe to rerun as an update; `tailscale` sets it.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/tools/catalog.ts` | `ToolEntry`, `tailscale` entry | Install script and the rerun-to-update field |
| `.agro/cli/src/commands/tool.ts` | `runToolInstall`, `installOnHost` | `already installed` short-circuit |
| `.agro/cli/src/commands/t3-mobile.ts` | `findTool("tailscale").installArgv` | Caller of the install script; unchanged |
| `.agro/scripts/tailscaled.sh` | daemon start | Unchanged; finds `tailscaled` on the prefix `PATH` |
| `.agro/cli/src/__tests__/tool-catalog.test.ts` | `tailscale is installed from the catalog` | Pins the old version; must change |
| `.agro/cli/src/__tests__/tool.test.ts` | `agro tool install tailscale — starts the daemon` | Asserts `already installed` for tailscale; must change |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| `agro tool install tailscale` | Behavior | Installs the latest stable; a rerun updates or reports the current version |
| `docs/installation.md` | Docs | Tool table row and the tailscale paragraph |
| `CHANGELOG.md` | Docs | Unreleased entry |

## Storage
N/A. The install writes binaries to the existing user prefix. No new state.

## Architectural Decisions

- Decision: no apt path for `agro tool install tailscale`, also with root. Evidence: the `tailscale` entry runs a userspace `tailscaled` from the user prefix (`installUser: "sandbox"`, `.agro/scripts/tailscaled.sh`). The `agro-tailscaled.service` unit declares `Conflicts=tailscaled.service`, and the apt package enables `tailscaled.service`. The uninstall removes only the prefix binaries. An apt path adds a second daemon model and a second uninstall. The `desktop` entry keeps the apt path for system Tailscale.
- Decision: the update path is a rerun of `agro tool install tailscale`. `tailscale update` is not documented for tarball installs on Debian-family hosts, so the plan does not rely on it.
- A running `tailscaled` keeps the old binary until it restarts. The script prints a restart hint after an update.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/tool-catalog.test.ts` | rendered script with stub `curl`/`dpkg`: fresh, update, current, bad checksum, invalid checksum file, unresolved version | Script behavior and fail-closed paths |
| `.agro/cli/src/__tests__/tool.test.ts` | rerun when installed runs the script for tailscale in sandbox and host; other tools short-circuit | Update path |

## Design Principles

- One source of truth per install path. Delete the pinned path.
- Fail closed on an unresolved version or checksum.
- Keep the change small. No new verb.

## Out of Scope

- Automatic background updates for the user-prefix install.
- Changes to the `desktop` apt install and to console images.
- Restarting a running `tailscaled` after an update.

## Open Questions

None.

## Acceptance Criteria
- [ ] Every US-001 and US-002 criterion passes.
- [ ] CI on the PR is green.

## Lessons

- Claim: `updatesOnRerun` bypassed the host guard that leaves a Tailscale outside the prefix alone. Evidence: code review of PR #1715; a new `tool.test.ts` case. Outcome: fixed in this PR (2bcd7da8).
- Claim: an offline rerun could not restart `tailscaled`, because the install script failed before the start script. Evidence: code review; new rendered-script tests. Outcome: fixed in this PR. A rerun keeps the installed binaries and warns on stderr.
- Claim: string equality downgraded a newer installed build to stable. Evidence: code review; new test with 1.110.0 against 1.106.4. Outcome: fixed in this PR with `sort -V`.
- Claim: a checksum from the same origin finds corrupt downloads but not a compromised origin. The old pinned checksum did. Evidence: code review. Outcome: fixed in this PR for the docs and CHANGELOG wording. The advisor dropped verification of Tailscale's signed `distsign` artifacts. That check needs an ed25519 verifier and a pinned key in a shell script. The operator asked for the latest release with updates, and console images also skip the signature.
- Claim: the script needs `dpkg` for the architecture, so non-Debian hosts fail. Evidence: code review. Outcome: dropped; the old script had the same dependency and other catalog tools share it.
- Claim: a no-op rerun prints both "latest stable" and "installed", and an update leaves the old daemon running. Evidence: code review nits. Outcome: dropped; the script prints the true state and a restart hint.
- Claim: the plan's `pnpm --dir .agro/cli exec vitest` form matches no test file. Evidence: worker run, exit 1 "No test files found". Outcome: fixed in this PR's plan; vitest runs from the repository root.
- Claim: tests ran directly on the host instead of through `agro run`. Evidence: brief limits this 3.9 GB host to targeted runs. Outcome: dropped; CI ran the full suite.

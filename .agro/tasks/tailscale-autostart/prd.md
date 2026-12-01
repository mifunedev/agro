# PRD: Start tailscaled whenever Tailscale is installed

Status: DRAFT

## User Stories

### US-001: Add the idempotent tailscaled start script

**Description:** As an operator, I want one script that starts `tailscaled` when the daemon is down so that each caller shares one start procedure.

**Acceptance Criteria:**

- [ ] `.agro/scripts/tailscaled.sh` exists, and `bash -n .agro/scripts/tailscaled.sh` exits 0.
- [ ] The worker runs the real `tailscale` 1.102.3 binary in the sandbox and records the result of the selected liveness command in two states: daemon down, and daemon up but logged out. The liveness command exits nonzero in the first state and exits 0 in the second state.
- [ ] The script uses that liveness command. The script does not use `tailscale status` as the liveness check.
- [ ] If the daemon answers, the script exits 0 and runs no `tmux`, `sudo`, or `systemctl` command.
- [ ] If no `tailscaled` binary is on `PATH` or in `${NPM_USER_PREFIX:-$HOME/.local}/bin`, the script prints one line to stdout and exits 0.
- [ ] If `${SYSTEMD_RUN_DIR:-/run/systemd/system}` exists and `sudo -n true` exits 0, the script writes `/etc/systemd/system/agro-tailscaled.service` through `sudo -n install`, runs `sudo -n systemctl daemon-reload` when the unit text changed, and runs `sudo -n systemctl enable --now agro-tailscaled.service`.
- [ ] The unit text matches the current output of `tailscaledUnit` in `.agro/cli/src/commands/t3-mobile.ts`, except the `Description` line names Tailscale without T3 Code.
- [ ] Otherwise, if the tmux session `agent-tailscaled` does not exist, the script runs `tmux new-session -d -s agent-tailscaled <tailscaled> --tun=userspace-networking --statedir=$HOME/.tailscale`.
- [ ] If the tmux session `agent-tailscaled` exists, the script starts no second session.
- [ ] After the start step, the script runs the liveness command up to `${TAILSCALED_WAIT_ATTEMPTS:-40}` times at 0.5-second intervals. The script exits 0 on the first success. Otherwise the script prints the debug command for the selected runtime to stderr and exits 1.
- [ ] The script never runs `tailscale up`, `tailscale login`, or `tailscale serve`.
- [ ] `.agro/scripts/__tests__/tailscaled.test.ts` covers each criterion above with stub `tailscale`, `tailscaled`, `tmux`, `sudo`, and `systemctl` binaries on a temporary `PATH`, and `pnpm exec vitest run .agro/scripts/__tests__/tailscaled.test.ts` exits 0 at the repository root.
- [ ] `.agro/scripts/README.md` lists `tailscaled.sh` with one line that states the purpose.

### US-002: Start tailscaled at container boot

**Description:** As an operator, I want the entrypoint to start `tailscaled` on each boot so that a container restart does not stop Tailscale.

**Acceptance Criteria:**

- [ ] `.devcontainer/entrypoint.sh` runs `gosu sandbox bash "$CONTROL_DIR/scripts/tailscaled.sh"` after the line that creates `/var/run/tailscale`.
- [ ] If the script exits nonzero, the entrypoint prints one `[entrypoint]` line and continues the boot.
- [ ] If `tailscaled` is not installed, the entrypoint boot output contains the one line from the script and no error.
- [ ] `.agro/scripts/__tests__/entrypoint.test.ts` asserts the call, the order after `/var/run/tailscale`, and the failure tolerance, and the test file passes.
- [ ] The `tool-catalog.test.ts` assertions that `entrypoint.sh` contains no `INSTALL_TAILSCALE`, no pinned tarball name, and no checksum still pass.

### US-003: Start tailscaled after `agro tool install tailscale`

**Description:** As an operator, I want `agro tool install tailscale` to leave a running daemon so that `tailscale up` works without a second command.

**Acceptance Criteria:**

- [ ] The tool catalog entry for `tailscale` declares the control-directory script `scripts/tailscaled.sh` in one new optional field. No other catalog entry sets the field.
- [ ] After a successful sandbox install, `runToolInstall` runs the script in the sandbox as the `sandbox` user through the same execution target as the install.
- [ ] If the sandbox reports `tailscale: already installed`, `runToolInstall` still runs the script.
- [ ] After a successful host install, the host install path runs the script on the host.
- [ ] If the script exits nonzero, `agro tool install tailscale` prints the script exit code and exits with that code.
- [ ] Tests in `.agro/cli/src/__tests__/tool.test.ts` cover the fresh sandbox install, the already-installed case, the host install, and the script failure, and the test file passes.
- [ ] `.agro/cli/src/__tests__/tool-catalog.test.ts` asserts that the `installArgv` of `tailscale` still contains no `tailscale up` and no `tailscaled --tun`, and the test file passes.

### US-004: Make `t3-mobile enable` use the shared script

**Description:** As a maintainer, I want `agro tool setup t3-mobile enable` to call the shared script so that the daemon start has one owner.

**Acceptance Criteria:**

- [ ] `ensureDaemon` in `.agro/cli/src/commands/t3-mobile.ts` keeps the install step and replaces the systemd and tmux start code with one run of `scripts/tailscaled.sh` from the control directory.
- [ ] `tailscaledUnit`, `UNIT_NAME`, `UNIT_PATH`, `TMUX_SESSION`, `SYSTEMD_RUN_DIR`, `writeTemp`, and the wait loop are deleted from `t3-mobile.ts` when no remaining code uses them.
- [ ] If the script exits nonzero, `enable` exits with that code and runs no `tailscale up`.
- [ ] `.agro/cli/src/__tests__/t3-mobile.test.ts` replaces the systemd and tmux daemon tests with tests of the script call and the failure path, and the test file passes.
- [ ] `git grep -n "agent-tailscaled" -- .agro/cli/src ':!*__tests__*'` prints no line.

### US-005: Update the documentation and the changelog

**Description:** As an operator, I want the documentation to state that the daemon starts automatically so that I know `tailscale up` is the only manual step.

**Acceptance Criteria:**

- [ ] `docs/installation.md` replaces "`agro tool install tailscale` installs the binaries only. It starts no daemon." with text that states the install starts the daemon and each boot starts the daemon again.
- [ ] The `enable` row in `docs/lifecycle-commands.md` states that `enable` starts the daemon through `.agro/scripts/tailscaled.sh`.
- [ ] `.agro/skills/t3/references/tailscale-mobile.md` replaces "The container entrypoint starts neither session." and updates the `agent-tailscaled` row in the Sessions table to name the entrypoint and `agro tool install tailscale` as starters.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` that names the issue.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` exits 0 on each changed documentation file, or reports no finding on a changed line.

### US-006: Record the manual review evidence

**Description:** As a reviewer, I want a command transcript from a real sandbox so that the PR proves the daemon starts without `t3-mobile`.

**Acceptance Criteria:**

- [ ] `.agro/tasks/tailscale-autostart/evidence/manual-review.md` holds a transcript from the sandbox.
- [ ] The transcript starts with the daemon down: `tailscale status` prints `failed to connect to local tailscaled`.
- [ ] The transcript runs `agro tool install tailscale` from the worktree, then shows the liveness command exit 0 and `tmux has-session -t agent-tailscaled` exit 0.
- [ ] The transcript runs `agro tool install tailscale` a second time and shows that no second `tailscaled` process starts.
- [ ] The transcript runs no `tailscale up` and no `tailscale logout`. The story leaves the `agent-tailscaled` session running for the operator.
- [ ] `external`: the operator restarts the container with `agro restart <name>` on the host, and `tmux has-session -t agent-tailscaled` exits 0 in the sandbox after the restart.

### US-007: Restart tailscaled after an exit on the tmux path

**Description:** As an operator, I want the tmux session to restart `tailscaled` after an exit so that a crash stops Tailscale for seconds, not until boot.

**Acceptance Criteria:**

- [ ] On the tmux path, the session `agent-tailscaled` runs `tailscaled` in a loop. After each exit, the loop prints one line with the exit status, waits 2 seconds, and starts `tailscaled` again.
- [ ] The loop keeps the `agent-tailscaled` session open, so `tmux capture-pane -pt agent-tailscaled` shows the output of the last exit.
- [ ] The systemd path, the liveness check, the wait, and the concurrent-start handling do not change.
- [ ] `.agro/scripts/__tests__/tailscaled.test.ts` asserts the loop command that the script passes to `tmux new-session`. The test runs that command with an exiting stub `tailscaled` and observes a second start. `pnpm exec vitest run .agro/scripts/__tests__/tailscaled.test.ts` exits 0.
- [ ] The `agent-tailscaled` row in `.agro/skills/t3/references/tailscale-mobile.md` states that the session restarts `tailscaled` after an exit. `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/t3/references/tailscale-mobile.md` exits 0.
- [ ] `.agro/tasks/tailscale-autostart/evidence/manual-review.md` gains a section from the sandbox: the worker stops the existing `agent-tailscaled` session, runs `bash .agro/scripts/tailscaled.sh`, runs `pkill -x tailscaled`, and shows a new `tailscaled` PID within 10 seconds and `timeout 5 tailscale version --daemon` exit 0. The worker leaves the session running.

## Summary

Verified current state:

- `tailscale` and `tailscaled` 1.102.3 are in `~/.local/bin`. `tailscale status` prints `failed to connect to local tailscaled`. No tmux server runs.
- `/var/run/tailscale` exists and the `sandbox` user owns the directory. `.devcontainer/entrypoint.sh:511` creates the directory. No entrypoint line starts `tailscaled`.
- `/dev/net/tun` does not exist, and the container has no `NET_ADMIN`. A test run of `tailscaled --tun=userspace-networking --statedir=$HOME/.tailscale` started and answered `tailscale status`.
- `ensureDaemon` in `.agro/cli/src/commands/t3-mobile.ts:229-305` is the only code that starts `tailscaled`.
- `docs/installation.md:200` states that `agro tool install tailscale` starts no daemon.
- `INSTALL_TAILSCALE` is in `RETIRED_KEYS` in `.agro/cli/src/lib/config-render.ts`. The renderer refuses the key, and `env-file.test.ts:131` pins the refusal. The key is a guard, not dormant configuration.

Selected approach: move the daemon start into one shell script. The entrypoint, `agro tool install tailscale`, and `agro tool setup t3-mobile enable` call the script. An installed `tailscaled` binary is the opt-in. `tailscale up` stays a manual step.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/scripts/tailscaled.sh` | new script | Single owner of the daemon start |
| `.devcontainer/entrypoint.sh` | line after `install -d ... /var/run/tailscale` | Boot caller |
| `.agro/cli/src/lib/tools/catalog.ts` | `tailscale` entry | Declares the start script |
| `.agro/cli/src/commands/tool.ts` | `runToolInstall`, host install path | Install caller |
| `.agro/cli/src/commands/t3-mobile.ts` | `ensureDaemon`, `tailscaledUnit` | Caller; start code deleted |
| `.agro/cli/src/commands/egress.ts` | `requireLifecycleScript` | Pattern to resolve a control-directory script |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| `agro tool install tailscale` | behavior | Starts the daemon after a fresh install and after an `already installed` result |
| Container boot | behavior | The entrypoint starts the daemon when the `tailscaled` binary exists |
| `agro tool setup t3-mobile enable` | internal | Calls the shared script; output stays the same |
| `.agro/scripts/tailscaled.sh` | new | Idempotent start script |

## Storage

N/A. The task adds no state. `tailscaled` keeps its state in `$HOME/.tailscale`, as before.

## Architectural Decisions

- Source of truth: `.agro/scripts/tailscaled.sh` owns the liveness check, the runtime choice, the unit text, the tmux session name, and the wait.
- A shell script is the owner because the entrypoint cannot call TypeScript. `.agro/scripts/gateway.sh` sets the same pattern for the Slack gateway.
- Opt-in: the presence of the `tailscaled` binary. The task adds no configuration key.
- Process model: the tmux session `agent-tailscaled` without systemd, and `agro-tailscaled.service` with systemd and passwordless `sudo`. These names do not change.
- Authentication stays manual. No caller runs `tailscale up`.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/tailscaled.test.ts` | daemon up; binary absent; systemd path; tmux path; existing session; wait timeout; no `tailscale up` | US-001 |
| `.agro/scripts/__tests__/entrypoint.test.ts` | call present; order; failure tolerance | US-002 |
| `.agro/cli/src/__tests__/tool.test.ts` | fresh install; already installed; host install; script failure | US-003 |
| `.agro/cli/src/__tests__/tool-catalog.test.ts` | new field on `tailscale` only; no `tailscale up` | US-003 |
| `.agro/cli/src/__tests__/t3-mobile.test.ts` | script call; script failure stops `tailscale up` | US-004 |

## Design Principles

- One source of truth for the daemon start.
- Delete the replaced start code in `t3-mobile.ts`. Leave no second path.
- A persistent process runs in named tmux or systemd, never in an attached shell.
- Add no container capability and publish no port.
- Add no explanatory comments to tracked code.

Affected surfaces:

- Host and sandbox: applied. The script runs where the tool is installed.
- Lifecycle door: applied. `agro tool install` and `agro tool setup t3-mobile` stay aligned.
- Canonical and provider surfaces: applied. The script is in `.agro/scripts/`. No mirror changes.
- Root and scaffold: applied. Initialized projects receive the script with the control directory.
- Interactive and headless processes: applied. `tailscaled` is a headless service in named tmux.
- Local and remote operation: applied. The daemon survives a disconnect and a container restart.
- Parallel operation: applied. The script is idempotent and starts at most one session.
- Public documentation: applied. US-005.
- Verification: applied. The Test Plan and US-006.

## Out of Scope

- `tailscale up`, auth keys, and node key expiry.
- `RETIRED_KEYS` and the stale `install` block in `agro.json`. The renderer already refuses `INSTALL_TAILSCALE`.
- Tailscale Serve, T3 Code pairing, and the `desktop` tool.
- Kernel TUN mode and new container capabilities.

## Open Questions

None.

## Acceptance Criteria

- [ ] `pnpm test` exits 0 at the repository root.
- [ ] `pnpm typecheck` exits 0 at the repository root.
- [ ] After a container restart, `tailscaled` answers in the sandbox without `agro tool setup t3-mobile enable`.
- [ ] `git grep -n "starts no daemon" -- docs .agro/skills` prints no line.
- [ ] CI is green on the task PR.

## Lessons

1. Claim: an edit to `docs/lifecycle-commands.md` makes the sandbox routing replay stale. Evidence: CI on `55686fb2` failed `sandbox-routing.test.ts` with `stale source: instructionSha256`. The advisor did not run the full suite after the docs story integrated. Outcome: fixed in this PR. US-005 round 2 restored the file to `origin/development`. The advisor dropped US-005 criterion 2 by design.
2. Claim: review round 1 found four defects. `enable` failed outside an AGRO project. An older control directory without the script failed the start. A host install started a daemon or a root unit without consent. The boot start launched the tmux server with the root entrypoint environment. Evidence: `/code-review high 1693` on `ffb347fa`. Outcome: fixed in this PR (`def50514`, `30808578`, `f01405e7`, `faef528c`).
3. Claim: review round 1 found a concurrent-start race and test PATH leaks to system binaries. Evidence: the same review. Outcome: fixed in this PR (`def50514`, `30808578`).
4. Claim: review round 2 found six defects. The liveness call had no timeout. `enable` had no `tailscaled` guard. The install start used a non-login shell. The prefix sat at the end of PATH. The boot call had no file guard. The script lookup preferred the cwd. Evidence: `/code-review high 1693` on `f31efa91`. Outcome: fixed in this PR (`b5fb3ce9`, `faefa59e`, `ce8ad33d`, `c0351c26`).
5. Claim: `agro tool uninstall tailscale` leaves the daemon running. Evidence: review rounds 1 and 2. Outcome: dropped. A container restart stops the daemon, and a stop step adds catalog machinery for a rare path.
6. Claim: `agro tool install tailscale` from a nested project with an older `.agro/` skips the start, while `enable` falls back to the harness. Evidence: review round 2. Outcome: dropped. The boot start covers the case, and a shared resolver adds machinery. The operator capped review at two rounds.
7. Claim: the tmux debug hint points at a session that closes when `tailscaled` exits. Evidence: review round 1. Outcome: dropped. The behavior predates this PR in `t3-mobile.ts`.
8. Claim: `sandboxTargetRoot` and the `/home/sandbox/harness` literal now exist in `tool.ts`, `harness.ts`, and `t3-mobile.ts`. Evidence: US-003 and US-004 worker reports. Outcome: dropped. One shared constant needs an edit to `harness.ts`, which this PR does not change, and the copies carry no behavior risk.
9. Claim: `INSTALL_TAILSCALE` is a retired-key guard, not dormant configuration. Evidence: `RETIRED_KEYS` in `.agro/cli/src/lib/config-render.ts` and `env-file.test.ts:131`. Outcome: dropped. The plan keeps the guard.
10. Claim: `/usr/local/bin/agro` does not contain branch changes, and `pnpm -C .agro/cli build` failed without `npm ci`. Evidence: US-006 worker report. Outcome: dropped. Tooling friction; root `pnpm build` exits 0.
11. Claim: the image build failed once on a `hadolint` download with HTTP 618. Evidence: run `46580873213`. Outcome: dropped. A network flake; the rerun passed.
12. Claim: the `agent-tailscaled` session did not restart `tailscaled` after a crash. Evidence: the operator asked for a restart path; systemd has `Restart=on-failure`, and tmux had none. Outcome: fixed in this PR (US-007). A live `pkill -x tailscaled` produced a new PID within 10 seconds.
13. Claim: the US-007 review found that stock macOS has no `timeout`, so the liveness check always failed there. Evidence: `/code-review high 1693` on `1b44f29a`. Outcome: fixed in this PR (US-007 round 1).
14. Claim: the same review found three defects in stories at the repair cap. `enable` could run a `tailscaled.sh` that a cloned repository planted. Boot waited on the daemon for up to about 220 seconds. `docs/connecting.md` quoted a stale message. Evidence: the same review. Outcome: fixed in this PR. The operator approved a round 3 for US-002, US-004, and US-005.
15. Claim: `agro tool install tailscale` exits nonzero when the daemon does not start, and the CLI control directory is not a lookup candidate. Evidence: the same review. Outcome: dropped. A failed start is a real failure for the install, and the installed CLI at `/opt/agro` ships no `.agro/scripts`.

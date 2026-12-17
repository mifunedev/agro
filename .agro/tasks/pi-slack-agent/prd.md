# PRD: Pi Slack agent

Status: DRAFT

The operator approved the scope, architectural decisions, and open-question resolutions. Execution awaits final plan approval.

Current-state citations reference `agro` at commit `fd4ad46e9d261e67677c35f9644dbb305d2db107` (`fd4ad46`). Items marked `(Proposal)` name new modules or test files not present at `fd4ad46`.

## User Stories

### US-001: Route Slack to Pi

**Description:** As an operator, I want to start the Slack agent with one command so that I do not need a provider picker.

**Acceptance Criteria:**

- [ ] E1: Route `agro gateway slack` to Pi. List `slack` and `--headless` in `agro --help` and `agro gateway --help` (`.agro/cli/src/cli.ts:149,390-403`, `.agro/scripts/gateway.sh:16-23`).
- [ ] Reject any unknown provider or subcommand (for example `agro gateway foo`) by printing usage guidance to `stderr` and exiting with code `2` without starting a process.
- [ ] If `pi` is absent from `PATH`, print an error naming `pi` to `stderr` and exit nonzero before bridge installation or launch.

### US-002: Print native setup commands

**Description:** As an operator, I want to see the native Hermes and OpenClaw setup commands so that I can configure either tool myself.

**Acceptance Criteria:**

- [ ] E1 after US-001: Bare `agro gateway hermes` prints `hermes gateway setup` with the resolved `HERMES_HOME` and `HERMES_GATEWAY_CWD` workspace values (`.agro/scripts/gateway.sh:216-219`) and exits `0`.
- [ ] Bare `agro gateway openclaw` prints `openclaw configure` with the resolved `OPENCLAW_STATE_DIR` workspace value (`.agro/scripts/gateway.sh:256`) and exits `0`.
- [ ] Neither bare command installs packages, creates a tmux session, starts a process, or writes any file. Explicit `--attach`, `--restart`, and `--stop` on `hermes` or `openclaw` keep their existing tmux lifecycle handling (`.agro/scripts/gateway.sh:214-286,299-338`) so running sessions stay reachable.

### US-003: Account for existing gateway commands

**Description:** As an operator, I want to know what happens to my existing commands so that I can migrate without silently losing a running service.

**Acceptance Criteria:**

- [ ] E1 after US-001: `agro gateway pi` routes to `agro gateway slack`, prints a deprecation notice naming `agro gateway slack` to `stderr`, and stays available until the next major release.
- [ ] `agro gateway msg-bridge` routes directly to `agro gateway slack`, prints a deprecation notice naming `agro gateway slack` to `stderr`, and stays available until the next major release. Collapse `open_msg_bridge` (`.agro/scripts/gateway.sh:98-133,291`) into the deprecated alias path alongside `agro gateway pi`; callers wanting tmux pass `--headless`.
- [ ] When a live owner holds `slack.owner.lock`, `agro gateway status` exits `0` and prints the active owner metadata and execution mode (`foreground` or `headless`). When no lock exists or `slack.owner.lock` records a dead PID (stale lock), `status` exits `0`, reports `stopped`, and prints no active owner. `agro gateway status` continues reporting live `hermes` and `openclaw` tmux sessions.
- [ ] For `slack` and its deprecated aliases, `--attach`, `--restart`, and `--stop` require `--headless`. If a caller passes those flags without `--headless` or targets a foreground session, print guidance to `stderr`, exit nonzero, and leave the foreground process untouched. Explicit `--attach`, `--restart`, and `--stop` on `hermes` or `openclaw` keep their existing tmux lifecycle handling (`.agro/scripts/gateway.sh:214-286,299-338`).

### US-004: Resolve settings without overwriting them

**Description:** As an operator, I want to reuse my existing configuration so that I only supply missing values.

**Acceptance Criteria:**

- [ ] E2 after US-001: Resolve `PI_SLACK_APP_TOKEN` (`xapp-`) and `PI_SLACK_BOT_TOKEN` (`xoxb-`) independently from the process environment and AGRO secret storage (`agro_env_file` at `.agro/scripts/paths.sh:26-32`). Setting one key in the environment must not skip reading the other key from the secret file (fixes `.agro/scripts/gateway.sh:145-151`). When both sources define a key, the process environment overrides AGRO secret storage per key (matching `.agro/scripts/sandbox-healthcheck.sh:102-103`).
- [ ] Preserve existing `auth.trustedUsers` and `auth.channels` in `~/.pi/msg-bridge.json` when merging seed defaults (`.devcontainer/seed-msg-bridge.sh:1-35`).
- [ ] Accept an absent `~/.pi/msg-bridge.json` on first run and create it with mode `0600`.
- [ ] Reject malformed JSON in `~/.pi/msg-bridge.json` by printing an error naming the file to `stderr`, exiting nonzero, and writing no file (replaces the silent exit `0` at `.devcontainer/seed-msg-bridge.sh:21-35`).

### US-005: Check access before launch

**Description:** As an operator, I want to know why Slack cannot connect so that I can fix the right setting.

**Acceptance Criteria:**

- [ ] E2 after US-004: Before starting Pi, validate resolved tokens with two bounded Slack probes `(Proposal)` using a `10s` connect/request timeout `(Proposal)`:
  - `POST https://slack.com/api/auth.test` with `PI_SLACK_BOT_TOKEN` (`xoxb-`): classify `invalid_auth`, `token_revoked`, or `account_inactive` as rejected credentials. Compare the `x-oauth-scopes` response header against the bot scopes in `.pi/install/slack-manifest.yaml:38-54` to detect missing scopes or permissions.
  - `POST https://slack.com/api/apps.connections.open` with `PI_SLACK_APP_TOKEN` (`xapp-`): classify `invalid_auth` or `not_authed` as rejected credentials. Classify `socket_mode_not_enabled` or missing `connections:write` as unavailable Socket Mode (`.pi/install/slack-manifest.yaml:65`).
  - Classify timeout, DNS, TLS, or transport failures as network errors.
  - On any other unexpected Slack API `error` code, print that error code and a generic diagnostic remedy to `stderr` with zero token values. Exit nonzero and do not launch Pi.
- [ ] On any failure, print the failed check name and a specific remedy to `stderr`, exit nonzero, and do not launch Pi.
- [ ] Redact token values completely so zero `xapp-` or `xoxb-` substrings appear in `stdout`, `stderr`, or logs.

### US-006: Avoid unattended prompts

**Description:** As an operator, I want to get a nonzero exit for incomplete unattended setup so that automation never waits for input.

**Acceptance Criteria:**

- [ ] E2 after US-004 and US-005: When tokens are missing in a foreground TTY (stdin and stdout), start the interactive setup wizard (US-007).
- [ ] When one or both tokens are missing and stdin or stdout is not a TTY, print each missing key name (`PI_SLACK_APP_TOKEN`, `PI_SLACK_BOT_TOKEN`) and the `agro secret set` remedy to `stderr`, exit nonzero, and read nothing from stdin.
- [ ] `agro gateway slack --headless` never prompts, even in a TTY. When tokens are missing in `--headless` mode, print the missing key names and the `agro secret set` remedy to `stderr`, and exit nonzero.
- [ ] When both tokens are present and pass US-005 checks, skip the wizard without prompting in both TTY and non-TTY sessions.
- [ ] When both tokens are present in a TTY and fail US-005 checks, print the failed check and remedy via US-005, exit nonzero without launching Pi, and leave stored secrets unchanged.

### US-007: Guide first-time configuration

**Description:** As an operator, I want to see where to find each missing token so that I can finish setup in the active Herdr tab.

**Acceptance Criteria:**

- [ ] E3 after US-005 and US-006: Prompt only for missing keys (`PI_SLACK_APP_TOKEN` and/or `PI_SLACK_BOT_TOKEN`).
- [ ] Show step progress, the Slack settings path (`Basic Information -> App-Level Tokens` for `xapp-`; `OAuth & Permissions -> Bot User OAuth Token` for `xoxb-`, matching `docs/integrations/slack.md:51-52`), and masked input so typed tokens never echo.
- [ ] Validate entered values with US-005 checks and let the operator retry a failed key without re-entering valid keys.
- [ ] Support keyboard navigation (backspace, retry selection, and cancel) and honor `NO_COLOR` by emitting plain text with zero ANSI color escapes.

### US-008: Confirm or cancel setup

**Description:** As an operator, I want to review the destination before saving so that I can correct a mistake without changing stored secrets.

**Acceptance Criteria:**

- [ ] E3 after US-007: Display the resolved storage file path (`agro_env_file`) and request explicit confirmation before writing.
- [ ] Canceling at any prompt or confirmation exits cleanly (`0`) with zero writes to the secret file or `~/.pi/msg-bridge.json`.
- [ ] On confirmation, `.agro/scripts/slack-wizard.mjs` `(Proposal)` persists validated keys through `agro secret set <KEY>` (backed by `setSecret` in `.agro/cli/src/lib/secrets.ts:14-15,57-67`) with mode `0600` instead of hand-editing `.env`, preserving unrelated keys.
- [ ] After saving, continue directly to Pi launch without a second command. The next `agro gateway slack` run skips setup without prompting.

### US-009: Prevent duplicate Slack connections

**Description:** As an operator, I want to identify the session that owns Slack so that I do not interrupt a running agent.

**Acceptance Criteria:**

- [ ] E4 after US-003: Remove the `gateway.sh pi` boot autostart from `.devcontainer/entrypoint.sh:529-542` and the default `client-slack-pi` tmux requirement from `.agro/scripts/sandbox-healthcheck.sh:102-110`. Update `GATEWAY_RESTORE_SCRIPT` (`.agro/cli/src/lib/hands/docker-provider.ts:86-89`) to skip `pi` on brain start to match the container boot no-autostart policy, and update `docs/lifecycle-commands.md:1055-1059`.
- [ ] Start the named tmux session `client-slack-pi` only when the caller passes explicit `agro gateway slack --headless`.
- [ ] In `--headless` mode, `slack.owner.lock` records the `client-slack-supervise.sh` supervisor PID with `EXIT`, `INT`, `TERM`, and `HUP` traps. If the killed supervisor exits before its trap runs after `tmux kill-session` (`.agro/scripts/gateway.sh:310-321`), `--stop` and `--restart` explicitly release `slack.owner.lock`.
- [ ] Acquire a dedicated ownership lock directory `$HOME/.pi/gateway/slack.owner.lock` atomically with `mkdir` `(Proposal)`, separate from `$HOME/.pi/msg-bridge.lock` (`.agro/scripts/gateway.sh:166`, `.devcontainer/client-slack-supervise.sh:10,60`). Remove `$HOME/.pi/msg-bridge.lock` only after acquiring `slack.owner.lock`. Write owner metadata inside `slack.owner.lock`: `mode` (`foreground` or `headless`), `pid`, `owner` (Herdr tab or pane identifier, or `tty` / tmux session name fallback), and `started_at` (UTC timestamp).
- [ ] When a live owner holds `slack.owner.lock`, print the active owner metadata to `stderr`, preserve `slack.owner.lock`, `$HOME/.pi/msg-bridge.lock`, and the running session, and exit nonzero.
- [ ] When `slack.owner.lock` records a dead PID, reclaim the stale lock atomically and write the new owner metadata.

### US-010: Launch Pi in the current tab

**Description:** As an operator, I want to run Pi in the active Herdr tab (for example `slack -> supervisor`) so that I stay in my open terminal.

**Acceptance Criteria:**

- [ ] E4 after US-005, US-006 and US-009: Install or update `pi-messenger-bridge` at `FORK_PIN` (`.agro/scripts/gateway.sh:14,158-163`) only when the bridge entry is absent or `.agro-pin` does not match `FORK_PIN`.
- [ ] Run `pi --extension "$BRIDGE_ENTRY" --extension "$RECOVERY_ENTRY" --approve` (`.devcontainer/client-slack-supervise.sh:77`) directly in the caller's current Herdr terminal without creating a tmux session.
- [ ] Register `EXIT`, `INT`, and `TERM` traps to release `slack.owner.lock` only when its recorded `pid` matches the owning process. If installation or connection fails, print the failure to `stderr`, release `slack.owner.lock`, exit nonzero, and print no readiness message.

### US-011: Keep the session through disconnects

**Description:** As an operator, I want to return to the same Pi session so that I can leave Herdr without stopping the agent.

**Acceptance Criteria:**

- [ ] E4 after US-010: Disconnecting and reconnecting a Herdr client keeps the same Pi PID and single Slack connection active without opening a second connection.
- [ ] `agro gateway status` reports the active foreground owner (`mode`, `pid`, `owner`, `started_at`) both before and after Herdr reconnect.
- [ ] Exiting Pi cleanly, on error, or on `SIGINT`/`SIGTERM` runs the trap to verify the owned `pid` and release `slack.owner.lock` so the next `agro gateway slack` starts cleanly.

### US-012: Verify pairing and a channel reply

**Description:** As an operator, I want to confirm which session answers my mention so that I can verify the intended agent receives Slack messages.

**Acceptance Criteria:**

- [ ] E5 after US-008 and US-011: Pair by DM against an authorized test Slack app. Confirm `/trusted` lists the operator and `/channels` lists the authorized test channel.
- [ ] Post one unique `@mention` in the authorized test channel. Confirm the intended supervisor Pi session receives the mention and posts one matching threaded reply.
- [ ] Save redacted transcripts for pairing, `/trusted`, `/channels`, and the mention/reply pair under `.agro/tasks/pi-slack-agent/evidence/US-012/`.

### US-013: Verify restart and document migration

**Description:** As an operator, I want to repeat setup from the published instructions so that I can upgrade without losing my pairing.

**Acceptance Criteria:**

- [ ] E5 after US-002 and US-012: Restart `agro gateway slack` and confirm `auth.trustedUsers` and `auth.channels` in `~/.pi/msg-bridge.json` stay intact without re-pairing.
- [ ] Verify `agro gateway slack --headless` separately in isolation as the secondary tmux fallback, and record the transcript under `.agro/tasks/pi-slack-agent/evidence/US-013/`.
- [ ] Record the manual verification transcript in `.agro/tasks/pi-slack-agent/evidence/manual-review.md`.
- [ ] Update all docs listed in Key Integration Points and `CHANGELOG.md` under `## [Unreleased]`.

## Summary

At `fd4ad46`, `agro gateway pi` starts a detached `client-slack-pi` tmux session (`.agro/scripts/gateway.sh:179-186`) that `.devcontainer/entrypoint.sh:529-542` autostarts on boot. When the environment defines `PI_SLACK_BOT_TOKEN`, `.agro/scripts/gateway.sh:145-151` skips reading `PI_SLACK_APP_TOKEN` from `$SLACK_ENV`. This plan moves Slack to foreground `agro gateway slack` in Herdr and reserves tmux for `--headless`. It adds pre-launch probes, guided TTY setup, atomic ownership locking, and print-only native guidance for Hermes and OpenClaw.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/cli.ts:149,390-403,1454-1458` | `printGatewayHelp`, `gateway` dispatch | List `slack` and `--headless` in CLI help and forward arguments to `runGateway`. |
| `.agro/cli/src/commands/lifecycle.ts:412-422` | `runGateway` | Spawn `.agro/scripts/gateway.sh` with `AGRO_PROJECT_ROOT` and inherited stdio. |
| `.agro/cli/src/lib/secrets.ts:14-15,57-67` | `SECRET_KEYS`, `setSecret` | Define and persist `PI_SLACK_APP_TOKEN` and `PI_SLACK_BOT_TOKEN` in AGRO secret storage. |
| `.agro/scripts/paths.sh:26-32` | `agro_env_file` | Resolve the project `.env` or `.devcontainer/.env` secret file path. |
| `.agro/scripts/gateway.sh:13-23,77-187,214-338` | `SLACK_ENV`, `FORK_PIN`, `usage`, `show_status`, `open_msg_bridge`, `start_pi`, `start_hermes`, `start_openclaw`, dispatch | Route `slack`, `--headless`, and foreground Pi launch; collapse `open_msg_bridge` (`:98-133,291`) into deprecated alias routing to `slack`. Print native guidance for bare `hermes`/`openclaw`; keep explicit `--attach`/`--restart`/`--stop` tmux handling (`:214-286,299-338`) and `status`. |
| `.devcontainer/entrypoint.sh:529-542` | `gateway.sh pi` boot block | Remove automatic Slack startup on container boot. |
| `.devcontainer/seed-msg-bridge.sh:1-35` | `jq` seed merge | Preserve `auth.trustedUsers` and `auth.channels`; exit nonzero without writes on malformed JSON. |
| `.devcontainer/client-slack-supervise.sh:10-15,60,77` | `LOCK`, `STATE_DIR`, `pi --extension` | Keep headless supervision and state files; remove unconditional lock deletion at `:60`. |
| `.agro/scripts/sandbox-healthcheck.sh:102-110` | `require_session client-slack-pi` | Stop requiring `client-slack-pi` tmux session by default after boot no-autostart. |
| `.agro/cli/src/lib/hands/docker-provider.ts:86-89` | `GATEWAY_RESTORE_SCRIPT` | Skip `pi` on brain start to match the container boot no-autostart policy; continue restoring `hermes` and `openclaw` from `~/.pi/gateway/$b.state`. |
| `.pi/install/slack-manifest.yaml:38-54,65` | `oauth_config.scopes.bot`, `socket_mode_enabled` | Read-only source for required bot scopes and Socket Mode expectation in US-005 probes. |
| `docs/integrations/slack.md`, `docs/lifecycle-commands.md:82,1055-1059`, `docs/harnesses/overview.md:138-149`, `docs/harnesses/pi.md:182-183`, `docs/harnesses/hermes.md:165-199`, `docs/harnesses/openclaw.md:91-126`, `docs/connecting.md:306`, `README.md:197-254`, `.agro/cli/README.md:92`, `.agro/skills/t3/references/sandbox-processes.md:35,80,99`, `CHANGELOG.md:9` | Gateway docs and `## [Unreleased]` | Document `agro gateway slack`, brain restore skipping `pi`, deprecation notices, native setup commands, tmux session table, and release notes. |
| `.agro/scripts/slack-preflight.mjs` `(Proposal)` | Preflight probe helper (US-005) | Run `auth.test` and `apps.connections.open` probes with timeout, verify manifest scopes, classify four error types, and redact secrets. |
| `.agro/scripts/slack-lock.sh` `(Proposal)` | Ownership lock helper (US-009, US-011) | Atomically acquire, inspect, reclaim stale, and trap-release `$HOME/.pi/gateway/slack.owner.lock`. |
| `.agro/scripts/slack-wizard.mjs` `(Proposal)` | Setup wizard (US-007, US-008) | Prompt for missing tokens in a TTY, mask input, support retry and `NO_COLOR`, confirm, and save. |

## Interface Integration Points

| Surface | Change Type | Scope |
|---|---|---|
| Gateway CLI | Command | `agro gateway slack [--headless]`, `status`, deprecated `pi`/`msg-bridge` aliases, bare `hermes`/`openclaw` guidance, and headless-only control flags (US-001–US-003). |
| Interactive terminal | Wizard `(Proposal)` | TTY-only guided token setup with validation, confirmation, and non-TTY fast-fail (US-006–US-008). |
| Container boot and healthcheck | Lifecycle | Remove default Slack boot autostart and default `client-slack-pi` tmux healthcheck requirement (US-009). |
| Documentation | Guides and changelog | Update all docs listed in Key Integration Points and `CHANGELOG.md` under `## [Unreleased]` (US-013). |

## Storage

- Reuse AGRO secret storage (`PI_SLACK_APP_TOKEN` and `PI_SLACK_BOT_TOKEN` in `.agro/cli/src/lib/secrets.ts:14-15`, resolved by `agro_env_file` at `.agro/scripts/paths.sh:26-32`, mode `0600`). Resolve each token independently; when both the process environment and `agro_env_file` define a key, the process environment overrides AGRO secret storage per key (matching `.agro/scripts/sandbox-healthcheck.sh:102-103`).
- Reuse `~/.pi/msg-bridge.json` (mode `0600`, merged by `.devcontainer/seed-msg-bridge.sh:1-35`) for `auth.trustedUsers` and `auth.channels`.
- Keep `$HOME/.pi/gateway/slack.owner.lock` `(Proposal)` (`mode`, `pid`, `owner`, `started_at`) separate from `pi-messenger-bridge`'s `$HOME/.pi/msg-bridge.lock` and `$HOME/.pi/gateway/` state files (`.devcontainer/client-slack-supervise.sh:10-15`). In `--headless` mode, `pid` records the `client-slack-supervise.sh` supervisor PID.
- Add no new configuration file.

## Architectural Decisions

### Approved scope

- `agro gateway slack` launches Pi in the current Herdr terminal. Use `--headless` for the optional tmux path. Do not autostart Slack on container boot.
- Keep one connection per Slack app. Report the existing owner instead of taking over the connection.
- Guide interactive users through missing settings. Report invalid configuration with a remedy. Never prompt an unattended caller.
- Reuse AGRO secret storage. Preserve trust and channels. Add no configuration file.
- Deprecate `agro gateway pi` and `agro gateway msg-bridge` with migration notices. Retain both aliases until the next major release. Do not remove them in this task.
- Keep `agro gateway status` for both modes. Reserve `--attach`, `--restart` and `--stop` for headless operation.
- Bare Hermes and OpenClaw commands print native setup guidance only. Keep webhook escalation outside this task.

### Resolved decisions

- **Brain restore policy (OQ1):** `GATEWAY_RESTORE_SCRIPT` (`.agro/cli/src/lib/hands/docker-provider.ts:86-89`) skips `pi` on brain start to match the container boot no-autostart policy. Update `docs/lifecycle-commands.md:1055-1059` to match.
- **Hermes and OpenClaw flags (OQ2):** Bare `agro gateway hermes` and `agro gateway openclaw` print native setup guidance only (exit `0`, zero side effects). Explicit `--attach`, `--restart`, and `--stop` on `hermes` or `openclaw` keep their existing tmux lifecycle handling (`.agro/scripts/gateway.sh:214-286,299-338`) so running sessions stay reachable. `agro gateway status` continues reporting live `hermes` and `openclaw` sessions.
- **Per-key token precedence (OQ3):** Resolve `PI_SLACK_APP_TOKEN` and `PI_SLACK_BOT_TOKEN` independently. When both the process environment and AGRO secret storage (`agro_env_file`) define a key, the process environment overrides AGRO secret storage per key (matching `.agro/scripts/sandbox-healthcheck.sh:102-103`).
- **Deprecated `msg-bridge` routing (OQ4):** `agro gateway msg-bridge` routes directly to `agro gateway slack` with a deprecation notice naming `agro gateway slack` on `stderr`. Collapse `open_msg_bridge` (`.agro/scripts/gateway.sh:98-133,291`) into the deprecated alias path alongside `agro gateway pi`; callers wanting tmux pass `--headless`.
- **Secondary verification target (OQ5):** US-013 verifies `agro gateway slack --headless` separately in isolation as the secondary tmux fallback and records the transcript in `.agro/tasks/pi-slack-agent/evidence/US-013/` and `.agro/tasks/pi-slack-agent/evidence/manual-review.md`.

Proposed module layout `(Proposal)`: `.agro/scripts/slack-preflight.mjs` owns US-005 probes, `.agro/scripts/slack-lock.sh` owns US-009/US-011 locking, and `.agro/scripts/slack-wizard.mjs` owns US-007/US-008 setup. US-010 integrates foreground launch in `.agro/scripts/gateway.sh`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/cli-first-help.test.ts` | `agro --help` and `agro gateway --help` list `slack` and `--headless` | US-001 |
| `.agro/cli/src/__tests__/lifecycle.test.ts` (extends `:260-300`) | `slack`, `--headless`, and gateway arg passthrough | US-001, US-003 |
| `.agro/scripts/__tests__/gateway.test.ts` | Foreground vs `--headless`, unknown provider exit `2`, bare `hermes`/`openclaw` exit `0`, deprecated `pi`/`msg-bridge` notices, headless-only flags, `--stop`/`--restart` lock release, stale-lock `status`, token resolution, pin install | US-001, US-002, US-003, US-004, US-009, US-010, US-011 |
| `.agro/scripts/__tests__/entrypoint.test.ts` (updates `:239,308-365`) | Boot script skips `gateway.sh pi` autostart | US-009 |
| `.agro/scripts/__tests__/sandbox-healthcheck.test.ts` (updates `:194-220`) | Healthcheck passes when `client-slack-pi` tmux session is absent by default | US-009 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` (updates `:2938-3025`) | `GATEWAY_RESTORE_SCRIPT` skips `pi` on brain start while restoring `hermes` and `openclaw` | US-009 |
| `.agro/scripts/__tests__/seed-msg-bridge.test.ts` `(Proposal)` | Preserves `auth.trustedUsers` and `auth.channels`, accepts absent file, exits nonzero with zero writes on malformed JSON | US-004 |
| `.agro/scripts/__tests__/slack-preflight.test.ts` `(Proposal)` | `auth.test` and `apps.connections.open` error classes, unexpected API error code, manifest scope check, timeout, token redaction, no-launch guard | US-005 |
| `.agro/scripts/__tests__/slack-wizard.test.ts` `(Proposal)` | TTY, non-TTY, and `--headless` TTY fast-fail routing; present-but-invalid no-overwrite exit. Missing-only prompts, masked input, keyboard navigation, retry, `NO_COLOR`, cancel zero writes, confirm saves via `agro secret set` and launches | US-006, US-007, US-008 |
| `.agro/scripts/__tests__/slack-lock.test.ts` `(Proposal)` | Atomic `mkdir` contention, `slack.owner.lock` vs `msg-bridge.lock` separation, owner metadata (`mode`/`pid`/`owner`/`started_at`), `client-slack-supervise.sh` supervisor PID and `EXIT`/`INT`/`TERM`/`HUP` trap release, stale-PID reclaim | US-009, US-010, US-011 |

### Evidence required for each story

Before acceptance, save proof under `.agro/tasks/pi-slack-agent/evidence/<story-id>/<check-slug>.md`. Use one file per acceptance check. Include the tested commit SHA, command or action, expected result, observed result, and exit code when applicable. Redact tokens, pairing codes, and private messages.

The advisor verifies each record and cites the files in the story's `prd.json` notes. Attach the redacted results to the matching Kanban card when refreshing the spec. Mark the story Done only when `passes` is true and every check has proof for the accepted commit. If proof is missing or stale, keep the story in Review. A proposal, mock, or passing unrelated test is not proof.

| Story | Required artifacts |
|---|---|
| US-001 | CLI help and dispatch transcript; unknown-provider exit `2` and missing-`pi` error output. |
| US-002 | Bare `hermes` and `openclaw` outputs; exit `0` and zero-side-effect checks. |
| US-003 | Alias and flag compatibility matrix; deprecation notices, `status` in both modes, and foreground flag rejection results. |
| US-004 | Independent mixed-source token tests; absent-file, state-preservation, and malformed-JSON zero-write tests. |
| US-005 | Four Slack error fixtures; failed check name, remedy, full redaction, and no-launch assertions. |
| US-006 | TTY and non-TTY transcripts; prompt-free configured launch check. |
| US-007 | First-run and partial setup transcripts; masked input, keyboard navigation, retry, and `NO_COLOR` tests. |
| US-008 | Cancel zero-write and confirm save state comparisons; direct launch and prompt-free second run transcripts. |
| US-009 | Boot and healthcheck traces; atomic concurrent-start, owner metadata, stale-PID reclaim, and `--headless` tmux checks. |
| US-010 | Bridge pin check and extension load trace; foreground process without tmux and failure-path lock release checks. |
| US-011 | Same Pi PID across Herdr reconnect; `status`, clean/error exit lock release, and restart evidence. |
| US-012 | Redacted DM pairing, `/trusted`, and `/channels` output; matching Slack and supervisor records for one unique `@mention` and reply. |
| US-013 | Restart preservation transcript; isolated `agro gateway slack --headless` transcript under `.agro/tasks/pi-slack-agent/evidence/US-013/`; `manual-review.md`, diffs for all docs listed in Key Integration Points, and `CHANGELOG.md` diff. |

## Design Principles

- Fail fast before process launch; never run an unauthenticated bridge silently.
- Redact secret values across `stdout`, `stderr`, logs, and saved evidence.
- Keep ownership state explicit and atomic across foreground and headless modes.

## Out of Scope

- Webhook escalation.
- Changes to native Hermes or OpenClaw tools.
- Removing the deprecated `agro gateway pi` or `agro gateway msg-bridge` aliases in this release.
- Multi-app Slack multiplexing inside a single Pi session.

## Open Questions

None. Architectural Decisions and the user stories above resolve all five operator decisions from grading; no unresolved policy choice blocks implementation.

## Acceptance Criteria

- [ ] All 13 user stories (`US-001` through `US-013`) pass automated tests and have verified evidence for the accepted commit.
- [ ] One authorized Slack `@mention` receives one matching reply from the intended supervisor Pi session, and restart preserves `auth.trustedUsers` and `auth.channels`.
- [ ] All docs listed in Key Integration Points and `CHANGELOG.md` (`## [Unreleased]`) reflect the shipped behavior.

## Lessons

## Lessons

- **Leading-space DM workaround for Slack slash-command collisions:** When a DM starts with `/trusted`, `/channels`, or `/enable` at column 0, Slack routes it as a workspace Slash Command instead of a regular DM message (which fails with *"app did not respond"* if another app owns the command or the app manifest does not register it). Sending a leading space (` /trusted`, ` /channels`, ` /enable <CHANNEL_ID>`) routes directly through `pi-messenger-bridge`'s DM message handler. Documented in `docs/integrations/slack.md` (`70457795`) and kept as a troubleshooting note in this PR.
- **Node 24 `--env-file` flag collision:** Invoking `node "$wizard_script" --env-file "$SLACK_ENV"` fails under Node 24 because Node intercepts `--env-file` before the script sees it. Passing `--` (`node -- "$wizard_script" --env-file "$SLACK_ENV"`) keeps argument parsing portable across Node versions.
- **Sandbox-routing provenance hash:** `docs/lifecycle-commands.md` is hashed by `.agro/scripts/__tests__/helpers/sandbox-routing.ts`. Any edit to `docs/lifecycle-commands.md` must refresh `provenance.instructionSha256` in `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json`.
- **Running `vitest` without a controlling PTY:** Running the full `pnpm test` suite attached to an interactive PTY can stall on the `zsh -fic` clipboard test due to TTY job control; running `setsid pnpm test </dev/null` avoids the hang.

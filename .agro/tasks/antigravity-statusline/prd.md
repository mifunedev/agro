# PRD: Antigravity CLI status line

Status: DRAFT

## User Stories

### US-001: Add canonical Antigravity CLI status line script and tests

**Description:** As an operator, I want `.agro/install/antigravity-statusline.sh` so that `agy` shows the same context, quota, and git summary as Claude Code.

**Acceptance Criteria:**

- [ ] `.agro/install/antigravity-statusline.sh` exists with executable mode `0755` and passes `bash -n .agro/install/antigravity-statusline.sh`.
- [ ] The script reads Antigravity CLI JSON from `stdin` and prints `[<model>[ · <effort>]] <pct>% context[ > <usage>][ > <branch>]` to `stdout`.
- [ ] When `.model.effort` is non-empty and `.model.display_name` ends with `(<effort>)`, the script strips the duplicate suffix before appending ` · <effort>`.
- [ ] When `.model` is `null` or empty, the script prints `Antigravity` as the model name and `0% context`.
- [ ] The script rounds `.context_window.used_percentage` to an integer and defaults to `0` when absent or `null`.
- [ ] The script filters `.quota` to non-disabled objects with a numeric `remaining_fraction`, prefers buckets matching the active model family (`gemini`, `claude`, `gpt|openai`), and falls back to all non-disabled buckets when no bucket matches.
- [ ] The script converts each `remaining_fraction` to a used percentage clamped to `0..100`, labels `5h` and `7d` windows, preserves sub-tier prefixes, and formats weekly reset timestamps in local time (`↻ %a %b %-d %H:%M`) from `reset_time` or `reset_in_seconds`.
- [ ] The script resolves the git branch or short detached `HEAD` SHA inside `.workspace.current_dir` or `.cwd`, and omits the branch segment outside a git work tree.
- [ ] The script exits `0` and prints a fallback line when `stdin` is empty or contains invalid JSON.
- [ ] `.agro/scripts/__tests__/antigravity-statusline.test.ts` fails before the script exists and passes every case above through `pnpm test:scripts`.

### US-002: Seed Antigravity status line and settings in image and entrypoint

**Description:** As an operator, I want sandboxes to seed the Antigravity status line and settings so that `agy` displays it without clobbering user edits.

**Acceptance Criteria:**

- [ ] `.devcontainer/Dockerfile` installs `/home/sandbox/install/antigravity-statusline.sh` to `/home/sandbox/.gemini/antigravity-cli/statusline.sh` with mode `0755` owned by `sandbox:sandbox`.
- [ ] `.devcontainer/Dockerfile` writes `/home/sandbox/.gemini/antigravity-cli/settings.json` with mode `0600` owned by `sandbox:sandbox`, containing `"defaultPermissionMode": "bypassPermissions"` and `"statusLine": {"type": "command", "command": "~/.gemini/antigravity-cli/statusline.sh", "padding": 0}`.
- [ ] `.devcontainer/entrypoint.sh` defines a fenced `seed_antigravity_config` helper (`# >>> seed_antigravity_config >>>` to `# <<< seed_antigravity_config <<<`) and calls it from `repair_home_mount_ownership`.
- [ ] When `<dest>/.gemini/antigravity-cli/statusline.sh` does not exist, `seed_antigravity_config` copies the seed script from `${AGRO_HOME_SEED_SRC:-/opt/home-seed}/.gemini/antigravity-cli/statusline.sh` (or `${AGRO_IMAGE_SEED_SRC:-/opt/agro-seed}/.agro/install/antigravity-statusline.sh`) with mode `0755`.
- [ ] When `<dest>/.gemini/antigravity-cli/settings.json` does not exist, `seed_antigravity_config` writes the default JSON with `defaultPermissionMode` and `statusLine` at mode `0600`.
- [ ] When `<dest>/.gemini/antigravity-cli/statusline.sh` or `<dest>/.gemini/antigravity-cli/settings.json` already exists, `seed_antigravity_config` leaves the existing file unchanged.
- [ ] `.agro/scripts/__tests__/entrypoint-seed.test.ts` tests fresh seeding, file modes (`0755` and `0600`), valid JSON keys, and non-clobber behavior on re-run.
- [ ] `.agro/cli/src/__tests__/harness-catalog.test.ts` asserts that `.devcontainer/Dockerfile` and `.devcontainer/entrypoint.sh` include both `defaultPermissionMode` and `statusLine`.
- [x] `pnpm test:scripts` and `pnpm typecheck` exit `0`.

### US-003: Document the Antigravity CLI status line and update changelog

**Description:** As an operator, I want `docs/harnesses/antigravity-cli.md` and `CHANGELOG.md` updated so that operators know the default status line and override commands.

**Acceptance Criteria:**

- [ ] `docs/harnesses/antigravity-cli.md` adds a `## Status line` section describing the default output format, `~/.gemini/antigravity-cli/statusline.sh`, `~/.gemini/antigravity-cli/settings.json`, the existing-sandbox enable command (`/statusline ~/.gemini/antigravity-cli/statusline.sh`), and the override commands (`/statusline off` and `/statusline delete`).
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/harnesses/antigravity-cli.md` exits `0`.
- [ ] `CHANGELOG.md` adds one entry under `## [Unreleased]` -> `### Added` linking to the GitHub issue.

### US-004: Capture manual review evidence

**Description:** As a reviewer, I want a command transcript in `.agro/tasks/antigravity-statusline/evidence/manual-review.md` so that I can verify output and seeding.

**Acceptance Criteria:**

- [ ] `.agro/tasks/antigravity-statusline/evidence/manual-review.md` records `bash .agro/install/antigravity-statusline.sh` outputs and exit code `0` for four payloads: full quota, startup `null` fields, outside-git directory, and malformed JSON.
- [ ] `.agro/tasks/antigravity-statusline/evidence/manual-review.md` runs the fenced `seed_antigravity_config` helper against a new temporary path that does not exist yet, prints the created file modes and JSON, verifies that a second run preserves custom edits, and deletes the temporary directory.
- [ ] `.agro/tasks/antigravity-statusline/evidence/manual-review.md` records `pnpm test:scripts` and `pnpm typecheck` exiting `0`.

## Summary

`.claude/settings.json` ships a project-level `statusLine` command for Claude Code. That command prints model, effort, context percentage, usage limits with reset time, and git branch. Antigravity CLI (`agy`) reads `statusLine` only from user-level `~/.gemini/antigravity-cli/settings.json`. It pipes its own JSON schema on `stdin` (`model.effort`, `quota.<bucket>.remaining_fraction`, `reset_time`, `reset_in_seconds`, and `workspace.current_dir`).

`.devcontainer/Dockerfile` and `.devcontainer/entrypoint.sh` already seed `~/.gemini/antigravity-cli/settings.json` with `{"defaultPermissionMode": "bypassPermissions"}` when absent. This task adds `.agro/install/antigravity-statusline.sh`. Fresh sandboxes receive both `statusline.sh` and `statusLine` in `settings.json`. Existing sandboxes receive missing `statusline.sh` without overwriting user files.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/install/antigravity-statusline.sh` | Top-level script | Canonical Antigravity CLI status line renderer |
| `.devcontainer/Dockerfile` | `home` stage lines 150-164, `final` stage `/opt/home-seed` | Bakes `statusline.sh` and default `settings.json` into the image |
| `.devcontainer/entrypoint.sh` | `seed_antigravity_config`, `repair_home_mount_ownership` | Seeds missing Antigravity script and settings on container boot |
| `.agro/manifest.json` | `include` (`install/**`) | Ships `.agro/install/antigravity-statusline.sh` in the portable control plane |
| `.agro/scripts/__tests__/antigravity-statusline.test.ts` | Unit suite | Tests status line rendering and failure safety |
| `.agro/scripts/__tests__/entrypoint-seed.test.ts` | `seed_antigravity_config` tests | Tests fresh seeding, modes, and non-clobber behavior |
| `.agro/cli/src/__tests__/harness-catalog.test.ts` | `antigravity-cli` defaults test | Pins `Dockerfile` and `entrypoint.sh` defaults |
| `docs/harnesses/antigravity-cli.md` | `## Status line` | Documents defaults and `/statusline` overrides |
| `CHANGELOG.md` | `## [Unreleased]` | Records the user-facing change |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Antigravity CLI `statusLine` | New default script | Renders model, effort, context %, quota usage, and git branch |
| `~/.gemini/antigravity-cli/settings.json` | Added default key | Adds `statusLine` alongside `defaultPermissionMode` on fresh seed |
| Public docs | New section | Documents status line defaults, enable command, and overrides |

## Storage

Sandbox home volume persists `~/.gemini/antigravity-cli/statusline.sh` (`0755`) and `~/.gemini/antigravity-cli/settings.json` (`0600`). No database, cache file, or background state exists.

## Architectural Decisions

- Source of truth: `.agro/install/antigravity-statusline.sh` owns the status line script. `.devcontainer/Dockerfile` copies `.agro/install/` into `/home/sandbox/install/` and installs the script to `/home/sandbox/.gemini/antigravity-cli/statusline.sh` before snapshotting `/opt/home-seed`.
- Host and sandbox: the script runs inside the sandbox container when `agy` refreshes its TUI. Host tests run `pnpm test:scripts` and `pnpm typecheck`.
- Lifecycle door: no `agro` CLI verb changes. `agro harness install antigravity` keeps its existing `catalog.ts` entry.
- Canonical and provider surfaces: the script lives under `.agro/install/`, which `.agro/manifest.json` already exports. No `.claude/` or `.agents/` symlink changes because Antigravity CLI ignores project-level `statusLine` settings.
- Root and scaffold: `.devcontainer/Dockerfile` and `.devcontainer/entrypoint.sh` deliver the defaults to new sandboxes, and `.agro/manifest.json` includes the canonical script for initialized projects.
- Non-clobber on existing `settings.json`: `seed_antigravity_config` writes `settings.json` only when the file does not exist. Merging `statusLine` into an existing `settings.json` would undo `/statusline delete`, because `agy` removes the `statusLine` key on delete.
- Interactive and headless processes: the script runs only during interactive `agy` TUI sessions within the CLI's 5-second command timeout and 300 ms throttle. No daemon or tmux session starts.
- Local and remote operation: the script uses `bash`, `jq`, and `git`, which the sandbox image installs on both local Docker hosts and remote VMs.
- Parallel operation: the script is stateless and inspects `.workspace.current_dir` with `git -C`, so parallel `agy` sessions in separate worktrees share no mutable state.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/antigravity-statusline.test.ts` | Docs payload, 5h + weekly + multi-family quota filter, sub-tier prefixes, fractional `reset_time`, `reset_in_seconds` fallback, disabled bucket, startup `null` fields, git branch, detached `HEAD`, non-git directory, malformed `stdin` | US-001 |
| `.agro/scripts/__tests__/entrypoint-seed.test.ts` | Fresh home seeding, `0755`/`0600` modes, JSON key assertions, existing `statusline.sh` and `settings.json` preserved | US-002 |
| `.agro/cli/src/__tests__/harness-catalog.test.ts` | `Dockerfile` and `entrypoint.sh` carry `defaultPermissionMode` and `statusLine` | US-002 |
| `.agro/tasks/antigravity-statusline/evidence/manual-review.md` | Fresh temp-home seed transcript, script fixture outputs, `pnpm test:scripts`, `pnpm typecheck` | US-004 |

## Design Principles

- Match the `.claude/settings.json` status line format so operators see one consistent layout across Claude Code and Antigravity CLI.
- Never overwrite operator-owned files in `~/.gemini/antigravity-cli/`.
- Never exit non-zero from the status line script, because Antigravity CLI disables the status line after 30 consecutive failures.
- Keep one canonical script in `.agro/install/` rather than embedding escaped shell strings in `Dockerfile` and `entrypoint.sh`.

## Out of Scope

- Changing the Claude Code status line in `.claude/settings.json`.
- Mutating an existing `~/.gemini/antigravity-cli/settings.json` on container restart.
- Changing `defaultPermissionMode` or adding `toolPermission` to seeded Antigravity CLI settings.
- Adding a post-install hook mechanism to `.agro/cli/src/lib/harnesses/catalog.ts`.
- Status line configuration for Codex, Pi, or other harnesses.

## Open Questions

None.

## Acceptance Criteria

- [x] Each story passes.
- [x] `pnpm test:scripts` and `pnpm typecheck` exit `0`.
- [x] CI on the PR is green.

## Lessons

- Claim: The independent code review of `development...737e28b8` found no defect that needs a fix. Evidence: the seed paths resolve: `.agro/install/` is copied to `/home/sandbox/install/` before the `install` step, and `/opt/home-seed` comes from the `home` stage. `seed_antigravity_config` runs after `seed_home`. The targeted vitest suites pass 23/23. Outcome: dropped, with no finding to repair.
- Claim: `bundle-identity.test.ts` fails under umask `002` with `agro clipboard: unsafe directory`. Evidence: the test passes 6/6 under umask `022`, CI is green, and the PR changes no clipboard file. Outcome: dropped, because the failure is an environment flake outside this PR.
- Claim: The original advisor session stopped after the push because the Antigravity quota ran out. Evidence: the pane showed `Individual quota reached` during the CI and review step. Outcome: dropped, because this is a process observation. A Claude Code session completed the review and Close steps.

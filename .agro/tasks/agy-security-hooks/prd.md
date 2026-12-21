# PRD: Bake Antigravity CLI security hooks into AGRO harness

Status: DRAFT

## User Stories

### US-001: Canonical Antigravity CLI hook adapter, config, and provider symlink

**Description:** As an operator, I want canonical Antigravity CLI hook files in `.agro/hooks/` and `.agents/hooks.json` so that `agy` enforces AGRO security guards.

**Acceptance Criteria:**

- [ ] `.agro/hooks/agro-agy-hook.sh` exists with executable mode `0755` and passes `bash -n .agro/hooks/agro-agy-hook.sh`.
- [ ] `.agro/hooks/agro-agy-hook.sh` translates `agy` camelCase `PreToolUse` stdin JSON (`toolCall.name`, `toolCall.args.CommandLine` or `command`, and file path fields `Path`, `AbsolutePath`, `TargetFile`, `DirectoryPath`, `SearchPath`, `SearchDirectory`, `file_path`, `path`) into canonical `.agro/hooks/` snake_case JSON (`tool_name`, `tool_input.command`, `tool_input.file_path`, `tool_input.path`).
- [ ] `.agro/hooks/agro-agy-hook.sh` resolves a bare hook filename against its own directory, `${AGRO_PROJECT_ROOT:-/home/sandbox/harness}/.agro/hooks`, and `$(git rev-parse --show-toplevel)/.agro/hooks`, and emits `{"decision":"allow"}` when the target hook is missing or non-executable.
- [ ] `.agro/hooks/agro-agy-hook.sh` maps canonical `permissionDecision: "deny"` and non-zero hook exits to `{"decision":"deny","reason":...}`, maps `permissionDecision: "ask"` to `{"decision":"ask","reason":...}`, forwards `stderr` warnings from exit-0 hooks such as `warn-devtcp.sh`, and emits `{"decision":"allow"}` otherwise.
- [ ] `.agro/hooks/agy-hooks.json` configures `agro-security-guards` `PreToolUse` hooks for `run_command` (`deny-env-dump.sh`, `warn-devtcp.sh`, `cc-safety-net hook --agy-cli` with `CC_SAFETY_NET_OFF=1` escape hatch) and file tools (`read_file|write_file|edit_file|view_file|write_to_file|replace_file_content|multi_replace_file_content|grep_search|find_by_name|list_dir` running `deny-secret-paths.sh`).
- [ ] `.agents/hooks.json` is a tracked symlink pointing to `../.agro/hooks/agy-hooks.json`, and `bash .agro/scripts/link-providers.sh --check` verifies `.agro/hooks/agro-agy-hook.sh`, `.agro/hooks/agy-hooks.json`, and `.agents/hooks.json`.
- [ ] `.agro/scripts/__tests__/agy-hooks.test.ts` verifies `deny-env-dump.sh`, `warn-devtcp.sh`, `deny-secret-paths.sh`, `cc-safety-net hook --agy-cli`, `CC_SAFETY_NET_OFF=1`, and adapter edge cases on `agy` `PreToolUse` payloads, and passes with `./node_modules/.bin/vitest run --pool=forks .agro/scripts/__tests__/agy-hooks.test.ts .agro/scripts/__tests__/standard-skills-link.test.ts .agro/scripts/__tests__/hermes-links.test.ts`.

### US-002: Bake Antigravity CLI hooks into sandbox image and entrypoint seeding

**Description:** As an operator, I want `.devcontainer/Dockerfile` and `.devcontainer/entrypoint.sh` to seed `~/.gemini/config/agro-agy-hook.sh` and `~/.gemini/config/hooks.json` so that every new and existing sandbox runs `agy` security hooks globally across all workspaces.

**Acceptance Criteria:**

- [ ] `.devcontainer/Dockerfile` installs `.agro/hooks/agro-agy-hook.sh` to `/home/sandbox/.gemini/config/agro-agy-hook.sh` with mode `0755` and installs `.agro/hooks/agy-hooks.json` to `/home/sandbox/.gemini/config/hooks.json` with mode `0644`, both owned by `sandbox:sandbox`.
- [ ] `seed_antigravity_config` in `.devcontainer/entrypoint.sh` seeds a missing `<dest>/.gemini/config/agro-agy-hook.sh` (`0755`) and `<dest>/.gemini/config/hooks.json` (`0644`) from `${AGRO_HOME_SEED_SRC:-/opt/home-seed}/.gemini/config/` with fallback to `${AGRO_IMAGE_SEED_SRC:-/opt/agro-seed}/.agro/hooks/`.
- [ ] `seed_antigravity_config` leaves an existing `<dest>/.gemini/config/agro-agy-hook.sh` or `<dest>/.gemini/config/hooks.json` unchanged on re-run.
- [ ] `.agro/scripts/__tests__/entrypoint-seed.test.ts` and `.agro/cli/src/__tests__/harness-catalog.test.ts` cover the new image and entrypoint seeding behavior and pass with `./node_modules/.bin/vitest run --pool=forks .agro/scripts/__tests__/entrypoint-seed.test.ts .agro/cli/src/__tests__/harness-catalog.test.ts`.

### US-003: Document Antigravity CLI security hooks and update changelog

**Description:** As an operator, I want user-facing documentation and `CHANGELOG.md` updated so that Antigravity CLI security hook wiring, seeding, and escape hatches are accurately documented.

**Acceptance Criteria:**

- [ ] `docs/harnesses/antigravity-cli.md` includes a `## Security hooks` section describing `.agro/hooks/agy-hooks.json`, `.agro/hooks/agro-agy-hook.sh`, `.agents/hooks.json`, `~/.gemini/config/` seeding, and `CC_SAFETY_NET_OFF=1`.
- [ ] `docs/security-considerations.md` documents Antigravity CLI under Section 2 (Wiring) and Section 3 (`cc-safety-net hook --agy-cli`).
- [ ] `docs/agro-directory-layout.md` lists `.agents/hooks.json` -> `../.agro/hooks/agy-hooks.json` in the provider exposure table.
- [ ] `CHANGELOG.md` adds one concise entry under `## [Unreleased]` / `### Added` (at most 250 characters) linking `#1787`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/harnesses/antigravity-cli.md docs/security-considerations.md docs/agro-directory-layout.md` exits 0.

### US-004: Capture manual review evidence

**Description:** As a reviewer, I want a reproducible command transcript at `.agro/tasks/agy-security-hooks/evidence/manual-review.md` so that I can verify hook decisions, `cc-safety-net --agy-cli`, and fresh-home seeding directly.

**Acceptance Criteria:**

- [ ] `.agro/tasks/agy-security-hooks/evidence/manual-review.md` records observed commands, outputs, and exit codes for `agro-agy-hook.sh` (`deny-env-dump.sh`, `warn-devtcp.sh`, `deny-secret-paths.sh`), `cc-safety-net hook --agy-cli` (allow, deny, `CC_SAFETY_NET_OFF=1`), `link-providers.sh --check`, and `seed_antigravity_config` on a fresh temp home directory.
- [ ] The transcript removes every temporary directory it creates.

## Summary

Antigravity CLI (`agy`) runs in zero-confirmation mode inside AGRO sandboxes (`defaultPermissionMode: "bypassPermissions"` and `alias agy='agy --dangerously-skip-permissions'`), matching Claude Code and Codex. Previously, `agy` security hooks existed only as hand-placed global files in `~/.gemini/config/` on one sandbox and were not tracked in `.agro/` or seeded into new sandboxes.

This plan puts `.agro/hooks/agro-agy-hook.sh` and `.agro/hooks/agy-hooks.json` in `.agro/hooks/` and links `.agents/hooks.json` via `link-providers.sh`. `.devcontainer/Dockerfile` and `seed_antigravity_config` in `.devcontainer/entrypoint.sh` seed `~/.gemini/config/agro-agy-hook.sh` and `~/.gemini/config/hooks.json`.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/hooks/agro-agy-hook.sh` | main script | Translates `agy` camelCase `PreToolUse` JSON to canonical `.agro/hooks/` snake_case JSON and maps responses back to `agy` protojson. |
| `.agro/hooks/agy-hooks.json` | `agro-security-guards` | Canonical `agy` `PreToolUse` hook manifest for `run_command` and file tools. |
| `.agents/hooks.json` | symlink | Workspace provider surface pointing to `../.agro/hooks/agy-hooks.json`. |
| `.agro/scripts/link-providers.sh` | `required_files`, `required_execs`, `provider_links` | Verifies `.agro/hooks/agro-agy-hook.sh`, `.agro/hooks/agy-hooks.json`, and `.agents/hooks.json`. |
| `.devcontainer/Dockerfile` | `home` stage | Installs `~/.gemini/config/agro-agy-hook.sh` (`0755`) and `~/.gemini/config/hooks.json` (`0644`) into the home seed. |
| `.devcontainer/entrypoint.sh` | `seed_antigravity_config` | Seeds missing `~/.gemini/config/` hook files on boot without overwriting existing user files. |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `.agents/hooks.json` | Added | Workspace symlink for Antigravity CLI hook discovery. |
| `~/.gemini/config/hooks.json` | Added | Global sandbox hook manifest seeded at image build and container boot. |
| `~/.gemini/config/agro-agy-hook.sh` | Added | Global sandbox adapter script seeded at image build and container boot. |
| `CC_SAFETY_NET_OFF=1` | Existing | Escape hatch honored by the `cc-safety-net hook --agy-cli` entry in `agy-hooks.json`. |

## Storage

N/A — hooks use stateless scripts and static JSON configuration files. This change adds no database or persistent runtime state.

## Architectural Decisions

- Canonical sources live in `.agro/hooks/` (`agro-agy-hook.sh` and `agy-hooks.json`) so `.agro/manifest.json` (`hooks/**`) and `link-providers.sh` own them as the single source of truth.
- Both workspace discovery (`.agents/hooks.json`) and global sandbox seeding (`~/.gemini/config/hooks.json`) use the same hook name (`agro-security-guards`) and identical manifest content, so workspace hooks work on host checkouts and global hooks protect independent clones under `projects/<owner>/<repo>/` inside sandboxes.
- `agro-agy-hook.sh` uses `jq` (already required by every script in `.agro/hooks/`) instead of spawning Node per tool call, reducing hook latency and avoiding temp-file cleanup races.
- `seed_antigravity_config` follows the existing non-destructive seeding pattern used for `statusline.sh` and `settings.json`: seed missing files, never overwrite user-modified files.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/agy-hooks.test.ts` | `deny-env-dump`, `warn-devtcp`, `deny-secret-paths`, `cc-safety-net --agy-cli`, `CC_SAFETY_NET_OFF=1`, adapter edge cases, schema and symlink checks | Full `agy` `PreToolUse` payload translation, allow/deny/ask decisions, stderr warning preservation, and manifest wiring. |
| `.agro/scripts/__tests__/entrypoint-seed.test.ts` | Fresh home seed, `AGRO_IMAGE_SEED_SRC` fallback, existing file preservation | `seed_antigravity_config` seeds `~/.gemini/config/agro-agy-hook.sh` and `hooks.json` safely. |
| `.agro/cli/src/__tests__/harness-catalog.test.ts` | Dockerfile and entrypoint assertions | Image and entrypoint include Antigravity CLI hook seeding. |
| `.agro/scripts/__tests__/standard-skills-link.test.ts` | `.agents/hooks.json` tracked symlink check | Provider symlink resolves into `.agro/hooks/agy-hooks.json`. |
| `.agro/scripts/__tests__/hermes-links.test.ts` | Fixture update for new `required_execs` / `required_files` | `link-providers.sh --init` succeeds in isolated worktrees. |

## Design Principles

- Canonical source in `.agro/`; compatibility symlinks in `.agents/`; never patch generated mirrors.
- Non-destructive container seeding: preserve operator-customized files in `~/.gemini/config/`.
- Fail open on missing hook binary per `agy` `hooks.md` contract; fail closed (deny) on non-zero hook exit or explicit `deny` decision.
- No explanatory comments in tracked code.

## Out of Scope

- `PostToolUse` or `Stop` hooks (`task-next-stop.sh`) for Antigravity CLI.
- Modifying the core matching logic of `deny-env-dump.sh`, `deny-secret-paths.sh`, or `warn-devtcp.sh`.
- Changing `cc-safety-net` version pin (`2.6.8`).

## Open Questions

None

## Acceptance Criteria

- [ ] `.agro/hooks/agro-agy-hook.sh` and `.agro/hooks/agy-hooks.json` exist as canonical sources and `.agents/hooks.json` links to `../.agro/hooks/agy-hooks.json`.
- [ ] `.devcontainer/Dockerfile` and `.devcontainer/entrypoint.sh` seed `~/.gemini/config/agro-agy-hook.sh` and `~/.gemini/config/hooks.json` without overwriting existing files.
- [ ] All unit and integration tests pass via `./node_modules/.bin/vitest run --pool=forks`, `pnpm typecheck` passes, and `bash .agro/scripts/link-providers.sh --check` exits 0.
- [ ] Documentation and `CHANGELOG.md` are updated and pass `ste-check.sh`.

## Lessons

- **Workspace-root relative lookup in `agy-hooks.json` (code review substantive finding):** When `agy` runs workspace hooks from the repository root on a host checkout without `AGRO_PROJECT_ROOT` or `~/.gemini/config/agro-agy-hook.sh`, only checking `../.agro/hooks/agro-agy-hook.sh` misses the adapter. Evidence: independent code review of `70cf5b9f`; verified by adding `.agro/hooks/agro-agy-hook.sh` and running `agy-hooks.test.ts` with `HOME=/nonexistent` and `AGRO_PROJECT_ROOT=/nonexistent` from both `.agents/` and repo root (34/34 passing in `6409f821`). Outcome: fixed in this PR.
- **Repeated seeding blocks in `seed_antigravity_config` (code review nit / simplify):** Seeding `statusline.sh`, `agro-agy-hook.sh`, and `hooks.json` duplicated the same fallback/install/chown block three times. Evidence: deduplicated into a single `for spec` loop in `e99f1f03` (`-30` net lines, `shellcheck` exit 0, 120/120 tests passing). Outcome: fixed in this PR.
- **Direct execution vs `bash "$RESOLVED_HOOK"` and empty-string `jq //` coalescing (code review nits):** Invoking `bash "$RESOLVED_HOOK"` instead of `"$RESOLVED_HOOK"` assumes bash hooks, and `jq //` only coalesces `null`/`false`. Evidence: all canonical `.agro/hooks/*.sh` scripts are bash and real `agy` tool schemas omit unset keys rather than sending empty strings alongside another path key. Outcome: dropped (no impact on canonical `.agro/hooks/*.sh` or `agy` tool schemas).
- **Active security hooks block raw shell payload repros during manual-review capture (dogfooding observation):** Running inline `printenv`/`.env` payloads or `bash -c "$(sed ...)"` inside an `agy`-guarded session triggered `deny-env-dump.sh` and `cc-safety-net` (`analysis.dynamic-shell-source`), proving the guards work live. Evidence: US-004 worker stopped per `AGENTS.md` and captured observed transcripts via sanctioned vitest runners (`agy-hooks.test.ts`, `entrypoint-seed.test.ts`) plus direct CLI checks. Outcome: dropped (process observation; guards behaved as intended).

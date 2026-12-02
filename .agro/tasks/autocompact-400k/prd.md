# PRD: Default Claude Code auto-compaction to 400k tokens

Status: DRAFT

## User Stories

### US-001: Set the 400k auto-compact window in the project settings

**Description:** As the operator, I want each AGRO Claude Code session to compact at 400k tokens of the 1M context window. Then unattended advisor launches start without the startup offer.

**Acceptance Criteria:**

- [ ] `jq -e '.autoCompactWindow == 400000' .claude/settings.json` exits 0.
- [ ] The diff of `.claude/settings.json` adds only the `autoCompactWindow` line. The `env`, `hooks`, and `permissions` blocks do not change.
- [ ] In a new temp `CLAUDE_CONFIG_DIR`, `claude -p /autocompact` run from the checkout prints `Auto-compact window for Opus 5.5: 400k tokens (from settings)`.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` / `### Changed` that links issue #1702.

### US-002: Document the default and the operator overrides

**Description:** As the operator, I want docs that state the 400k default and the override paths. Then I can raise or lower the window without a search.

**Acceptance Criteria:**

- [ ] `docs/harnesses/claude-code.md` has a section that names `autoCompactWindow`, the value `400000`, and links `https://code.claude.com/docs/en/settings-reference#autocompactwindow`.
- [ ] The section names three overrides: `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, `claude --autocompact <size>`, and `autoCompactWindow` in `.claude/settings.local.json`.
- [ ] The section states that `/autocompact` saves to user settings, and that the project value takes precedence over that saved value.
- [ ] `.agro/skills/supervisor/SKILL.md` § Duty 4 states that Claude Code advisors auto-compact at 400k tokens by default and points at `docs/harnesses/claude-code.md`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/harnesses/claude-code.md` exits 0.

### US-003: Record the manual review evidence

**Description:** As the advisor, I want a command transcript that proves the default and each override, so that the PR carries verifiable evidence.

**Acceptance Criteria:**

- [ ] `.agro/tasks/autocompact-400k/evidence/manual-review.md` holds the commands and outputs for these cases, each in a new temp `CLAUDE_CONFIG_DIR`: the default, `CLAUDE_CODE_AUTO_COMPACT_WINDOW=1M`, `--autocompact 1m`, `/autocompact 1m`, and a baseline settings file without the key.
- [ ] The transcript does not read or print a credential file.

## Summary

Claude Code v2.1.334 shows a blocking startup offer: "Autocompact now defaults to 400k tokens". A session that waits on the offer stops an unattended advisor launch. The CLI shows the offer only when no environment override and no settings file other than user settings sets a window.

Verified facts:

- The settings key `autoCompactWindow` takes a token count of `100000` or more, or `"auto"`. Source: https://code.claude.com/docs/en/settings-reference#autocompactwindow and the settings schema in the installed CLI.
- `CLAUDE_CODE_AUTO_COMPACT_WINDOW` sets the window and beats each settings file and `/autocompact`. Source: https://code.claude.com/docs/en/env-vars.
- A probe in a fresh `CLAUDE_CONFIG_DIR` gave these results. With no key, `/autocompact` reports `1m tokens (default for this model)`. With `"autoCompactWindow": 400000`, it reports `400k tokens (from settings)`. `CLAUDE_CODE_AUTO_COMPACT_WINDOW=1M` reports `1m tokens (from CLAUDE_CODE_AUTO_COMPACT_WINDOW)`. `--autocompact 1m` reports `1m tokens`. `/autocompact 1m` saves to user settings, and the project value stays active.
- `.claude/settings.json` is a hand-maintained tracked file. No `.agro/` source generates it. New workspaces clone the repository, and `.devcontainer/entrypoint.sh` seeds the file into an empty workspace volume.
- Codex (`.codex/config.toml`) and Pi (`.pi/settings.json`) use `gpt-6.1-sol`. Its context window is 500k tokens. The 1M window problem does not apply to them.

Selected approach: add `"autoCompactWindow": 400000` to `.claude/settings.json`. Prefer the settings key to the environment variable. The environment variable would block each operator override except another environment value.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.claude/settings.json` | `autoCompactWindow` | Project default for each Claude Code session started in the checkout |
| `docs/harnesses/claude-code.md` | new section | Operator documentation of the default and the overrides |
| `.agro/skills/supervisor/SKILL.md` | § Duty 4 | Context-budget duty that reads the advisor context share |
| `CHANGELOG.md` | `## [Unreleased]` / `### Changed` | Release note |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| Claude Code project settings | New key | `autoCompactWindow` set to `400000` |
| Public docs | New section | Default and override paths |

## Storage
N/A. The change adds one key to a tracked settings file and stores no new state.

## Architectural Decisions

- Source of truth: `.claude/settings.json` owns Claude Code project defaults. The `env` block already holds similar defaults.
- Host and sandbox: the file is tracked, so the host checkout and the sandbox see the same value.
- Lifecycle door: no `agro` verb changes.
- Canonical and provider surfaces: `.claude/settings.json` is not a mirror. The supervisor skill edit goes to the canonical `.agro/skills/` file.
- Root and scaffold: initialized workspaces clone the repository and get the key. An existing workspace volume gets the key through `git pull`.
- Interactive and headless processes: not applicable. No process changes.
- Local and remote operation: the setting applies to each session start on each machine.
- Parallel operation: PR #1701 edits the `hooks` block of `.claude/settings.json`. This change adds one top-level line outside that block.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/tasks/autocompact-400k/evidence/manual-review.md` | default, environment override, flag override, `/autocompact`, baseline | Resolved auto-compact window in a fresh config home |
| `pnpm test:scripts` | existing suite | No regression in tests that read `.claude/settings.json` |

No unit test pins the settings value. A test that repeats a JSON literal adds no evidence beyond `jq -e`.

## Design Principles

- Use the documented settings key. Do not depend on undocumented CLI state.
- Keep each operator override path open.
- Change the smallest surface.

## Out of Scope

- Codex and Pi compaction settings. Their model window is 500k tokens.
- Project clones under `projects/` that have their own `.claude/settings.json`.
- Changes to the actions in the supervisor context-budget table. US-002 adds a status-line column and closes the gap between 80% and 85%.

## Open Questions

None.

## Acceptance Criteria
- [ ] Each story passes.
- [ ] CI on the PR is green.

## Lessons

- Claim: the setting must leave the operator an override. Evidence: `CLAUDE_CODE_AUTO_COMPACT_WINDOW` beats `--autocompact` and every settings file, so an environment default in `.claude/settings.json` would block each other override. The settings key `autoCompactWindow` keeps the environment, flag, and local-settings overrides open. Outcome: fixed in this PR.
- Claim: the supervisor context-budget table could not fire at a 400k window (review pass 1, important). Evidence: the status line reports `context_window.used_percentage` against the 1M model window, so it stops near 40%. Outcome: fixed in this PR with a status-line column.
- Claim: the multi-advisor priority list kept raw 70% and 85% values (review pass 2, important). Evidence: `.agro/skills/supervisor/SKILL.md` § Supervise more than one advisor. Outcome: fixed in this PR.
- Claim: review nits on scope, the `<size>` format, env and flag precedence, the evidence paths, the 80% to 85% table gap, and the PRD scope line. Evidence: review passes 1 and 2. Outcome: fixed in this PR.
- Claim: no transcript shows an interactive launch without the startup offer. Evidence: a fresh config home has no sign-in, and the brief forbids credential reads. The CLI offer gate skips the offer when a non-user settings file sets the window, and `/autocompact` reports `from settings`. Outcome: dropped, because the proof needs a signed-in fresh config home.
- Claim: the `.claude/settings.local.json` override is untested. Evidence: a guard forbids agent access to that path. Outcome: dropped; the docs cite the documented settings precedence.
- Claim: `/autocompact` inside a session does not override the project value. Evidence: evidence step 5. Outcome: dropped, because settings precedence causes it; the docs state it.
- Claim: Codex and Pi need no change. Evidence: `gpt-6.1-sol` has a 500k context window in the Codex model cache. Outcome: dropped as not applicable.
- Claim: guards blocked four commands during the run. Evidence: two Python heredocs, one `rm -rf` with a variable target, and one command that named the local settings file. Each rerun used the remedy that the guard named: a simpler `grep`, the Edit tool, or literal paths. The local settings test was dropped. Outcome: dropped, as a process note.
- Claim: `gh pr create` failed two times with a GitHub GraphQL error. Evidence: request IDs `C746:326D94:3EEA7B1:C487A70:6B0F8F74` and `C74C:38A7CE:43AFECF:D2F7D4C:6B0F8F7D`. The REST endpoint created PR #1703. Outcome: dropped, as a transient service error.
- Claim: PR #1701 also edits `.claude/settings.json`. Evidence: this PR adds one top-level line after `idleCompaction` and does not touch the `hooks` block. Outcome: dropped; the rebase is clean.

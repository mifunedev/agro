# PRD: Escalate CLI Upgrade

Status: DRAFT

## User Stories

### US-001: Add `--clear-key` and `--severity` to `escalate.sh`

**Description:** As an operator, I want recovery key resets and severity levels in `escalate.sh` so that watchers alert accurately.

**Acceptance Criteria:**

- [ ] `.agro/skills/escalate/scripts/escalate.sh` accepts `--clear-key <slug>` without `--summary` or `--needs`, removes the quiet-window marker for `<slug>` in `ESCALATE_STATE_DIR`, prints `{"ok":true,"cleared":true,"key":"<slug>"}` when the marker existed or `{"ok":true,"cleared":false,"key":"<slug>"}` when absent, and exits 0.
- [ ] `.agro/skills/escalate/scripts/escalate.sh` rejects an empty `--clear-key` value with exit 64 and an error message on stderr.
- [ ] `.agro/skills/escalate/scripts/escalate.sh` accepts `--severity warn|critical|info` with default `warn`, maps `warn` to `:warning:`, `critical` to `:rotating_light:`, and `info` to `:information_source:`, and keeps `:warning: *Escalation* (<user>@<host> · <branch>) | <timestamp>` unchanged when `--severity` is omitted.
- [ ] `.agro/skills/escalate/scripts/escalate.sh` rejects any invalid `--severity` value with exit 64 and an error message on stderr.
- [ ] `.agro/skills/escalate/scripts/escalate.sh` includes `"severity"` in `--dry-run` JSON output and in each `escalations.jsonl` log line.
- [ ] `bash .agro/skills/escalate/scripts/test-escalate-decision.sh` exits 0.
- [ ] `./node_modules/.bin/vitest run --pool=forks .agro/scripts/__tests__/escalate-env.test.ts` exits 0.
- [ ] `shellcheck .agro/skills/escalate/scripts/escalate.sh .agro/skills/escalate/scripts/test-escalate-decision.sh` exits 0.

### US-002: Wire `agro escalate` CLI verb, docs, and changelog

**Description:** As an operator, I want `agro escalate [args...]` to run `escalate.sh` so that scripts call one CLI verb.

**Acceptance Criteria:**

- [ ] `AGRO_COMMANDS` in `.agro/cli/src/command-table.ts` registers `escalate: null`.
- [ ] `.agro/cli/src/commands/lifecycle.ts` exports `runEscalate`, and `.agro/cli/src/cli.ts` dispatches `agro escalate [args...]` to `.agro/skills/escalate/scripts/escalate.sh` with `AGRO_PROJECT_ROOT` set and forwards all arguments and the exit status verbatim.
- [ ] `agro --help` lists `agro escalate <args...>`.
- [ ] `.agro/skills/escalate/SKILL.md`, `docs/lifecycle-commands.md`, and `docs/integrations/slack.md` document `agro escalate`, `--clear-key`, and `--severity`.
- [ ] `CHANGELOG.md` records the new CLI verb and flags under `## [Unreleased]`.
- [ ] `./node_modules/.bin/vitest run --pool=forks .agro/cli/src/__tests__/cli-first-help.test.ts .agro/cli/src/__tests__/lifecycle.test.ts .agro/cli/src/__tests__/docs-reference.test.ts` exits 0.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/escalate/SKILL.md docs/lifecycle-commands.md docs/integrations/slack.md` exits 0.

### US-003: Capture manual review evidence for `agro escalate`

**Description:** As a reviewer, I want a fresh `agro escalate` transcript so that I can verify severity, key clearing, and redaction.

**Acceptance Criteria:**

- [ ] `.agro/tasks/escalate-cli-upgrade/evidence/manual-review.md` records a command transcript run through the built `agro` CLI (`node .agro/cli/dist/cli.js escalate`) using fresh temporary `ESCALATE_STATE_DIR` and `ESCALATE_LOG` paths.
- [ ] The transcript verifies default `warn`, `--severity critical`, `--severity info`, invalid `--severity` (exit 64), `--clear-key` when absent (`cleared:false`, exit 0), `--clear-key` when present (`cleared:true`, exit 0), and `--dry-run` with redacted webhook output.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/tasks/escalate-cli-upgrade/evidence/manual-review.md` exits 0.

## Summary

`.agro/skills/escalate/scripts/escalate.sh` delivers operator escalations to the supervisor pane and Slack webhook. Callers currently invoke the script path directly, cannot reset quiet-window markers, and always render `:warning:`. This task wires `agro escalate [args...]`, adds `--clear-key <slug>`, and adds `--severity warn|critical|info` with default `warn`. All existing delivery, quiet-window, redaction, and exit-0 no-op behaviors stay unchanged.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/escalate/scripts/escalate.sh` | argument parser, `marker_path`, header formatter, `record` | Implements `--clear-key` and `--severity` |
| `.agro/cli/src/command-table.ts` | `AGRO_COMMANDS` | Registers `escalate` as a top-level CLI verb |
| `.agro/cli/src/commands/lifecycle.ts` | `runEscalate` | Invokes `.agro/skills/escalate/scripts/escalate.sh` with `AGRO_PROJECT_ROOT` |
| `.agro/cli/src/cli.ts` | `printAgroHelp`, `main` | Lists and dispatches `agro escalate` |
| `.agro/skills/escalate/SKILL.md` | usage, options, exit codes | Canonical skill documentation |
| `docs/lifecycle-commands.md` | CLI verb table | Public CLI reference |
| `docs/integrations/slack.md` | Section 11 | Escalation webhook documentation |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro escalate [args...]` | Add | Top-level CLI verb forwarding to `.agro/skills/escalate/scripts/escalate.sh` |
| `escalate.sh --clear-key <slug>` | Add | Removes quiet-window marker and prints structured JSON |
| `escalate.sh --severity warn\|critical\|info` | Add | Selects Slack header icon; defaults to `warn` (`:warning:`) |

## Storage

Quiet-window markers remain plain timestamp files under `ESCALATE_STATE_DIR` (default `~/.agro/escalate`). `--clear-key <slug>` removes the marker file returned by `marker_path <slug>`. `escalations.jsonl` appends `"severity"` to each JSON record.

## Architectural Decisions

- `.agro/skills/escalate/scripts/escalate.sh` remains the single source of truth for escalation logic; `agro escalate` forwards arguments verbatim like `agro gateway`.
- `--clear-key` exits early with exit 0 and JSON output before requiring `--summary` or `--needs`, so recovery hooks stay simple and idempotent.
- Default severity is `warn` (`:warning:`), preserving byte-for-byte header compatibility for existing callers.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/skills/escalate/scripts/test-escalate-decision.sh` | `--clear-key` present/absent/empty, `--severity` warn/critical/info/invalid | Shell script CLI contract |
| `.agro/scripts/__tests__/escalate-env.test.ts` | `--severity` header icons and `--clear-key` recovery flow | Vitest integration coverage |
| `.agro/cli/src/__tests__/lifecycle.test.ts` | `runEscalate` script path, `AGRO_PROJECT_ROOT`, arg passthrough, exit code | CLI runner |
| `.agro/cli/src/__tests__/cli-first-help.test.ts` | `agro --help` lists `agro escalate` | CLI help contract |
| `.agro/cli/src/__tests__/docs-reference.test.ts` | `agro escalate` references in docs match `AGRO_COMMANDS` | Doc-to-CLI parity |

## Design Principles

- Keep one source of truth in `.agro/skills/escalate/scripts/escalate.sh`.
- Preserve backward compatibility for all existing flags and exit codes.
- Keep all edits bounded to canonical `.agro/` sources and `docs/`.

## Out of Scope

- Live Slack webhook delivery tests or real webhook URLs.
- Changes to `escalate-decision.sh`, `escalate-timeouts.sh`, or Slack bridge config.
- Merging or releasing the pull request.

## Open Questions

None.

## Acceptance Criteria

- [ ] `agro escalate [args...]` dispatches to `.agro/skills/escalate/scripts/escalate.sh` and appears in `agro --help`.
- [ ] `escalate.sh` supports `--clear-key <slug>` and `--severity warn|critical|info` with default `warn`.
- [ ] All unit, shell, lint, and STE checks pass on the integrated branch.
- [ ] `.agro/tasks/escalate-cli-upgrade/evidence/manual-review.md` records fresh CLI verification evidence.

## Lessons

- Built CLI bundle path is `.agro/cli/dist/agro.js`, not `dist/cli.js`. Evidence: `pnpm --dir .agro/cli run build` emits `dist/agro.js` (`513.2kb`). Outcome: fixed in this PR (US-003 transcript ran `node .agro/cli/dist/agro.js escalate`).
- Independent simplify and code-review pass on `origin/development...HEAD` found no simplifications needed and no substantive defects. Two minor nits in `.agro/skills/escalate/scripts/escalate.sh` (`--clear-key` exiting before `--severity` validation when combined, and two `jq` calls in the `cleared` branch) were noted. Outcome: dropped, per operator guidance to skip non-substantive nits.

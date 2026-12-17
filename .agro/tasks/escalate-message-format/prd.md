# PRD: Escalate message format

Status: DRAFT

## User Stories

### US-001: Upgrade escalation message format in `escalate.sh`

**Description:** As an operator, I want Slack escalations to show host, Herdr location, response excerpt, and resume command so that I can act fast.

**Acceptance Criteria:**

- [ ] `.agro/skills/escalate/scripts/escalate.sh` renders `<user>@<host>` using `--host`, else `AGRO_HOST`, else `SANDBOX_NAME`, else `hostname`, paired with `USER` or `whoami`.
- [ ] `.agro/skills/escalate/scripts/escalate.sh` auto-detects Herdr workspace, tab label/id, and pane id from `herdr pane current` when available, and omits the location line outside Herdr.
- [ ] `.agro/skills/escalate/scripts/escalate.sh` supports `--response <text>` truncated to `ESCALATE_RESPONSE_MAX_CHARS` (default `280`) with `...` when truncated.
- [ ] `.agro/skills/escalate/scripts/escalate.sh` includes a copy-pasteable resume command from `--resume <cmd>`, else `herdr pane focus <pane_id>` when a Herdr pane resolves.
- [ ] `./node_modules/.bin/vitest run --pool=forks .agro/scripts/__tests__/escalate-env.test.ts`, `bash .agro/skills/escalate/scripts/test-escalate-decision.sh`, and `shellcheck -S warning .agro/skills/escalate/scripts/*.sh` exit 0.
- [ ] `CHANGELOG.md` includes one entry under `## [Unreleased]` describing the upgraded message format.

### US-002: Update escalate skill and Slack docs

**Description:** As an operator, I want `SKILL.md` and `docs/integrations/slack.md` to document `--host`, `--response`, `--resume`, and Herdr auto-detection so that callers use the new flags accurately.

**Acceptance Criteria:**

- [ ] `.agro/skills/escalate/SKILL.md` documents `--host`, `--response`, `--resume`, `AGRO_HOST`, `ESCALATE_RESPONSE_MAX_CHARS`, and Herdr location auto-detection.
- [ ] `docs/integrations/slack.md` (§ 11) stays concise and notes the actionable message fields.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/escalate/SKILL.md` exits 0.

### US-003: Capture manual review evidence

**Description:** As a reviewer, I want a `--dry-run` transcript with and without Herdr so that I can verify formatting and truncation.

**Acceptance Criteria:**

- [ ] `.agro/tasks/escalate-message-format/evidence/manual-review.md` records `--dry-run` runs from fresh temporary state with stubbed `herdr`, long `--response` truncation, `--host`, and `--resume`.
- [ ] The transcript uses no real webhook URL and cleans up its temporary directory.

## Summary

`.agro/skills/escalate/scripts/escalate.sh` currently prints only a bare `hostname` and branch in the footer. This plan upgrades the message to include `<user>@<host>`, Herdr workspace/tab/pane location from `herdr pane current`, a bounded `--response` excerpt, and a copy-pasteable `--resume` command.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/escalate/scripts/escalate.sh` | `usage`, `herdr pane current`, `text` | Parse new flags, detect Herdr pane, truncate response, render message. |
| `.agro/scripts/__tests__/escalate-env.test.ts` | `escalate` test suite | Test `<user>@<host>`, Herdr detection, truncation, and `--resume`. |
| `.agro/skills/escalate/scripts/test-escalate-decision.sh` | Sender checks | Confirm sender compatibility. |
| `.agro/skills/escalate/SKILL.md` | Usage and Resolution | Document new flags and auto-detection. |
| `docs/integrations/slack.md` | § 11 Escalation webhook | Keep operator setup docs aligned. |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| CLI (`escalate.sh`) | Extended | Add `--host`, `--response`, `--resume` flags and `herdr pane current` auto-detection. |
| Docs & Skills | Modified | Document new flags in `SKILL.md`, `docs/integrations/slack.md`, and `CHANGELOG.md`. |

## Storage

N/A. No new storage or state files.

## Architectural Decisions

- Resolve host in order: `--host`, `AGRO_HOST`, `SANDBOX_NAME`, `hostname`.
- Detect Herdr location via `herdr pane current` with `TIMEOUT` guard; treat any failure or missing `herdr` as a silent omit.
- Truncate `--response` to `ESCALATE_RESPONSE_MAX_CHARS` (default `280`) characters so Slack messages remain scannable.
- Derive default resume command as `herdr pane focus <pane_id>` when a Herdr pane resolves; allow explicit `--resume <cmd>` override.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/escalate-env.test.ts` | `<user>@<host>` resolution, stubbed `herdr pane current`, graceful omit outside Herdr, `--response` truncation, `--resume` override | All new formatting and fallback rules. |
| `.agro/skills/escalate/scripts/test-escalate-decision.sh` | Webhook sender checks | No regression in existing sender behavior. |

## Design Principles

- Keep the Slack escalation message scannable at a glance.
- Degrade gracefully outside Herdr or without optional flags.
- Never leak webhook URLs or secrets.

## Out of Scope

- Changing Slack Incoming Webhook transport or `escalate-decision.sh` / `escalate-timeouts.sh`.

## Open Questions

None.

## Acceptance Criteria

- [ ] `./node_modules/.bin/vitest run --pool=forks .agro/scripts/__tests__/escalate-env.test.ts`, `bash .agro/skills/escalate/scripts/test-escalate-decision.sh`, `shellcheck -S warning .agro/skills/escalate/scripts/*.sh`, and `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/escalate/SKILL.md` exit 0.
- [ ] `escalate.sh` renders `<user>@<host>`, Herdr workspace/tab/pane when available, truncated `--response`, and copy-pasteable `--resume` command.

## Lessons

- **`herdr pane current` outputs JSON directly with no `--json` flag:** Grounding against the live CLI before writing the PRD avoided a broken `--json` flag assumption. Outcome: dropped (process observation).

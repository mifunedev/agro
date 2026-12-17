# PRD: Escalate Slack webhook

Status: DRAFT

## User Stories

### US-001: Replace Slack bot-token delivery with Incoming Webhook

**Description:** As an operator, I want `escalate.sh` to send Slack escalations through one Incoming Webhook URL so that escalation delivery does not depend on `PI_SLACK_BOT_TOKEN` or `~/.pi/msg-bridge.json`.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/lib/secrets.ts` includes `AGRO_ESCALATE_SLACK_WEBHOOK_URL` in `SECRET_KEYS`, and `pnpm test -- .agro/cli/src/lib/__tests__/secrets.test.ts` exits 0.
- [ ] `.agro/skills/escalate/scripts/escalate.sh` resolves `AGRO_ESCALATE_SLACK_WEBHOOK_URL` from the environment first and then from `agro_env_file "$HARNESS"`, with no reference to `BRIDGE_CONFIG`, `ESCALATE_BRIDGE_CONFIG`, `msg-bridge.json`, or `PI_SLACK_BOT_TOKEN`.
- [ ] `.agro/skills/escalate/scripts/escalate.sh` posts `{"text": ...}` to the webhook URL without passing the URL on the `curl` command line and without printing the URL to stdout, stderr, `--dry-run`, or `escalations.jsonl`.
- [ ] `.agro/skills/escalate/scripts/escalate.sh` preserves supervisor-first delivery (`--supervisor` and `AGRO_SUPERVISOR_PANE`), quiet-window dedupe (`--key` and `--force`), `--dry-run`, and exit-0 no-op JSON output (`.ok`, `.skipped`, `.destinations`).
- [ ] `pnpm test -- .agro/scripts/__tests__/escalate-env.test.ts`, `bash .agro/skills/escalate/scripts/test-escalate-decision.sh`, and `shellcheck -S warning .agro/skills/escalate/scripts/*.sh` exit 0.
- [ ] `CHANGELOG.md` includes one entry under `## [Unreleased]` describing the webhook change.

### US-002: Update escalate skill, config PRD, and user-facing docs

**Description:** As an operator, I want the skill reference, config PRD, `.example.env`, and Slack docs to match webhook delivery so that I can configure `/escalate`.

**Acceptance Criteria:**

- [ ] `.agro/skills/escalate/SKILL.md` documents `AGRO_ESCALATE_SLACK_WEBHOOK_URL`, webhook-only delivery, redacted `--dry-run` output, and no `msg-bridge.json` dependency for `escalate.sh`.
- [ ] `.agro/tasks/escalation-config/prd.md` references `AGRO_ESCALATE_SLACK_WEBHOOK_URL` instead of `BRIDGE_CONFIG`, bot token, and channel resolution.
- [ ] `.example.env`, `docs/configuration.md`, and `docs/integrations/slack.md` document `AGRO_ESCALATE_SLACK_WEBHOOK_URL` setup and troubleshooting for `/escalate`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/escalate/SKILL.md .agro/tasks/escalation-config/prd.md` exits 0.

### US-003: Capture manual review evidence

**Description:** As a reviewer, I want a command transcript of `escalate.sh` from fresh state so that I can verify redaction, no-op JSON, and dedupe.

**Acceptance Criteria:**

- [ ] `.agro/tasks/escalate-slack-webhook/evidence/manual-review.md` records commands run from fresh temporary state with inline environment variables and no real webhook URL.
- [ ] The transcript proves `--dry-run` redaction, missing-webhook exit-0 no-op JSON, and stubbed webhook delivery with `--key` suppression and `--force` override.

## Summary

`.agro/skills/escalate/scripts/escalate.sh` currently delivers Slack escalations through `PI_SLACK_BOT_TOKEN`, `conversations.info`, `chat.postMessage`, and `~/.pi/msg-bridge.json`. This plan replaces that Slack path with one Incoming Webhook URL (`AGRO_ESCALATE_SLACK_WEBHOOK_URL`) resolved from the environment first, then `agro_env_file`. Supervisor-first Herdr delivery, quiet-window dedupe, `--dry-run`, and non-failing no-op JSON output remain intact.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/escalate/scripts/escalate.sh` | `AGRO_ESCALATE_SLACK_WEBHOOK_URL`, `destinations`, `record` | Deliver escalations to supervisor and Slack webhook. |
| `.agro/scripts/paths.sh` | `agro_env_file` | Resolve the project secrets file path. |
| `.agro/cli/src/lib/secrets.ts` | `SECRET_KEYS` | Allow `agro secret set AGRO_ESCALATE_SLACK_WEBHOOK_URL`. |
| `.agro/skills/escalate/SKILL.md` | `Destinations`, `Resolution` | Document webhook resolution and JSON output. |
| `.agro/tasks/escalation-config/prd.md` | `US-001`, `Key Integration Points` | Keep escalation config reference aligned. |
| `docs/integrations/slack.md` | `/escalate` setup and troubleshooting | Document Incoming Webhook setup for operators. |
| `docs/configuration.md` | Secrets list | List `AGRO_ESCALATE_SLACK_WEBHOOK_URL`. |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| CLI (`escalate.sh`) | Modified | Replace bot-token + bridge-config Slack delivery with `AGRO_ESCALATE_SLACK_WEBHOOK_URL` webhook POST. |
| CLI (`agro secret set`) | Extended | Accept `AGRO_ESCALATE_SLACK_WEBHOOK_URL` in `SECRET_KEYS`. |
| Docs & Skills | Modified | Update `SKILL.md`, `escalation-config/prd.md`, `.example.env`, `docs/configuration.md`, and `docs/integrations/slack.md`. |

## Storage

Quiet-window markers stay in `ESCALATE_STATE_DIR` (`$HOME/.agro/escalate`). Attempt logs stay in `ESCALATE_LOG` (`$HARNESS/.agro/logs/escalations.jsonl`). This change adds no new storage schema.

## Architectural Decisions

- Use `AGRO_ESCALATE_SLACK_WEBHOOK_URL` as the single canonical environment and secret key name.
- Resolve `AGRO_ESCALATE_SLACK_WEBHOOK_URL` from the environment first, then `agro_env_file "$HARNESS"`.
- Pass the webhook URL to `curl` via `--config` process substitution so `/proc` does not expose the URL.
- Keep `--channel` as an accepted no-op flag in `escalate.sh` so existing callers such as `escalate-timeouts.sh` do not fail with exit 64.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/__tests__/secrets.test.ts` | `SECRET_KEYS` includes `AGRO_ESCALATE_SLACK_WEBHOOK_URL` | `agro secret set` accepts the webhook key. |
| `.agro/scripts/__tests__/escalate-env.test.ts` | Env-file resolution, env precedence, missing-webhook no-op, dry-run redaction, supervisor-first, dedupe | Webhook delivery and fallback contracts. |
| `.agro/skills/escalate/scripts/test-escalate-decision.sh` | Decision reader + webhook sender checks | Existing decision reader and updated sender behavior. |

## Design Principles

- One source of truth for Slack escalation configuration (`AGRO_ESCALATE_SLACK_WEBHOOK_URL`).
- Never leak webhook URLs or secrets to stdout, stderr, logs, or process arguments.
- Keep escalation non-fatal: unavailable destinations exit 0 with `.ok: false` and structured `.destinations`.

## Out of Scope

- Replacing `escalate-decision.sh` or `escalate-timeouts.sh` (reaction/thread reading still requires Slack API scopes).
- Removing the Pi Slack bridge (`PI_SLACK_BOT_TOKEN` and `PI_SLACK_APP_TOKEN` remain supported for the gateway).

## Open Questions

None.

## Acceptance Criteria

- [ ] `pnpm test`, `pnpm typecheck`, `bash .agro/skills/escalate/scripts/test-escalate-decision.sh`, and `shellcheck -S warning .agro/skills/escalate/scripts/*.sh` exit 0.
- [ ] `escalate.sh` has no reference to `BRIDGE_CONFIG`, `msg-bridge.json`, or `PI_SLACK_BOT_TOKEN`.
- [ ] All affected docs, skill instructions, `.example.env`, and `CHANGELOG.md` match webhook delivery.

## Lessons

- **Pre-existing `pnpm security:audit` advisories blocked CI on `development`:** `CI: Harness/Typecheck, Build & Test` failed on `vite <7.3.8` (`GHSA-p4f5-76q4-ffq7`) and `semver <7.8.6` (`GHSA-rfgr-cjwv-66j6`). Outcome: fixed in this PR (operator-approved `US-004`, commit `74497bac`).
- **Vitest default thread pool hung in sandbox:** Running `pnpm test` without `--pool=forks` hung for 20+ minutes; `./node_modules/.bin/vitest run --pool=forks` completed in 516ms. Outcome: dropped (environment/tooling friction, no repo defect).
- **`.agro/tasks/escalation-config/prd.md` absent from worktree:** That file is untracked on `development` and not part of the branch checkout. Outcome: dropped (untracked local file outside branch scope).

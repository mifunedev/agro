# PRD: Support Teams Webhook in Escalate

Status: APPROVED

## User Stories

### US-001: Allow Teams escalation webhook in CLI secrets

**Description:** As an operator, I want `agro secret set AGRO_ESCALATE_TEAMS_WEBHOOK_URL` to store the Teams webhook URL so the escalate script reads the secret from `.env`.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/lib/secrets.ts` includes `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` in `SECRET_KEYS` and leaves `COMPOSE_SECRET_KEYS` unchanged.
- [ ] `.agro/cli/src/lib/__tests__/secrets.test.ts` asserts `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` is in `SECRET_KEYS` and round-trips through `setSecret` and `readSecret`.
- [ ] `npx vitest run .agro/cli/src/lib/__tests__/secrets.test.ts` exits `0`.
- [ ] `pnpm typecheck` exits `0`.

### US-002: Add Teams webhook priority and Adaptive Card delivery to escalate.sh

**Description:** As an operator, I want `agro escalate` to send an Adaptive Card to `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` when set so that Teams replaces Slack for escalations.

**Acceptance Criteria:**

- [ ] `.agro/skills/escalate/scripts/escalate.sh` resolves `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` and `AGRO_ESCALATE_SLACK_WEBHOOK_URL` from `env` first, then `agro_env_file`, stripping matching surrounding quotes.
- [ ] When `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` is non-empty, `escalate.sh` selects `teams` as the active webhook provider and skips Slack even if `AGRO_ESCALATE_SLACK_WEBHOOK_URL` is set.
- [ ] When `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` is unset, `escalate.sh` selects `slack` as the active webhook provider and preserves existing Slack payload, formatting, and destination schema.
- [ ] When `teams` is active, `escalate.sh` posts a Microsoft Teams Workflows Adaptive Card (`version: "1.4"`) using Markdown and Unicode severity indicators through `curl --config` process substitution without leaking the URL on CLI args, `--dry-run`, or `.agro/logs/escalations.jsonl`.
- [ ] `--dry-run` outputs `{dryRun, supervisor, webhookProvider, webhookConfigured, severity, text}` with URLs redacted, and `destinations` carries `teams: {ok, reason}` when `teams` is active or `slack: {ok, reason}` when `slack` is active.
- [ ] HTTP 2xx marks delivery as `ok: true`; non-2xx or `curl` failure returns exit `0` with `ok: false` when supervisor also did not deliver.
- [ ] `bash -n .agro/skills/escalate/scripts/escalate.sh` and `shellcheck -x .agro/skills/escalate/scripts/escalate.sh` exit `0`.
- [ ] `npx vitest run .agro/scripts/__tests__/escalate-env.test.ts` and `bash .agro/skills/escalate/scripts/test-escalate-decision.sh` exit `0`.

### US-003: Document Teams escalation webhook and update changelog

**Description:** As an operator, I want setup instructions for `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` in configuration docs and `CHANGELOG.md` so that I know how to enable Teams escalations.

**Acceptance Criteria:**

- [ ] `.example.env` documents `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` and states its priority over Slack.
- [ ] `.agro/skills/escalate/SKILL.md` documents `AGRO_ESCALATE_TEAMS_WEBHOOK_URL`, Teams priority over Slack, `webhookProvider` in `--dry-run`, and `destinations.teams`.
- [ ] `docs/configuration.md` lists `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` in the `.env` container-read list and the Secrets allow-list.
- [ ] `docs/integrations/slack.md` notes in Section 11 that `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` replaces Slack when set.
- [ ] `CHANGELOG.md` adds one entry under `## [Unreleased]` linking `#1785`.
- [ ] `npx vitest run .agro/cli/src/__tests__/docs-reference.test.ts .agro/scripts/__tests__/sandbox-routing.test.ts` exits `0`.

### US-004: Capture manual review evidence for Teams and Slack escalation

**Description:** As a reviewer, I want a recorded command transcript at `.agro/tasks/escalate-teams-webhook/evidence/manual-review.md` so that I can verify Teams and Slack escalation behavior from fresh state.

**Acceptance Criteria:**

- [ ] `.agro/tasks/escalate-teams-webhook/evidence/manual-review.md` records `--dry-run` for default Slack, Teams priority over Slack with URL redaction, and invalid `--severity` failure (exit `64`) using fresh temp state and inline environment variables.
- [ ] The run removes all temporary directories created for evidence capture.

## Summary

`.agro/skills/escalate/scripts/escalate.sh` delivers escalations to a supervisor Herdr pane first and to a Slack Incoming Webhook (`AGRO_ESCALATE_SLACK_WEBHOOK_URL`) second. This task adds `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` to `SECRET_KEYS` and extends `escalate.sh` so Teams takes priority over Slack when configured. Supervisor delivery stays first and unchanged.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/secrets.ts` | `SECRET_KEYS` | Allow `agro secret set AGRO_ESCALATE_TEAMS_WEBHOOK_URL`. |
| `.agro/skills/escalate/scripts/escalate.sh` | env resolution, payload formatting, `curl --config`, `destinations` | Resolve Teams or Slack webhook and deliver Adaptive Card or Slack message. |
| `.agro/scripts/__tests__/escalate-env.test.ts` | `CURL_STUB`, Teams and Slack test suites | Verify precedence, Adaptive Card schema, URL protection, and `--dry-run`. |
| `.agro/skills/escalate/SKILL.md` | Destinations, `destinations` object, Resolution | Document Teams webhook priority and output schema. |
| `.example.env`, `docs/configuration.md`, `docs/integrations/slack.md`, `CHANGELOG.md` | Secret list and escalation docs | Document `AGRO_ESCALATE_TEAMS_WEBHOOK_URL`. |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro secret set AGRO_ESCALATE_TEAMS_WEBHOOK_URL` | Extended | Accepts the Teams webhook URL key in `.env`. |
| `agro escalate` (`--dry-run` JSON) | Extended | Adds `webhookProvider` (`"teams"` or `"slack"`) while keeping existing keys. |
| `agro escalate` (`destinations` JSON) | Extended | Emits `teams: {ok, reason}` when Teams is active and `slack: {ok, reason}` when Slack is active. |

## Storage

`.env` stores `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` at mode `0600`. `.agro/logs/escalations.jsonl` appends one JSON record per escalation attempt without webhook URLs.

## Architectural Decisions

- `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` is the single canonical secret key for Teams escalations and is excluded from `COMPOSE_SECRET_KEYS`, matching `AGRO_ESCALATE_SLACK_WEBHOOK_URL`.
- One shell helper resolves each webhook variable from `env` first and `agro_env_file` second, stripping matching surrounding quotes.
- Teams takes priority over Slack when `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` is non-empty; Slack remains the default with unchanged payload and formatting when Teams is unset.
- `curl` receives the webhook URL through `--config` process substitution only.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/__tests__/secrets.test.ts` | `SECRET_KEYS` includes `AGRO_ESCALATE_TEAMS_WEBHOOK_URL`; round-trip | US-001 |
| `.agro/scripts/__tests__/escalate-env.test.ts` | Default Slack, Teams priority over Slack, env vs file precedence, Adaptive Card payload, `--config` URL protection, HTTP 2xx/non-2xx/curl failure, `--dry-run` `webhookProvider` | US-002 |
| `.agro/skills/escalate/scripts/test-escalate-decision.sh` | Existing Slack sender and decision regressions | US-002 |
| `.agro/cli/src/__tests__/docs-reference.test.ts`, `.agro/scripts/__tests__/sandbox-routing.test.ts` | Doc links, verbs, paths, and routing hashes | US-003 |

## Design Principles

- Preserve backward compatibility for every existing Slack caller and test.
- Keep one helper for env and `agro_env_file` resolution instead of duplicating quote-stripping logic.
- Never leak webhook URLs on command-line arguments, stdout, stderr, or `.agro/logs/escalations.jsonl`.
- Keep edits to `.agro/skills/escalate/SKILL.md` and `docs/integrations/slack.md` surgical.

## Out of Scope

- Sending to both Teams and Slack in the same invocation.
- Teams interactive replies or decision readers (`escalate-decision.sh` and `escalate-timeouts.sh` remain Slack Web API tools).
- Modifying `docs/lifecycle-commands.md` or the running `agro gateway` / `client-slack-pi` session.

## Open Questions

None.

## Acceptance Criteria

- [ ] D1: `bash -n` and `shellcheck -x` pass on `.agro/skills/escalate/scripts/escalate.sh`.
- [ ] D2: `npx vitest run .agro/scripts/__tests__/escalate-env.test.ts` passes with full Teams and Slack coverage.
- [ ] D3: `npx vitest run .agro/cli/src/__tests__/docs-reference.test.ts .agro/scripts/__tests__/sandbox-routing.test.ts` passes and all docs, `.example.env`, and `CHANGELOG.md` are updated.
- [ ] D4: `pnpm typecheck` and `pnpm test` pass in the worktree (or disclose any pre-existing baseline failure).
- [ ] D5: Simplification pass completed and recorded.
- [ ] D6: Code review completed and all real findings fixed and re-verified.
- [ ] D7: `## Lessons` recorded in `prd.md` and PR body, and `manual-review-check.sh` exits `0`.
- [ ] D8: PR is ready (`isDraft: false`) against `development`, `next.sh` reports `done`, and GitHub Actions CI is green.

## Lessons

- **Secret allow-list coupling.** Claim: `agro secret set AGRO_ESCALATE_TEAMS_WEBHOOK_URL` fails unless `SECRET_KEYS` in `.agro/cli/src/lib/secrets.ts` lists the key. Evidence: `secrets.ts` rejects any unlisted key, and `escalate-env.test.ts` calls `runSecretSet`. Outcome: fixed in this PR (US-001, commit `78fcc74b`).
- **Formatter duplication and eager Slack lookup.** Claim: `escalate.sh` duplicated the Teams and Slack message blocks and read `AGRO_ESCALATE_SLACK_WEBHOOK_URL` even when Teams was active. Evidence: D5 simplify pass inspected `origin/development...HEAD`. Outcome: fixed in this PR (commit `e1dbce27`).
- **Code review nits (D6).** Claim: Code review found no real findings and four discretionary nits: dead `envDir` setup in `escalate-env.test.ts`, missing tests for empty `AGRO_ESCALATE_TEAMS_WEBHOOK_URL=""` and combined `--supervisor` plus Teams delivery, `curl --config` quoting for malformed URLs, and two Slack-only mentions in `SKILL.md`. Evidence: Independent review of `origin/development...HEAD`. Outcome: fixed in this PR (dead `envDir` removed and both edge-case tests added in commit `edcdd112`); dropped (`curl --config` keeps `printf 'url = "%s"\n'` per brief contract, and `SKILL.md` edits stay minimal alongside PR #1784).
- **Local sandbox test baseline.** Claim: `.agro/cli/src/__tests__/bundle-identity.test.ts` fails in this sandbox with `ENOENT` on `startup.log`. Evidence: Observed identically on base `f75e22aa` and final `edcdd112`, while GitHub Actions CI runs `Typecheck, Build & Test` cleanly. Outcome: dropped (pre-existing sandbox environment baseline failure outside this PR).

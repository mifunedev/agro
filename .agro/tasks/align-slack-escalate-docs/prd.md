# PRD: Align and Simplify Slack and Escalate Docs

Status: DRAFT

## User Stories

### US-001: Align and streamline docs/integrations/slack.md

**Description:** As an operator, I want `docs/integrations/slack.md` to show both Slack setups first and cut duplicate prose so that configuration takes less effort.

**Acceptance Criteria:**

- [ ] `docs/integrations/slack.md` starts immediately under `# Slack` with a 2-row "Two Slack setups" comparison table contrasting `agro gateway pi` (`PI_SLACK_APP_TOKEN` + `PI_SLACK_BOT_TOKEN`) and `agro escalate` (`AGRO_ESCALATE_SLACK_WEBHOOK_URL`) with working section jump links.
- [ ] `Session reattachment` lists each flag (`--session`, `--resume` / `-r`, `--continue` / `-c`, `--headless --restart --session`) once in a single scannable table or block without repeating the same commands twice.
- [ ] `Delayed Pi replies` condenses the six internal-implementation paragraphs to 3 or 4 clear operator-facing bullets and keeps the `.pi/UPSTREAM.md` pointer intact.
- [ ] Every essential command, prerequisite, troubleshooting row, and `/escalate` verification step stays intact.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/integrations/slack.md` exits 0.
- [ ] `npx vitest run .agro/cli/src/__tests__/docs-reference.test.ts` exits 0.

### US-002: Fix drifts and extract legacy Web API reference in escalate skill

**Description:** As an operator, I want `.agro/skills/escalate/SKILL.md` to match current behavior and extract legacy Web API details so that the skill is accurate and scannable.

**Acceptance Criteria:**

- [ ] `.agro/skills/escalate/SKILL.md` removes the stale `herdr agent start <name> --cwd <harness root> --env AGRO_SUPERVISOR_PANE=<pane>` example and states that non-supervisor callers may set `--supervisor` or `AGRO_SUPERVISOR_PANE`, while `/supervisor` clears `AGRO_SUPERVISOR_PANE` for advisors launched in a new tab.
- [ ] `## Not this skill` reflects foreground `agro gateway pi` with `--headless` opt-in `client-slack-pi` tmux instead of tmux-only `client-slack-pi`.
- [ ] The `escalate-timeouts.sh` prose removes the contradiction with webhook-only `escalate.sh` and states that `escalate-timeouts.sh` applies only to callers with existing Slack Web API `channel` and `ts` records.
- [ ] `.agro/skills/escalate/references/legacy-web-api.md` holds the legacy Web API `escalate-timeouts.sh` and `escalate-decision.sh` reference, and `.agro/skills/escalate/SKILL.md` points to that file concisely.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/escalate/SKILL.md .agro/skills/escalate/references/legacy-web-api.md` exits 0.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.

### US-003: Simplify edited docs with STE and update CHANGELOG.md

**Description:** As an operator, I want an `/ste` simplification pass and a changelog entry so that the edited docs stay brief and traceable.

**Acceptance Criteria:**

- [ ] A dedicated `/ste` simplification pass tightens prose, tables, and bullets across `docs/integrations/slack.md`, `.agro/skills/escalate/SKILL.md`, and `.agro/skills/escalate/references/legacy-web-api.md` with zero duplicated command lists and fewer total lines than the baseline (336 lines in `docs/integrations/slack.md`, 287 lines in `.agro/skills/escalate/SKILL.md`).
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/integrations/slack.md .agro/skills/escalate/SKILL.md .agro/skills/escalate/references/legacy-web-api.md` exits 0.
- [ ] `CHANGELOG.md` includes one concise sentence under `## [Unreleased]` / `### Changed` (250 characters or fewer) linking issue `#1783`.

### US-004: Capture manual review evidence

**Description:** As a reviewer, I want observed verification commands and outputs in `.agro/tasks/align-slack-escalate-docs/evidence/manual-review.md` so that I can verify the changes reproducibly.

**Acceptance Criteria:**

- [ ] `.agro/tasks/align-slack-escalate-docs/evidence/manual-review.md` follows the Server, CLI, or API shape in `.agro/skills/git/references/manual-review.md` with observed commands, trimmed outputs, exit codes, before/after line counts, and one failure path.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/tasks/align-slack-escalate-docs/evidence/manual-review.md` exits 0.

## Summary

Four documentation drifts exist between `docs/integrations/slack.md`, `.agro/skills/escalate/SKILL.md`, `/supervisor`, and `agro gateway pi`. `docs/integrations/slack.md` also hides `/escalate` at Section 11, duplicates `Session reattachment`, and packs six dense paragraphs into `Delayed Pi replies`. Meanwhile, `.agro/skills/escalate/SKILL.md` embeds ~100 lines of legacy Web API reference inline. This task fixes all four drifts and extracts the legacy Web API reference to `.agro/skills/escalate/references/legacy-web-api.md`. It also runs a dedicated `/ste` simplification pass, updates `CHANGELOG.md`, and verifies every doc, skill, escalate, and gateway test.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `docs/integrations/slack.md` | Top overview, `Session reattachment`, `Delayed Pi replies`, `Section 11` | Operator-facing Slack integration and escalation webhook guide |
| `.agro/skills/escalate/SKILL.md` | `Destinations`, `Check unanswered timeouts`, `Read one decision`, `Not this skill` | Canonical escalation skill source for provider symlinks |
| `.agro/skills/escalate/references/legacy-web-api.md` | Legacy Web API reference | Extracted `escalate-timeouts.sh` and `escalate-decision.sh` reference |
| `.agro/cli/src/__tests__/docs-reference.test.ts` | `documentation references` | Verifies `agro` verbs, repo paths, config keys, links, and anchors |
| `CHANGELOG.md` | `## [Unreleased]` | Records the user-visible documentation alignment |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Public documentation | Modified | `docs/integrations/slack.md` and `CHANGELOG.md` |
| Canonical skill | Modified | `.agro/skills/escalate/SKILL.md` and `.agro/skills/escalate/references/legacy-web-api.md` |

## Storage

N/A. This task edits markdown documentation and canonical skill files only and adds no persistent state.

## Architectural Decisions

- Keep `.agro/skills/escalate/SKILL.md` as the single canonical source and never patch `.claude/skills` or `.agents/skills` mirrors.
- Keep `.pi/UPSTREAM.md` as the home for bridge pin lineage and low-level fork details, while `docs/integrations/slack.md` stays operator-facing.
- Isolate all task work in `.worktrees/task/1783-align-slack-escalate-docs` off `origin/development` and keep `/home/sandbox/harness` clean on `development`.
- Do not touch the running `agro gateway` / `client-slack-pi` session or `/home/sandbox/harness/.pi/bridge/`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/docs-reference.test.ts` | Verb, path, config key, and markdown anchor checks | No broken links, anchors, or commands in `docs/integrations/slack.md` |
| `.agro/scripts/__tests__/escalate-env.test.ts` | Escalate env and CLI contract | Escalation script behavior stays aligned with docs |
| `.agro/skills/escalate/scripts/test-escalate-decision.sh` | Decision reader and sender checks | Escalate scripts remain green |
| `.agro/skills/escalate/scripts/test-escalate-timeouts.sh` | Timeout reminder and expiry checks | Legacy Web API script behavior matches extracted reference |
| `.agro/scripts/__tests__/gateway.test.ts` | Foreground and `--headless` gateway tests | Gateway behavior matches `docs/integrations/slack.md` |
| `.agro/scripts/__tests__/standard-skills-link.test.ts` | Provider symlink checks | Canonical `.agro/skills` links stay intact |
| `.agro/scripts/__tests__/skill-shell-portability.test.ts` | Shell portability in skills and docs | No unportable shell snippets introduced |
| `.agro/scripts/__tests__/prompt-miner-retirement.test.ts` | Retired skill reference check | No stale reference leaked outside allowed paths |

## Design Principles

- Code is the source of truth; documentation matches implemented behavior exactly.
- Apply `/ste` to all tracked prose: active voice, short declarative sentences, scannable tables, zero duplicated command lists.
- Never touch running gateway processes or `.pi/bridge/`.

## Out of Scope

- Code changes to `escalate.sh`, `escalate-timeouts.sh`, `escalate-decision.sh`, `gateway.sh`, or `pi-messenger-bridge`.
- Restarting or modifying the live `agro gateway` / `client-slack-pi` session.
- Merging the PR or cutting a release.

## Open Questions

None.

## Acceptance Criteria

- [ ] All 4 confirmed drifts are resolved in `docs/integrations/slack.md` and `.agro/skills/escalate/SKILL.md` (plus `.agro/skills/escalate/references/legacy-web-api.md`).
- [ ] `docs/integrations/slack.md` leads with the 2-row "Two Slack setups" table, removes `Session reattachment` duplication, condenses `Delayed Pi replies`, and `.agro/skills/escalate/SKILL.md` extracts the legacy Web API reference with reduced line counts.
- [ ] `npx vitest run .agro/cli/src/__tests__/docs-reference.test.ts` and all escalate, skills, gateway, and docs tests pass with 0 failures.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` exits 0 on all edited and added markdown files.
- [ ] `pnpm typecheck` and `pnpm test` run in the worktree and all GitHub Actions CI checks pass on the final PR head.
- [ ] `manual-review-check.sh` exits 0, `## Lessons` is recorded in `prd.md` and the PR body, PR is ready (`isDraft: false`), and `next.sh` prints `done`.

## Lessons

1. Claim: `docs/integrations/slack.md` stated that `agro gateway status` prints supervisor health for headless `pi` sessions, which contradicted `.agro/scripts/gateway.sh:76-103`. Evidence: Independent code review inspected `show_status()` and found `pi` prints `running` or `stopped`, while `backend_health` runs only for `hermes` and `openclaw`. Outcome: fixed in this PR (`bd68491d`).
2. Claim: `.agro/skills/escalate/SKILL.md:79-80` and `.agro/skills/escalate/references/legacy-web-api.md:3-5` placed guarding conditions after the action (STE question 4). Evidence: `ste-check.sh` does not detect trailing conditions; independent code review caught both by hand. Outcome: fixed in this PR (`bd68491d`).
3. Claim: The exit code `64` row in `.agro/skills/escalate/SKILL.md:105` omitted invalid `--severity`, empty `--clear-key`, and unknown flags. Evidence: `.agro/skills/escalate/scripts/escalate.sh:72-116` exits `64` on each of those usage errors. Outcome: fixed in this PR (`bd68491d`).
4. Claim: `cc-safety-net` blocked `bash "$WORKTREE/.agro/skills/ste/scripts/ste-check.sh"` under `analysis.dynamic-shell-source` because the script path used a variable. Evidence: Switching to the literal script path resolved the block without a workaround. Outcome: dropped (expected guard behavior; literal path remedy used).
5. Claim: Full `pnpm test` in the sandbox worktree had 2 sandbox-environment failures (`bundle-identity.test.ts` and a `slack-lock.test.ts` race). Evidence: `slack-lock.test.ts` passed 28/28 standalone, and GitHub Actions CI run `50130243202` passed every job. Outcome: dropped (pre-existing sandbox-only noise; CI green).

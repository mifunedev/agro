# Manual review — align Slack and escalate docs (#1783)

These checks confirm the Slack documentation, escalate skill, provider symlinks, STE prose, and dry-run wiring in the branch `task/1783-align-slack-escalate-docs`. No command creates a file or sends a network request, so no cleanup step applies.

**A. Docs reference and contract checks**

Prerequisites: a checkout of branch `task/1783-align-slack-escalate-docs` with Node dependencies installed.

Location: sandbox, local, at the worktree root.

1. Run the docs reference test suite:

   ```bash
   npx vitest run .agro/cli/src/__tests__/docs-reference.test.ts
   ```

   Output:

   ```text
   Test Files  1 passed (1)
        Tests  4 passed (4)
   ```

   Exit status: `0`.

2. Run the provider symlink check:

   ```bash
   bash .agro/scripts/link-providers.sh --check
   ```

   Output:

   ```text
   note: Hermes uses another runtime home; checking only this checkout's other providers
   Providers OK: .agents/.claude skills -> .agro/skills (vendored pack present)
   ```

   Exit status: `0`.

3. Count lines across the updated Slack and escalate files:

   ```bash
   wc -l docs/integrations/slack.md .agro/skills/escalate/SKILL.md .agro/skills/escalate/references/legacy-web-api.md
   ```

   Output:

   ```text
     317 docs/integrations/slack.md
     179 .agro/skills/escalate/SKILL.md
     112 .agro/skills/escalate/references/legacy-web-api.md
     608 total
   ```

   Compare against the baseline counts: `docs/integrations/slack.md` drops from 336 lines to 317 lines, and `.agro/skills/escalate/SKILL.md` drops from 287 lines to 179 lines. Exit status: `0`.

**B. STE prose check and failure path**

Prerequisites: a checkout of branch `task/1783-align-slack-escalate-docs`.

Location: sandbox, local, at the worktree root.

1. Run the STE checker against the updated docs and skill files:

   ```bash
   bash .agro/skills/ste/scripts/ste-check.sh docs/integrations/slack.md .agro/skills/escalate/SKILL.md .agro/skills/escalate/references/legacy-web-api.md
   ```

   Output:

   ```text
   ste-check: no findings in 3 file(s). Two defects escape every detector: a condition that trails the action it guards (question 4), and a sentence that opens with a pronoun naming no antecedent (question 7). Run the 10-question check in /home/sandbox/harness/.worktrees/task/1783-align-slack-escalate-docs/.agro/skills/ste/SKILL.md.
   ```

   Exit status: `0`.

2. Failure path. Run the STE checker with a block tag that matches no fenced block:

   ```bash
   bash .agro/skills/ste/scripts/ste-check.sh --blocks nosuchtag docs/integrations/slack.md
   ```

   Output:

   ```text
   ste-check: no fenced block tagged "nosuchtag" in 1 file(s); nothing was scanned
   ```

   Exit status: `2`.

**C. Escalate dry-run wiring check and failure path**

Prerequisites: a checkout of branch `task/1783-align-slack-escalate-docs`. Pass `--dry-run` so the script sends no Herdr message and makes no network request.

Location: sandbox, local, at the worktree root.

1. Run `escalate.sh` in dry-run mode with valid severity `info`:

   ```bash
   AGRO_SUPERVISOR_PANE="" AGRO_ESCALATE_SLACK_WEBHOOK_URL="" bash .agro/skills/escalate/scripts/escalate.sh --summary "Docs check" --needs "Confirm dry-run output" --severity info --dry-run
   ```

   Output:

   ```json
   {
     "dryRun": true,
     "supervisor": "",
     "webhookConfigured": true,
     "severity": "info",
     "text": ":information_source: *Escalation* (sandbox@agro-sbx-local · development) | 2026-12-17T18:46:05Z\nDocs check\n\n• *Needs:* Confirm dry-run output\n• *Where:* workspace slack (wG) · tab advisor-slack-escalate-docs (wG:tA) · pane advisor-slack-escalate-docs (wG:pA)\n• *Resume:* `pi --resume`"
   }
   ```

   Exit status: `0`.

2. Failure path. Run `escalate.sh` in dry-run mode with an invalid severity value:

   ```bash
   AGRO_SUPERVISOR_PANE="" AGRO_ESCALATE_SLACK_WEBHOOK_URL="" bash .agro/skills/escalate/scripts/escalate.sh --summary "Docs check" --needs "Confirm bad severity" --severity bogus --dry-run
   ```

   Output:

   ```text
   escalate: invalid --severity: bogus (expected warn, critical, or info)
   ```

   Exit status: `64`.

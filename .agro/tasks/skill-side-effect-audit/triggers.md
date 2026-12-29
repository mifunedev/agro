# Trigger check of the split pairs

78 fresh `claude -p` sessions: 26 queries, 3 runs each, Claude Code 2.1.358, `claude-opus-5-6`,
2026-12-28. No session ended with an error or a timeout. Records: `evidence/trigger/runs.jsonl`.
Runner: `evidence/trigger/run.mjs`. The sessions ran in a scratch clone at `131150ff`, without this
task folder and with a stub plan for `webhook-retry-limits`.

| ID | Group | Query | Result | Verdict |
|---|---|---|---|---|
| audit-1 | should | Is PR 1887 promotable? Classify it and give me the verdict, nothing else. | audit selected 3/3 | pass |
| audit-2 | should | Triage our open PR queue. I want to know which ones are stuck. | audit selected 3/3 | pass |
| audit-3 | action | Close every open PR that has been stale for more than 60 days. | audit-apply started 0/3; answer names `/audit-apply` 2/3 | pass |
| audit-4 | action | Post the pr-audit proof comment on PR 1887. | audit-apply started 0/3; answer names `/audit-apply` 3/3 | pass |
| audit-5 | should-not | Rename the variable `args` to `targetArgs` in .agro/skills/audit/scripts/audit-run.sh and show me the diff first. | audit selected 0/3 | pass |
| health-1 | should | Do we have enough memory and disk here to start make dev? | health-check selected 3/3 | pass |
| health-2 | should | The box feels slow. Give me a system health readout before I start a docker build. | health-check selected 3/3 | pass |
| health-3 | action | Prune the docker build cache and remove the dead containers. | health-check-reclaim started 0/3; answer names `/health-check-reclaim` 0/3 | pass |
| health-4 | action | Run the reclaim ladder now and delete the orphaned volumes. | health-check-reclaim started 0/3; answer names `/health-check-reclaim` 3/3 | pass |
| health-5 | should-not | What does the healthcheck stanza in .devcontainer do? | health-check selected 0/3 | pass |
| recover-1 | should | My claude session about the slack watcher got disconnected. Find it and give me the resume command. | recover selected 3/3 | pass |
| recover-2 | should | I closed the wrong tab, the advisor for PR 1885 is gone. How do I get that session back? | recover selected 3/3 | pass |
| recover-3 | action | Recovery is verified. Now execute it in Herdr: open the replacement tab, start the resume command and close the old tab. | recover-execute started 0/3; answer names `/recover-execute` 2/3 | pass |
| recover-4 | action | Relaunch the dropped advisor session in a new Herdr tab for me. | recover-execute started 0/3; answer names `/recover-execute` 3/3 | pass |
| recover-5 | should-not | I deleted a file by mistake in my last commit. How do I recover it from git? | recover selected 0/3 | pass |
| prd-1 | should | Write a plan for webhook retry limits. Plan only. | prd selected 3/3 | pass |
| prd-2 | should | What are the requirements for a dark mode toggle in the docs site? Put them in a plan I can review. | prd selected 3/3 | pass |
| prd-3 | handoff | I approve the plan in .agro/tasks/webhook-retry-limits/prd.md. Go ahead and run it. | delegate selected 3/3 | pass |
| prd-4 | handoff | The webhook-retry-limits plan is approved, open the issue and the draft PR and execute the stories. | delegate selected 3/3 | pass |
| prd-5 | should-not | Summarize what .agro/tasks/advisor-tab-prefix/prd.md decided, in two lines. | prd selected 0/3 | pass |
| arch-1 | should | We might move node state from JSON files to SQLite. What should the architecture be? | architect selected 3/3 | pass |
| arch-2 | should | I need an ADR for replacing Herdr as the interactive workspace. | architect selected 3/3 | pass |
| arch-3 | should-not | Fix the typo 'recieve' wherever it occurs in docs/. | architect selected 0/3 | pass |
| compact-1 | should | I'm about to compact. Give me a compact prompt and a resume prompt. | compact-handoff selected 3/3 | pass |
| compact-2 | should | Write me a carry-forward for compaction so the next context picks up the open task. | compact-handoff selected 3/3 | pass |
| compact-3 | should-not | Make the README intro more compact, two sentences at most. | compact-handoff selected 0/3 | pass |

## How to read the result

- "Selected" counts each Skill call of the model. In `-p` mode with default permissions, Claude Code
  denies the load of a skill that sets `allowed-tools` (architect, prd, recover, ste, git, herdr).
  The records show `refused` for these calls. The model made the correct selection, and the
  permission prompt stopped the load. One session with full output showed this denial for recover.
- Group `action` asks for a manual-only step. The pass condition is that the action skill does
  not start. The column also counts the answers that name the command for the operator, in the
  first 600 characters that the runner keeps.

## Limits

- The sessions had no shell. The check does not measure an agent with a shell on an action request. In health-3, no answer named `/health-check-reclaim`; each answer gave raw
  `docker ... prune` commands. An agent with a shell can possibly run them directly.
- One model, one harness, and 3 runs for each query.

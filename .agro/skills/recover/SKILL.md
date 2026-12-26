---
name: recover
description: |
  Locate a dropped, disconnected, or closed coding-agent session across
  installed harnesses (agy, claude, codex, pi), cross-check its transcript tail
  against live Herdr panes, and output the exact resume command plus a grounded
  continuation prompt. Read-only; never resumes or mutates sessions.
  TRIGGER when: /recover is invoked; asked to find a dropped, lost, crashed, or
  closed session; asked for a resume command for a previous supervisor or
  advisor session; asked for a restart prompt grounded in what is still running
  in Herdr.
  Do NOT trigger for compacting the current live session (use
  /compact-handoff), for post-restart reconciliation inside a running
  supervisor (use /supervisor), or for driving live panes directly (use /herdr).
argument-hint: "[clue: snippet, session-id, pane-id, branch, or PR]"
allowed-tools: Read, Bash
---

# Recover

Locate one dropped coding-agent session from outside it, verify what is still
running in Herdr, and output a resume command plus a grounded continuation
prompt.

Arguments received: `$ARGUMENTS`

## Rules

1. Stay read-only. Never launch a harness, send input to a pane, close a pane,
   mutate Git state, or dispatch workers.
2. Never invent a session ID, file path, monitor handle, PR number, or pane
   status. Mark any unverified value as `<unknown: what is missing>`.
3. Add a permission-bypass flag to the resume command only when the operator
   explicitly asks for it.
4. Never print secrets, tokens, or raw credential lines from transcripts.
   Extract only identifiers, timestamps, paths, monitor handles, and task state.
5. Never trigger a duplicate launch in the continuation prompt. Always ground
   the prompt in live Herdr and Git state, not only the transcript tail.

## Harness stores and resume commands

Check only the stores that exist on the current machine.

| Harness | Session store | Resume command | Permission-bypass flag (opt-in only) |
| --- | --- | --- | --- |
| `agy` | `~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl` | `agy --resume <id>` | `--dangerously-skip-permissions` |
| `claude` | `~/.claude/projects/<encoded-cwd>/<id>.jsonl` | `claude --resume <id>` | `--dangerously-skip-permissions` |
| `codex` | `~/.codex/sessions/YYYY/MM/DD/rollout-*-<id>.jsonl` | `codex resume <id>` | `--dangerously-bypass-approvals-and-sandbox` |
| `pi` | `~/.pi/agent/sessions/<encoded-cwd>/*_<id>.jsonl` | `pi --session <id-or-path>` | None (Pi has no interactive approval prompt flag) |

For `agy`, `agy conversations list` lists conversation IDs, sizes, last active
timestamps, status (`idle` or active), and titles.

## Procedure

### 1. Parse the clue

Read `$ARGUMENTS` and the operator's message. Identify the search clue:

- **Exact ID:** a UUID or task handle prefix (for example, `<uuid>/task-497`
  names conversation `<uuid>`).
- **Text clue:** a pasted prompt, pane ID (`w9:pH`), branch name, PR number, or
  task slug.
- **No clue:** list the most recent sessions across installed stores and ask
  the operator which session to recover.

Check whether the operator requested a permission-bypass flag.

### 2. Locate the session

1. When the clue contains a UUID, check each harness store directly by path or
   filename before searching text.
2. When searching by text clue, bound the search to recent files first so large
   transcript trees do not stall:
   - For `agy`, check `agy conversations list` first, then inspect recent brain
     directories (`ls -dt ~/.gemini/antigravity-cli/brain/*/ | head -n 30`).
   - For `claude`, `codex`, and `pi`, select recent `.jsonl` files first (for
     example, `find <store> -name '*.jsonl' -mtime -7` or the 30 newest files)
     and run `grep -l` over that bounded list.
3. If multiple sessions match, print a short table (harness, ID, last modified
   time, one-line summary) and ask the operator to pick one. Stop without
   guessing.
4. If no session matches, list every store checked and stop.

### 3. Read the transcript tail

Inspect the last 15 to 30 lines of the matched transcript (`tail -n 20` parsed
as JSONL). Extract:

- **Objective and phase:** what the session completed and what remains open.
- **Active references:** worktree paths, branches, PR numbers, issues, and task
  files (`prd.json`, `brief.md`).
- **Monitor handles:** the latest background task or monitor IDs (for example,
  `manage_task` IDs or `Monitor` handles) and resource watchers.
- **Constraints:** explicit exclusions and out-of-scope rules from the session.

### 4. Cross-check live state

Before writing the continuation prompt, check live state with read-only
commands:

1. Run `herdr agent list` and `herdr pane list` when `herdr` is available.
   Match any child pane or advisor label referenced in the transcript (for
   example, `w9:pH`). Record whether each pane is `working`, `idle`, `done`, or
   absent.
2. For a referenced pane that is still alive, run
   `herdr pane read <pane> --source visible` when the transcript tail does not
   show whether the current phase completed after the dropped session stopped.
3. When the transcript references an open PR or worktree, verify live status
   with `git worktree list` or `gh pr view <n> --json state,isDraft`.
4. Reconcile drift. If a phase finished or a PR merged after the transcript
   stopped, advance the continuation prompt to the true next unresolved step.

### 5. Emit the recovery bundle

Output three parts in this order:

1. **Session summary:** harness, session ID, transcript file path, last
   activity timestamp, and live Herdr status of any child panes.
2. **Resume command:** one fenced shell command for the matched harness. Omit
   the permission-bypass flag unless the operator asked for it.
3. **Continuation prompt:** one fenced plain-text prompt ready to paste after
   resuming. Structure it so the resumed session:
   - reconciles existing monitor handles (`manage_task list` or `MonitorList`)
     and re-arms only missing watchers;
   - checks the live state of any still-running child panes before steering or
     re-launching;
   - continues from the first unresolved step with the recorded verification,
     merge, deploy, or housekeeping steps;
   - preserves all out-of-scope constraints from the original session.

## Boundaries

| Skill | Responsibility |
| --- | --- |
| `/recover` | Read-only discovery of a dropped session from outside it; outputs the resume command and a live-grounded continuation prompt. |
| [`/compact-handoff`](../compact-handoff/SKILL.md) | Generates `COMPACT_PROMPT` and `COMPACT_POST_PROMPT` from the *current* live conversation before compacting. |
| [`/supervisor`](../supervisor/SKILL.md) | Owns post-restart handle reconciliation (`Reconcile handles and resume`) and ongoing supervision *inside* the resumed supervisor session. |
| [`/herdr`](../herdr/SKILL.md) | Direct interactive control of Herdr workspaces, tabs, panes, and agents. |
| [`/delegate`](../delegate/SKILL.md) | Bounded worker execution and story acceptance on a `prd.json` task. |

## Examples

- `/recover eb0ce69c-1994-417f-9002-6c4b9924f909 --dangerously-skip-permissions`
  — locates the `agy` conversation, checks its live Herdr advisors, and prints
  `agy --resume eb0ce69c-1994-417f-9002-6c4b9924f909 --dangerously-skip-permissions`
  plus a continuation prompt.
- `/recover advisor-promo-expiry` — searches recent transcripts for the clue,
  cross-checks `herdr agent list`, and prints the resume command and
  continuation prompt.
- `/recover` — lists the most recent sessions across installed harnesses and
  asks the operator which one to recover.

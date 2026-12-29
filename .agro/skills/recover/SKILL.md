---
name: recover
description: |
  Locate a dropped, disconnected, or closed coding-agent session across
  installed harnesses (agy, claude, codex, pi), cross-check its transcript tail
  against live Herdr panes, and output the exact resume command plus a grounded
  continuation prompt. Read-only by default. Opens a replacement Herdr tab and
  resumes the session only when the operator explicitly asks to execute the
  recovery in Herdr.
  TRIGGER when: /recover is invoked; asked to find a dropped, lost, crashed, or
  closed session; asked for a resume command for a previous supervisor or
  advisor session; asked for a restart prompt grounded in what is still running
  in Herdr; asked to execute the recovery of a dropped session in Herdr.
  Do NOT trigger for compacting the current live session (use
  /compact-handoff), for post-restart reconciliation inside a running
  supervisor (use /supervisor), or for driving live panes directly (use /herdr).
argument-hint: "[--harness <agy|claude|codex|pi>] [search-string, session-id, or herdr-target] [--dangerously-skip-permissions] [execute in Herdr]"
allowed-tools: Read, Bash
---

# Recover

Locate one dropped coding-agent session from another session, verify what is
still running in Herdr, and output a resume command plus a grounded
continuation prompt.

Arguments received: `$ARGUMENTS`

## Rules

Rule 1 governs the default read-only mode only. § Execute the recovery in Herdr
applies only when the operator explicitly asks to execute the recovery in Herdr.
Rules 2 through 5 apply in both modes.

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

For `agy`, `agy conversations list --limit 0` lists conversation IDs, sizes,
last active timestamps, status (`idle` or active), and titles. Without
`--limit 0`, `agy conversations list` sorts by size and truncates the output to
20 rows.

Run `agy`, `claude`, and `pi` from the session's original working directory
(`cd <cwd> && <resume-cmd>`), or pass `-C <cwd>` to `codex`.

## Procedure

### 1. Parse inputs

Read `$ARGUMENTS` and the operator's message. Identify four optional inputs:

- **Harness filter:** `--harness <agy|claude|codex|pi>` or a named harness
  (`agy`, `claude`, `codex`, `pi`). Without a filter, search all installed
  harness stores. If `--harness` names an unsupported harness, list the
  supported harnesses (`agy`, `claude`, `codex`, `pi`) and stop.
- **Search clue:**
  - **Exact ID:** a UUID or task handle prefix (for example, `<uuid>/task-497`
    names conversation `<uuid>`).
  - **Search string:** a pasted prompt, error text, phrase, pane ID (`w9:pH`),
    branch name, PR number, or task slug.
  - **Herdr target:** a dropped Herdr tab ID (`w1:t44`), pane ID (`w1:p4C`), or
    workspace and tab label (for example, `"supervisor" tab in "yt-demos"`).
    Resolve the workspace, tab, and pane with `herdr workspace list`,
    `herdr tab list`, and `herdr pane list --workspace <ws>`. Read the dropped
    pane's scrollback with `herdr pane read <pane> --source recent --lines 60`. Extract concrete clues
    from the scrollback (task handle, advisor or pane ID, prompt text, branch,
    or PR number). Pass those clues into step 2.
  - **No clue:** list the most recent sessions in the target store (or all
    installed stores without a filter) and ask the operator which session to
    recover.
- **Permission-bypass flag:** check whether the operator passed
  `--dangerously-skip-permissions` or explicitly requested a permission-bypass
  flag. Map the request to `--dangerously-skip-permissions` for `agy` and
  `claude`, or `--dangerously-bypass-approvals-and-sandbox` for `codex`. When
  the matched harness is `pi`, omit the flag and add a one-line note.
- **Execution request:** check whether the operator explicitly asks to execute
  the recovery in Herdr. Do not use the words of that request as a search clue.

### 2. Locate the session

1. Search only the requested harness store when the operator names a harness.
   Without a harness filter, search all installed harness stores.
2. When the clue contains a UUID, check each target store by path or filename
   before searching text.
3. For a search string, bound the search to recent files first so large
   transcript trees do not stall:
   - For `agy`, when the `agy` binary exists, run `agy conversations list --limit 0`
     (without `--limit 0`, the command sorts by size and truncates to 20 rows).
     Then run `grep -Fl --` over the 30 newest `transcript.jsonl` files
     (`ls -t ~/.gemini/antigravity-cli/brain/*/.system_generated/logs/transcript.jsonl | head -n 30`).
     Sort by `transcript.jsonl` mtime rather than brain directory mtime, because
     directory mtime misses long-running conversations whose `transcript.jsonl`
     received recent appends.
   - For `claude`, `codex`, and `pi`, select recent `.jsonl` files first (for
     example, `find <store> -name '*.jsonl' -mtime -7` or the 30 newest files)
     and run `grep -Fl --` over that bounded list.
4. If multiple sessions match, print a short table (harness, ID, last modified
   time, one-line summary) and ask the operator to pick one. Stop without
   guessing.
5. If no session matches in the bounded window, list every checked store and
   the search window, then ask the operator before widening to older archives.

### 3. Read the transcript tail

Inspect the last 15 to 30 lines of the matched transcript (`tail -n 20` parsed
as JSONL). When the objective, contract paths, or constraints are absent from
the tail, inspect the transcript head (`head -n 20`) or run a targeted `grep`
over the file. Extract:

- **Objective and phase:** what the session completed and what remains open.
- **Active references:** original working directory (`cwd`), worktree paths,
  branches, PR numbers, issues, and task files (`prd.json`, `brief.md`).
- **Monitor handles:** the latest background task or monitor IDs (for example,
  `manage_task` IDs or `Monitor` handles) and resource watchers.
- **Constraints:** explicit exclusions and out-of-scope rules from the session.

### 4. Cross-check live state

Before writing the continuation prompt, check live state with read-only
commands:

1. Run `herdr agent list` and `herdr pane list` when the `herdr` binary exists
   and its daemon responds. Match any child pane or advisor label referenced in
   the transcript (for example, `w9:pH`). Record whether each pane is `working`,
   `idle`, `done`, or absent.
2. Run `herdr pane read <pane> --source visible` for each live referenced pane
   before concluding that a child pane finished. For an `agy` child pane,
   `herdr agent list` can report `agent_status: "done"` while subagents still
   run. Also inspect the visible pane when the transcript tail does not show
   whether the current phase finished.
3. When the transcript references an open PR or worktree, verify live status
   with `git worktree list` and `gh pr view <n> --json state,isDraft`. For an
   active worktree that advanced without a PR, run
   `git -C <worktree> status --short` and `git -C <worktree> log -1 --oneline`.
4. Degrade cleanly when a tool is unavailable. If `herdr`, `gh`, or a harness
   CLI is missing, stopped, or unauthenticated, skip its CLI check and inspect
   store files directly where available. Mark every unverified field
   `<unknown: what is missing>`.
5. Reconcile drift. If a phase finished or a PR merged after the transcript
   stopped, advance the continuation prompt to the true next unresolved step.

### 5. Emit the recovery bundle

Output three parts in this order:

1. **Session summary:** harness, session ID, original working directory (`cwd`),
   transcript file path, last activity timestamp, and live Herdr status of any
   child panes.
2. **Resume command:** one fenced shell command for the matched harness. When
   the original `cwd` exists and differs from the current directory, prefix the
   command with `cd <cwd> &&` (or pass `-C <cwd>` to `codex`). When the
   original `cwd` is `<unknown: ...>` or no longer exists on disk, omit the
   `cd`/`-C` prefix and note `<unknown: original cwd>` in the summary. Omit the
   permission-bypass flag unless the operator asked for it.
3. **Continuation prompt:** one fenced plain-text prompt ready to paste after
   resuming. Write the prompt so the resumed session:
   - reconciles existing monitor handles (`manage_task list` or `MonitorList`)
     and re-arms only missing watchers;
   - checks the live state of any still-running child panes before steering or
     re-launching;
   - continues from the first unresolved step with the recorded verification,
     merge, deploy, and housekeeping tasks;
   - preserves all out-of-scope constraints from the original session.

Without an explicit operator request to execute the recovery in Herdr, stop here.

## Execute the recovery in Herdr

Do this section only when the operator explicitly asks to execute the recovery
in Herdr.

### Preconditions

- Complete steps 1 through 5 of § Procedure first to verify the resume command,
  `cwd`, and continuation prompt. If this conversation already holds the bundle
  for the same session, do step 4 of § Procedure again and reuse the rest.
- If the workspace is unknown, ask the operator for the workspace.
- If more than one session or old tab matches, or the workspace, the resume
  command, or `cwd` is still unknown, change nothing. Report `blocked` with the
  missing value.
- If the state of the old tab is unknown, run `herdr tab list`. A closed old tab
  does not block the recovery.
- If the old session still runs, change nothing and report `blocked`, because a
  second launch duplicates the session.

### Steps

If no old tab exists, use `<label>` in place of `<label>-2` in step 1, and skip
steps 7 and 8. Use the label of the closed tab, or ask the operator for a label.

1. Create a replacement tab `<label>-2` at the original `cwd` with
   `herdr tab create --workspace <ws> --cwd <cwd> --label <label>-2 --no-focus`.
   Record `.result.root_pane.pane_id` as `<new-pane>` and the new tab ID as
   `<new-tab>`.
2. Start the resume command in `<new-pane>` with
   `herdr pane run <new-pane> '<resume-cmd>'`.
3. Wait for agent registration, for a maximum of 60 seconds. `herdr agent wait`
   fails immediately when the pane has no registered agent:

   ```bash
   timeout 60 bash -c 'until herdr agent get "$1" >/dev/null 2>&1; do sleep 1; done' _ <new-pane>
   ```

   If this command exits non-zero, step 3 fails. Otherwise, wait for `idle`
   status with `herdr agent wait <new-pane> --status idle --timeout 60000`.
4. Read the visible screen with `herdr pane read <new-pane> --source visible`
   and confirm the `Message @` count is `0`.
5. Send the grounded continuation prompt with
   `herdr agent send <new-pane> '<prompt>'`. Then submit the prompt with
   `herdr pane send-keys <new-pane> Enter`.
6. Confirm `<new-pane>` transitions to `working` with `herdr agent list` or
   `herdr agent wait <new-pane> --status working`.
7. Close the old dropped tab with `herdr tab close <old-tab>`.
8. Rename the replacement tab back to `<label>` with
   `herdr tab rename <new-tab> <label>`.

If step 3, 4, 5, or 6 fails, stop. Do not close `<old-tab>`. Report `failed`
with the step, `<new-tab>`, and `<old-tab>` if an old tab exists. The
operator decides whether to close `<new-tab>`.

### Report

Report one state: `recovered`, `blocked`, or `failed`. Give the session ID, the
tab label, and the live status of the pane.

## Boundaries

| Skill | Responsibility |
| --- | --- |
| `/recover` | Read-only discovery of a dropped session from another session; outputs the resume command and a live-grounded continuation prompt. On an explicit operator request, also replaces the dropped Herdr tab, starts the resume command, and sends the prompt. |
| [`/compact-handoff`](../compact-handoff/SKILL.md) | Generates `COMPACT_PROMPT` and `COMPACT_POST_PROMPT` from the *current* live conversation before compacting. |
| [`/supervisor`](../supervisor/SKILL.md) | Owns post-restart handle reconciliation (`Reconcile handles and resume`) and ongoing supervision *inside* the resumed supervisor session. |
| [`/herdr`](../herdr/SKILL.md) | Direct interactive control of Herdr workspaces, tabs, panes, and agents. |
| [`/delegate`](../delegate/SKILL.md) | Bounded worker execution and story acceptance on a `prd.json` task. |

## Examples

- `/recover eb0ce69c-1994-417f-9002-6c4b9924f909 --dangerously-skip-permissions`
  — locates the `agy` conversation, checks live Herdr advisors, and prints
  `agy --resume eb0ce69c-1994-417f-9002-6c4b9924f909 --dangerously-skip-permissions`
  plus a continuation prompt.
- `/recover --harness claude "PR #1109"` — searches recent `claude` JSONL
  transcripts for `"PR #1109"`, checks live worktree and PR state, and prints
  `cd <cwd> && claude --resume <id>` plus a continuation prompt.
- `/recover advisor-promo-expiry` — searches recent transcripts across all
  installed harnesses for the search string, cross-checks `herdr agent list`,
  and prints the resume command and continuation prompt.
- `/recover w1:t44` or `/recover "supervisor" tab in "yt-demos"` — resolves the
  Herdr tab and pane, reads recent scrollback for clues, locates the session,
  and outputs the recovery bundle.
- `/recover` — lists the most recent sessions across installed harnesses and
  asks the operator which session to recover.

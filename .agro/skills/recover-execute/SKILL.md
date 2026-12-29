---
name: recover-execute
description: |
  Execute the recovery of a dropped coding-agent session in Herdr: open a
  replacement tab, start the resume command, send the continuation prompt, and
  close the old tab. Manual-only: the operator types /recover-execute. The
  automatic partner /recover locates the session and prints the bundle.
argument-hint: "[--harness <agy|claude|codex|pi>] <session-id, search-string, or herdr-target> [--dangerously-skip-permissions]"
disable-model-invocation: true
---

# Recover execute

Execute in Herdr the recovery bundle that [`/recover`](../recover/SKILL.md)
prints.

Arguments received: `$ARGUMENTS`

## Preconditions

- Complete steps 1 through 5 of the read-only procedure of
  [`/recover`](../recover/SKILL.md#procedure) first to verify the resume command,
  `cwd`, and continuation prompt. If this conversation already holds the bundle
  for the same session, do step 4 of that procedure again and reuse the rest.
- Obey [`/recover` § Rules](../recover/SKILL.md#rules) 2 through 5. Rule 1 does
  not apply to the steps below.
- If the workspace is unknown, ask the operator for the workspace.
- If more than one session or old tab matches, or the workspace, the resume
  command, or `cwd` is still unknown, change nothing. Report `blocked` with the
  missing value.
- If the state of the old tab is unknown, run `herdr tab list`. A closed old tab
  does not block the recovery.
- If the old session still runs, change nothing and report `blocked`, because a
  second launch duplicates the session.

## Execute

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

## Report

Report one state: `recovered`, `blocked`, or `failed`. Give the session ID, the
tab label, and the live status of the pane.

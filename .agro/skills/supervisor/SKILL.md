---
name: supervisor
description: |
  Supervise, babysit, watch, or drive advisor sessions from outside them.
  Run or drive an agent in another pane, including a second-pane build, and
  own a long build through its Definition of Done. Handle advisor briefs,
  compaction decisions, escalation routes, and status questions. Require a
  bounded background monitor with a completion notice for observation and
  waits; use the harness stop and list operations for handles (Claude Code:
  Monitor, TaskStop; Pi: MonitorCreate, MonitorList, MonitorStop; Antigravity
  CLI: run_command, manage_task). Never poll or use LoopCreate. Use Herdr only for launch and guarded downward steering.
  Block reverse Herdr messages. Do not write or review code. Own context
  budgets and operator escalation. Do NOT trigger for active-session
  implementation, code review, bounded worker dispatch via /delegate, or
  one-off `herdr` commands (use /herdr).
allowed-tools: Bash, Read, Grep, Monitor, TaskStop, MonitorCreate, MonitorList, MonitorStop, run_command, manage_task
---

# Supervisor

The supervisor owns one or more advisor sessions in other Herdr panes. Each
advisor owns one contract and one Definition of Done. The supervisor stays
accountable for every owned advisor reaching that Definition of Done.

## Role boundary

Read the role boundary before any procedure.

- Launch an advisor for the first time only on an explicit operator request. A
  restart of an owned advisor needs no new request and follows the restart rules
  of § Duty 1 and § Duty 3.
- The supervisor writes no application code.
- The supervisor reviews no code.
- The supervisor changes no file the advisor owns.
- The supervisor stays accountable for the advisor reaching its Definition of
  Done.
- Before launching or claiming supervision, confirm the monitor capabilities
  that § Monitor capabilities names.
- Use the bounded monitor for all advisor observation, readiness waits, status
  checks, output reads, and progress or evidence reads.
- Never call `LoopCreate`, including event variants. Never use a recurring
  scheduler, shell polling, sleep loops, or a blocking Bash wait fallback.
- Use inline Herdr commands only for launch and guarded downward steering.
  Short launch, working-directory, and send-target checks can use Bash as action
  prerequisites. These checks are not a monitoring fallback.
  Run all Herdr observation commands through the bounded monitor.
- Advisors and workers must not send Herdr messages back to the supervisor.
  This ban includes direct sends, `/escalate --supervisor`, inherited destinations,
  and relays. Workers report to the advisor through native worker output only.
  Advisors report through normal output, `prd.json`, and the PR body, as
  `/delegate` and `/prd` define. Reverse Herdr text enters the supervisor's
  input buffer, not a monitor completion notice.
- The supervisor owns operator escalation. Advisors and workers must not bypass
  the supervisor through Slack or invoke `/escalate` to notify the supervisor.

Three behaviors carry three jobs. Keep the three apart. Each name below is a
behavior, not an identity, a model, or a terminal.

| Behavior | Owns | Never does |
|---|---|---|
| supervisor | The brief, bounded monitors, the context budget, the escalation | Implementation, code review |
| advisor | One contract, judgment, verification, acceptance | Silent scope change |
| worker | One bounded implementation assignment from its advisor | Judgment, acceptance |

§ Composition names the skill that owns each related rule.

### Harness folder and operator rules

**Operator rule.** The operator rule applies to every supervisor and advisor
session, prompt, and output, on every machine. Sessions always call the human
in the loop "operator", never a personal name.

**Harness folder rule.** The harness folder rule applies to the supervisor
role. Every supervisor session, each advisor that the supervisor spawns, and
their workspace operations start at `<harness root>` on an isolated node. A
session, an advisor spawn, or a workspace operation with any other start folder
is a violation. An advisor never starts inside `projects/` or inside a worktree.

`<harness root>` is the exact absolute path that this block prints. Run the block
on the current node before each launch:

```bash
harness_root() {
  local root
  for root in "$HOME/harness" "$HOME/.agro/workspaces/harness"; do
    if [ -f "$root/.agro/skills/supervisor/SKILL.md" ]; then
      printf '%s\n' "$root"
      return 0
    fi
  done
  printf '%s\n' 'No harness root on this node. Do not launch.' >&2
  return 1
}
harness_root
```

If the block exits nonzero, do not launch. Stop and report the blocker through
§ Duty 5.

| Isolated node | `<harness root>` |
|---|---|
| Container sandbox on the new image, login user `mifune` | `/home/mifune/harness` |
| Older container sandbox, login user `sandbox` | `/home/sandbox/harness`, until a recreate on the new image |
| Docker brain from `agro node create --profile brain` | `$HOME/.agro/workspaces/harness` |
| Dedicated VM | `$HOME/.agro/workspaces/harness` |

On the new image, do not use `/home/sandbox/harness`. The symlink
`/home/sandbox` stays for one release only, and the working-directory check
compares exact paths. See
[the node user](../../../docs/lifecycle-commands.md#the-node-user-mifune-and-sandbox).
The `harnessRoot` value in `~/.agro/config.json` does not change this rule.

**Isolation check.** Never supervise on a personal laptop host. Run the `isolated_node`
block on the current node before each launch:

```bash
isolated_node() {
  local marker
  for marker in /etc/agro/sandbox /etc/mifunetu-contract /.dockerenv /etc/agro/dedicated-vm; do
    if [ -e "$marker" ]; then
      printf '%s\n' "$marker"
      return 0
    fi
  done
  printf '%s\n' 'No isolation marker on this node. Do not launch.' >&2
  return 1
}
isolated_node
```

If the block exits 0, the machine is an isolated node. Do not ask for an operator
statement. If the block exits nonzero, do not launch. Stop and report the blocker
through § Duty 5. Ask the operator whether the machine is a dedicated VM. Give the
operator command below for a dedicated VM only. The operator must never run the
command on a personal laptop host. On a laptop, the remedy is the container sandbox.

`.agro/cli/src/lib/execution/detect.ts` owns the first three marker paths. The
file `/etc/agro/dedicated-vm` records the operator statement that the machine is
a dedicated VM. A statement in a session or a brief does not replace the file.
Never create this file on a personal laptop host. Only the
operator creates this file, one time per machine. An agent never creates this
file. The operator command is
`sudo install -D -m 0644 /dev/null /etc/agro/dedicated-vm`.

A harness folder, a hypervisor, or a provider signal proves nothing. A laptop
host has the same folder, and exe.dev can register a personal machine.

**Bind mount, container sandbox only.** The bind mount in
`.devcontainer/docker-compose.yml` shows a host folder at `$HOME/harness`. That
folder is the harness folder only when the sandbox started from
`~/.agro/workspaces/harness` on the host. The working-directory check is
best-effort, because the check cannot see the bind-mount source. Start the
sandbox from the harness folder on the host.

**Working-directory check.** Pass `<harness root>` to
`herdr tab create --cwd`. Before the harness launches, run the working-directory
check of § Duty 1 with `herdr pane get <pane>`. The `cwd` value must equal
`<harness root>`. A non-empty `foreground_cwd` must also equal
`<harness root>`. An empty `foreground_cwd` is unknown, not a mismatch.
The check applies before launch only, because `foreground_cwd` moves after
launch. After launch, a session that started at `<harness root>` can run work
below the root, for example in a worktree under `.worktrees/`.

If a directory differs, do not launch the harness. Close the owned tab and retry
one time. Before the retry, pass `<harness root>` again to
`herdr tab create --cwd`. After a second mismatch, do not launch.
Stop and report the blocker through § Duty 5, with the reported directories.

## Monitor capabilities

The supervisor requires three harness capabilities:

1. **A bounded monitor.** The bounded monitor runs one finite command in the
   background, enforces a timeout, and delivers a completion notice when the
   command exits or times out.
2. **A stop operation.** The stop operation ends one monitor by its handle.
3. **A list operation.** The list operation reports the active monitor handles.

This section holds the only mapping from capabilities to harness tools.

| Capability | Claude Code | Pi with `@trevonistrevon/pi-loop` | Antigravity CLI (`agy`) |
|---|---|---|---|
| Bounded monitor | `Monitor` with `timeout_ms` | `MonitorCreate` with `timeout` and `onDone` | `run_command` with `NotificationTimeoutSeconds` |
| Stop operation | `TaskStop` | `MonitorStop` | `manage_task` with `kill` |
| List operation | None | `MonitorList` | `manage_task` with `list` |

Each monitor example in this skill gives a command, a description, a timeout,
and a completion instruction. In Pi, pass the completion instruction as the
`onDone` value. In Claude Code and Antigravity CLI, when the completion notice
arrives, apply the completion instruction.

In Antigravity CLI, `NotificationTimeoutSeconds` uses seconds and does not stop
the command. When the time expires, `agy` only reports that the command is still
running. The supervisor enforces the timeout:

1. Divide the timeout in milliseconds by 1000. Pass the result as
   `NotificationTimeoutSeconds`. For example, 600000 milliseconds is 600 seconds.
2. Set `WaitMsBeforeAsync` to 500 to send the command to the background. The
   parameter accepts 500 to 10000 milliseconds.
3. When the background task ends, `agy` sends the completion notice.
4. On a still-running notice, stop the task with `manage_task` `kill`.
5. After the stop, treat the notice as a monitor timeout, which is an inspection
   checkpoint. Apply the completion instruction.

Never use `schedule` for supervision.

A watch monitor uses a timeout of 600000 milliseconds (10 minutes) by default.
In Pi, set `timeout` to the same duration. Each expiry is an inspection
checkpoint. Read fresh output and judge progress. While unfinished, unblocked
work remains, re-arm another 10-minute watch monitor. After acceptance,
cancellation, or an operator blocker, stop. Short bounded waits, such as readiness
waits, keep their own timeouts.

If the harness has no bounded monitor with a completion notice, do not launch
or claim supervision. Stop and report the blocker.

If the harness has no list operation, reconcile handles from the run record.
The run record then holds the only handle inventory.

## Duty 1 — start an advisor session

Start the advisor in a new tab in the supervisor's own workspace, at the harness
root, in bypass permissions mode. Four conditions hold together.

- **A new tab, never a split pane.** A split divides the supervisor's own tab
  and shrinks both. `herdr agent start` splits by default, so create the tab
  first and launch the harness inside it.
- **The harness root.** A tab that opens in a project clone puts the advisor
  below the harness root, where the advisor edits application code outside
  its worktree.
- **Bypass permissions.** An advisor runs unattended. A manual permission prompt
  blocks the advisor on a person who is not watching, and the run stalls with no
  signal to the supervisor.
- **Tab names.** Prefix every created tab with its purpose. Use an `advisor-*`
  name for an advisor tab. Use a `dev-*` name for a development environment
  tab. Put the prefix in the tab name or label.

Read the supervisor's own pane id and workspace first.

```bash
herdr pane current | jq -r '.result.pane.pane_id, .result.pane.workspace_id'
```

Run the root block and the isolation check of § Harness folder and operator
rules. Create the tab in that workspace. Replace `<harness root>` with the
literal path that the root block printed. Do not pass a shell variable from an
earlier call, because shell state can reset between calls.

```bash
herdr tab create --workspace w7 --cwd "<harness root>" \
  --env AGRO_SUPERVISOR_PANE= --label advisor-1 --no-focus
```

The empty `AGRO_SUPERVISOR_PANE` value clears the inherited supervisor
destination in the tab environment.

Confirm the resolved working directory before you launch the harness.

```bash
herdr pane get w7:p4 | jq -r '.result.pane.cwd, .result.pane.foreground_cwd'
```

The creation payload reports the requested `--cwd`. The creation payload proves
no resolved working directory. Only `herdr pane get <pane>` reports the pane
state the shell resolved.

Launch the coding harness in bypass permissions mode. Use the same sanitized
command on every restart.

```bash
herdr pane run w7:p4 "env -u AGRO_SUPERVISOR_PANE claude --dangerously-skip-permissions"
```

Submit this finite readiness command through the bounded monitor, not inline
Bash. Record its handle as Duty 3 requires. Inspect the mode before briefing.

```bash
bash -c 'set +e; herdr agent wait w7:p4 --status idle --timeout 90000; wait_rc=$?; herdr agent list; list_rc=$?; herdr pane read w7:p4 --source recent --lines 5; read_rc=$?; printf "\nwait_rc=%s\nlist_rc=%s\nread_rc=%s\n" "$wait_rc" "$list_rc" "$read_rc"; exit "$wait_rc"'
```

- Description: `advisor-1 readiness at w7:p4`.
- Timeout: 120000 milliseconds.
- Completion instruction:

```text
Reconcile this monitor ID with advisor-1 at w7:p4. Check wait_rc, list_rc,
read_rc, and required status/output under Duty 3. On any snapshot failure or
missing required output, do not brief, steer, or re-arm; report a blocker.
A timeout remains an inspection checkpoint. Verify root and bypass mode before
the first brief. Startup idle is not brief completion. Do not retry or
relaunch automatically.
```

The status line reports the mode in this shape:

```text
bypass permissions on (shift+tab to cycle)
```

If fresh output does not confirm bypass mode, do not brief the advisor.
If the output confirms manual mode, close the owned tab and start again with
the sanitized launch command. Apply Duty 3 to observation failures.

Name the agent last, so `herdr agent list` reports the advisor by its role.

```bash
herdr agent rename w7:p4 advisor-1
```

Read `/herdr` for every other pane command.

## Duty 2 — brief the advisor

A brief points at the contract. A brief copies no contract. The contract sits
on disk, and a restated PRD spends the context the supervisor exists to
protect.

### The brief template

1. Name the contract file and the exact section. Example: `plan.md`, section
   Definition of Done, D1 through D11.
2. Name the route file and its story range. Example: `prd.md`, US-001 through
   US-016.
3. Define done: the named command ran, the expected result appeared, and the
   output landed in the PR body under its D-ID.
4. Name the escalation triggers from Duty 5.
5. List every criterion the run already meets.
6. State every fact the advisor cannot read from a file. Example: the database
   URI the sandbox needs differs from the default line in `.env.example`.
7. Name the role: the advisor assigns tracked edits to bounded workers, and the
   advisor keeps judgment and acceptance.
8. Include the communication boundary below. Require the advisor to pass this
   boundary to every worker.
9. Include the guard rule below. Require the advisor to pass this rule to
   every worker.
10. If the brief names a hand, state the brain edit checkout and the hand
    verification role separately. Include the role block below. The hand
    checkout is never a host for coding workers.

The guard rule for item 9:

```text
Do not route around a guard. Do not encode, split, pipe, or relocate text,
commands, or secret reads to get past a hook. This covers scripts on stdin,
docker exec, remote exec, and base64. Use only the remedy that the guard
names, or set blocked with the need and stop. Disclose any earlier
workaround in your report and in Lessons.
```

The role block for item 10:

```text
Edit checkout (brain): <absolute path>. Native subagents edit and commit here.
Verification hand: <node>. The hand runs only dev servers, builds, tests, and
browser checks. Start no coding agent on the hand.
```

### The verb selects the role

A brief that says "implement" produces an implementer. A first brief that said
"implement, gates green, commit" named no orchestration, so the advisor wrote
every file itself through two stories. Write step 7 in these words instead:

```text
You are the advisor. Assign every tracked edit to a bounded worker through
/delegate. Keep goal interpretation, verification, and acceptance. Run each
gate command yourself.

You and your workers must not send Herdr messages back to the supervisor.
Do not use direct sends, /escalate --supervisor, AGRO_SUPERVISOR_PANE,
other inherited destinations, or relays. Do not invoke /escalate to notify
this supervisor. Do not bypass the supervisor through Slack.
Workers report to you through native worker output only. Report progress,
blockers, and decisions in prd.json, the PR body, and your normal output.
Required decisions remain blocked until supervisor direction. The supervisor
owns operator escalation.
```

`/delegate` owns the worker count, the wave policy, and the model policy. Name
none of those numbers in the brief.

### Default advisor workflow

When briefing an advisor for a standard feature or fix task, include this
end-to-end advisor workflow:

- **1. `spec`:** Create or update the spec page. If the spec creates a Kanban
  and a Gantt, close both as the PR becomes ready. If a blocker holds a Kanban
  item, notify the operator and point directly to that blocked item in the
  Kanban.
- **1a. `/grade` loop:** Run `/grade` rounds on the spec until the score
  converges and satisfies the advisor. After each round, the advisor judges
  whether a learned criterion or blind spot improves the end result. If yes,
  refreeze a new rubric version and re-baseline cleanly per `/grade`. Do not
  ignore the gap or drift rubric weights silently.
- **2. `prd`:** Write a repository-grounded `prd.md`. The
  operator approves the plan before step 3.
- **2a. `state-machines`, only for a risky lifecycle:** A task is eligible when
  its plan changes state that a retry, a crash, a timeout, or a second writer
  can reach, and a failure would hurt a user, lose money, or leak a paid
  resource. If the task is not eligible, record the reason in `prd.md`
  `## Summary`. If the task is eligible, do these steps before the operator
  approves the plan:
  1. Run `/state-machines --unattended` on one promise. The output is its
     `findings.md` report.
  2. Fold each CONFIRMED-BUG and PLAUSIBLE-BUG into `prd.md` as a story or an
     acceptance criterion. If the fix holds a design choice, add the fixed-model
     table of `/state-machines` § 6b.
  3. Put each NO-VERDICT, each INTENT-UNCLEAR, and each necessary ruling in
     `## Open Questions`. Do not run `/escalate`.
  4. Add this criterion to `## Acceptance Criteria` of `prd.md`, with the values
     of the run: The PR body `## Lessons` has the line
     `state-machines step: <promise>, <number of bugs or NO-VERDICT>, <minutes> minutes`.

  After five eligible tasks, compare the bugs with the time, and propose to the
  operator to keep or remove the step. Count the tasks with this command:

  ```bash
  gh pr list --state all --limit 100 --search '"state-machines step" in:body' --json number,body \
    --jq '.[] | select(.body | test("(^|\n)[-*` ]*state-machines step: [^<]")) | .number'
  ```

- **3. `delegate`:** After the approval, `/delegate` creates `prd.json`.
  Dispatch bounded workers per story in dependency waves. The advisor
  keeps verification and acceptance.
- **4. `simplify` and `secure`:** Simplify and security-check the diff before
  code review.
- **5. `code-review`:** Run an independent code review and retro.
- **6. PR ready on green CI:** When CI is green, mark the PR ready. Maximize
  reviewer understanding and alignment while minimizing the required reading to
  grasp the proof.

### Send the brief in two steps

`herdr agent send` writes literal text into the pane. `herdr agent send`
submits nothing. Send the text, then submit with a separate call.

```bash
herdr agent send w6:p7 "$(cat /tmp/brief.txt)"
herdr pane send-keys w6:p7 Enter
```

`herdr pane run <pane> <command>` sends command text plus Enter. Use
`herdr pane run` against a shell. Use the two-step send against a running
agent. A message that arrives while the advisor works queues and runs on the
advisor's next turn.

### Confirm the prompt targets the advisor before every send

An advisor that dispatches workers can leave its own prompt addressed to a
worker. The prompt then reads `Message @general-purpose…` instead of the
default placeholder, and `herdr agent send` delivers into the worker channel.
The worker receives supervisor text its dispatcher never sent, acts on it, and
reports work the advisor cannot account for.

Check the prompt before every send, not only the first.

```bash
if visible=$(herdr pane read <pane> --source visible) && [[ -n ${visible//[[:space:]]/} ]]; then
  printf '%s\n' "$visible" | grep -c 'Message @'
else
  printf '%s\n' 'Visible-pane read failed or empty; do not send.' >&2
  false
fi
```

Require a successful visible-pane read with the current prompt present.
A failed read, empty output, or missing prompt forbids sending, even if partial
output looks valid. Only then interpret the count: `0` targets the advisor;
a positive count targets a worker. `grep -c` exits `1` for a zero count;
that exit does not prove the read succeeded. For a positive count, leave the
worker view, then repeat the guarded check before sending. In Claude Code, press
`Down` until the selector shows `❯ ◯ main`, then press `Enter`. Do not press
`Left` there: `Left` can open the `Background this session?` dialog. If that
dialog opens, choose `Stay`.

Never send to an advisor pane without this check. A misrouted brief is
indistinguishable, from the advisor's side, from a worker that invented its own
instructions. If a send reached a worker, tell the advisor when the provenance
surfaces. If the advisor cannot source an instruction, the advisor must revert
the work and stop.

## Duty 3 — monitor

Never attach. `herdr agent attach` takes over the operator's client.
Submit observation commands through the bounded monitor; never run observation
inline. Keep one active monitor per advisor, including readiness and artifact
reads. Record the monitor ID, advisor pane ID, contract path, and expected wait
state in the supervisor's run record.

For a working advisor, submit this command through the bounded monitor.
Substitute the owned pane and contract before submission.

```bash
bash -c 'set +e; herdr agent wait w6:p7 --status idle --timeout 570000; wait_rc=$?; herdr agent list; list_rc=$?; herdr pane read w6:p7 --source recent --lines 120; read_rc=$?; printf "\nwait_rc=%s\nlist_rc=%s\nread_rc=%s\n" "$wait_rc" "$list_rc" "$read_rc"; exit "$wait_rc"'
```

- Description: `advisor at w6:p7: bounded idle wait`.
- Timeout: 600000 milliseconds.
- Completion instruction:

```text
Reconcile this monitor ID, pane w6:p7, and the recorded contract. Check
wait_rc, list_rc, read_rc, and required status/output under Duty 3. On any
snapshot failure or missing required output, do not brief, steer, or re-arm;
report a blocker. A timeout remains an inspection checkpoint. Review fresh
artifacts. Judge completion, context, and blockers. Re-arm only after judgment
if unfinished and unblocked; otherwise stop. Never infer Definition of Done
from idle or the wait exit.
```

The Herdr wait blocks server-side for at most 570000 milliseconds. The monitor
allows 30000 additional milliseconds for snapshots. The command attempts both
snapshots even after a nonzero wait exit and preserves the real wait exit.
Both readiness and working commands print `wait_rc`, `list_rc`, and `read_rc`
after all three commands return. The final exit always equals `wait_rc`, even
when a snapshot exits nonzero. Check all three labels, not just the final exit.
If either snapshot exits nonzero, do not brief, steer, or re-arm. Report a blocker
even if partial output looks valid. Missing labels or required status/output
also block these actions. A monitor timeout can interrupt the command before
labels appear; never treat absent labels as zero.
`herdr pane read` returns plain text. `herdr agent list` returns JSON.
The completion notice can wake the supervisor. Never add a separate
`LoopCreate` call or claim monitor persistence beyond the bounded monitor
contract.

### Choose the next observation

1. After the brief or another downward send, first wait for `working` through
   a bounded monitor. Startup `idle` does not mean the brief completed.
2. If the advisor is working, use the bounded `idle` wait above.
3. If the advisor is already idle, inspect output and artifacts once. Decide
   whether to accept, stop, or steer. After steering, wait for `working` first.
   Never repeatedly arm an `idle` wait against an idle advisor.
4. Treat a timeout as an inspection checkpoint. Read fresh output and artifacts
   through a finite monitor. A fast transition can finish before detection;
   never resend the brief automatically because detection missed a transition.
5. On snapshot failure, missing required output, connection errors, malformed
   output, unknown state, or a missing pane, report a blocker.
   Do not brief, steer, or re-arm. Do not relaunch automatically.
6. Re-arm another 10-minute watch monitor only after judging fresh evidence
   and finding unfinished, unblocked work. Stop monitoring after acceptance, cancellation, or an operator blocker.

An idle state, a successful wait, or a timeout proves no Definition of Done.
Review three signals from monitor output together:

- `agent_status` from `herdr agent list`;
- the context percentage in the status line;
- the last screen from `herdr pane read`.

The status line carries the percentage in this shape:

```text
[<model>] 15% context | <branch>
```

Read existing artifacts through finite monitors, not inline observation tools.
Use read-only commands such as `git log`, `jq`, and `cat` against the advisor's
worktree and recorded contract paths. Inspect the commit log for edit ownership
and `prd.json` for `passes`, `commit`, and `notes`. Read the PR body evidence
sections for criterion results. `/delegate` defines both records. Judge role
fidelity from these artifacts, not from pane claims. Review no code. For a
`/delegate` task, judge completion from the output of
`bash .agro/skills/delegate/scripts/next.sh` in the advisor's worktree.
Run `next.sh` without `--claim`. A claim moves the Stop hook ownership away
from the advisor. `/delegate` § Task lifecycle owns the states.

### Reconcile handles and resume

Before creating or replacing a monitor, list the active handles with the list
operation. Match each handle to its recorded pane and contract. Before creating
a replacement, stop duplicate or obsolete handles with the stop operation. Stop
remaining handles at terminal states.

On a late completion notice, compare its monitor ID with the current record.
Ignore stale completion notices for steering and re-arming. After a supervisor
restart, reconcile the output of the list operation with the record. Keep a
matching active monitor and review its output when it completes. Then inspect
fresh artifacts through a finite monitor.
If no matching monitor exists, inspect the pane and artifacts through one finite
monitor before deciding the next wait. Never duplicate a launch because a monitor
handle is missing. Herdr session persistence does not prove monitor persistence.

An announcement interrupt costs more than the announcement delivers. A file on
disk needs no message. Point at the file at the next seam.

## Duty 4 — own the context budget

The supervisor decides when the advisor compacts.

| Context | Status line at 400k of 1M | Supervisor action |
|---|---|---|
| Below 50% | Below 20% | Take no action |
| 50% to 70% | 20% to 28% | Watch for the next story boundary |
| 70% to 85% | 28% to 34% | Direct a compaction at the first clean seam |
| Above 85% | Above 34% | Direct a compaction at the next safe stop, and tell the operator |

The first column measures the context against the auto-compact window. A Claude
Code advisor that starts in the harness checkout with the 1M model auto-compacts
at 400k tokens, because `autoCompactWindow` in `.claude/settings.json` sets that
window. Its status line reports `context_window.used_percentage` against the 1M
model window, so read the second column. For other advisors, compare the status
line with the first column. For Claude Code overrides, see
`docs/harnesses/claude-code.md` § Auto-compaction window.

A clean seam holds four conditions at once:

1. The advisor committed the current story.
2. The gates report green.
3. No half-written edit remains open.
4. No worker still runs.

Direct the compaction with an explicit carry-forward. The carry-forward names
six items:

- the contract path;
- the current story and its criteria;
- the invariants;
- the decisions since the last compaction;
- the open deviations;
- the communication boundary: workers report to advisors through native worker
  output only. Advisors report in `prd.json`, the PR body, and normal output.
  Both roles must not use reverse Herdr sends, `/escalate --supervisor`,
  inherited destinations, relays, or a Slack bypass. Required decisions remain
  blocked until supervisor direction. The supervisor owns operator escalation.

The compaction drops tool output and file dumps. Re-anchor the advisor
afterward by pointing at the files. A file read costs less than a file dump
that survived the compaction.

Durable state belongs outside the session. An advisor that writes `prd.json`
`notes` at each acceptance and keeps the PR body current loses little to a
compaction.

### Two-step carry-forward compaction

Coding harnesses such as Claude Code cannot invoke `/compact` themselves. Use
this two-step `brief.md` carry-forward handoff to compact an advisor:

- **Step A — Supervisor directs a clean-seam pause:** When context enters the
  Duty 4 band (`28%` to `34%` on a 400k/1M Claude Code status line, or `70%` to
  `85%` of the effective window), run the guarded prompt check. Above `34%` or
  `85%`, run the guarded prompt check at the next safe stop. Confirm the
  `Message @` count equals `0`. Direct the advisor to finish its current story
  or check, write an untracked `.agro/tasks/<slug>/brief.md` with the six
  carry-forward items above, and stop idle.
- **Step B — Supervisor verifies and sends `/compact`:** When the advisor is
  idle, confirm `.agro/tasks/<slug>/brief.md` exists and is non-empty on disk.
  Confirm the `Message @` count equals `0` on
  `herdr pane read <pane> --source visible`. Send `/compact`, then send
  `Enter`. Wait through a short bounded monitor for compaction to finish
  (`0% context`).
- **Step C — Supervisor re-grounds from `brief.md`:** Confirm the `Message @`
  count equals `0`. Send a short re-grounding prompt pointing at
  `.agro/tasks/<slug>/brief.md`, `prd.md`, and `prd.json` to resume the next
  wave.
- **Step D — Cleanup:** Before final commit and push, the advisor deletes
  untracked `.agro/tasks/<slug>/brief.md`. At acceptance, the supervisor checks
  `git status -sb` for a clean working tree.

## Duty 5 — escalate

Escalate on three triggers:

1. A blocked prerequisite.
2. A decision outside the contract.
3. A criterion that fails twice.

Quote the pane output the escalation rests on. Never report an agent state
without the `herdr agent list` output or the `herdr pane read` output behind
the claim.

The supervisor reads blockers in advisor output and existing artifacts through
monitors. Prohibit reverse Herdr notifications. Answer within the contract
through guarded downward steering. If the decision needs the operator, keep the
advisor blocked. Ask in the supervisor's own session when the operator reads it.
Otherwise, the supervisor uses the sanitized Slack-only escalation command:

```bash
env -u AGRO_SUPERVISOR_PANE bash .agro/skills/escalate/scripts/escalate.sh \
  --summary "<blocker>" --needs "<operator decision>" \
  --tried "<attempts and results>" --key "<stable-blocker-key>"
```

Do not pass `--supervisor`. Advisors and workers must not send this escalation
or use Slack as a bypass. This restriction belongs to the supervisor workflow;
other callers retain the general `/escalate` contract.

Check actual Slack delivery in `.destinations.slack.ok` and read the reason.
Exit 0 alone proves no delivery. On a no-op or failure, preserve the blocker and
delivery evidence in the supervisor's run record and surface it to the operator.
Keep the advisor blocked until direction arrives. Read `/escalate` for flags,
exit codes, deduplication, and delivery evidence.

## Supervise more than one advisor

Each advisor owns one branch and one worktree. Two advisors never share one
checkout, because a branch switch in a shared checkout destroys the other
advisor's uncommitted work. `/worktrees` owns the worktree layout.

Cap one supervisor at **three advisors**. Keep one active monitor per advisor.
If multiple monitors complete, review their results in this priority order:

1. Any advisor with `agent_status` of `blocked`.
2. Any advisor in the top band of the Duty 4 table (above 85%, or above 34% on
   the status line at 400k of 1M).
3. Any advisor idle at a story boundary.
4. Any advisor in the compaction band of the Duty 4 table (70% to 85%, or 28% to
   34% on the status line at 400k of 1M).
5. The advisor whose evidence has waited longest for review.

A supervisor supervises no supervisor. The chain ends at the operator.

### Resource guard

Keep child advisor sessions from overloading the brain or active hands.

- **Event-driven threshold watcher:** Prefer a threshold watcher over
  10-minute checks alone. Run one lightweight bounded background watcher with
  zero LLM turns. Check brain `/proc/meminfo` (`MemAvailable`) and `/` free
  disk every 15 seconds. If headroom drops below warning thresholds (for
  example, below `800 MiB` RAM on a 0B-swap brain or below `2 GiB` free disk),
  print a top RSS snapshot and exit with code `2`. Otherwise, exit with code
  `0` at 10 minutes.
- **10-minute check-in telemetry:** Include `free -h` and `df -h /` in the
  10-minute advisor monitor snapshots. When offloading work, check active hand
  resources too.
- **Mitigation without disturbing Herdr:** Throttle new concurrent advisor
  launches. Remove regenerable build caches and `/tmp` caches older than
  24 hours without disturbing running Herdr tabs or sessions. Route
  heavy builds and tests onto a hand or CI.
- **Survivability priority:** Active advisors hold expensive in-flight state,
  while the supervisor is cheap to restart and reconcile. Preserve advisor
  survivability over the supervisor. Herdr isolates advisor tabs from
  supervisor restarts, and OOM-priority tuning favors active advisors.

## Failure modes

Each entry names a symptom, a cause, and a correction.

**1. A task contract without `prd.json` records no completion.**
Symptom: the run reached story four with no machine-readable completion state.
Cause: the task folder carried `prd.md` alone. Correction: after the
approval of the plan, `/delegate` § Set up the task creates `prd.json` with
`.agro/skills/prd/references/tracker.md`. Do not let a story start before
`prd.json` exists.

**2. A green status field is a claim, not evidence.**
Symptom: the supervisor reported a pull request as reviewed and its gates as
passing. The reviewer had never read the pull request, and one committed probe
could not fail under any repository state. Cause: the supervisor verified each
gate by its status bucket rather than by what the gate did. A third-party
reviewer returned `SUCCESS` when it skipped a draft, and returned `SUCCESS`
again when it declined on a rate limit. A probe that shipped with a shell
quoting defect swallowed its own predicate and printed `PASS`. Correction: read
the body, not the bucket. For a review gate, confirm from the API that a review
or a substantive comment landed, with a timestamp after any event that triggers
a skip. For a check the contract adds, require it to be seen failing against a
deliberate break before it counts as a gate. No one knows that a guard works
until the guard fails once. Treat a pass with zero elapsed time as suspect on
principle. Carry the same rule into the monitor: render draft state and skipped
or neutral sub-states, or the monitor will launder an unearned green into a
report.

The general form is worth more than the three instances. A claim without a check
rots; a check without a test of the check is itself an unverified claim; and a
gate's status field is a claim too, green for reasons unrelated to what it
checks. An auditor assumes each level is sound while the auditor checks the
level below.

## What the first run got right

- The advisor repaired a worker's gaps with the same worker, not a fresh one.
- The advisor ran the gate commands itself, and trusted no worker summary.
- The supervisor caught the delegation gap at story two, not at story ten.

## Composition

`/supervisor` composes and forks nothing.

| Skill | Owns |
|---|---|
| `/delegate` | Worker boundary, fan-out policy, worker limits, model policy |
| `/prd` | The contract documents |
| `/herdr` | The pane command catalog |
| `/escalate` | The operator channel |
| `/worktrees` | The worktree layout |
| `/ste` | The prose of every artifact |

Read the owning skill before restating any rule from the table.

---
name: escalate
description: |
  Deliver a human-addressed escalation from an unattended session to the
  supervisor session and to the operator's Slack channel, so a finding that
  needs a person does not die in a log nobody tails or a GitHub thread that
  notifies no one.
  TRIGGER when: an unattended, detached, harness-loop, or background session is blocked
  and needs an operator decision; a finding requires consent the session cannot
  give (restart infrastructure, spend budget, change identity, publish
  externally); a guard or cap refuses and only a human can lift it; asked to
  "escalate this", "tell the operator", "notify me", or "ping me in Slack".
  Do NOT trigger for routine progress, completion notices, or anything the
  session can resolve itself. No-ops when every destination is unavailable.
argument-hint: "--summary <what happened> --needs <the human decision> [--severity warn|critical|info] [--tried <what you already did>] [--response <excerpt>] [--host <host>] [--harness <name>] [--session <id-or-path>] [--resume <cmd>] [--supervisor <herdr-target>] [--key <dedupe-key>] [--clear-key <dedupe-key>] [--link <url>]"
allowed-tools: Bash
---

# Escalate

Send one escalation to the supervisor session and to the operator's Slack
channel. Run `agro escalate` (or the bundled script `.agro/skills/escalate/scripts/escalate.sh`).
The script works with no live agent and no attached terminal.

```bash
agro escalate \
  --summary    "<what happened, in one or two sentences>" \
  --needs      "<the decision only the operator can make>" \
  --severity   "warn" \
  --tried      "<what you already attempted and why it was not enough>" \
  --supervisor "<herdr pane id or agent name>" \
  --key        "<stable-slug>" \
  --link       "<issue, PR, or log URL>"
```

Clear a quiet-window marker for a resolved key:

```bash
agro escalate --clear-key "<stable-slug>"
```

## When to escalate

Escalate only when a human blocks the session. The bar is a decision, not a
status.

| Escalate | Do not escalate |
|---|---|
| A guard, cap, or permission refuses and only the operator can lift it | A task finished, or the task makes normal progress |
| An action needs consent the session cannot give — restart infrastructure, spend budget, publish externally, change identity | A problem the session can fix, retry, or route around itself |
| A finding will rot unseen before the next run | A finding already sits where the operator will see it |

An escalation that names no decision is a log line. The script requires
`--needs` for exactly that reason. A caller who cannot state the human decision
is reporting, not escalating.

## Destinations

The script attempts two destinations in this order.

| Order | Destination | Transport | Resolution |
|---|---|---|---|
| 1 | Supervisor session | `herdr agent send <target>` then `herdr pane send-keys <target> Enter` | `--supervisor`, else `AGRO_SUPERVISOR_PANE` |
| 2 | Operator chat channel (Teams or Slack) | Teams Adaptive Card (`POST` via `curl --config`) when Teams is set; else Slack Incoming Webhook (`POST` via `curl --config`) | `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` takes priority and replaces Slack when set; else `AGRO_ESCALATE_SLACK_WEBHOOK_URL` (`env`, then `agro_env_file` from `agro secret set`) |

The supervisor runs an advisor in a Herdr pane and reads that pane. The
supervisor acts on a live escalation before the Slack channel reaches a person.

`herdr agent send` writes the text into the pane and submits nothing. The
following `herdr pane send-keys <target> Enter` submits the text. The script
makes both calls.

The supervisor session starts an advisor with an environment variable, so the
advisor resolves the supervisor without a flag:

```bash
herdr agent start <name> --cwd <harness root> --env AGRO_SUPERVISOR_PANE=<pane>
```

## Rules

1. **Say what you already tried.** An operator who cannot tell what the session
   attempted must redo the diagnosis before acting. Use `--tried`.
2. **Pass a `--key` for every recurring finding.** The script suppresses the same key
   for 12 hours (`ESCALATE_QUIET_HOURS`). A repeating session that escalates one
   finding every run trains the operator to ignore the channel. The
   `prompt-miner` loop sent one escalation nine times before anyone acted. Use
   `--force` only when the situation changed.
3. **Never assume delivery. Exit 0 is not proof.** An unavailable destination is
   a **no-op**, not an error. The script exits `0` so a dead channel does not
   break the blocked session. Read `.ok` on stdout. `.ok` is true when at least
   one destination delivered. `.ok` is false when no destination delivered, and
   the operator was **not** reached. Read `.destinations` to learn which
   destination delivered and which one failed. After a false `.ok`, surface the
   escalation where a human will look — a PR comment, the PR body. The script
   already wrote the record (see below). The script made nobody read the record.
4. **One escalation per blocker.** Do not narrate a session in Slack.
5. **Read the reply channel honestly.** Sending does not wait for an answer.
   A session without an answer must stop and leave durable state. A caller can
   check one message later with `escalate-decision.sh`; the caller must not poll.

## Exit codes

Branch on `.ok` in the JSON on stdout, not on the exit code alone.

| Exit | stdout | Meaning | What the session must do |
|---|---|---|---|
| `0` | `{"ok":true,...,"destinations":{...}}` | At least one destination delivered | Continue |
| `0` | `{"ok":false,"skipped":true,"reason":...,"destinations":{...}}` | **No-op** — every attempted destination failed | **Record the escalation elsewhere; the operator did not see it** |
| `64` | — | Bad usage: missing `--summary` or `--needs` | Fix the call |
| `75` | — | The quiet window for this `--key` suppressed every destination | Continue; the operator already heard this |

## The destinations object

Stdout carries a `destinations` object. The object holds one entry per attempted
destination. Each entry carries `ok` and `reason`.

```json
{
  "ok": true,
  "destinations": {
    "supervisor": { "ok": true, "reason": "delivered to w6:p3", "target": "w6:p3" },
    "slack": { "ok": true, "reason": "delivered" }
  }
}
```

Stdout omits the `supervisor` entry when no supervisor target resolves. The
script attempts one chat webhook destination on every run: `teams` when
`AGRO_ESCALATE_TEAMS_WEBHOOK_URL` is configured (replacing `slack`), or `slack`
otherwise.

## Destination health

A destination **no-ops** — never raises — when:

- `herdr` is absent from `PATH`, the Herdr server is down, or the supervisor target does not resolve;
- neither `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` nor `AGRO_ESCALATE_SLACK_WEBHOOK_URL` is set in `env` or `agro_env_file` (checked before any network call);
- the selected webhook endpoint (Teams or Slack) is unreachable, the transport fails, or the webhook `POST` returns a non-2xx HTTP status.

A no-op is a **non-delivery** (see Rule 3). The script prints the reason to stderr and returns the reason in JSON.

## Resolution

- **Supervisor target**: `--supervisor`, then `AGRO_SUPERVISOR_PANE` (Herdr pane id, terminal id, or unique agent name).
- **Webhook (Teams or Slack)**: `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` (`env`, then `agro_env_file` written by `agro secret set AGRO_ESCALATE_TEAMS_WEBHOOK_URL`) takes priority and replaces Slack when set, posting a Teams Adaptive Card. When Teams is unset, the script falls back to `AGRO_ESCALATE_SLACK_WEBHOOK_URL` (`env`, then `agro_env_file` written by `agro secret set AGRO_ESCALATE_SLACK_WEBHOOK_URL`). In both cases, the script passes the URL to `curl` through `--config` process substitution, never on the command line.
- **Host**: `--host`, then `AGRO_HOST`, then `SANDBOX_NAME`, then `hostname`. The header prints `<user>@<host>`.
- **Response excerpt**: `--response` adds a single-line excerpt truncated to `ESCALATE_RESPONSE_MAX_CHARS` characters (default `280`).
- **Herdr location**: `herdr pane current` detects the current Herdr workspace, tab, and pane automatically, and resolves workspace, tab, and agent/pane labels alongside IDs when available. The script omits the location line outside Herdr.
- **Resume command**: `--resume` sets a copy-pasteable resume command verbatim. Without `--resume`, the script resolves the harness from `--harness`, then `AGRO_HARNESS`, then `.result.pane.agent` from `herdr pane current` (lowercased), and resolves the session from `--session`, then `AGRO_SESSION_ID`, then `CLAUDE_SESSION_ID`, then `.result.pane.agent_session_id` or `.result.pane.agent_session_path` from `herdr pane current`. Known harnesses emit `agy --resume [<session>]`, `claude --resume [<session>]`, `codex resume <session>` (or `codex resume --last`), and `pi --session <session>` (or `pi --resume`). Unknown or empty harnesses omit the `*Resume:*` line.
- **Severity**: `--severity warn|critical|info` sets the message severity (default `warn`). Any other value exits `64`.
- **Quiet-window reset**: `--clear-key <slug>` removes the marker file for `<slug>` in `ESCALATE_STATE_DIR` and prints JSON with `cleared` (`true` or `false`).
- **State**: quiet-window markers in `~/.agro/escalate` (`ESCALATE_STATE_DIR`).
- **Harness root**: `AGRO_PROJECT_ROOT`, then four levels above the script.
- **Log**: appends one JSON line per attempt to `$AGRO_PROJECT_ROOT/.agro/logs/escalations.jsonl` (`ESCALATE_LOG`) at the harness root. Logging never fails the send. See [`.agro/logs/AGENTS.md`](../../logs/AGENTS.md).

  ```bash
  jq -c 'select(.ok == false)' .agro/logs/escalations.jsonl
  ```

- **Timeout**: `ESCALATE_TIMEOUT` seconds per Slack or Herdr call (default `10`).

**Verify without sending:** pass `--dry-run`. The dry run redacts the webhook URL and prints the supervisor target, `webhookConfigured` (`true` or `false`), `webhookProvider` (`"teams"` or `"slack"`), and the rendered message.

## Check unanswered timeouts

`escalate-timeouts.sh` is separate from `escalate.sh`'s webhook-only send path.
Use `escalate-timeouts.sh` when a caller already has pending Slack Web API
escalations with a `channel` and `ts`. The caller owns the pending queue and the
close action. The script does not add scheduler, polling, or queue storage.

The caller starts the deadline clock only after `escalate.sh` reports a
successful Slack send. Save the returned Slack `channel`, Slack `ts`, and
escalation `link`. Expiry is not approval. Expiry never authorizes the blocked
action.

Pass a JSON array on stdin. Each item must hold string fields named `channel`,
`ts`, and `link`.

```bash
printf '%s\n' '[{"channel":"C0123456789","ts":"1757630000.000100","link":"https://github.com/mifunedev/agro/issues/1192"}]' \
  | bash .agro/skills/escalate/scripts/escalate-timeouts.sh
```

`ESCALATE_REMIND_AFTER` sets the reminder threshold in seconds. The default is
`86400`. `ESCALATE_EXPIRE_AFTER` sets the expiry threshold in seconds. The
default is `259200`. `ESCALATE_NOW` sets the Unix timestamp for tests. Each
threshold must be a positive integer. `ESCALATE_EXPIRE_AFTER` must exceed
`ESCALATE_REMIND_AFTER`.

The script emits one JSON object. A false top-level `.ok` reports at least one
failed decision read or failed Slack notice. The command can still exit 0 when
`.ok` is false.

```json
{
  "ok": true,
  "results": [
    {
      "channel": "C0123456789",
      "ts": "1757630000.000100",
      "link": "https://github.com/mifunedev/agro/issues/1192",
      "state": "reminder_sent",
      "action": "remind",
      "decision": "none",
      "reason": "reminder Slack notice delivered",
      "ageSeconds": 86400,
      "remindAfter": 86400,
      "expireAfter": 259200,
      "blockedActionExecuted": false,
      "notice": {
        "attempted": true,
        "ok": true,
        "dryRun": false,
        "exitCode": 0,
        "reason": "delivered",
        "marker": "/home/operator/.agro/escalate/timeout_reminder_<hash>"
      }
    }
  ]
}
```

`state` has these values.

| State | Meaning | Caller action |
|---|---|---|
| `pending` | The record has not reached the reminder threshold. | Keep the record queued. |
| `reminder_requested` | `--dry-run` reached the reminder threshold. | Inspect the planned notice. |
| `reminder_sent` | Slack accepted the reminder, or a reminder marker already exists. | Keep the record queued. |
| `reminder_failed` | Slack did not accept the reminder. | Keep the record queued and retry later. |
| `expired` | The record reached the expiry threshold. | Close or keep the queue item by caller policy. |
| `decided` | `escalate-decision.sh` returned `approve` or `reject`. | Apply the caller's decision handling. |
| `decision_error` | `escalate-decision.sh` exited non-zero. | Retry after the Slack or identity error clears. |

`action` is `none`, `remind`, or `expire`. `decision` is `unchecked`, `none`,
`approve`, `reject`, or the last reader output line on an error. The field
`blockedActionExecuted` stays `false`. A caller must never treat `expired` as
`approve`.

`notice.ok` means Slack accepted the reminder or expiry notice. The script sets
`notice.ok` to `true` for an existing marker because Slack already accepted that
notice in an earlier run. For an expired record, `.notice.ok:false` means the
expiry notice failed. The caller still receives `state:"expired"` and must not
execute the blocked action.

The script reads decisions before each real reminder or expiry transition. The
script does not read decisions during `--dry-run`. `--dry-run` writes no marker,
writes no log, and sends no Slack message.

The script stores markers in `ESCALATE_STATE_DIR`, else `~/.agro/escalate`. The
script writes `timeout_reminder_<hash>` and `timeout_expiry_<hash>` marker files.
The hash covers notice kind, channel, and `ts`. The script holds
`escalate-timeouts.lock` in the same directory with `flock`. Concurrent real
runs cannot post duplicate notices. A failed Slack notice writes no marker, so a
later run can retry.

The canonical `.agro/skills/escalate/SKILL.md` is the source for provider-linked
skills. Do not edit a generated mirror.

## Read one decision

`escalate-decision.sh` is separate from `escalate.sh`'s webhook-only send path.
It reads reactions and thread replies on a Slack Web API message identified by
`--channel` and `--ts`. When the caller is ready to check the message, run:

```bash
bash .agro/skills/escalate/scripts/escalate-decision.sh \
  --channel C0123456789 --ts 1757630000.000100
```

The reader prints `approve`, `reject`, or `none` and exits 0. Only the operator's
`white_check_mark` or `x` reaction, or a thread reply beginning with `approve`
or `reject`, counts. A reject wins over an approve. The reader uses
`ESCALATE_OPERATOR_SLACK_ID`, else the first `slack:` member ID in the bridge
config's `auth.trustedUsers`. It compares exact Slack IDs. On a missing
identity, transport failure, or Slack API error, it exits 2 and reports the
error and any `needed` scope. Never treat exit 2 as `none` or as consent.

## Not this skill

- **Sending a routine message to Slack.** This skill carries escalations. The
  format and the dedupe assume a human must act.
- **Talking to the gateway agent.** The `client-slack-pi` tmux session runs an
  interactive agent. Do not type into that session to send a message. Typing
  needs a human at a keyboard, and this skill removes that failure.
- **Watching replies continuously.** Neither script watches Slack. The caller
  owns decision timing and durable state.

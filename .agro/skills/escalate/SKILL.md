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
| An action needs consent the session cannot give — restart infrastructure, incur [live spend](../delegate/SKILL.md#task-lifecycle), publish externally, change identity | A problem the session can fix, retry, or route around itself |
| A finding will rot unseen before the next run | A finding already sits where the operator will see it |

The script requires `--needs` because an escalation must name a human decision.
Without a human decision, log the status instead of escalating.

## Destinations

The script attempts two destinations in this order.

| Order | Destination | Transport | Resolution |
|---|---|---|---|
| 1 | Supervisor session | `herdr agent send <target>` then `herdr pane send-keys <target> Enter` | `--supervisor`, else `AGRO_SUPERVISOR_PANE` |
| 2 | Operator chat channel (Teams or Slack) | Teams Adaptive Card (`POST` via `curl --config`) when the operator configures Teams; else Slack Incoming Webhook (`POST` via `curl --config`) | `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` takes priority and replaces Slack when present; else `AGRO_ESCALATE_SLACK_WEBHOOK_URL` (`env`, then `agro_env_file` from `agro secret set`) |

The supervisor monitors advisor panes and acts on a live escalation before Slack
reaches a person. Because `herdr agent send` writes text without submitting, the
script follows with `herdr pane send-keys <target> Enter`.

When starting an advisor tab, `/supervisor` clears `AGRO_SUPERVISOR_PANE` so
advisors never message back to the supervisor. Standalone scripts or hooks
targeting a Herdr pane pass `--supervisor <target>` or set
`AGRO_SUPERVISOR_PANE`.

## Rules

1. **Say what you already tried.** An operator who cannot tell what the session
   attempted must redo the diagnosis before acting. Use `--tried`.
2. **Pass `--key` for every recurring finding.** The script suppresses the same
   key for 12 hours (`ESCALATE_QUIET_HOURS`). Repeated escalations for one
   finding train the operator to ignore the channel. When the situation changes,
   pass `--force`.
3. **Never assume delivery. Exit 0 is not proof.** An unavailable destination is
   a **no-op**, not an error, so a dead channel does not break the blocked
   session. Check `.ok` on stdout: `true` means at least one destination
   delivered; `false` means the operator was **not** reached. Inspect
   `.destinations` to see which destination delivered or failed. When `.ok` is
   `false`, surface the escalation where a human will look, such as a PR comment
   or PR body.
4. **One escalation per blocker.** Do not narrate a session in Slack.
5. **Read the reply channel honestly.** Sending does not wait for an answer.
   A session without an answer must stop and leave durable state. A caller
   with a pre-existing Slack Web API `channel` and `ts` can check one message
   later with `escalate-decision.sh`
   ([`references/legacy-web-api.md`](references/legacy-web-api.md)). Never poll.

## Exit codes

Branch on `.ok` in the JSON on stdout, not on the exit code alone.

| Exit | stdout | Meaning | What the session must do |
|---|---|---|---|
| `0` | `{"ok":true,...,"destinations":{...}}` | At least one destination delivered | Continue |
| `0` | `{"ok":false,"skipped":true,"reason":...,"destinations":{...}}` | **No-op** — every attempted destination failed | **Record the escalation elsewhere; the operator did not see it** |
| `64` | — | Bad usage: missing `--summary` or `--needs`, invalid `--severity`, empty `--clear-key`, or unknown flag | Fix the call |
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

When no supervisor target resolves, stdout omits the `supervisor` entry. The
script attempts one chat webhook destination on every run, so the object always
carries either `teams` (when `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` has a value,
replacing `slack`) or `slack`.

## Destination health

A destination **no-ops** — never raises — when:

- `herdr` is absent from `PATH`, the Herdr server is down, or the supervisor target does not resolve;
- neither `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` nor `AGRO_ESCALATE_SLACK_WEBHOOK_URL` appears in `env` or `agro_env_file` (checked before any network call);
- the selected webhook endpoint (Teams or Slack) is unreachable, the transport fails, or the webhook `POST` returns a non-2xx HTTP status.

A no-op is a **non-delivery** (see Rule 3). The script prints the reason to stderr and returns the reason in JSON.

## Resolution

- **Supervisor target**: `--supervisor`, then `AGRO_SUPERVISOR_PANE` (Herdr pane id, terminal id, or unique agent name).
- **Webhook (Teams or Slack)**: `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` (`env`, then `agro_env_file` written by `agro secret set AGRO_ESCALATE_TEAMS_WEBHOOK_URL`) takes priority and replaces Slack when set, posting a Teams Adaptive Card. When Teams is unset, the script falls back to `AGRO_ESCALATE_SLACK_WEBHOOK_URL` (`env`, then `agro_env_file` written by `agro secret set AGRO_ESCALATE_SLACK_WEBHOOK_URL`). In both cases, the script passes the URL to `curl` through `--config` process substitution, never on the command line.
- **Host**: `--host`, then `AGRO_HOST`, then `SANDBOX_NAME`, then `hostname`. The header prints `<user>@<host>`.
- **Response excerpt**: `--response` adds a single-line excerpt truncated to `ESCALATE_RESPONSE_MAX_CHARS` characters (default `280`).
- **Herdr location**: Inside Herdr, `herdr pane current` detects the workspace, tab, and pane automatically and resolves labels alongside IDs when available. Outside Herdr, the script omits the location line.
- **Resume command**: `--resume` sets a copy-pasteable resume command verbatim. Without `--resume`, the script resolves the harness from `--harness`, `AGRO_HARNESS`, or `.result.pane.agent` in `herdr pane current` (lowercased). The script resolves the session from `--session`, `AGRO_SESSION_ID`, `CLAUDE_SESSION_ID`, or `.result.pane.agent_session_id` / `.result.pane.agent_session_path` in `herdr pane current`. Known harnesses emit `agy --resume [<session>]`, `claude --resume [<session>]`, `codex resume <session>` (or `codex resume --last`), and `pi --session <session>` (or `pi --resume`). When the harness is unknown or empty, the script omits the `*Resume:*` line.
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

## Legacy Slack Web API helpers

Webhook-only `escalate.sh` returns no Slack `channel` or `ts`. The separate
`escalate-timeouts.sh` and `escalate-decision.sh` helpers apply only to callers
that already hold pre-existing Slack Web API `channel` and `ts` records.

See [`references/legacy-web-api.md`](references/legacy-web-api.md) for input
schemas, thresholds, state values, locking, marker files, and decision-reading
rules.

The canonical `.agro/skills/escalate/SKILL.md` is the source for provider-linked
skills. Do not edit a generated mirror.

## Not this skill

- **Sending a routine message to Slack.** This skill carries escalations. The
  format and the dedupe assume a human must act.
- **Talking to the gateway agent.** Do not type into the foreground
  `agro gateway pi` Herdr session or the opt-in `--headless` `client-slack-pi`
  tmux session to send an escalation. Typing requires a human at a keyboard.
- **Watching replies continuously.** Neither script watches Slack. The caller
  owns decision timing and durable state.

# Manual Review: Escalate Message Format (US-003)

Dry-run verification of `.agro/skills/escalate/scripts/escalate.sh --dry-run` using fresh temporary state (`mktemp -d`, cleaned up on exit), inline environment variables, and no real webhook URL passed on the command line.

## Scenario 1: Inside Herdr with long `--response` and `ESCALATE_RESPONSE_MAX_CHARS=40`

### Command

```bash
tmp=$(mktemp -d) && trap 'rm -rf "$tmp"' EXIT && \
cat <<'EOF' > "$tmp/herdr"
#!/usr/bin/env bash
if [ "$1" = "pane" ] && [ "$2" = "current" ]; then
  printf '{"result":{"pane":{"workspace_id":"wE","tab_id":"wE:t8","pane_id":"wE:pA","agent":"agy","agent_session_id":"sess-42"}}}\n'
  exit 0
fi
if [ "$1" = "workspace" ] && [ "$2" = "list" ]; then
  printf '{"result":{"workspaces":[{"workspace_id":"wE","label":"antigravity"}]}}\n'
  exit 0
fi
if [ "$1" = "tab" ] && [ "$2" = "get" ] && [ "$3" = "wE:t8" ]; then
  printf '{"result":{"tab":{"tab_id":"wE:t8","label":"advisor-escalate"}}}\n'
  exit 0
fi
if [ "$1" = "agent" ] && [ "$2" = "get" ] && [ "$3" = "wE:pA" ]; then
  printf '{"result":{"agent":{"pane_id":"wE:pA","name":"agy"}}}\n'
  exit 0
fi
exit 1
EOF
chmod +x "$tmp/herdr" && \
PATH="$tmp:$PATH" \
USER=sandbox \
AGRO_SUPERVISOR_PANE="" \
AGRO_ESCALATE_SLACK_WEBHOOK_URL="" \
ESCALATE_STATE_DIR="$tmp/state" \
ESCALATE_LOG="$tmp/escalations.jsonl" \
ESCALATE_RESPONSE_MAX_CHARS=40 \
bash .agro/skills/escalate/scripts/escalate.sh \
  --dry-run \
  --host prod-node-1 \
  --summary "Deploy blocked by missing approval" \
  --needs "Approve production rollout" \
  --response "Deployment paused after preflight check failed on prod-node-1: awaiting manual confirmation from operator"
```

### Exit Status

`0`

### Output

```json
{
  "dryRun": true,
  "supervisor": "",
  "webhookConfigured": true,
  "text": ":warning: *Escalation* (sandbox@prod-node-1 · development) | 2026-12-17T06:48:06Z\nDeploy blocked by missing approval\n\n• *Needs:* Approve production rollout\n• *Response:* Deployment paused after preflight check ...\n• *Where:* workspace antigravity (wE) · tab advisor-escalate (wE:t8) · pane agy (wE:pA)\n• *Resume:* `agy --resume sess-42`"
}
```

### Verified

- Header renders `:warning: *Escalation* (<user>@<host> · <branch>) | <timestamp>` with `sandbox@prod-node-1` and no trailing `_<timestamp>_` line.
- `• *Where:*` renders `workspace antigravity (wE) · tab advisor-escalate (wE:t8) · pane agy (wE:pA)`.
- `• *Response:*` is truncated at 40 characters with `...`: `Deployment paused after preflight check ...`.
- `• *Resume:*` is auto-derived from the detected harness and session as `` `agy --resume sess-42` ``.

## Scenario 2: Outside Herdr with explicit `--resume`

### Command

```bash
tmp=$(mktemp -d) && trap 'rm -rf "$tmp"' EXIT && \
cat <<'EOF' > "$tmp/herdr"
#!/usr/bin/env bash
exit 1
EOF
chmod +x "$tmp/herdr" && \
PATH="$tmp:$PATH" \
USER=sandbox \
AGRO_SUPERVISOR_PANE="" \
AGRO_ESCALATE_SLACK_WEBHOOK_URL="" \
ESCALATE_STATE_DIR="$tmp/state" \
ESCALATE_LOG="$tmp/escalations.jsonl" \
bash .agro/skills/escalate/scripts/escalate.sh \
  --dry-run \
  --host prod-node-1 \
  --summary "Migration needs operator sign-off" \
  --needs "Approve schema migration" \
  --resume "agro shell dev-box"
```

### Exit Status

`0`

### Output

```json
{
  "dryRun": true,
  "supervisor": "",
  "webhookConfigured": true,
  "text": ":warning: *Escalation* (sandbox@prod-node-1 · development) | 2026-12-17T06:48:06Z\nMigration needs operator sign-off\n\n• *Needs:* Approve schema migration\n• *Resume:* `agro shell dev-box`"
}
```

### Verified

- `• *Where:*` is omitted when `herdr` exits non-zero.
- `• *Resume:*` renders the explicit command `` `agro shell dev-box` ``.

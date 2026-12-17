# Manual review — Teams escalation webhook (`escalate.sh`)

## Prerequisites

- A checkout of the AGRO harness on branch `feat/1785-escalate-teams-webhook` with `bash` and `jq` available.
- A fresh temporary directory for isolated state, log, and project-root paths so no existing `.env` file is read or written:

  ```bash
  TMP_DIR=$(mktemp -d /tmp/escalate-manual-review.XXXXXX)
  mkdir -p "$TMP_DIR/root"
  ```

  Observed temporary directory for this run: `/tmp/escalate-manual-review.BWBtVR`.

## Location

Sandbox, local (`/home/sandbox/harness/.worktrees/feat/1785-escalate-teams-webhook`).

## A. Default Slack `--dry-run` (Teams unset)

### Command

```bash
env -u AGRO_ESCALATE_TEAMS_WEBHOOK_URL -u AGRO_ESCALATE_SLACK_WEBHOOK_URL -u AGRO_SUPERVISOR_PANE \
  AGRO_PROJECT_ROOT="$TMP_DIR/root" \
  ESCALATE_STATE_DIR="$TMP_DIR/state" \
  ESCALATE_LOG="$TMP_DIR/logs/escalations.jsonl" \
  bash .agro/skills/escalate/scripts/escalate.sh --dry-run --summary "Disk full" --needs "Approve cleanup"
```

### Observed Output

```json
{
  "dryRun": true,
  "supervisor": "",
  "webhookProvider": "slack",
  "webhookConfigured": false,
  "severity": "warn",
  "text": ":warning: *Escalation* (sandbox@agro-sbx-local · unknown) | 2026-12-17T18:54:09Z\nDisk full\n\n• *Needs:* Approve cleanup\n• *Where:* workspace slack (wG) · tab advisor-escalate-teams (wG:tB) · pane advisor-escalate-teams (wG:pB)\n• *Resume:* `pi --resume`"
}
```

Verified fields: `webhookProvider` is `"slack"` and `webhookConfigured` is `false`.

### Exit status

`0`

## B. Teams priority over Slack `--dry-run` (both Teams and Slack set inline)

### Command

```bash
env -u AGRO_SUPERVISOR_PANE \
  AGRO_PROJECT_ROOT="$TMP_DIR/root" \
  ESCALATE_STATE_DIR="$TMP_DIR/state" \
  ESCALATE_LOG="$TMP_DIR/logs/escalations.jsonl" \
  AGRO_ESCALATE_TEAMS_WEBHOOK_URL="https://example.webhook.office.com/webhookb2/test-secret" \
  AGRO_ESCALATE_SLACK_WEBHOOK_URL="https://hooks.slack.com/services/T000/B000/test-secret" \
  bash .agro/skills/escalate/scripts/escalate.sh --dry-run --severity critical --summary "Disk full" --needs "Approve cleanup"
```

### Observed Output

```json
{
  "dryRun": true,
  "supervisor": "",
  "webhookProvider": "teams",
  "webhookConfigured": true,
  "severity": "critical",
  "text": "🚨 **Escalation** (sandbox@agro-sbx-local · unknown) | 2026-12-17T18:54:09Z\nDisk full\n\n- **Needs:** Approve cleanup\n- **Where:** workspace slack (wG) · tab advisor-escalate-teams (wG:tB) · pane advisor-escalate-teams (wG:pB)\n- **Resume:** `pi --resume`"
}
```

Verified fields: `webhookProvider` is `"teams"`, `webhookConfigured` is `true`, `text` includes Unicode `🚨` and Markdown `**Escalation**`, and neither webhook URL appears in stdout.

### Exit status

`0`

## C. Failure path (invalid `--severity`)

### Command

```bash
bash .agro/skills/escalate/scripts/escalate.sh --dry-run --severity urgent --summary "Disk full" --needs "Approve cleanup"
```

### Observed Output (stderr)

```text
escalate: invalid --severity: urgent (expected warn, critical, or info)
```

### Exit status

`64`

## Cleanup

Remove the temporary directory created in Prerequisites using its literal path and confirm it no longer exists:

```bash
rm -rf /tmp/escalate-manual-review.BWBtVR && test ! -e /tmp/escalate-manual-review.BWBtVR && echo "CLEANUP_OK"
```

Observed output:

```text
CLEANUP_OK
```

Exit status: `0`.

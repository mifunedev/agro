# Manual Review: Escalate CLI Upgrade (US-003)

Dry-run and key-clear verification of `node .agro/cli/dist/agro.js escalate` after running `pnpm --dir .agro/cli run build`. Each command uses a fresh temporary directory (`mktemp -d`, cleaned up on exit) for `ESCALATE_STATE_DIR` and `ESCALATE_LOG`, inline environment variables, and no real webhook URL.

## Scenario 1: Default severity (`warn`)

### Command

```bash
tmp=$(mktemp -d) && trap 'rm -rf "$tmp"' EXIT && \
AGRO_SUPERVISOR_PANE="" \
AGRO_ESCALATE_SLACK_WEBHOOK_URL="" \
ESCALATE_STATE_DIR="$tmp/state" \
ESCALATE_LOG="$tmp/escalations.jsonl" \
node .agro/cli/dist/agro.js escalate \
  --dry-run \
  --host test-host \
  --summary "Default severity check" \
  --needs "Confirm default warn"
```

### Exit Status

`0`

### Output

```json
{
  "dryRun": true,
  "supervisor": "",
  "webhookConfigured": false,
  "severity": "warn",
  "text": ":warning: *Escalation* (sandbox@test-host · feat/1780-escalate-cli-upgrade) | 2026-12-17T07:17:54Z\nDefault severity check\n\n• *Needs:* Confirm default warn\n• *Where:* workspace antigravity (wE) · tab advisor-escalate-cli (wE:tA) · pane advisor-escalate-cli (wE:pE)\n• *Resume:* `agy --resume`"
}
```

### Verified

- Default severity sets `"severity": "warn"` in JSON output.
- Dry-run text starts with `:warning:`.

## Scenario 2: `--severity critical`

### Command

```bash
tmp=$(mktemp -d) && trap 'rm -rf "$tmp"' EXIT && \
AGRO_SUPERVISOR_PANE="" \
AGRO_ESCALATE_SLACK_WEBHOOK_URL="" \
ESCALATE_STATE_DIR="$tmp/state" \
ESCALATE_LOG="$tmp/escalations.jsonl" \
node .agro/cli/dist/agro.js escalate \
  --dry-run \
  --severity critical \
  --host test-host \
  --summary "Critical severity check" \
  --needs "Immediate action"
```

### Exit Status

`0`

### Output

```json
{
  "dryRun": true,
  "supervisor": "",
  "webhookConfigured": false,
  "severity": "critical",
  "text": ":rotating_light: *Escalation* (sandbox@test-host · feat/1780-escalate-cli-upgrade) | 2026-12-17T07:17:54Z\nCritical severity check\n\n• *Needs:* Immediate action\n• *Where:* workspace antigravity (wE) · tab advisor-escalate-cli (wE:tA) · pane advisor-escalate-cli (wE:pE)\n• *Resume:* `agy --resume`"
}
```

### Verified

- `--severity critical` sets `"severity": "critical"` in JSON output.
- Dry-run text starts with `:rotating_light:`.

## Scenario 3: `--severity info`

### Command

```bash
tmp=$(mktemp -d) && trap 'rm -rf "$tmp"' EXIT && \
AGRO_SUPERVISOR_PANE="" \
AGRO_ESCALATE_SLACK_WEBHOOK_URL="" \
ESCALATE_STATE_DIR="$tmp/state" \
ESCALATE_LOG="$tmp/escalations.jsonl" \
node .agro/cli/dist/agro.js escalate \
  --dry-run \
  --severity info \
  --host test-host \
  --summary "Info severity check" \
  --needs "FYI only"
```

### Exit Status

`0`

### Output

```json
{
  "dryRun": true,
  "supervisor": "",
  "webhookConfigured": false,
  "severity": "info",
  "text": ":information_source: *Escalation* (sandbox@test-host · feat/1780-escalate-cli-upgrade) | 2026-12-17T07:17:55Z\nInfo severity check\n\n• *Needs:* FYI only\n• *Where:* workspace antigravity (wE) · tab advisor-escalate-cli (wE:tA) · pane advisor-escalate-cli (wE:pE)\n• *Resume:* `agy --resume`"
}
```

### Verified

- `--severity info` sets `"severity": "info"` in JSON output.
- Dry-run text starts with `:information_source:`.

## Scenario 4: Invalid `--severity bogus`

### Command

```bash
tmp=$(mktemp -d) && trap 'rm -rf "$tmp"' EXIT && \
AGRO_SUPERVISOR_PANE="" \
AGRO_ESCALATE_SLACK_WEBHOOK_URL="" \
ESCALATE_STATE_DIR="$tmp/state" \
ESCALATE_LOG="$tmp/escalations.jsonl" \
node .agro/cli/dist/agro.js escalate \
  --dry-run \
  --severity bogus \
  --host test-host \
  --summary "Invalid severity check" \
  --needs "Should fail"
```

### Exit Status

`64`

### Output (stderr)

```text
escalate: invalid --severity: bogus (expected warn, critical, or info)
```

### Verified

- Invalid `--severity bogus` exits with code `64`.
- Stderr prints the validation error.

## Scenario 5: `--clear-key svc-health` when marker is absent

### Command

```bash
tmp=$(mktemp -d) && trap 'rm -rf "$tmp"' EXIT && \
ESCALATE_STATE_DIR="$tmp/state" \
ESCALATE_LOG="$tmp/escalations.jsonl" \
node .agro/cli/dist/agro.js escalate --clear-key svc-health
```

### Exit Status

`0`

### Output

```json
{"ok":true,"cleared":false,"key":"svc-health"}
```

### Verified

- `--clear-key svc-health` returns `{"ok":true,"cleared":false,"key":"svc-health"}` and exits `0` when the marker does not exist.

## Scenario 6: `--clear-key svc-health` when marker is present

### Command

```bash
tmp=$(mktemp -d) && trap 'rm -rf "$tmp"' EXIT && \
mkdir -p "$tmp/state" && \
date +%s > "$tmp/state/svc-health" && \
ESCALATE_STATE_DIR="$tmp/state" \
ESCALATE_LOG="$tmp/escalations.jsonl" \
node .agro/cli/dist/agro.js escalate --clear-key svc-health
```

### Exit Status

`0`

### Output

```json
{"ok":true,"cleared":true,"key":"svc-health"}
```

### Verified

- `--clear-key svc-health` removes the marker, returns `{"ok":true,"cleared":true,"key":"svc-health"}`, and exits `0`.

## Scenario 7: `--dry-run` with inline dummy webhook URL

### Command

```bash
tmp=$(mktemp -d) && trap 'rm -rf "$tmp"' EXIT && \
AGRO_SUPERVISOR_PANE="" \
AGRO_ESCALATE_SLACK_WEBHOOK_URL="https://hooks.slack.com/services/T000/B000/DUMMY" \
ESCALATE_STATE_DIR="$tmp/state" \
ESCALATE_LOG="$tmp/escalations.jsonl" \
node .agro/cli/dist/agro.js escalate \
  --dry-run \
  --host test-host \
  --summary "Webhook redaction check" \
  --needs "Verify URL is not printed"
```

### Exit Status

`0`

### Output

```json
{
  "dryRun": true,
  "supervisor": "",
  "webhookConfigured": true,
  "severity": "warn",
  "text": ":warning: *Escalation* (sandbox@test-host · feat/1780-escalate-cli-upgrade) | 2026-12-17T07:17:55Z\nWebhook redaction check\n\n• *Needs:* Verify URL is not printed\n• *Where:* workspace antigravity (wE) · tab advisor-escalate-cli (wE:tA) · pane advisor-escalate-cli (wE:pE)\n• *Resume:* `agy --resume`"
}
```

### Verified

- JSON output reports `"webhookConfigured": true`.
- The dummy webhook URL does not appear in stdout or stderr.

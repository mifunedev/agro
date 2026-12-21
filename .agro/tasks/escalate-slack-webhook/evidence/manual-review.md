# Manual review — `escalate.sh` Slack webhook delivery

Prerequisites: a checkout of the AGRO harness on branch `feat/1769-escalate-slack-webhook` with `bash` and `jq` available. Runs in the sandbox, local.

## Setup

Create fresh temporary state and a stubbed `curl` binary (never write an `.env` file and never use a real webhook URL):

```bash
TMPDIR="$(mktemp -d)"
mkdir -p "$TMPDIR/home" "$TMPDIR/state" "$TMPDIR/bin"
cat <<'EOF' > "$TMPDIR/bin/curl"
#!/usr/bin/env bash
cat >/dev/null
printf 'ok\n200'
EOF
chmod +x "$TMPDIR/bin/curl"
```

Expected exit status: `0`.

## A. Dry-run redacts webhook URL

1. Run `escalate.sh --dry-run` with an inline fake webhook URL:

   ```bash
   HOME="$TMPDIR/home" ESCALATE_STATE_DIR="$TMPDIR/state" ESCALATE_LOG="$TMPDIR/escalations.jsonl" \
     AGRO_SUPERVISOR_PANE="" \
     AGRO_ESCALATE_SLACK_WEBHOOK_URL="https://hooks.slack.com/services/T00000000/B00000000/FAKEWEBHOOK" \
     bash .agro/skills/escalate/scripts/escalate.sh \
     --summary "Manual review dry-run" \
     --needs "Confirm dry-run redacts webhook URL" \
     --dry-run
   ```

   Observed stdout:

   ```json
   {
     "dryRun": true,
     "supervisor": "",
     "webhookConfigured": true,
     "text": "*Escalation from an unattended session*\n\nManual review dry-run\n\n*Needs a human to:* Confirm dry-run redacts webhook URL\n\n_ec39999c894d · development · 2026-12-17T04:51:20Z_"
   }
   ```

   `webhookConfigured` is `true` and `FAKEWEBHOOK` does not appear in stdout.
   Expected exit status: `0`.

## B. No-op when no destination is configured

1. Run `escalate.sh` with both `AGRO_SUPERVISOR_PANE=""` and `AGRO_ESCALATE_SLACK_WEBHOOK_URL=""`:

   ```bash
   HOME="$TMPDIR/home" ESCALATE_STATE_DIR="$TMPDIR/state" ESCALATE_LOG="$TMPDIR/escalations.jsonl" \
     AGRO_PROJECT_ROOT="$TMPDIR" \
     AGRO_SUPERVISOR_PANE="" \
     AGRO_ESCALATE_SLACK_WEBHOOK_URL="" \
     bash .agro/skills/escalate/scripts/escalate.sh \
     --summary "Manual review no-op" \
     --needs "Confirm no-op when no destination is configured"
   ```

   Observed stdout:

   ```json
   {"ok":false,"skipped":true,"reason":"no AGRO_ESCALATE_SLACK_WEBHOOK_URL in the environment or /tmp/tmp.NUDChiAe77/.devcontainer/.env","destinations":{"slack":{"ok":false,"reason":"no AGRO_ESCALATE_SLACK_WEBHOOK_URL in the environment or /tmp/tmp.NUDChiAe77/.devcontainer/.env"}}}
   ```

   Observed stderr:

   ```text
   escalate: no-op — no AGRO_ESCALATE_SLACK_WEBHOOK_URL in the environment or /tmp/tmp.NUDChiAe77/.devcontainer/.env; the operator was NOT reached
   ```

   `.ok` is `false`, `.skipped` is `true`, and `.destinations.slack.ok` is `false`.
   Expected exit status: `0`.

## C. Stubbed `curl` delivery, quiet-window suppression, and `--force` override

1. Deliver with stubbed `curl` and `--key demo-key`:

   ```bash
   PATH="$TMPDIR/bin:$PATH" HOME="$TMPDIR/home" ESCALATE_STATE_DIR="$TMPDIR/state" ESCALATE_LOG="$TMPDIR/escalations.jsonl" \
     AGRO_SUPERVISOR_PANE="" \
     AGRO_ESCALATE_SLACK_WEBHOOK_URL="https://hooks.slack.com/services/T00000000/B00000000/FAKEWEBHOOK" \
     bash .agro/skills/escalate/scripts/escalate.sh \
     --summary "Manual review delivery" \
     --needs "Confirm stubbed webhook delivery" \
     --key demo-key
   ```

   Observed stdout:

   ```json
   {"ok":true,"destinations":{"slack":{"ok":true,"reason":"delivered"}}}
   ```

   `.ok` is `true` and `.destinations.slack.ok` is `true`.
   Expected exit status: `0`.

2. Failure path (quiet-window suppression). Repeat the call with the same `--key demo-key`:

   ```bash
   PATH="$TMPDIR/bin:$PATH" HOME="$TMPDIR/home" ESCALATE_STATE_DIR="$TMPDIR/state" ESCALATE_LOG="$TMPDIR/escalations.jsonl" \
     AGRO_SUPERVISOR_PANE="" \
     AGRO_ESCALATE_SLACK_WEBHOOK_URL="https://hooks.slack.com/services/T00000000/B00000000/FAKEWEBHOOK" \
     bash .agro/skills/escalate/scripts/escalate.sh \
     --summary "Manual review duplicate" \
     --needs "Confirm quiet-window suppression" \
     --key demo-key
   ```

   Observed stderr:

   ```text
   escalate: suppressed — key demo-key already escalated 0h ago (quiet window 12h); use --force to override
   ```

   Expected exit status: `75`.

3. Override the quiet window with `--key demo-key --force`:

   ```bash
   PATH="$TMPDIR/bin:$PATH" HOME="$TMPDIR/home" ESCALATE_STATE_DIR="$TMPDIR/state" ESCALATE_LOG="$TMPDIR/escalations.jsonl" \
     AGRO_SUPERVISOR_PANE="" \
     AGRO_ESCALATE_SLACK_WEBHOOK_URL="https://hooks.slack.com/services/T00000000/B00000000/FAKEWEBHOOK" \
     bash .agro/skills/escalate/scripts/escalate.sh \
     --summary "Manual review forced" \
     --needs "Confirm --force overrides quiet window" \
     --key demo-key --force
   ```

   Observed stdout:

   ```json
   {"ok":true,"destinations":{"slack":{"ok":true,"reason":"delivered"}}}
   ```

   Expected exit status: `0`.

## Cleanup

Remove the temporary directory:

```bash
rm -rf "$TMPDIR"
```

Expected exit status: `0`.

---
title: Slack
---

# Slack

## Two Slack setups

AGRO connects to Slack in two independent ways. Select one setup or use both.

| Setup | Command | Transport | Secrets | Jump to |
|-------|---------|-----------|---------|---------|
| Interactive Pi agent | `agro gateway pi` | Socket Mode | `PI_SLACK_APP_TOKEN`, `PI_SLACK_BOT_TOKEN` | [1. Prerequisites](#1-prerequisites), [5. Start the gateway](#5-start-the-gateway) |
| One-way escalation alerts | `agro escalate` | Incoming Webhook | `AGRO_ESCALATE_SLACK_WEBHOOK_URL` | [11. Escalation webhook (`/escalate`)](#11-escalation-webhook-escalate) |

Sections 1 through 10 cover the interactive Pi agent gateway. The npm package
[pi-messenger-bridge](https://github.com/tintinweb/pi-messenger-bridge) connects
a sandbox Pi agent to Slack over Socket Mode. In a channel, the bot replies in a
thread. In a DM, the bot replies flat.

`agro gateway pi` manages the bridge in the gitignored `.pi/bridge/` directory.
Run `agro gateway pi` in foreground Herdr or pass `--headless` for the
`client-slack-pi` tmux session. `~/.pi/gateway/slack.owner.lock` limits the
Slack app to one live Pi session at a time. Never run `pi install` for the
bridge.

## 1. Prerequisites

- The sandbox runs (`agro hands list`).
- Inside the sandbox, `pi --version` works.
- You can create apps in a Slack workspace. If your company workspace blocks app
  creation, create a free workspace at
  [slack.com/get-started](https://slack.com/get-started).

## 2. Create the Slack app

The canonical manifest is
[`.pi/install/slack-manifest.yaml`](../../.pi/install/slack-manifest.yaml). The
manifest turns on Socket Mode, requests the bot scopes, and declares seven admin
slash commands.

1. Open [api.slack.com/apps](https://api.slack.com/apps).
2. Click **Create New App**, then **From an app manifest**.
3. Select your workspace.
4. Paste the contents of `.pi/install/slack-manifest.yaml`.
5. Click **Install to Workspace** and approve the OAuth scopes.

Create one Slack app for each host. Each host needs its own tokens.

When the manifest changes, update the app from `.pi/install/slack-manifest.yaml`.
When the manifest adds a scope, reinstall the app.

## 3. Get the tokens

Copy two tokens from the Slack app settings. The two tokens are not
interchangeable.

| Token | Prefix | Location in the Slack app settings |
|-------|--------|------------------------------------|
| App-Level Token | `xapp-` | **Basic Information** → **App-Level Tokens**. Generate one with the `connections:write` scope. |
| Bot User OAuth Token | `xoxb-` | **OAuth & Permissions** → **Bot User OAuth Token** |

## 4. Store the tokens

Inside the sandbox, run `agro secret set` for each token. Each command prompts
for the value and hides the input:

```bash
agro secret set PI_SLACK_APP_TOKEN    # the xapp- token
agro secret set PI_SLACK_BOT_TOKEN    # the xoxb- token
```

For each key, `agro gateway pi` reads the process environment first, then the
secret file written by `agro secret set`. If one or both tokens are missing in
an interactive foreground TTY, `agro gateway pi` starts a setup wizard. The
wizard prompts only for the missing keys, validates each key, and saves the keys
through `agro secret set` after confirmation. In non-TTY or `--headless` mode,
`agro gateway pi` prints the missing key names and exits nonzero without
prompting.

Container boot and brain restore do not autostart Slack.

## 5. Start the gateway

Run `agro gateway pi` inside the sandbox. The command needs `pi` on `PATH`,
and refuses to run on the host.

```bash
agro gateway pi                        # launch Pi in the current Herdr terminal (foreground)
agro gateway pi --headless             # opt-in named tmux session (client-slack-pi)
agro gateway pi --headless --restart   # restart headless session to read token or config changes
agro gateway pi --headless --stop      # stop the headless session
agro gateway pi --headless --attach    # start headless if needed, then attach (read-write)
agro gateway status                    # report foreground or headless Slack owner, plus hermes/openclaw
```

> **Deprecation:** AGRO deprecates `agro gateway slack` and
> `agro gateway msg-bridge` (`msgbridge`). Both aliases route to
> `agro gateway pi`, print a migration warning to `stderr`, and remain
> available until the next major release.

`agro gateway pi` runs these steps:

1. Resolves `PI_SLACK_APP_TOKEN` and `PI_SLACK_BOT_TOKEN` (section 4).
2. Runs pre-launch Slack probes (`auth.test` for `xoxb-` and required bot
   scopes; `apps.connections.open` for `xapp-` and Socket Mode). If a probe
   fails, the command prints a remedy and exits nonzero.
3. Acquires `~/.pi/gateway/slack.owner.lock`. If another live owner holds the
   lock, the command prints the active owner metadata and exits nonzero without
   interrupting the running session.
4. Installs or updates the pinned bridge in `.pi/bridge/`.
5. If `~/.pi/msg-bridge.json` contains malformed JSON, exits nonzero without
   writing. Otherwise, merges `.pi/msg-bridge.json` into `~/.pi/msg-bridge.json`
   (mode `0600`) while preserving `auth.trustedUsers` and `auth.channels`.
6. Starts Pi in the current Herdr terminal, or starts `client-slack-pi` under
   `.devcontainer/client-slack-supervise.sh` with `--headless`. Passes
   `.pi/slack-prompt.md` through `--append-system-prompt`, keeping Slack
   guidance scoped to the gateway session.

Foreground sessions reject `--attach`, `--restart`, and `--stop`. Pass those
flags only with `--headless`.

### Session reattachment

Pass Pi session flags to `agro gateway pi` to reattach to an existing
conversation instead of starting a fresh one:

| Command | Mode | Effect |
|---------|------|--------|
| `agro gateway pi --session <id\|path>` (`--session=<id\|path>`) | Foreground or `--headless` | Reattach to a specific Pi session. |
| `agro gateway pi --resume <id\|path>` (`--resume=<id\|path>`) | Foreground or `--headless` | Alias for `--session <id\|path>` (maps to `pi --session <id\|path>`). |
| `agro gateway pi --resume` (or `-r`) | Foreground only | Open Pi's interactive session picker. Rejected in `--headless` mode. |
| `agro gateway pi --continue` (or `-c`) | Foreground or `--headless` | Continue the most recent Pi session. |
| `agro gateway pi --headless --restart --session <id\|path>` | `--headless` | Restart the headless tmux session onto a specific conversation. Preserved across supervisor restarts. |

For `pi`, when a live owner holds `slack.owner.lock`, `agro gateway status`
prints `running` with owner metadata and mode (`foreground` or `headless`). In
headless mode, the output also prints the `tmux attach -t client-slack-pi` hint.
When no live owner holds the lock, `agro gateway status` prints `stopped`.

For supervised `hermes` and `openclaw` tmux sessions, `agro gateway status`
prints supervisor health:

| State | Meaning |
|-------|---------|
| `healthy` | The heartbeat is fresh. |
| `recovering` | The supervisor is in a restart or a backoff. |
| `stopped` | No session runs. |

When running `--headless`, attach read-only to watch the session without risk.
Detach with `Ctrl-b d`. Never press `Ctrl-C` or type `exit` in the session,
because both stop Pi.

```bash
tmux attach -r -t client-slack-pi
tail -f /tmp/client-slack-pi.log
```

For Hermes or OpenClaw, bare `agro gateway hermes` and `agro gateway openclaw`
print native setup guidance (`hermes gateway setup` / `openclaw configure`)
with zero side effects. See [Hermes](../harnesses/hermes.md#model-and-gateway)
and [OpenClaw](../harnesses/openclaw.md#gateway-session).

## 6. Configure the bridge

### Pi command: `/msg-bridge`

The bridge registers one Pi command, `/msg-bridge`. Run `/msg-bridge` in the
foreground Pi session. When running `--headless`, attach first with
`agro gateway pi --headless --attach`:

- `/msg-bridge`: status and the configuration menu.
- `/msg-bridge status`: connection state, trusted-user count, and channel count.
- `/msg-bridge connect` and `/msg-bridge disconnect`: open and close Socket Mode.
- `/msg-bridge help`: the Pi command reference.

`/trusted`, `/channels`, `/enable`, `/disable`, and `/help` are Slack admin
commands (section 8). They are not Pi commands.

### Headless pre-seed: `.pi/msg-bridge.json`

The bridge keeps runtime state in `~/.pi/msg-bridge.json`. The tracked
`.pi/msg-bridge.json` is an optional seed for a sandbox that nobody watches:

```json
{
  "autoConnect": true,
  "auth": {
    "trustedUsers": ["slack:U01ABCD2345"],
    "channels": {
      "C01EFGH6789": { "enabled": true, "mode": "mentions" }
    }
  }
}
```

- `autoConnect`: `true` opens Socket Mode when the session starts.
- `auth.trustedUsers`: Slack user IDs in the form `slack:U…`. A listed user
  skips the challenge (section 7).
- `auth.channels`: per-channel settings, keyed by channel ID (`C…`).

After editing `.pi/msg-bridge.json`, restart `agro gateway pi`. For a headless
session, run `agro gateway pi --headless --restart`.

## 7. Access control

The bridge denies every unknown user. A user earns trust through a one-time
challenge:

1. An unknown user sends a message to the bot.
2. The bridge prints a 6-digit code in the Pi session (in your foreground Herdr
   tab, or via `tmux attach -r -t client-slack-pi` in `--headless` mode).
3. The user sends the code to the bot in Slack.
4. The bridge adds the user to `auth.trustedUsers` in `~/.pi/msg-bridge.json`.
   Trust survives a restart.

To skip the challenge on a headless sandbox, add your `slack:U…` ID to the seed
(section 6). Then restart the gateway.

## 8. Slack admin commands

A trusted user runs these commands in a DM with the bot. The manifest declares
each command, so Slack shows the commands in autocomplete.

| Command | Effect |
|---------|--------|
| `/trusted` | List trusted users. |
| `/revoke <userId>` | Revoke trust for a user (`slack:U…` or `U…`). |
| `/channels` | List known chats and their mode. |
| `/enable <chatId> <all\|mentions\|trusted-only>` | Turn on the bot in a chat with the given mode. |
| `/disable <chatId>` | Turn off the bot in a chat. |
| `/toggletools` | Show or hide tool calls in Slack replies. |
| `/help` | Show the admin help. |

The same text works as a plain DM message from a trusted user.

### Delayed Pi replies

- **Formatting and routing:** The bridge converts outbound Markdown replies to
  Slack `mrkdwn` deterministically. The bridge sends the acknowledgment and
  final reply to the original channel thread or flat DM, and never falls back to
  another chat. While linked monitors run, the bridge suppresses intermediate
  tool and progress turns even when `/toggletools` is on.
- **Retries and uncertainty:** After a known rejection, the bridge retries only
  the failed chunk once. If Slack acceptance is uncertain, the bridge warns
  locally and does not resend. Check the thread before you repeat a request.
- **Route lifetime and restarts:** Pending routes close on cancellation, monitor
  timeout, loop expiry, or 24 hours after receipt. A disconnect or session
  restart clears all pending routes from memory. A running session keeps its
  loaded bridge build until you restart the gateway.
- **Pin and test policy:** AGRO pins the bridge in `.agro/scripts/gateway.sh`.
  The gateway test uses mock Pi and Slack events rather than live delivery. See
  [`.pi/UPSTREAM.md`](../../.pi/UPSTREAM.md) for upstream lineage and the pin
  policy.

## 9. Smoke test

Run these checks in the sandbox, in order.

1. Confirm that the gateway is running:

   ```bash
   agro gateway status
   ```

2. Confirm the Socket Mode connection. The `[Slack] Bot user ID:` line
   appears in the Pi session after the bridge opens Socket Mode. In `--headless`
   mode, check the tmux pane:

   ```bash
   tmux capture-pane -t client-slack-pi -p | grep -F '[Slack] Bot user ID:'
   ```

3. Send `hello` to the bot in a DM. If the bridge asks, complete the challenge.
   Then run `/trusted` in the DM. The agent reply appears in Slack.

## 10. Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Bot stays silent; you never completed the challenge | The bridge denies unknown users | Read the code in your Pi session (or `tmux attach -r -t client-slack-pi` in `--headless` mode) and send the code in Slack, or pre-seed your user ID (section 6) |
| `/help` or `/trusted` is missing from Slack autocomplete | The app predates the current manifest | Update the app from `.pi/install/slack-manifest.yaml`, then restart `agro gateway pi` |
| Slash command fails (for example, `"/channels failed because the app did not respond"`) | Slack slash-command routing fails or collides with another workspace app | Send the command with a leading space in a DM to the bot (such as ` /trusted`, ` /channels`, or ` /enable <CHANNEL_ID>`). The leading space bypasses Slack's slash-command picker and routes directly through `pi-messenger-bridge`'s DM message handler |
| Pre-launch probe reports `invalid_auth`, `not_authed`, or missing scopes | Token does not match the workspace, or the app lacks required scopes | Run `agro secret set` for each token (section 4) or reinstall the app from the manifest, then run `agro gateway pi` |
| `agro gateway pi` refuses to start because another owner holds `slack.owner.lock` | Another foreground or headless Pi session already owns Slack | Check `agro gateway status`; use the existing session or stop the existing session before starting a new one |
| Bridge connects but never replies | `autoConnect` is not `true` | Set `"autoConnect": true` in `.pi/msg-bridge.json`, then restart `agro gateway pi` |
| Trusted user, channel messages ignored | The bot is not in the channel | In the channel, run `/invite @agro` |

To read the current trust and channel state, run
`jq '.auth' ~/.pi/msg-bridge.json`. For remote access to the sandbox, see
[Connecting to the Sandbox](../connecting.md).

## 11. Escalation webhook (`/escalate`)

`/escalate` posts to Slack using one Incoming Webhook URL; `/escalate` does not require `~/.pi/msg-bridge.json` or `PI_SLACK_BOT_TOKEN`.
Messages include `<user>@<host>`, the Herdr location, an optional truncated `--response`, and a copy-pasteable `--resume` command.

1. Create a Slack Incoming Webhook for the escalation channel.
2. Store the URL in the sandbox:

   ```bash
   agro secret set AGRO_ESCALATE_SLACK_WEBHOOK_URL
   ```

3. Verify wiring without sending (expect `"webhookConfigured": true`):

   ```bash
   agro escalate --summary "Test" --needs "Verify webhook" --severity info --dry-run
   ```

To route `/escalate` to Microsoft Teams instead of Slack, set `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` with `agro secret set AGRO_ESCALATE_TEAMS_WEBHOOK_URL`. When set, Teams takes priority and replaces Slack even if `AGRO_ESCALATE_SLACK_WEBHOOK_URL` is also set.

`--severity` accepts `warn` (default), `critical`, or `info`. Clear a dedupe quiet-window marker with `agro escalate --clear-key <slug>`.

Inspect failed deliveries:

```bash
jq -c 'select(.ok == false)' .agro/logs/escalations.jsonl
```

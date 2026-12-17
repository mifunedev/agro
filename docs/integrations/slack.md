---
title: Slack
---

# Slack

The npm package
[pi-messenger-bridge](https://github.com/tintinweb/pi-messenger-bridge) connects
a Pi agent in the sandbox to Slack. The bridge opens a Socket Mode connection,
sends each Slack message to the Pi agent, and posts the reply back to Slack. In a
channel, the bot replies in a thread. In a DM, the bot replies flat.

The `agro gateway` command owns the bridge. `agro gateway pi` installs the
bridge into the gitignored `.pi/bridge/` directory and launches Pi in your
current Herdr terminal (foreground). Pass `--headless` to run Pi in the opt-in
`client-slack-pi` named tmux session instead. An atomic ownership lock
(`~/.pi/gateway/slack.owner.lock`) ensures only one Pi session connects to the
Slack app at a time. You never run `pi install` for the bridge.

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

When the manifest changes, update the app from the new manifest. Reinstall the
app when the manifest adds a scope.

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

`agro gateway pi` resolves `PI_SLACK_APP_TOKEN` and `PI_SLACK_BOT_TOKEN`
independently from the process environment (which takes precedence per key) and
the secret file written by `agro secret set`. If one or both tokens are missing
in an interactive foreground TTY, `agro gateway pi` starts a guided setup
wizard that prompts only for the missing keys, validates them, and saves them
through `agro secret set` after confirmation. Non-TTY and `--headless` callers
never prompt and exit nonzero with the missing key names.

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

`agro gateway pi` does these steps:

1. Resolves `PI_SLACK_APP_TOKEN` and `PI_SLACK_BOT_TOKEN` (running the
   interactive TTY wizard if tokens are missing in a foreground TTY).
2. Runs pre-launch Slack probes (`auth.test` for `xoxb-` and required bot
   scopes, and `apps.connections.open` for `xapp-` and Socket Mode) and fails
   fast with a remedy if any check fails.
3. Acquires the atomic ownership lock (`~/.pi/gateway/slack.owner.lock`). If
   another live owner holds the lock, it prints the active owner metadata and
   exits nonzero without interrupting the running session.
4. Installs or updates the pinned bridge in `.pi/bridge/`.
5. Merges `.pi/msg-bridge.json` into `~/.pi/msg-bridge.json` (mode `0600`),
   preserving existing `auth.trustedUsers` and `auth.channels`, and exits
   nonzero without writing if `~/.pi/msg-bridge.json` contains malformed JSON.
6. Launches Pi in the current Herdr terminal (or, with `--headless`, starts
   `client-slack-pi` under `.devcontainer/client-slack-supervise.sh`), passing
   `.pi/slack-prompt.md` via `--append-system-prompt` so Slack guidance applies
   only to the gateway session and leaves non-Slack Pi sessions unaffected.

Foreground sessions reject `--attach`, `--restart`, and `--stop`; use those
flags only with `--headless`.

### Session reattachment

Pass Pi session flags to `agro gateway pi` to reattach to an existing
conversation instead of starting a fresh one:

- `agro gateway pi --session <id|path>` (or `--session=<id|path>`): reattach to
  a specific Pi session in foreground or `--headless` mode.
- `agro gateway pi --resume <id|path>` (or `--resume=<id|path>`): maps to
  `pi --session <id|path>` in foreground or `--headless` mode; bare `--resume`
  / `-r` opens Pi's interactive session picker in foreground mode (rejected in
  `--headless` mode).
- `agro gateway pi --continue` (or `-c`): continue the most recent Pi session
  in foreground or `--headless` mode.
- `agro gateway pi --headless --restart --session <id|path>`: restart the
  headless tmux session directly onto a specific conversation (preserved across
  supervisor restarts).

```bash
agro gateway pi --session <id|path>                     # reattach to a specific session in foreground
agro gateway pi --resume <id|path>                      # alias for --session <id|path>
agro gateway pi --resume                                # open Pi's interactive session picker (foreground only)
agro gateway pi --continue                              # continue the most recent Pi session
agro gateway pi --headless --restart --session <id|path> # restart headless tmux onto a specific session
```

`agro gateway status` reports the active Slack owner metadata and mode
(`foreground` or `headless`), or `stopped` when no live owner holds
`slack.owner.lock`. For headless sessions it also prints supervisor health:

| State | Meaning |
|-------|---------|
| `healthy` | The heartbeat is fresh. |
| `recovering` | The supervisor is in a restart or a backoff. |
| `running · disconnected (no PI_SLACK token)` | The bridge loaded without tokens. |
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

The bridge registers one Pi command, `/msg-bridge`. Run the command directly in
the foreground Pi session (or attach with `agro gateway pi --headless --attach`
when running headless):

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

After you edit the seed, restart `agro gateway pi` (or run
`agro gateway pi --headless --restart` for a headless session).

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

The gateway pins `ryaneggz/pi-messenger-bridge` at `468f02c8fc4a53779bb5dc737b3ecd63e7e24c21`,
which deterministically converts outbound Markdown replies to Slack `mrkdwn`.
A running session keeps its loaded build until the gateway starts a new session.
The gateway test uses mock Pi and Slack events. The test does not verify live delivery.

The bridge assigns each inbound prompt a single-use nonce for the current session.
The bridge routes the acknowledgment and final success or blocker to the original
channel thread or flat DM. It cannot guarantee exactly-once delivery. The bridge never falls back to the last active chat.

Only assistant turns with `stopReason: "stop"` and no tool calls can post text.
Slack receives no tool turns, even with `/toggletools` on. After the acknowledgment,
the bridge suppresses progress while linked monitors remain pending.

The bridge requires the exact `pi-loop` 0.7.15 `MonitorCreate` tool result format,
including the command preview, progress line, inactivity timeout and completion wake loop ID.
The bridge matches the monitor events to a one-time `monitor:done` wake by monitor ID,
loop ID and timestamp. If the format changes or ownership is ambiguous, the
bridge fails closed and sends no unverified reply. Message text cannot establish ownership.

The bridge retries only the failed chunk, once, after a known rejection.
If Slack acceptance is uncertain, the bridge warns locally and does not resend.
Check the conversation before you repeat the request.

Cancellation, monitor timeout or loop expiry closes the pending route.
Each route expires 24 hours after receipt. A disconnect or session restart
clears all pending routes from memory. Late callbacks cannot restore them.

## 9. Smoke test

Run these checks in the sandbox, in order.

1. Confirm that the gateway is healthy:

   ```bash
   agro gateway status
   ```

2. Confirm the Socket Mode connection. The `[Slack] Bot user ID:` line
   appears in the Pi session after the bridge opens Socket Mode. In `--headless`
   mode, check the tmux pane:

   ```bash
   tmux capture-pane -t client-slack-pi -p | grep -F '[Slack] Bot user ID:'
   ```

   `agro gateway pi` runs both `auth.test` and `apps.connections.open`
   before launch, so token or Socket Mode errors fail before Pi starts.

3. Send `hello` to the bot in a DM. Complete the challenge if the bridge asks.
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
`jq '.auth' ~/.pi/msg-bridge.json`.

AGRO pins the bridge in `.agro/scripts/gateway.sh`. Upstream lineage and the pin
policy are in [`.pi/UPSTREAM.md`](../../.pi/UPSTREAM.md). For remote access to
the sandbox, see [Connecting to the Sandbox](../connecting.md).

## 11. Escalation webhook (`/escalate`)

`/escalate` posts to Slack using one Incoming Webhook URL; `/escalate` does not require `~/.pi/msg-bridge.json` or `PI_SLACK_BOT_TOKEN`.
Messages include `<user>@<host>`, the Herdr location, an optional truncated `--response`, and a copy-pasteable `--resume` command.

1. Create a Slack Incoming Webhook for the escalation channel.
2. Store the URL in the sandbox:

   ```bash
   agro secret set AGRO_ESCALATE_SLACK_WEBHOOK_URL
   ```

To route `/escalate` to Microsoft Teams instead of Slack, set `AGRO_ESCALATE_TEAMS_WEBHOOK_URL` with `agro secret set AGRO_ESCALATE_TEAMS_WEBHOOK_URL`. When set, Teams takes priority and replaces Slack even if `AGRO_ESCALATE_SLACK_WEBHOOK_URL` is also set.

Verify wiring without sending (expect `"webhookConfigured": true`):

```bash
agro escalate --summary "Test" --needs "Verify webhook" --severity info --dry-run
```

`--severity` accepts `warn` (default), `critical`, or `info`. Clear a dedupe quiet-window marker with `agro escalate --clear-key <slug>`.

Inspect failed deliveries:

```bash
jq -c 'select(.ok == false)' .agro/logs/escalations.jsonl
```

# Manual Review: Pi Slack Agent (`agro gateway slack`)

**A. Foreground `agro gateway slack` launch, status, duplicate-connection guard, and clean shutdown**

Prerequisites: AGRO sandbox with `PI_SLACK_APP_TOKEN` and `PI_SLACK_BOT_TOKEN` saved via `agro secret set`, and `pi` on `PATH`. Runs in the sandbox, local, from `/home/sandbox/harness`.

1. Start the Pi Slack agent in the active Herdr terminal:

   ```bash
   agro gateway slack
   ```

   Expected output includes `[Slack] Bot user ID: <BOT_ID>` after preflight passes with zero token values printed. Expected exit status while running: stays attached in foreground without creating a tmux session.

2. In a second terminal, inspect gateway status:

   ```bash
   agro gateway status
   ```

   Expected output: `✓ slack  running (mode=foreground pid=<PID> owner=herdr:... started_at=<UTC>)`. Expected exit status: `0`.

3. Failure path (duplicate connection). In the second terminal, attempt to start a second Slack session:

   ```bash
   agro gateway slack
   ```

   Expected error output on `stderr`: `[gateway] Slack is already running (mode=foreground pid=<PID> owner=herdr:... started_at=<UTC>)`. Expected exit status: `1`. The running foreground session and lock remain untouched.

4. Failure path (foreground control flag rejection). In the second terminal, run:

   ```bash
   agro gateway slack --stop
   ```

   Expected error output on `stderr`: `[gateway] --attach, --restart, and --stop require --headless for 'agro gateway slack'.` Expected exit status: `2`.

5. Cleanup: stop the foreground session with `Ctrl-C` (`SIGINT`) or `SIGTERM`. Run `agro gateway status`. Expected output: `· client-slack-pi  stopped   (gateway slack)` and `$HOME/.pi/gateway/slack.owner.lock` is removed.

**B. Live DM pairing, channel `@mention` reply, and restart persistence**

Prerequisites: Authorized test Slack workspace and channel, foreground `agro gateway slack` running.

1. Send a DM to the Slack bot to receive the 6-digit challenge code in the Pi terminal, reply with the code in Slack, then send ` /trusted`, ` /channels`, and ` /enable <CHANNEL_ID>` in DM (leading space bypasses Slack slash-command collisions). Post one `@mention` in the authorized test channel.
   Expected: `~/.pi/msg-bridge.json` records `trustedUsers` (`>= 1`) and `channels` (`>= 1`), and the supervisor Pi session posts one matching reply.

2. Stop and restart `agro gateway slack`, then check `~/.pi/msg-bridge.json`:

   ```bash
   jq '{trustedCount: (.auth.trustedUsers // [] | length), channelCount: (.auth.channels // {} | length)}' "$HOME/.pi/msg-bridge.json"
   ```

   Expected output: identical `trustedCount` and `channelCount` (settings hash unchanged) without re-pairing. Expected exit status: `0`.

**C. Isolated `--headless` tmux fallback and cleanup**

Prerequisites: No foreground `agro gateway slack` session running. Runs in the sandbox, local.

1. Start and verify the headless fallback:

   ```bash
   agro gateway slack --headless
   tmux ls -F '#{session_name}' | grep -Fx 'client-slack-pi'
   ```

   Expected output: `[gateway] client-slack-pi started` and `client-slack-pi`. Expected exit status: `0`.

2. Cleanup:

   ```bash
   agro gateway slack --headless --stop
   agro gateway status
   ```

   Expected output: `[gateway] stopped client-slack-pi`, `· client-slack-pi  stopped   (gateway slack)`, and `$HOME/.pi/gateway/slack.owner.lock` removed. Expected exit status: `0`.

# US-012 Evidence: Live DM Pairing, `/trusted`, `/channels`, and Channel `@mention` Reply

- **Tested commit:** `982b3ab3b84cf6319a138a28d7e1c68d54fa385d`
- **Location:** sandbox (`/home/sandbox/harness`), foreground `agro gateway slack` (`mode=foreground`, `owner=herdr:slack->supervisor`)
- **Preflight:** `slack-preflight.mjs` (`auth.test` + `apps.connections.open` + manifest bot scopes) exited `0` with zero token output.
- **Observed live session (redacted):**
  1. **Startup & duplicate-connection guard:**
     - Foreground session connected to Slack Socket Mode (`[Slack] Bot user ID: [REDACTED]`).
     - `agro gateway status` reported `✓ slack  running (mode=foreground pid=<PID> owner=herdr:slack->supervisor started_at=2026-12-17T02:48:26Z)` (exit `0`).
     - Concurrent `agro gateway slack` exited `1` with `[gateway] Slack is already running (mode=foreground pid=<PID> owner=herdr:slack->supervisor ...)` without interrupting the active session.
  2. **DM pairing:**
     - Operator sent initial DM to the Slack app; Pi printed `🔐 Challenge code for @[REDACTED]: [REDACTED]`.
     - Operator submitted the pairing code; Pi logged `✅ [REDACTED] authenticated` and `🔐 [REDACTED] is now the admin`.
     - `~/.pi/msg-bridge.json` updated to `trustedCount: 1`.
  3. **`/trusted`, `/channels`, and channel enablement:**
     - Leading-space DM commands (` /trusted`, ` /channels`, ` /enable [REDACTED]`) bypassed Slack's slash-command picker and routed through `pi-messenger-bridge`'s DM handler.
     - Pi logged `Channel [REDACTED] enabled (mentions)` and `~/.pi/msg-bridge.json` updated to `{"trustedCount": 1, "channelCount": 1}`.
  4. **Unique channel `@mention` and reply:**
     - Operator posted one `@mention` in the authorized test channel.
     - Foreground supervisor Pi session received `[📱 @[REDACTED] via slack]: <[REDACTED]> [REDACTED]` and posted one matching reply (`Pong! 🏓`).
- **Exit status:** Clean `SIGTERM` shutdown exited `143` and released `$HOME/.pi/gateway/slack.owner.lock` (`status` returned `stopped`).

# gateway

## Choose when

Use `agro gateway` to start, restart, stop, or inspect a messaging client session: the Pi Slack bridge, Hermes, or OpenClaw.
For a message to the operator from an unattended session, use `/escalate`, not a gateway.

## Where it runs

Sandbox. Without `pi` on `PATH`, `agro gateway pi` exits nonzero.
The CLI passes each argument after the verb to `.agro/scripts/gateway.sh` and exits with its exit status.

- A foreground Pi session runs in the current Herdr terminal.
- `--headless` starts the Pi session in the named tmux session `client-slack-pi`. Hermes and OpenClaw always run in a named tmux session. A headless gateway survives a terminal disconnect.
- A foreground session refuses `--attach`, `--restart`, and `--stop`. Pass those flags only with `--headless`.

## Subcommands

| Subcommand | Use |
|---|---|
| `agro gateway pi [--headless]` | Start the Pi Slack agent. Session flags resume a Pi session. |
| `agro gateway <hermes\|openclaw>` | Print the setup steps. Start no session. |
| `agro gateway <pi\|hermes\|openclaw> --attach` | Start the session if it is not running, then attach. |
| `agro gateway <pi\|hermes\|openclaw> --restart` | Restart the session, for example after a token or a config change. |
| `agro gateway <pi\|hermes\|openclaw> --stop` | Stop the session. |
| `agro gateway status` | Show all sessions. |

AGRO deprecates the aliases `slack` and `msg-bridge`. Both aliases route to `pi`. Use `pi`.

## Safety

- One owner holds the Slack lock `~/.pi/gateway/slack.owner.lock`. If another live owner holds the lock, the start exits nonzero. Do not stop the other owner without operator authority.
- Do not read or print the Slack tokens. The gateway reads them.
- Do not stop or restart a gateway that this task did not start, unless the operator asks.

## Owner

Installed help remains the authority. Run `agro gateway --help` before you use a flag.
[Slack § Start the gateway](../../../../docs/integrations/slack.md#5-start-the-gateway) owns the flags, the session flags, and the launch steps.

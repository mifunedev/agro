---
title: "Harnesses Overview"
---

# Harnesses Overview

AGRO installs no agent CLI at boot. A harness enters the sandbox only when you run `agro harness install <id>`. **Claude Code**, **Codex**, **Pi**, **Pi Roam**, **Roder**, **OpenCode**, **Hermes**, **OpenClaw**, **Grok Build**, **Muse Code**, **Antigravity CLI**, **fx**, and **Prime Agent** install through that door. The install lands in `~/.local` inside the persistent home volume. The install survives a container recreate, because AGRO bakes no harness into the image. **T3 Code** is on demand: `npx --yes t3@latest serve` fetches the T3 Code package and serves a browser UI on port 3773.

Inside the sandbox, run `agro tool install herdr`, then run `herdr`, then launch whichever agent you prefer from its panes and switch between them at any time. Herdr is for interactive agents. Named tmux sessions are for AGRO's headless gateway and tunnel infrastructure.

AGRO is the harness; the **agent** is your call. To go beyond the catalog, install via `npm` / `pip` / `cargo` inside the sandbox or edit the Dockerfile.

Every harness gets the same workspace layout, skills, and hooks, so two or more agents can work in one environment at the same time. For example, a developer uses Claude Code in a Herdr pane to build the environment. At the same time, Hermes or Pi answers in Slack for the same environment from its own named tmux session. See [Slack](../integrations/slack.md).

## Installing a harness

`agro harness install <id>` is the only door. It probes the running sandbox, installs the CLI into `~/.local` in the persistent home volume, and reports. It writes no project `agro.json` field. It never rebuilds or restarts the sandbox.

```bash
agro harness list                 # what exists, and what is installed
agro harness install opencode     # install into the running sandbox
agro harness uninstall opencode   # remove it again
agro harness status hermes        # one harness
```

![The editor terminal runs agro harness install opencode in the sandbox.](../img/harnesses-overview-install.png)
Callouts: 1 is the command. 2 is the install target. 3 is the install result.

When the sandbox is not running, `install` offers a host installation instead. See [Lifecycle commands → Host workspaces](../lifecycle-commands.md#host-workspaces-agro-workspace) for the host workspace model, precedence rules, and flags. One refusal matters here: the state home itself (`~/.agro`) can never be a harness root. If the resolved root is `~/.agro`, move it out first, for example `mv ~/.agro ~/agro`. Then re-run the install.

Flags:

| Flag | Effect |
|---|---|
| `--json` | `list` and `status` only: machine-readable output |
| `--host` | `install` only: install on the host when the sandbox is not running |
| `--workspace <name>` | `install` only: select the existing host workspace `~/.agro/workspaces/<name>`; implies `--host` |
| `--path <dir>` | `install` only: select an existing harness root outside the registry; implies `--host` |
| `--force` | `uninstall` only: remove on the host with no recorded install |

`agro harness` also works from inside the sandbox. There it installs into the environment you are already in, and `list`/`status` report the CLIs present rather than `?`. See [Lifecycle commands → Where you are standing when you type `agro`](../lifecycle-commands.md#where-you-are-standing-when-you-type-agro).

## Updating a harness

Two paths update a harness in the sandbox. Both land in `/home/mifune/.local` in the persistent home volume. On an older sandbox, the home is `/home/sandbox` until a recreate on the new image. See [the node user](../lifecycle-commands.md#the-node-user-mifune-and-sandbox).

```bash
agro harness install claude   # runs the install command again; installs the latest version
claude update                      # the harness updates itself
```

If AGRO installed the harness, `agro harness install <id>` runs the install command of the catalog entry again. Each install command installs the latest version.

- In the sandbox, AGRO writes the marker `/home/mifune/.local/share/agro/harnesses/<id>.installed` after an install. If the marker exists and the binary runs, the command prints `updating <title> in the sandbox…`.
- On the host, AGRO records the install in the host config. If the record exists and the binary runs, the command prints `updating <title> on the host…`.
- On the host, if the binary runs but is outside `~/.local/bin` and has no record, AGRO did not install the binary. The command prints `already installed` and changes nothing.

For Hermes, the update also configures the Hermes workspace again.

The harness self-update path works because npm's global prefix in the sandbox is `/home/mifune/.local`, not `/usr/local`. Never run a harness update through `sudo`. The harness binaries are not on sudo's `secure_path`. A root-owned install would also land outside the home volume and disappear on the next recreate.

A new image can change the Node major, for example from Node 22 to Node 24. The home volume keeps the harnesses that npm built on the old Node. If a harness fails after the upgrade, run `agro harness install <id>`. The install rebuilds the harness on the new Node.

## Removing a harness

`agro harness uninstall <id>` undoes an install. The command resolves its target exactly as `install` does: the running sandbox when one is reachable, the host when none is.

In the sandbox the command removes from `/home/mifune/.local` with no further checks. On the host the command removes only what it recorded, and refuses when no record exists unless you pass `--force`.

```bash
agro harness uninstall opencode           # sandbox if running, else the host record
agro harness uninstall opencode --force   # host removal with no record, from ~/.local
```

Each catalog entry has a `kind`. `installable` harnesses install through the verb. `npx` fetches an `on-demand` harness (T3 Code) at each run; AGRO never installs it. An install persists because the home persists. `agro node destroy <name>` removes a home volume, and the install with it. The command keeps [a home in a host folder](../lifecycle-commands.md#the-home-of-a-docker-node).

## Supported agents

| Agent | Role | Start command | Source |
|---|---|---|---|
| [Claude Code](./claude-code.md) | Anthropic's terminal coding agent | `claude` | `agro harness install claude` |
| [Codex](./codex.md) | OpenAI's CLI coding agent | `codex` | `agro harness install codex` |
| [OpenCode](./opencode.md) | Terminal coding agent with OpenAI OAuth support | `opencode` | `agro harness install opencode` |
| [Pi](./pi.md) | Lightweight, customizable agent | `pi` | `agro harness install pi` |
| [Pi Roam](./pi-roam.md) | Browser and multiplayer server for Pi (Alpha, port 8799) | `pi-roam` | `agro harness install pi-roam` |
| [Roder](./roder.md) | Rust coding agent with multiple model providers | `roder` | `agro harness install roder` |
| [Hermes](./hermes.md) | Nous Research's self-improving terminal agent | `hermes` | `agro harness install hermes` |
| [OpenClaw](./openclaw.md) | Gateway-first personal agent runtime | `OPENCLAW_STATE_DIR=<target-root>/.openclaw openclaw` | `agro harness install openclaw` |
| [Grok Build](./grok-build.md) | xAI's terminal coding agent | `grok` | `agro harness install grok` |
| [Muse Code](./muse-code.md) | Meta's terminal coding agent | `muse` | `agro harness install muse` |
| [Antigravity CLI](./antigravity-cli.md) | Google's terminal coding agent | `agy` | `agro harness install antigravity` |
| [fx](./fx.md) | Vercel Labs' native coding agent (experimental) | `fx` | `agro harness install fx` |
| [Prime Agent](./prime-agent.md) | Prime Intellect's coding agent | `prime-agent` | `agro harness install prime-agent` |
| [T3 Code](./t3code.md) | Browser UI over Claude/Codex/OpenCode (port 3773) | [tmux command](./t3code.md#run-in-tmux) | on demand, no install |

## Verifying installation

```bash
# Each CLI is present only after `agro harness install <id>`:
claude --version
codex --version
pi --version
pi-roam --version
roder --version
opencode --version
hermes --version
grok --version
muse --version
agy --version
fx --version
prime-agent --version

npx --yes t3@latest --version        # T3 Code — on demand, fetched by npx
```

## Authentication

Install a harness with `agro harness install <id>`, then authenticate it. Authenticate at least one harness before use:

- **Claude Code**: run `claude` and follow the OAuth prompt (see [Claude Code](./claude-code.md)).
- **Codex**: run `codex login` (see [Codex](./codex.md)).
- **OpenCode**: run `opencode auth login` (see [OpenCode](./opencode.md)).
- **Pi**: configure provider keys via environment variables (see [Pi](./pi.md)).
- **Pi Roam**: run `pi-roam` inside the sandbox and open the printed owner sign-in URL (see [Pi Roam](./pi-roam.md)).
- **Roder**: run `roder auth login codex`, then `roder auth status` (see [Roder](./roder.md)).
- **Hermes**: run `hermes setup` (see [Hermes](./hermes.md)).
- **Muse Code**: run `muse login` inside the sandbox, or provide `META_API_KEY` to the launching process (see [Muse Code](./muse-code.md)).
- **Grok Build**: run `grok login --device-auth` for headless/remote auth, `grok login` for interactive OAuth, or set `XAI_API_KEY` as a fallback (see [Grok Build](./grok-build.md)). Cached `~/.grok/auth.json` takes precedence over `XAI_API_KEY`.
- **Antigravity CLI**: run `agy` and complete Google Sign-In; a remote sandbox prints an authorization URL and accepts a pasted code (see [Antigravity CLI](./antigravity-cli.md)). AGRO has not yet validated login inside the sandbox.
- **fx**: run `fx login` for Vercel AI Gateway, `fx login codex` or `fx login grok` for a subscription, or `fx setup` for an AI Gateway API key (see [fx](./fx.md)).
- **Prime Agent**: run `/login` in a `prime-agent` session, or set a provider API key such as `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `PRIME_API_KEY` (see [Prime Agent](./prime-agent.md)).
- **T3 Code**: authenticate Claude, Codex, or OpenCode first. Start T3 Code and open the printed pairing URL (see [T3 Code](./t3code.md#run-in-tmux)).

## Default surfaces

Two optional surfaces cover most day-to-day use:

- **Pi+Slack** — chat with the agent from Slack instead of the terminal.
- **T3 Code** — browser UI on port `3773` driving Claude / Codex / OpenCode.

T3 Code runs in its own named tmux session (see [tmux session names](../connecting.md#tmux-session-names)). Pi+Slack launches in your current Herdr terminal with `agro gateway pi` (or in the opt-in `client-slack-pi` tmux session with `--headless`). Open a browser surface in **VS Code's Simple Browser** (`Ctrl+Shift+P` → `Simple Browser: Show`; `Cmd+Shift+P` on macOS). The live UI then sits in a tab next to the code you edit.

### Pi+Slack

The Pi agent with the Slack bridge loaded. Run `agro gateway pi` in a Herdr tab to launch Pi in the foreground; pass `--session <id|path>`, `--resume [id|path]` (`-r`), or `--continue` (`-c`) to reattach to an existing Pi session. If tokens are missing in a TTY, a guided wizard prompts for them and saves them via `agro secret set` (see [Slack integration](../integrations/slack.md)). Container boot does not autostart Slack. Pass `--headless` to run the opt-in `client-slack-pi` tmux session instead:

```bash
agro gateway pi                   # launch Pi in the current Herdr terminal
agro gateway pi --continue        # continue the most recent Pi session
agro gateway status               # show foreground or headless Slack owner + hermes/openclaw
```

Talk to the agent from Slack (DM or `@mention`). Full setup: [Slack integration](../integrations/slack.md).

### T3 Code

Web UI on `http://localhost:3773` over an already-authenticated provider. Start T3 Code with the [tmux command](./t3code.md#run-in-tmux). Open the printed pairing URL (`http://localhost:3773/pair#token=…`) in the Simple Browser tab.

### Reattach to any session

```bash
tmux ls                          # list sessions
tmux attach -t <session-name>    # reattach (Ctrl-b d to detach)
```

See [Connecting to the Sandbox](../connecting.md) for port forwarding and remote access.

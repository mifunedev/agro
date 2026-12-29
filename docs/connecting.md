---
title: "Connecting to the Sandbox"
---

# Connecting to the Sandbox

The sandbox is a Docker container on your host or on a remote server. This page
owns remote access: the terminal, VS Code attach, direct SSH, Tailscale, and
tunnels. Not every connection method forwards ports. Pick the method that
matches what you must reach.

## Ways to connect

| Option | Command or action | Port forwarding to your laptop |
|--------|-------------------|--------------------------------|
| **A — Terminal** | `agro node shell <name>` on the host | None |
| **B — VS Code Attach (local host)** | Dev Containers → *Attach to Running Container* → your sandbox | Automatic while attached |
| **C — VS Code Remote-SSH + Attach (remote host)** | Remote-SSH to the host, then Option B | Automatic while attached |
| **D — Direct SSH (opt-in)** | `ssh -p 2222 mifune@localhost` after you enable SSH | None |

Inside the sandbox, first run `agro tool install herdr`. Next, run `herdr`. Run
agents, tests, and development servers in Herdr panes.

### Option A — Terminal

```bash
agro node shell <name>
```

![The browser editor shows the node workspace and a terminal that opens a shell in the sandbox.](img/connecting-editor-shell.png)
Callouts: 1 is the node workspace in the **Explorer**. 2 is the command. 3 is the shell in the sandbox.

`agro node shell` attaches as the node user. The label `agro.node.user` of the
container names the node user. A sandbox on the new image has the user
`mifune` and the harness folder at `/home/mifune/harness`. A sandbox without
the label has the user `sandbox`. That sandbox keeps `/home/sandbox/harness`
until a recreate on the new image. The new image keeps the symlink
`/home/sandbox` for one release. See
[the node user](lifecycle-commands.md#the-node-user-mifune-and-sandbox).
`agro node list` prints the node names. If the target container has no
`mifune` user and no `sandbox` user, run
`docker exec -it -u <user> <container> zsh`.

Option A forwards no ports. You cannot open `localhost:3000` in your laptop
browser through this option alone.

> **Attach. Do not use "Reopen in Container".** *Dev Containers: Reopen in
> Container* reads `.devcontainer/devcontainer.json`, which names only
> `docker-compose.yml`. It bypasses `.agro/scripts/docker-compose.sh` and applies
> no compose overlays: no SSH, no host Docker socket, and no `composeOverrides`
> entry. Start the sandbox through `agro`, then attach.
> Details:
> [lifecycle commands](lifecycle-commands.md#vs-code-reopen-in-container-applies-no-overlays).

### Option B — VS Code Attach to Running Container (local host)

1. Install the [Dev Containers](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers) extension.
2. Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`).
3. Run **Dev Containers: Attach to Running Container**.
4. Select your sandbox. `agro node list` prints the node names.

VS Code forwards container ports to `localhost` on your laptop while the window
stays attached. The **Ports** panel lists each forward. After you close or
detach the window, the forwards stop. Processes in the sandbox keep running.

### Option C — VS Code Remote-SSH + Attach (remote host)

1. Connect to the server with **Remote-SSH** in VS Code.
2. From that window, follow Option B.

VS Code tunnels the container ports through the SSH connection to your laptop.
You need no manual `ssh -L`.

### Option D — Direct SSH (opt-in)

The base container runs no SSH daemon. Enable SSH, then connect from the host:

```bash
ssh -p 2222 mifune@localhost
```

On an older sandbox, use `sandbox@localhost`.

SSH uses public-key auth by default and binds only to host loopback. Setup, key
configuration, the port-collision preflight, and multi-tenant nginx routing are
in [SSH](integrations/sshd.md).

## Clipboard access

Start `agro clipboard start [--port <port>]` inside the existing sandbox's project
directory. The default port is 3500. The service binds only to sandbox loopback.
`agro node shell` does not forward ports. Publishing a host port does not reach a
service bound only to container loopback.

Use VS Code forwarding from an attached sandbox, or configure private SSH
forwarding. If you enabled SSH inside the same sandbox with forwarding permission,
run the following command on your laptop:

```bash
ssh -N -L 127.0.0.1:3500:127.0.0.1:3500 -p <sandbox-ssh-port> mifune@<sandbox-ssh-endpoint>
```

The SSH endpoint must run inside the environment where the service's
`127.0.0.1:3500` runs, not merely on its Docker host.
Configure sandbox SSH access first; the base sandbox runs no SSH daemon.
A remote host can require a separate authenticated jump connection.
If another listener uses laptop port 3500, choose a free laptop port.

Open the forwarded loopback URL with the fragment from `agro clipboard start`.
The fragment is a credential. Do not put it in transcripts, screenshots, or commits.
The page removes the fragment after loading and keeps the credential in tab session storage.

An authenticated proxy is another operator-managed option. Require access control
and configure upstream loopback Host and matching Origin handling.
The service rejects foreign Host or Origin values. Do not expose the service
through an unauthenticated public tunnel. AGRO ships no clipboard forwarding infrastructure.

Paste images or attach arbitrary files through the forwarded page.
Each file keeps its own caption. Generic attachments remain inert, including HTML and SVG.
Only PNG, JPEG, and WebP receive image previews.
Default private state, logs, and batches remain inside `~/.agro/clipboard/` in the sandbox.
`AGRO_HOME` optionally overrides the AGRO state home.
An agent must read the saved files with tools; browser forwarding does not transfer files to isolated workers.
For limits, manifest kinds, file-tool handoff, and deletion after stop, see
[Clipboard files](lifecycle-commands.md#clipboard-files-agro-clipboard).

## Default exposure

The base sandbox publishes no application ports to the host. Your laptop reaches
a container port only through one of these:

- VS Code auto-forwarding (Options B and C);
- a manual `ssh -L` tunnel to the host;
- a compose overlay that you add;
- Tailscale Serve inside the sandbox;
- a public tunnel such as `cloudflared`.

## Opt-in exposure

### Compose overlay

Write an overlay that publishes the port, then add its absolute path to
`composeOverrides` in the sandbox `agro.json`:

```yaml
# /srv/agro/docker-compose.expose.yml
services:
  sandbox:
    ports:
      - "0.0.0.0:3000:3000"
```

```bash
agro config set composeOverrides /srv/agro/docker-compose.expose.yml --sandbox <name>
```

The overlay applies when Compose next creates the container. `agro compose config`
shows the merged file.

A `0.0.0.0` bind exposes the port on every host interface, including a public
one. Use `127.0.0.1` when only the host must reach it. Field reference:
[Configuration → Compose overlays](configuration.md#compose-overlays).

### Public tunnel

For public access, use `cloudflared` (see the `/cloudflared` skill), `ngrok`, or
an nginx or Caddy reverse proxy. Start the tunnel inside the sandbox in a named
tmux session. The URL is the only credential. Anyone who has the URL reaches the
port. For private access from your own devices, use
[Tailscale](#mobile-access-over-tailscale) instead.

## Mobile access over Tailscale

Tailscale is the supported path to reach T3 Code from a phone, or from any device
when the sandbox runs on a remote host. Access stays private to your tailnet.

`tailscaled` runs inside the sandbox in userspace-networking mode, as the
node user. The container is the tailnet node:

- The sandbox needs no `NET_ADMIN`, no `/dev/net/tun`, and no compose change.
- The host publishes no port. T3 Code listens on container loopback
  `127.0.0.1:3773`. Tailscale Serve proxies tailnet HTTPS to that address.
- Node state lives in `~/.tailscale`, inside the home mount. The node
  keeps its identity across a container recreate and a move to another VM.
- Nothing installs Tailscale at boot, and nothing joins a tailnet for you.

### Prerequisites

- The sandbox runs (`agro node list`).
- Sandbox Node satisfies the T3 Code range `^22.16 || ^23.11 || >=24.10`
  (`node -v`).
- A provider is authenticated in the sandbox.
- You control a tailnet.
- The phone has the Tailscale app, signed in to the same tailnet, and the T3 Code
  app.

### Steps

1. Start T3 Code in the sandbox with the start command in
   [T3 Code § Run in tmux](harnesses/t3code.md#run-in-tmux). T3 Code listens on
   `127.0.0.1:3773`.

2. Enable phone access:

   ```bash
   agro tool setup t3-mobile enable
   ```

   Run `enable` in the directory where `t3 serve` started. `t3 pair` finds the
   server through the `.t3` state in the current directory.

   The verb installs Tailscale when Tailscale is missing. The verb starts one
   userspace `tailscaled`, so the daemon survives a disconnect:
   - If `/run/systemd/system` exists and `sudo -n true` succeeds, the verb
     installs and starts the systemd unit `agro-tailscaled.service`.
   - Otherwise, the verb starts `tailscaled` in the tmux session
     `agent-tailscaled`.

   The verb then runs these commands in order and stops at the first failure:
   1. `tailscale up`. This command prints a login URL. Open the URL and approve
      the node.
   2. `tailscale serve --bg --https=443 http://127.0.0.1:3773`. Serve proxies
      tailnet HTTPS to T3 Code.
   3. `t3 pair --tailscale`, or `npx --yes t3@latest pair --tailscale` when `t3`
      is not on `PATH`. This command prints a QR code and the `ts.net` pairing
      URL.

   Never commit a reusable Tailscale auth key. Never print one into a log or a
   tracked file.

3. Pair the phone. Scan the QR code, or paste the
   `https://<machine>.<tailnet>.ts.net/...` URL into the T3 Code app.

The pairing token is single-use. The paired session persists. To add another
device, do not restart the server. In the directory where `t3 serve` started,
run the next command and pair with the new URL:

```bash
agro tool setup t3-mobile pair
```

To show the tailnet state and the Serve mapping, run
`agro tool setup t3-mobile status`. To update T3 Code, run `t3 update`.

### Lifecycle

| Runtime | Process | Debug |
|---------|---------|-------|
| systemd unit `agro-tailscaled.service` | the Tailscale daemon, on systemd with passwordless `sudo` | `systemctl status agro-tailscaled.service`; `journalctl -u agro-tailscaled.service` |
| tmux session `agent-tailscaled` | the Tailscale daemon, otherwise | `tmux capture-pane -pt agent-tailscaled` |
| tmux session `agent-t3code` | `npx --yes t3@latest serve` | [T3 Code § Run in tmux](harnesses/t3code.md#run-in-tmux) |

Each runtime survives a disconnect. When `tailscaled` exits in the tmux session,
the session starts `tailscaled` again. The container entrypoint runs
`.agro/scripts/tailscaled.sh` at each boot. When `tailscaled` does not answer,
the script starts `tailscaled` again. After a container recreate, repeat step 1.
`tailscale up` asks for a login again only after a logout.

### Revoke access

T3 pairing and tailnet access are separate. Revoke both:

```bash
t3 auth pairing list               # list the T3 pairing tokens
t3 auth pairing revoke <id>        # revoke one T3 pairing token
t3 auth session list               # list the T3 sessions
t3 auth session revoke <id>        # revoke one T3 session
agro tool setup t3-mobile disable  # remove the Serve mapping; it persists until you do
tailscale logout                   # sign the sandbox node out of the tailnet
```

Then delete the device in the Tailscale admin console.

### Rename the node

A rename of the Tailscale node does not move the Serve mapping. The mapping
stays on the old MagicDNS name. Run these commands in the sandbox to remove the
old mapping and publish T3 Code on the new name:

```bash
tailscale serve reset
agro tool setup t3-mobile enable
```

### Troubleshooting

`agro tool setup t3-mobile status` prints the tailnet state and the Serve
mapping.

| Symptom | Cause | Fix |
|---------|-------|-----|
| `tailscale status` cannot reach the daemon | `tailscaled` not running | run `agro tool setup t3-mobile enable` again; on systemd, run `systemctl status agro-tailscaled.service` and `journalctl -u agro-tailscaled.service`; on tmux, run `tmux capture-pane -pt agent-tailscaled` |
| `enable` prints `agro tool setup t3-mobile: tailscaled not found on PATH or at <prefix>/bin/tailscaled` and exits 1 | no `tailscaled` binary on `PATH` or in `<prefix>/bin` | install Tailscale, or put `tailscaled` on `PATH`; then run `enable` again |
| Backend state is not `Running` | node never joined, or logged out | run `agro tool setup t3-mobile enable`, then complete the browser login |
| No `ts.net` URL in the pair output | Serve not configured | run `agro tool setup t3-mobile status`; then run `agro tool setup t3-mobile enable` |
| Serve answers after T3 Code stops | the Serve mapping persists | `agro tool setup t3-mobile disable` |
| T3 Code fails with an engine error | Node outside `^22.16 \|\| ^23.11 \|\| >=24.10` | check `node -v`; rebuild the sandbox on Node 24.10 or later |
| Phone cannot reach the URL | phone not on the tailnet | sign the phone in to the same tailnet; confirm it in `tailscale status` |
| Phone on the tailnet, URL times out | Serve on another port, or server stopped | `agro tool setup t3-mobile status`; read the output as in [T3 Code § Run in tmux](harnesses/t3code.md#run-in-tmux) |
| Port 3773 does not answer while the session runs | the provider backend can fail to start | read the output as in [T3 Code § Run in tmux](harnesses/t3code.md#run-in-tmux) |
| `https://app.t3.codes` cannot connect | mixed content: an HTTPS page blocks a plain-HTTP endpoint | use the `ts.net` HTTPS URL or the native app |

AGRO never enables Tailscale Funnel and ships no Funnel command. For a public
preview, use `/cloudflared 3773` instead.

## tmux session names

Herdr holds interactive work. Headless services run in named tmux sessions with
the pattern `<category>-<identifier>`:

| Category | Examples | Purpose |
|----------|----------|---------|
| `client-` | `client-slack-pi` (`--headless` opt-in), `client-slack-hermes` | Headless messaging gateways ([Slack](integrations/slack.md)) |
| `agent-` | `agent-t3code`, `agent-tailscaled` | Headless agent services and daemons |
| `cloudflared-` | `cloudflared-3000` | Cloudflare tunnels |
| `app-` | `app-hermes-dashboard` | Headless application servers |

Rules:

- Use kebab-case in each segment. Do not use the reserved prefix `system-`.
- Put the processes of one project in one session as stacked panes. Use
  separate sessions for unrelated processes.
- Start each session with a name and one log file:
  `tmux new-session -d -s app-web '<command> 2>&1 | tee /tmp/app-web.log'`.
  Write no log file when the output holds a token.
- Stop a session with `tmux kill-session -t <name>`. To restart the process,
  stop the session and run the start command again.
- If the process of a session opens terminals, for example T3 Code, remove every
  `HERDR_*` variable inside the session command. The tmux server can hold these
  variables, and `herdr` refuses to start in a terminal with
  `HERDR_*` variables. Pass one quoted string, so that zsh starts first and
  `~/.zshenv` loads the Langfuse variables:
  `tmux new-session -d -s <name> 'bash -c "unset \${!HERDR_@}; exec <command>"'`.
- Do not use `nohup <command> &`. `tmux ls` does not show that process.

A headless gateway runs in tmux because Pi needs an interactive terminal.

## Reach T3 Code

T3 Code listens on container port 3773. With VS Code attached, open
`http://localhost:3773`. Over Tailscale Serve, open
`https://<machine>.<tailnet>.ts.net/`. To start T3 Code and find the pairing
URL, see [T3 Code § Run in tmux](harnesses/t3code.md#run-in-tmux).

## Reach Pi Roam

Pi Roam binds to container loopback `127.0.0.1:8799` for the default Pi and
publishes no host port. Start Pi Roam with `pi-roam` (self-daemonizes by
default) or run foreground `pi-roam server` inside the named tmux session
`agent-pi-roam`.

- **VS Code or SSH forwarding**: VS Code Attach-to-Container forwards container
  port `8799` to `localhost:8799` while attached, or forward loopback over SSH
  with `ssh -N -L 127.0.0.1:8799:127.0.0.1:8799`.
- **Tailscale Serve**: Run `tailscale serve --bg --https=443 http://127.0.0.1:8799`
  inside the sandbox for private HTTPS access on your tailnet.
- **Cloudflared tunnel**: Run `/cloudflared 8799` for a temporary public link.
  Anyone who holds the URL reaches port `8799`.
- **Opt-in Radius**: Enroll the sandbox as a Radius machine with
  `curl -fsSL https://pi.dev/roam/install.sh | sh -s -- --machine`.

More: [Pi Roam](harnesses/pi-roam.md).

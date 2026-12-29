---
title: "T3 Code"
---

# T3 Code

T3 Code is a web-based coding agent harness from Theo Browne / ping.gg. Unlike the other harnesses listed here, T3 Code is **not a CLI you talk to in a terminal**. T3 Code runs a web UI backed by a server on port `3773`. T3 Code drives an underlying provider (Claude Code, Codex, or OpenCode) as the actual coding agent. Bring your own already-authenticated provider. T3 Code then drives that provider from a browser or from the T3 Code mobile app.

## Purpose

Use T3 Code when you want a browser or phone UI over the same providers the other harnesses run from the terminal. T3 Code adds multi-thread sessions, conversational history, and a UI for review/approval flows, and reuses whatever provider auth you already set up in the sandbox.

## Requirements

T3 Code's server package requires Node `^22.16 || ^23.11 || >=24.10`. The sandbox base image pins `node:24.22.1-trixie-slim` by digest. Node 24.22.1 satisfies `>=24.10`. A sandbox built from an old local image can hold a 24.x version older than 24.10, and that version fails. Check before you launch:

```bash
node -v
```

## Install

T3 Code is an **on-demand** harness: `agro harness install` does not install T3 Code, and T3 Code is not in the sandbox image. To start T3 Code, use the command in [Run in tmux](#run-in-tmux). The first launch downloads the package and starts the server. A global install is optional; install `t3` globally for faster subsequent starts:

```bash
pnpm add -g t3
```

Verify:

```bash
npx --yes t3@latest --version
```

## Authentication

T3 Code currently supports Codex, Claude, and OpenCode as backends. Install and authenticate **at least one provider** in the sandbox before you launch T3 Code:

- **[Codex](./codex.md)**: run `codex login`
- **[Claude Code](./claude-code.md)**: run `claude` and complete OAuth
- **[OpenCode](./opencode.md)**: run `opencode auth login`

Provider authentication is **separate** from T3 pairing. Pairing binds a client (browser or phone) to your running T3 server; pairing grants no provider credentials and does not replace `claude` / `codex login` / `opencode auth login`.

T3 Code itself uses a **pairing-URL** auth model: on start T3 Code prints a one-time URL like `http://localhost:3773/pair#token=...` plus a QR code. Open the URL, or scan the QR from the T3 Code mobile app, to bind the client to the running server. The token is single-use. To add a second device, use the pair command in [Run in tmux](#run-in-tmux). Do not restart T3 Code for this.

Treat pairing URLs and tokens as secrets. Do not paste them into issues, pull requests, or chat.

## Run in tmux

T3 Code stays bound to **container loopback** (`127.0.0.1:3773`); the harness publishes no host port for it. Reach it through VSCode port forwarding, an SSH tunnel, or Tailscale Serve — see [Connecting to the Sandbox](../connecting.md).

Start the server:

```bash
tmux new-session -d -s agent-t3code bash -c 'unset "${!HERDR_@}"; exec npx --yes t3@latest serve'
```

The command removes every `HERDR_*` variable, so `herdr` works in the terminals that T3 Code opens. The command writes no log file, because the output holds a pairing token.

Show the session status:

```bash
tmux has-session -t agent-t3code && echo running
```

Read the output:

```bash
tmux capture-pane -p -J -S - -t agent-t3code
```

Find the pairing URL:

```bash
tmux capture-pane -p -J -S - -t agent-t3code | grep -iE 'pair|token'
```

To make a pairing URL for a second device, run the next command in the directory where the server started:

```bash
bash -c 'unset "${!HERDR_@}"; exec npx --yes t3@latest pair'
```

Stop the server:

```bash
tmux kill-session -t agent-t3code
```

If the session ends immediately after the start, run `npx --yes t3@latest serve` in a terminal to read the error.

Reattach to the session at any time:

```bash
tmux attach -t agent-t3code
```

The session survives a shell or SSH disconnect. Detach with `Ctrl-b d`.

## Mobile access over Tailscale

Tailscale is the supported path for reaching T3 Code from a phone, or from a remote sandbox with no published port. Start T3 Code [in tmux](#run-in-tmux), then run `agro tool setup t3-mobile enable`. The verb starts `tailscaled`, joins the tailnet, publishes T3 Code at `https://<machine>.<tailnet>.ts.net/` through Tailscale Serve, and prints a pairing QR code. Run `agro tool setup t3-mobile pair` to pair another device, `agro tool setup t3-mobile status` to show the tailnet state and the Serve mapping, and `agro tool setup t3-mobile disable` to remove the Serve mapping. Full prerequisites, the end-to-end recipe, and troubleshooting live at [Connecting → Mobile access over Tailscale](../connecting.md#mobile-access-over-tailscale).

## Revoking access

Two independent credentials exist. Revoke both when you retire a device.

```bash
t3 auth                            # issue, inspect, and revoke T3 sessions and pairing credentials
agro tool setup t3-mobile disable  # withdraw the Serve mapping
tailscale logout                   # sign this node out of the tailnet
```

Remove the device from the tailnet in the Tailscale admin console too; `tailscale logout` signs out the node, and the admin console deletes it.

## Sharing publicly

Tailscale is the **private** path and the supported mobile path. When you need a public preview URL for a reviewer outside your tailnet, use `/cloudflared 3773` instead. A Cloudflared tunnel is public bearer-URL exposure: anyone who holds the link reaches the port. See [Security considerations](../security-considerations.md).

## Tips

- T3 Code is a UI over the providers; installing T3 Code does **not** replace `claude` / `codex login` / `opencode auth login`. Authenticate the provider first, then start T3 Code.
- The hosted page at `https://app.t3.codes` is HTTPS, so it cannot talk to a plain-HTTP tailnet endpoint (mixed content). Use the `ts.net` HTTPS URL from `agro tool setup t3-mobile enable`, or the native mobile app.
- T3 Code uses Node's experimental SQLite at startup; the warning in the log is expected.

## Upstream documentation

- [`pingdotgg/t3code` on GitHub](https://github.com/pingdotgg/t3code)
- [T3 Code remote access](https://github.com/pingdotgg/t3code/blob/main/docs/user/remote-access.md)

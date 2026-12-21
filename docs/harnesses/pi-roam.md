---
title: "Pi Roam"
---

# Pi Roam

Pi Roam is a browser and multiplayer server for Pi. Pi Roam is in Alpha. AGRO installs the `pi-roam` binary with the upstream installer from `https://pi.dev/roam/install.sh` and bakes no Pi Roam binary into the sandbox image.

## Install

Pi Roam requires glibc Linux on `x64` or `arm64`. The install uses about `520M` in `~/.local/share/pi/install` for the bundled Node runtime, the Pi Roam build, and `pi-env`.

Run the install command on the host or inside the sandbox:

```bash
agro harness install pi-roam
```

The command runs the upstream installer as the `sandbox` user with `--yes --no-enroll`. The `--no-enroll` flag skips Radius enrollment and installs no machine agent. The installer places the runtime in `~/.local/share/pi/install` and links `~/.local/bin/pi-roam` in the persistent home volume.

Verify the install inside the sandbox:

```bash
pi-roam --version
agro harness status pi-roam
```

The `pi-roam --version` command prints `1.10.0`. See [Harnesses Overview](./overview.md#installing-a-harness) for host installs when no sandbox runs.

## Uninstall

Run the uninstall command on the host or inside the sandbox:

```bash
agro harness uninstall pi-roam
```

The command stops the running server and deletes `~/.local/bin/pi-roam` and `~/.local/share/pi/install`. Your Pi data in `~/.local/share/pi/pis` and settings in `~/.config/pi/server` stay on disk.

To delete both preserved directories, run the cleanup command inside the sandbox:

```bash
rm -rf ~/.local/share/pi/pis ~/.config/pi/server
```

## Running Pi Roam

By default, `pi-roam` self-daemonizes. Running `pi-roam` or `pi-roam start` inside the sandbox forks a background supervisor and server, prints the port and owner sign-in URL, and exits with code `0`.

Use these lifecycle commands inside the sandbox:

```bash
pi-roam             # start in the background (alias: pi-roam start)
pi-roam server      # run in the foreground
pi-roam status      # show running state, port, pid, and version
pi-roam list        # list Pis on this machine and their state
pi-roam paths       # print config, plugin, data, state, and cache paths
pi-roam restart     # stop, then start in the background
pi-roam stop        # stop the server
```

If you prefer foreground mode, run `pi-roam server` inside the named tmux session `agent-pi-roam` so the server survives a terminal disconnect:

```bash
tmux new-session -d -s agent-pi-roam 'pi-roam server'
```

## Remote access

Pi Roam binds to container loopback (`127.0.0.1:8799`) for the default Pi and publishes no host port. Other named Pis take a free port on `127.0.0.1` at first start and keep that port. Pass `--port <n>` to override the port.

Treat the owner sign-in URL as a secret. Do not paste the URL into issues, pull requests, logs, or chat.

Choose one remote access path:

- **VS Code or SSH port forwarding**: VS Code Attach-to-Container forwards container port `8799` to `localhost:8799` while attached. Over plain SSH to a sandbox with SSH enabled, forward loopback with `ssh -N -L 127.0.0.1:8799:127.0.0.1:8799 -p <sandbox-ssh-port> sandbox@<sandbox-ssh-endpoint>`.
- **Tailscale Serve**: For private HTTPS access from your own devices, run `tailscale serve --bg --https=443 http://127.0.0.1:8799` inside the sandbox after you join your tailnet. See [Connecting to the Sandbox](../connecting.md#mobile-access-over-tailscale).
- **Cloudflared tunnel**: For a temporary public link, run `/cloudflared 8799`. Warning: a Cloudflared tunnel is public bearer-URL exposure, so anyone who holds the link reaches port `8799`.
- **Opt-in Radius enrollment**: AGRO skips Radius at install time. To enroll the sandbox as a Radius machine, run the enrollment command inside the sandbox:

```bash
curl -fsSL https://pi.dev/roam/install.sh | sh -s -- --machine
```

## Egress and security

When `access.egress` is `"allowlist"` in `agro.json`, add these hosts to `access.egressAllow`:

- `pi.dev`
- `dl.earendil.com`
- `radius.pi.dev` (only when you opt in to Radius enrollment)

See [Security considerations → Egress allowlist](../security-considerations.md#8-egress-allowlist--enforced-opt-in).

> **Warning.** Pi Roam plugins and agents with "Work on This device" enabled run shell commands inside the sandbox as the `sandbox` user. AGRO's `.agro/hooks/` and `cc-safety-net` guards do not run inside Pi Roam. The Docker sandbox is the security boundary.

## Coexistence with Pi CLI

Pi CLI (`pi`) and Pi Roam (`pi-roam`) store their state in separate directories and coexist in the same sandbox:

| Surface | Pi CLI (`pi`) | Pi Roam (`pi-roam`) |
|---|---|---|
| Install tree | `~/.local/lib/node_modules/@earendil-works/pi-coding-agent` | `~/.local/share/pi/install/` |
| Data and state | `~/.pi/agent/` | `~/.local/share/pi/pis/` |
| Config | `.pi/settings.json` | `~/.config/pi/server/` |
| Plugins | `.pi/extensions/` | `~/.config/pi/plugins/` |

Pi Roam discovers skills from both `<project>/.pi/skills/` and `.agents/skills/` (project-local folders walked up to the `.git` root), plus user-global `~/.config/pi/skills/` and `~/.agents/skills/`. AGRO's `.agents/skills/` symlink works without extra setup.

## References

- [Pi Roam](https://pi.dev/roam)
- [Pi Roam documentation](https://docs.earendil.com/pi/latest/roam)
- [Pi CLI](./pi.md)
- [Connecting to the Sandbox](../connecting.md)
- [Security considerations](../security-considerations.md)

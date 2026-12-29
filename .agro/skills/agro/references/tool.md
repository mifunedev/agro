# tool

## Choose when

Use `agro tool` to install, inspect, or remove a tool other than an agent CLI.
Examples are a headless browser, a tunnel client, and the GitHub CLI.
For an agent CLI, use [harness](harness.md).
For the usage of an installed tool, use its skill, for example `/agent-browser`, `/cloudflared`, or `/herdr`.

## Where it runs

Both. On the host, `install` and `uninstall` act on the running sandbox. When no sandbox is reachable, `uninstall` acts on the host. Without `--host`, `install` asks before a host install, and a non-interactive `install` refuses.

- In the sandbox, the CLI installs each tool into `~/.local` in the persistent home volume. The install never rebuilds or restarts the sandbox.
- The sandbox image ships `gh` and `docker-cli`. In the sandbox, `install` refuses both tools.
- A host install needs Linux. With a reachable sandbox, `--host` selects the host only for a host-only tool.
- `gh`, `docker-engine`, and `desktop` are host-only tools. `uninstall` removes `gh` from the host and refuses `docker-engine` and `desktop`, which install as root.

## Subcommands

| Subcommand | Use |
|---|---|
| `agro tool list` | List the known tools and their state. |
| `agro tool status [name]` | Show the installed state and the version. |
| `agro tool install <name>` | Install a tool into the sandbox or on the host. |
| `agro tool uninstall <name>` | Remove a tool the same way that `install` installed it. |
| `agro tool setup t3-mobile <enable\|pair\|disable\|status>` | Set up T3 Code phone access on this machine. |

## Safety

- A large download asks first. Pass `--yes` only when the operator accepts the download.
- On the host, `uninstall` removes only what `install` recorded. Do not pass `--force` without operator authority.
- `uninstall` refuses a root-level tool. Report the manual removal steps that the refusal links.
- For `setup t3-mobile`, use [Connecting § Mobile access over Tailscale](../../../../docs/connecting.md#mobile-access-over-tailscale). `setup t3-mobile enable` joins the tailnet and publishes T3 Code.

## Owner

Installed help remains the authority. Run `agro tool --help` before you use a flag.
[Installation § Tools](../../../../docs/installation.md#tools) and [Installation § Host tools](../../../../docs/installation.md#host-tools) own the flags and the list of tools.
[T3 Code § Mobile access over Tailscale](../../../../docs/harnesses/t3code.md#mobile-access-over-tailscale) owns `setup t3-mobile`.

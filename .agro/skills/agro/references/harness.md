# harness

## Choose when

Use `agro harness` to install, inspect, or remove an agent CLI, for example `claude`, `codex`, `pi`, or `t3code`.
For another tool, use [tool](tool.md).
For the usage of a harness after the install, use the skill or the docs page that owns it, for example [T3 Code](../../../../docs/harnesses/t3code.md).

## Where it runs

Both. `install` and `uninstall` act on the running sandbox. When no sandbox is reachable, `uninstall` acts on the host. Without `--host`, `--workspace`, or `--path`, `install` asks before a host install, and a non-interactive `install` refuses.

- In the sandbox, the CLI installs the harness into `~/.local` in the persistent home volume. The install never rebuilds or restarts the sandbox.
- A host install needs an existing AGRO workspace and creates none. Run [workspace](workspace.md) `create` first. An on-demand harness, for example `t3code`, needs no install and no workspace.
- A reachable sandbox takes the install, even with `--host`, `--workspace`, or `--path`. `--workspace <name>` and `--path <dir>` select the host root.
- A host install records the root as `harnessRoot` in `~/.agro/config.json`. The node verbs on a brain read `harnessRoot`.

## Subcommands

| Subcommand | Use |
|---|---|
| `agro harness list` | List the known harnesses and their state. |
| `agro harness install <name>` | Install a harness into the sandbox or on the host. |
| `agro harness uninstall <name>` | Remove a harness the same way that `install` installed it. |
| `agro harness status [name]` | Show the installed state. |

## Safety

- On the host, `uninstall` removes only the harness that `install` recorded. Do not pass `--force` without operator authority.
- After the install, the harness needs a sign-in. The sign-in uses operator credentials, so ask the operator to run the step that [Harnesses Overview § Authentication](../../../../docs/harnesses/overview.md#authentication) names.

## Owner

Installed help remains the authority. Run `agro harness --help` before you use a flag.
[Harnesses Overview](../../../../docs/harnesses/overview.md) owns the flags, the harness list, and the update and removal steps.

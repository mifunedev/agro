# workspace

## Choose when

Use `agro workspace` to create or list a host workspace.
A host workspace is an AGRO checkout under `~/.agro/workspaces/<name>`. A harness on the host reads its control plane: `AGENTS.md`, `.agro/skills/`, the hooks, and the task state.
Create a host workspace before a host install of a harness. See [harness](harness.md).
For a parallel checkout of a branch, use `/worktrees`, not a workspace.

## Where it runs

Host. The verb clones from GitHub and needs no sandbox.

## Subcommands

| Subcommand | Use |
|---|---|
| `agro workspace create [<name>] [--ref <ref>]` | Clone the AGRO repository into a registry entry. |
| `agro workspace list` | List every host workspace. The list marks the recorded root. |

- The implicit name is `harness`. `--path <dir>` creates the workspace outside the registry. `list` omits a workspace that `--path` created.
- `create` reuses an existing checkout and does not change its ref.
- `create` records no default. Only `agro harness install` on the host records the root as `harnessRoot`.

## Safety

- `agro workspace` has no remove subcommand. Do not delete a workspace folder without operator authority.

## Owner

Installed help remains the authority. Run `agro workspace --help` before you use a flag.
[Host workspaces](../../../../docs/lifecycle-commands.md#host-workspaces-agro-workspace) owns the flags and the name rule.

# Manual review: US-007

- Date: 2026-12-24 (21:47 UTC).
- Branch: `feat/1842-node-user`.
- Commit: `317793cbe00a4d87e22835eeb380d9dabcf4d828`.
- Execution location: the sandbox, in the worktree `/home/sandbox/harness/.worktrees/task/node-user-mifunetu`.

Each command runs from the worktree root with stdin from `/dev/null`. Each environment value is inline on the command. The review wrote no env file. Each block shows the observed output. The exit status follows each block.

## Build

`pnpm run build:harness` exits 0. The build writes `.agro/cli/dist/agro.js` (553.7kb).

## Help

```console
$ node .agro/cli/dist/agro.js node shell --help
agro node shell — Open a shell in the running sandbox container

Usage:
  agro node shell [name]

Runs `docker exec -it -u <user> <container> zsh`. <user> is the node user from
the container label `agro.node.user`. A node without the label is reached as
`sandbox`. [name] is a registry entry
under ~/.agro/sandboxes/ or a node from `agro node list`; with exactly one
registered sandbox, or from inside a checkout a sandbox was created for, it can be
omitted. The container is the
entry's own name, or "agro" when the entry sets none. Exits with docker's
exit code.

When [name] is not a registered sandbox, `agro node shell` looks up the hands of
every provider, as `agro node list` does, and runs `ssh -t <user>@<host> zsh -l`
on the one hand with that name. When the hand has no zsh, it runs the login shell
of the user with `-l` instead. A name that matches a sandbox and a hand, or
hands of two providers, is ambiguous and exits 1.
```

Exit status: 0.

The help names the label user: `-u <user>`, where `<user>` comes from the container label `agro.node.user`, and `sandbox` for a node without the label. Commit `67adc251` made this change. This output is from a rebuild at `a2650184a67f10590c9fcfbc23b4a2bf5e458756` (2026-12-24 21:50 UTC). `pnpm run build:harness` exits 0 and writes `.agro/cli/dist/agro.js` (553.8kb).

`node .agro/cli/dist/agro.js node create --help` prints the full `agro node` help (371 lines). Exit status: 0. These lines name the node user:

```text
`create` runs the mifunetu image of this CLI version, installs agro in the
hand, and prints its name, status, spec, and SSH host. The brain public key
goes to /etc/ssh/agro_authorized_keys/<user> in the hand. The user is the
agro.node.user label of the image, or sandbox for an image without the
label. `create` writes the user to the agro.node.user label of the
container.
```

```text
For docker hands, it connects to <user>@<container name> or <user>@127.0.0.1
on the published port in a login shell. The user is the agro.node.user label
of the container, or sandbox for an older node without the label.
```

## Compose resolution for an absent image

The wrapper reads the image from `AGRO_SANDBOX_IMAGE` and the pull policy from `AGRO_PULL_POLICY`. The random image is `ghcr.io/mifunedev/agro-nonexistent-11905:none`.

```console
$ docker image inspect --format '{{.Id}}' ghcr.io/mifunedev/agro-nonexistent-11905:none
```

Exit status: 1. The image is not present locally.

```console
$ AGRO_SANDBOX_IMAGE=ghcr.io/mifunedev/agro-nonexistent-11905:none AGRO_PULL_POLICY=never .agro/scripts/docker-compose.sh --print-argv config
note: non-secret config comes from agro.json via `agro`; this direct run uses only .devcontainer/.env and the compose-file defaults
AGRO_NODE_HOME=/home/mifune
docker
compose
-f
/home/sandbox/harness/.worktrees/task/node-user-mifunetu/.devcontainer/docker-compose.yml
config
```

Exit status: 0.

The next command filters the config output to the image, pull policy, and mount lines. The filter keeps environment values out of the transcript.

```console
$ AGRO_SANDBOX_IMAGE=ghcr.io/mifunedev/agro-nonexistent-11905:none AGRO_PULL_POLICY=never .agro/scripts/docker-compose.sh config | grep -nE '^\s*(image|pull_policy|target|source|type):|^  [a-z_-]+:$|^    volumes:'
note: non-secret config comes from agro.json via `agro`; this direct run uses only .devcontainer/.env and the compose-file defaults
3:  sandbox:
22:    image: ghcr.io/mifunedev/agro-nonexistent-11905:none
26:    pull_policy: never
28:    volumes:
30:        source: workspace
31:        target: /home/mifune
34:        source: /home/sandbox/harness/.worktrees/task/node-user-mifunetu
35:        target: /home/mifune/harness
```

Exit status: 0 (the wrapper). The resolved home is `AGRO_NODE_HOME=/home/mifune`. The volume `workspace` mounts at `/home/mifune`. The repository mounts at `/home/mifune/harness`.

## Docker state before and after

The review ran these three commands before the build and again after the compose commands. Each command exits 0 both times.

```console
$ docker ps -a --format '{{.Names}}'
$ docker volume ls --format '{{.Name}}'
$ docker image ls --format '{{.Repository}}:{{.Tag}}'
```

| List | Before | After | `diff` of sorted lists | Names with `11905` |
|---|---|---|---|---|
| Containers | 4 | 4 | empty, exit 0 | 0 |
| Volumes | 102 | 102 | empty, exit 0 | 0 |
| Images | 12 | 12 | empty, exit 0 | 0 |

## Result

- The built `agro node create --help` names the `agro.node.user` label as the source of the hand user.
- The built `agro node shell --help` names the `agro.node.user` label user as `-u <user>`, with `sandbox` for a node without the label (fix `67adc251`).
- An absent image with `AGRO_PULL_POLICY=never` resolves to `AGRO_NODE_HOME=/home/mifune`. The bind-mount targets are `/home/mifune` and `/home/mifune/harness`.
- The review created no container, no volume, and no image. The review pulled nothing and touched no existing node.

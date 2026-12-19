# destroy-safety manual review (US-005)

Head: `34b54db2516de0de8b6557116a8a6d65e5192725` (`task: accept US-004`), branch `feat/1802-destroy-safety`.
Location: sandbox, execution directory `.worktrees/task/destroy-safety`.

## Containers before

```console
$ docker ps -a --filter name=agro-hand- --format '{{.Names}}'
agro-hand-mifune
$ echo "exit=$?"
exit=0
```

## Build

Excerpt: the last lines of the build output.

```console
$ pnpm build:harness
  dist/agro.js  536.9kb

⚡ Done in 23ms
$ echo "exit=$?"
exit=0
```

## Help: node destroy

`node destroy --help` prints the alias help. Excerpt: the usage line and the alias paragraph.

```console
$ node .agro/cli/dist/agro.js node destroy --help
agro node destroy — Remove the sandbox and wipe its named volumes

Usage:
  agro node destroy <name> [--keep-volume] [--yes|-y] [--provider <provider>] [--operator]

...

`agro node destroy <name>` is an alias. When <name> has a registry entry under
~/.agro/sandboxes/, it runs `agro destroy <name>` with --keep-volume and
--yes or -y. Every other name runs `agro hands destroy` with the same
arguments. --provider or --operator always runs `agro hands destroy`. The
hands destroy asks for the typed name of a docker brain and takes
--keep-volume for a docker brain only.
...
$ echo "exit=$?"
exit=0
```

## Help: node

The `node` help holds the usage line and the destroy, recreate, brain move, and guards paragraphs. Excerpt.

```console
$ node .agro/cli/dist/agro.js node --help
...
  agro node destroy <name> [--yes] [--keep-volume]
...
`destroy` runs `docker rm -f`, also removes the hand volume, and asks for
confirmation unless --yes is given.
For a brain, `destroy` asks for the typed brain name instead, and
`docker volume rm` removes its home volume. Without a terminal, it exits 1
unless --yes is given. --keep-volume keeps the home volume of a brain and
applies to no other node. --disposable, --profile, --docker,
...
`recreate` replaces the container of a docker hand with a container from
the current `docker run` spec. The hand keeps its name, image, volume,
spec, CPU and memory limits, network mode, and run state. First it runs `docker diff` on the old
container and lists each changed path outside /home/sandbox, except the paths
that the start script, the --init mount point, and SSH login records write.
With such paths, `recreate` exits 1 and changes nothing.
`--discard-container-changes` lists the paths and then recreates the hand.
`recreate` renames the old container to agro-hand-<name>-recreate-old,
starts the new container, and waits for sshd. On success it removes the old
container. On failure it removes the new container and restores the old one.
After an interrupted recreate, `recreate <name>` renames that backup back.
It never removes the hand volume. It refuses a paused hand. `recreate` and
`--discard-container-changes` apply only to docker hands.
The host recreates a hand of either mode, and the new container keeps the
mode of the old one. A brain in a container recreates only a hand of its
own mode.
...
files stay. To move an agro-sbx brain to mifunetu, run on the host:
`agro node destroy <old> --keep-volume`, then
`agro node create --provider docker --name <old> --profile brain --volume <old>_workspace`,
then `agro shell <old>`. The container is agro-hand-<old>. `agro node destroy`
of a hand on such a volume removes the container and keeps the volume.
...
Guards: no verb touches a container without the agro.hand=1 label or the
brain container. A brain in a container reaches the hand by its container
name on the agro-hands network. The provider connects the brain container
to that network. Another brain reaches the hand on a port of 127.0.0.1 and
needs a local Docker endpoint. `exec` and `fetch` refuse a hand that a brain in
the other mode created. A brain container needs a user-defined network that is
not internal.
`create` refuses the default bridge and internal networks. The verbs
refuse a brain container with a custom host name.
Only the host creates, recreates to, or destroys a docker brain. Inside a
brain, where /etc/mifunetu-contract and the Docker socket exist,
`create --profile brain`, `recreate --docker-socket`, `recreate` of a brain,
and `destroy` of a brain exit 1 before any change.
...
$ echo "exit=$?"
exit=0
```

## Missing name with --keep-volume

The name comes from `date +%s` (`1797642453`). Docker shows no container of that name before the run.

```console
$ docker ps -a --filter name=agro-hand-agro-e7-missing-1797642453 --format '{{.Names}}'
$ echo "exit=$?"
exit=0
$ node .agro/cli/dist/agro.js node destroy agro-e7-missing-1797642453 --keep-volume --yes
agro node destroy: --keep-volume applies only to a docker brain
$ echo "exit=$?"
exit=1
```

## Banner hand line

`T` is a new `mktemp -d` directory. It holds `etc/ssh/sshd_config.d/agro.conf`, a fake home with `.agro/workspaces/harness/.git` and `.local/share/agro/harnesses/claude.installed`, and an executable `bin/agro` that exits 0. The banner runs only in an interactive shell, so the run uses `sh -i -c`.

```console
$ T=$(mktemp -d)
$ echo "T=$T"
T=/tmp/tmp.BvgaIz7TpF
$ mkdir -p "$T/etc/ssh/sshd_config.d" "$T/home/.agro/workspaces/harness/.git" "$T/home/.local/share/agro/harnesses" "$T/bin"
$ : > "$T/etc/ssh/sshd_config.d/agro.conf"
$ : > "$T/home/.local/share/agro/harnesses/claude.installed"
$ printf '#!/bin/sh\nexit 0\n' > "$T/bin/agro" && chmod +x "$T/bin/agro"
$ MIFUNETU_ROOT=$T HOME=$T/home SANDBOX_NETWORK=agro-hands SANDBOX_NAME=alpha SANDBOX_VOLUME=agro-hand-alpha PATH=$T/bin:$PATH sh -i -c '. ./.devcontainer/mifunetu/tier-banner.sh'
sh: 0: can't access tty; job control turned off
name: alpha
profile: hand
volume: agro-hand-alpha → /home/sandbox (persists across recreate)
next: agro node recreate alpha --docker-socket (on the host)
$ echo "exit=$?"
exit=0
$ rm -rf /tmp/tmp.BvgaIz7TpF
$ test -e /tmp/tmp.BvgaIz7TpF
$ echo "exit=$?"
exit=1
```

## Containers after

```console
$ docker ps -a --filter name=agro-hand- --format '{{.Names}}'
agro-hand-mifune
$ echo "exit=$?"
exit=0
```

The lists before and after are identical. The review created no container, no volume, no network, and no brain.

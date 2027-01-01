# The sandbox images

Each release publishes two images:

| Image | Runs |
|---|---|
| `ghcr.io/mifunedev/mifunetu:<X.Y.Z>` | each docker node: base, hand, and brain |
| `ghcr.io/mifunedev/agro:<X.Y.Z>` | VM image mode, and each registry sandbox (`agro-sbx-*`) before its move to `mifunetu` |

A node gets its profile from `agro node create --profile`, not from the image.
See [Lifecycle commands → Profiles](lifecycle-commands.md#profiles). To create a
brain, run `agro node create` on the host:

```bash
agro node create --provider docker --name <name> --profile brain
agro node shell <name>   # attach as the node user
```

## The mifunetu image

The job `publish-image` builds the image from the release commit. The script
`.agro/scripts/mifunetu-smoke.sh` tests the image before any push:

```
ghcr.io/mifunedev/mifunetu:<X.Y.Z>     # one immutable tag per release
ghcr.io/mifunedev/mifunetu:sha-<sha>   # the release commit
```

The image has no `latest` tag. After the first push, a new GHCR package is
private. Until the operator makes the package public, an anonymous pull fails.
`agro node create` runs the tag of the CLI version.

The image holds Node 24 on Debian Trixie slim and the general tools: the apt
tool set, `gh`, the Docker CLI with the Compose plugin, `hadolint`, `uv`, and
pnpm. The pin `corepack prepare pnpm@<version>` in `.devcontainer/Dockerfile`
sets the pnpm version. The image holds no agro, no bun, and no
`cc-safety-net`. The image also holds these files:

| File | Purpose |
|---|---|
| `/etc/mifunetu-contract` | the baselayer contract of the image; see [NEEDS-IMAGE](lifecycle-commands.md#needs-image-a-release-that-needs-a-new-image) |
| `/etc/profile.d/mifunetu-tier.sh` | the login banner: the node name, the profile, the home volume or the host folder, and the next step |
| `/etc/zsh/mifunetu.zshrc` | the image `zsh` default: a colored prompt with the user, the node name, the path, and the git branch, and colored `ls` and `grep` output |

A user `~/.zshrc` overrides the image `zsh` default.

The image runs as user `mifune` with uid 1000. The label `agro.node.user`
names that user. The start directory is
`/home/mifune`, and the default command is `/bin/bash -l`. The image keeps
the symlink `/home/sandbox -> /home/mifune` for one release. See
[the node user](lifecycle-commands.md#the-node-user-mifune-and-sandbox).
`sudo` in the
image asks for a password. User `mifune` has no password. To install system
packages, start the container with `docker run --user root`. The image ships
no SSH host keys. Before you start `sshd`, run `ssh-keygen -A` as root.

## Run a sandbox

To run the image as a managed node, run
`agro node create --provider docker --name <name> --profile base`. To run the
image without `agro`, start the image with `docker run`, and put
`/home/mifune` on a named volume:

```bash
docker run -it --init --name <name> \
  -e SANDBOX_NAME=<name> -e SANDBOX_VOLUME=<name>-home \
  -v <name>-home:/home/mifune \
  ghcr.io/mifunedev/mifunetu:<X.Y.Z>
```

Without the `/home/mifune` volume, a container removal deletes every login and
every edit. The banner prints `profile: base`. `agro node list` does not show
this container. A hand also needs `sshd` and the `agro` CLI. Only
`agro node create` creates a hand. See
[Lifecycle commands → Docker hands](lifecycle-commands.md#docker-hands).

## The agro image

The agro image builds `FROM` the `mifunetu` stage of `.devcontainer/Dockerfile`.
The release publishes `ghcr.io/mifunedev/agro:<X.Y.Z>` and moves
`ghcr.io/mifunedev/agro:latest` to the newest release. No `agro` verb creates
a new docker node from the agro image. The image stays for two uses:

- VM image mode. The image `CMD` is `/sbin/init`. A VM that boots the image
  runs systemd as PID 1, and systemd runs `agro-bootstrap.service`. Issue
  [#1755](https://github.com/mifunedev/agro/issues/1755) tracks the end of
  life of the image.
- A registry sandbox that existed before the docker profiles. `agro node shell`,
  `agro restart`, `agro node destroy`, and `agro compose config` act on the
  sandbox. The fields `image.ref`, `image.mode`, and `image.pullPolicy` are in
  [Configuration → Prebuilt image](configuration.md#prebuilt-image).

In a registry sandbox, Compose init is PID 1. On each boot, Compose init
starts `sandbox-main.sh`, which runs `entrypoint.sh` once. When
`entrypoint.sh` fails, the container stays up for recovery, and the
healthcheck reports the container as unhealthy. To read the bootstrap log,
run `docker logs <name>` on the host.

To move a registry sandbox to a docker node with the profile `base`, `hand`, or
`brain`, follow [Move a legacy sandbox to an agro node](node-migration.md).
The procedure copies the home into a new host folder or keeps the home volume.

## VS Code

Attach VS Code to a running node. *Reopen in Container* applies no overlays.
See
[Lifecycle commands](lifecycle-commands.md#vs-code-reopen-in-container-applies-no-overlays)
and [Connecting to the sandbox](connecting.md).

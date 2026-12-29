---
title: "Installation"
---

# Installation

This page owns the `agro` CLI install, the PATH rules, the host tools, and the
persistent storage of a sandbox. The verb reference is in
[Lifecycle commands](lifecycle-commands.md).

You do not clone AGRO onto your host. You install the CLI, create a sandbox, and
work inside it. The CLI writes a registry entry under `~/.agro/sandboxes/<name>/`.
`agro vendor` also writes `.agro/` into a checkout. The CLI writes no
other file.

## Prerequisites

| Dependency | Required for | Install |
|---|---|---|
| Docker with the Compose plugin | The sandbox | [docs.docker.com/get-docker](https://docs.docker.com/get-docker/) |
| Git | `agro vendor --from-remote` and `agro workspace create` | [git-scm.com](https://git-scm.com/) |
| Node.js ≥ 22 (24 recommended) | The `agro` CLI | [nodejs.org](https://nodejs.org/), or let `install.sh` install fnm and Node 24 |

The host needs nothing else. pnpm, Python, and every agent CLI run inside the
sandbox.

## Get the CLI: `agro`

With Node.js ≥ 22 on the host, install the npm package
[`@mifune/agro`](https://www.npmjs.com/package/@mifune/agro):

```bash
npm install -g @mifune/agro          # puts `agro` on your PATH
npx @mifune/agro node create --provider docker --profile brain   # or run it without a global install
```

npm does not install Node. Without Node, use `install.sh`. The script downloads
the prebuilt `agro` file from the latest GitHub release into `~/.local/bin/agro`.
It clones nothing and builds nothing. When Node.js ≥ 22 is missing, the script
offers to install fnm and Node 24:

```bash
curl -fsSL https://mifune.dev/install.sh | bash
```

Every GitHub release also attaches the same installer at
`https://github.com/mifunedev/agro/releases/latest/download/install.sh`. For a
specific version, use `https://github.com/mifunedev/agro/releases/download/vX.Y.Z/install.sh`.

The fnm install needs `unzip`. When `unzip` is missing, `install.sh` adds `unzip`
through `apt-get` as root or with passwordless `sudo`. Otherwise, the script
exits with a message that names `unzip`.

To review the script before it runs:

```bash
curl -fsSL -o install.sh https://mifune.dev/install.sh
# Read install.sh, then:
bash install.sh
```

`source <(curl -fsSL https://mifune.dev/install.sh)` installs `agro` and puts
it on the PATH of the current shell. After the piped form, run
`export PATH="$HOME/.local/bin:$PATH"` to do the same.

![The editor terminal runs agro --version and prints the installed version.](img/installation-version.png)
Callouts: 1 is the command. 2 is the installed version.

`install.sh` reads these options:

| Option | Effect |
|---|---|
| `AGRO_BIN_DIR=<dir>` | Install location. Default: `~/.local/bin`. |
| `AGRO_JS_URL=<url>` | URL of the prebuilt `agro` file. |
| `AGRO_GITHUB_REPO=<owner>/<repo>` | Repository whose latest release hosts the file. Default: `mifunedev/agro`. |
| `AGRO_FNM_VERSION=<tag>` | fnm release tag for the Node install. Default: `v1.39.0`. |
| `FNM_DIR=<dir>` | Directory of fnm and its Node versions. Default: `~/.local/share/fnm`. |
| `AGRO_ASSUME_YES=1`, `--yes` | Accept the Node install prompt. |
| `--no` | Decline the Node install prompt. |

The script has no source-build fallback, so it reads no ref option.

Upgrade the CLI with `agro self-upgrade`. The alias is `agro update`. The upgrade
uses the mechanism that installed the running file and changes no project file.
`agro self-upgrade` refuses an npm install outside the global npm prefix, a
symbolic link, a file in a directory without write access, and a lower release
version.
See [Lifecycle commands → `agro self-upgrade`](lifecycle-commands.md#upgrading-the-cli-agro-self-upgrade).

### Package and PATH rules

- `@mifune/agro` ships one executable, `agro`.
- An npm install and an `install.sh` install can coexist. `agro self-upgrade`
  upgrades the running install.
- The CLI reads only AGRO state: `~/.agro/`, the `.agro/` control plane,
  `agro.json`, and `AGRO_*` variables.

### Non-interactive shells

A login shell reads the PATH line that `install.sh` adds to your profile. A
cron job, a systemd unit, cloud-init, and `ssh host cmd` do not. In those
contexts, run `agro` by its absolute path, for example
`/home/<user>/.local/bin/agro --version`.

When `node` resolves under `$FNM_DIR`, `install.sh` links that Node to
`~/.local/share/agro/node` and sets the shebang of `agro` to that link. `agro`
then runs without fnm on PATH. `agro self-upgrade` keeps that shebang. A host
with an existing nvm Node keeps that Node and its pin.

## Create the sandbox

Run `agro node create --provider docker --profile brain` on the host:

```bash
agro node create --provider docker --name <name> --profile brain
agro node shell <name>
```

Then run `agro workspace create` and `agro harness install <harness>` in the
brain. The images are in [The sandbox images](deployment-prebuilt-image.md).

Check the sandbox health from the host:

```bash
agro node list
docker inspect --format '{{json .State.Health}}' <name>
```

A healthy sandbox has the `/run/agro/bootstrap.ready` file.
To find the failing check, run
`bash ~/harness/.agro/scripts/sandbox-healthcheck.sh` in the sandbox.

Then continue with the [Quickstart](quickstart.md#3-enter-the-sandbox).

## Equip an existing repo

`agro vendor` writes the `.agro/` control plane into the current directory:

```bash
cd <your-project>
agro vendor                            # from the CLI's bundled payload
agro vendor --from-remote --ref v0.6.0 # or from a pinned public ref
agro vendor --from <local-checkout>    # or from a local checkout, offline
```

The same command equips an empty directory and upgrades an equipped one. It
writes no `agro.json`, `.env`, `AGENTS.md`, `.gitignore`, `.devcontainer/`, or
provider directory, and it never prompts. `--from-remote` uses public HTTPS only.

The source `.agro/manifest.json` has a `retire` list of globs. Before the copy
step, `agro vendor` deletes each target `.agro/` file that a `retire` glob
matches, local edits included. The deletion skips each file that the manifest
`exclude` list matches, and `agro vendor` keeps each file that the source still
ships. Each `retire` entry must start with a named folder or file. If an entry
starts with a wildcard or holds a `.` or `..` segment, `agro vendor` prints an
error, deletes no file, and copies no file. `agro vendor` prints
`remove <path>` for each deleted file. With `--dry-run`, `agro vendor` prints `[dry-run] remove <path>` and
deletes no file. The `retire` step runs on each `agro vendor` run. When the
version is equal, `agro vendor` runs only the `retire` step and copies no file.
The `retire` matches inside `.agro/` are the only deletions.

Flags are in [Lifecycle commands → `agro vendor`](lifecycle-commands.md#equipping-a-checkout-agro-vendor).

## What's installed

The image is Debian Trixie (slim). The node user `mifune` is in sudoers with
`ALL=(ALL) ALL`, so `sudo` asks for the password. The password is the
`SANDBOX_PASSWORD` secret. Run `agro secret get SANDBOX_PASSWORD` to read the
value.

### Agent CLIs

The image contains no agent CLI. Nothing installs one at boot. Run
`agro harness install <id>` to install one into `~/.local`, inside the
home. Run `agro harness list` for every id. The installer pins every download
and verifies its checksum. If AGRO installed the harness, the command runs the
install command again and installs the latest version.
`agro node destroy <name>` removes a home volume and every install in it. The
command keeps [a home in a host folder](lifecycle-commands.md#the-home-of-a-docker-node). See the
[harnesses overview](harnesses/overview.md).

`.zshrc` sets these aliases:

```
claude  → claude --dangerously-skip-permissions
codex   → codex --dangerously-bypass-approvals-and-sandbox
agy     → agy --dangerously-skip-permissions
```

### Tools

`agro tool list` shows every tool and its state. `herdr`, `cloudflared`,
`agent-browser`, `tailscale`, `code-server`, `ffmpeg`, `aws`,
and `gws` are optional, installable tools:
`agro tool install <name>` puts a pinned, checksum-verified binary into
`~/.local`. The image ships `gh` and `docker-cli`. In the sandbox,
`agro tool install` refuses both tools. On the host, with or
without a sandbox, `agro tool install gh --host` installs `gh`.
`agro tool install agent-browser` downloads
about 1 GB, so it asks first. `--yes` accepts in a non-interactive run.

The Docker CLI reaches the host daemon only when `access.dockerSocket` is `true`.
That setting applies the `.devcontainer/docker-compose.docker-sock.yml` overlay.
See [Security considerations](security-considerations.md).

When `agro tool install tailscale` installs into the sandbox, it installs the
binaries and starts `tailscaled` through `.agro/scripts/tailscaled.sh`. Each
container boot starts `tailscaled` again. A host install (`--host`) installs the
binaries only and does not start `tailscaled`. Nothing runs `tailscale up` for you. Run `tailscale up` to join a tailnet.
The install resolves the latest stable Tailscale release at install time. It
checks the tarball against the SHA-256 that Tailscale publishes next to it, over
HTTPS. The checksum finds a corrupt or truncated download. The checksum does not
protect against a compromised download origin. When the version or the checksum does not
resolve, a fresh install stops with an error. Run `agro tool install tailscale`
again to update Tailscale. Then restart `tailscaled` to run the new version. If
the latest version does not resolve, a rerun keeps the installed Tailscale. If
the installed Tailscale is newer than the latest stable release, a rerun keeps it.
See [Connecting → Mobile access over Tailscale](connecting.md#mobile-access-over-tailscale).

`agro tool install ffmpeg` installs `ffmpeg` and `ffprobe`. If `ffmpeg` has no
`libx264` encoder, the install fails.

The image also ships Node.js 24, pnpm, uv, git, tmux, jq, ripgrep, curl, wget,
lsof, htop, telnet, nano, openssh-client, unzip, and libatomic1.

#### AWS CLI and Google Workspace CLI

Run `agro tool install aws` for AWS CLI v2 `2.40.1`.
Run `agro tool install gws` for Google Workspace CLI `0.22.5`.
Both installers use pinned official archives with SHA-256 verification.
Both support Debian Linux `amd64` (`x86_64`) and `arm64` (`aarch64`) only.
Neither installer uses `sudo`.

Both installers use `${NPM_USER_PREFIX:-$HOME/.local}` as the prefix.
AWS requires `unzip` and a prefix without whitespace.
The sandbox includes `unzip`; host users must supply it before installation.
AWS stores its bundle in `<prefix>/lib/aws-cli`.
Its launchers are `<prefix>/bin/aws` and `<prefix>/bin/aws_completer`.
Google Workspace CLI installs `<prefix>/bin/gws`.

Installation does not authenticate either tool or provision credentials.
For authentication, follow the upstream
[AWS configuration and login guide](https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-configure.html)
and [Google Workspace CLI authentication guide](https://github.com/googleworkspace/cli/tree/v0.22.5#authentication).
Cloud and API use are outside these installation instructions.

Run `agro tool uninstall aws` or `agro tool uninstall gws` to remove the managed installation.
Removal deletes only the managed binaries and AWS bundle.
Removal preserves `~/.aws` and Google configuration and credentials.

### Host tools

When no sandbox is reachable, `agro tool install` and `agro tool uninstall` act
on the host. When a sandbox runs, `agro tool install gh --host` and
`agro tool uninstall gh` also act on the host. When neither the current
directory nor a parent directory contains `.agro/`, `agro tool install` and
`agro tool uninstall` act only on the host. A host install needs Linux, because
every installer is Debian-specific. A host install needs no AGRO workspace and no git checkout. The
install runs from the home directory and puts user-level tools into `~/.local`.
The install records the id under `hostTools` in `~/.agro/config.json`.
`agro tool uninstall` removes only a recorded id. `--force` removes from
`~/.local` without a record.
On the host, when a baked-in tool has a host installer, `agro tool list` shows
KIND `installable` for that tool. Otherwise, `agro tool list` shows KIND `system`. For example, `gh` shows `installable` and `docker-cli` shows `system`.

| Tool | Host install | Level | Sandbox |
|------|--------------|-------|---------|
| `agent-browser`, `herdr`, `cloudflared`, `ffmpeg` | pinned binary in `~/.local` | invoking user | installs into `~/.local` |
| `tailscale` | latest stable binaries in `~/.local`, checked against the SHA-256 published next to the tarball; a rerun updates them | invoking user | installs into `~/.local` |
| `code-server` | pinned release in `~/.local/lib/code-server-<version>` | invoking user | installs into `~/.local` |
| `aws` | pinned AWS CLI v2 bundle and launchers in the user prefix; requires `unzip` | invoking user | same layout; includes `unzip` |
| `gws` | pinned Google Workspace CLI binary in `<prefix>/bin/gws` | invoking user | same layout |
| `gh` | pinned binary in `~/.local` | invoking user | refused; the image ships `gh` |
| `docker-engine` | Docker Engine and Compose from Docker's apt repository; adds you to the `docker` group | root | refused; names `access.dockerSocket` |
| `desktop` | XFCE, XRDP, and system Tailscale; serves TCP 3389 only through Tailscale | root | refused |

On the host, `agent-browser` uses the first Chromium-family browser it finds.
Set `AGENT_BROWSER_EXECUTABLE_PATH` to choose one. When the host has no such
browser, the install downloads Chrome for Testing into
`~/.agent-browser/browsers`. The download gate quotes `~400 MB`. When you are
root or `sudo -n true` succeeds, the install also installs the shared libraries
that Chrome needs. The install then opens `about:blank` in headless Chrome.
When Chrome does not launch, the install exits 1. Without root or passwordless
`sudo`, it also prints the command that installs the libraries.
Ubuntu 23.10 and later restrict unprivileged user namespaces with AppArmor,
and the downloaded Chrome needs them for its sandbox. When
`kernel.apparmor_restrict_unprivileged_userns` is `1`, the install writes the
AppArmor profile `/etc/apparmor.d/agro-agent-browser` and loads it with
`apparmor_parser -r`. The profile applies only to
`~/.agent-browser/browsers/*/chrome`. This step needs root or passwordless
`sudo`. Without them, the install prints the commands that add the profile.
The install never disables the Chrome sandbox.
`agro tool uninstall agent-browser` removes the binary and
`~/.agent-browser/browsers`, and keeps the other files in `~/.agent-browser`.

A root-level install runs through `sudo -n` when you are not root. When
`sudo -n true` fails, the command exits 1, changes nothing, and names
passwordless `sudo`. Install a root-level tool with `--host`:

```bash
agro tool install docker-engine --host   # then log in again for the docker group
agro tool install desktop --host
```

When `agro tool setup t3-mobile enable` already installed `agro-tailscaled.service`,
the desktop install uses that daemon and installs no second Tailscale daemon.

To use the desktop:

1. Run `sudo tailscale up`, and sign in to your tailnet.
2. Run `sudo passwd <user>` to set the XRDP password.
3. Connect an RDP client to `<tailscale-ip>:3389`. `tailscale ip -4` prints the
   address.

#### Remove a root-level tool

`agro tool uninstall` refuses `docker-engine` and `desktop`, because other
software can depend on their packages. Remove each tool by hand on the host.

To remove `docker-engine`:

1. Remove the packages, the apt repository, and the group membership:

   ```bash
   sudo apt-get purge -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo rm -f /etc/apt/sources.list.d/docker.list /etc/apt/keyrings/docker.asc
   sudo apt-get update
   sudo gpasswd -d "$USER" docker
   ```

2. **Warning:** the next command deletes every image, container, and volume on
   the host. To keep that data, skip this step.

   ```bash
   sudo rm -rf /var/lib/docker /var/lib/containerd
   ```

To remove `desktop`:

1. Run the commands below in their order. The first command stops XRDP before
   the firewall rule goes, so TCP 3389 stays closed. When the table
   `inet agro_xrdp` does not exist, `nft` exits 1; continue.

   ```bash
   sudo systemctl disable --now xrdp
   sudo apt-get purge -y xrdp xorgxrdp xfce4 xfce4-goodies
   sudo apt-get autoremove
   sudo rm -f /etc/systemd/system/xrdp.service.d/agro-tailscale-only.conf /etc/xrdp/agro-tailscale-only.nft
   sudo systemctl daemon-reload
   sudo nft delete table inet agro_xrdp
   rm -f ~/.xsession
   ```

   Read the list that `apt-get autoremove` prints. Confirm only when it holds no
   package that you use.

2. **Warning:** if Tailscale was on the host before the desktop install, keep Tailscale and stop here.
   If you connect over Tailscale, the next commands end that connection.

   ```bash
   sudo systemctl disable --now tailscaled
   sudo apt-get purge -y tailscale
   sudo rm -f /etc/apt/sources.list.d/tailscale.list /usr/share/keyrings/tailscale-archive-keyring.gpg
   sudo apt-get update
   ```

## Persistent storage

One mount at `/home/mifune` holds every agent login, the GitHub CLI token, the
SSH keys, shell history, and every install. For a new docker
node on the host, the mount is the host folder `~/.agro/workspaces/<name>` by
default. `agro node create --volume` selects another folder or a volume. See
[The home of a docker node](lifecycle-commands.md#the-home-of-a-docker-node). For a
registry sandbox, the default mount is the Docker named volume
`<name>_workspace`.

To keep the home of a registry sandbox at a host path, set `storage.homePath`:

```bash
agro config set --sandbox <name> storage.homePath /srv/agro-home
```

Use a dedicated, empty directory. The sandbox takes ownership of every file in
it. Never use your host `$HOME`. After `<name>_workspace` exists,
`agro config set storage.homePath` refuses, because the next start would orphan
every file in that volume. `--force` overrides the refusal.

The workspace at `/home/mifune/harness` is inside that mount. A checkout
bind replaces it with your checkout.

A sandbox from before the user `mifune` keeps the user `sandbox`, the mount
`/home/sandbox`, and the workspace `/home/sandbox/harness` until a recreate on
the new image. The new image keeps the symlink `/home/sandbox` to
`/home/mifune` for one release. See
[the node user](lifecycle-commands.md#the-node-user-mifune-and-sandbox).

On every boot, the entrypoint copies each top-level entry of `/opt/home-seed`
that the mount does not have. It never changes an entry that exists.

`agro node destroy <name>` and `docker compose down -v` delete the named volume and every
login in it. Use `agro node pause <name>` to keep them. `agro node destroy` does not delete the
host folder of a docker node or a `storage.homePath` directory.

Add volumes or bind mounts with overlay paths in `composeOverrides[]` in
`agro.json`. Only `agro` applies them. VS Code "Reopen in Container"
[applies no overlays](lifecycle-commands.md#vs-code-reopen-in-container-applies-no-overlays).

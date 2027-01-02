---
title: "Lifecycle commands"
---

# Lifecycle commands (`agro`)

`agro` is the only front door to the sandbox lifecycle. This page is the single
source of truth for the verbs; every other document links here rather than
restating them.

`agro self-upgrade` upgrades the installed CLI.
[`agro vendor`](#equipping-a-checkout-agro-vendor) writes the `.agro/` control
plane into a checkout. Do not confuse the two.

Every compose verb runs `.agro/scripts/docker-compose.sh`. That script owns
overlay resolution, project naming, and env plumbing.

A sandbox is a **registry entry** under `${AGRO_HOME:-~/.agro}/sandboxes/<name>/`.
Every verb finds it by name from
any directory. See
[Configuration → the two `agro.json` files](configuration.md#the-two-agrojson-files).

Host prerequisites and the CLI install are in [Installation](installation.md).
For host-or-hand selection and hand offload, use the
[agro skill](https://github.com/mifunedev/agro/blob/main/.agro/skills/agro/SKILL.md).
The routes are `host` and `hands`.
Here, the host is the node that runs `agro`, even on a remote VM.
For AGRO validation on provider VMs, use the
[validate-agro skill](https://github.com/mifunedev/agro/blob/main/.agro/skills/validate-agro/SKILL.md).

## Profiles

Each docker node runs one image, `ghcr.io/mifunedev/mifunetu`. The flag
`--profile` of `agro node create --provider docker` sets the role of the node.
The default docker profile is `hand`.

| Profile | Role | sshd | `agro` CLI | Host Docker socket |
|---|---|---|---|---|
| `base` | build and test runs | no | no | no |
| `hand` | the dev environment | yes | yes | no |
| `brain` | a hand with a workspace and a harness | yes | yes | yes |

Each step has one door:

| Step | Door |
|---|---|
| create a base | on the host or a brain, `agro node create --provider docker --name <base> --profile base` |
| create a hand | on the host or a brain, `agro node create --provider docker --name <hand>` |
| create a brain | on the host, `agro node create --provider docker --name <brain> --profile brain` |
| graduate a hand to a brain | on the host, `agro node recreate <hand> --profile brain` |
| equip a graduated brain | in the brain, `agro workspace create`, then `agro harness install <harness>` |
| upgrade the CLI | in the node, `agro update`; for a hand, `agro node update <hand>` |
| replace the container and keep the image | `agro node recreate <name>`; for a brain, on the host |
| get a new image | replace the node: see [NEEDS-IMAGE](#needs-image-a-release-that-needs-a-new-image) |
| remove a node | `agro node destroy <name>`; for a brain, on the host |

Without `--provider`, `agro node recreate` and `agro node destroy` use
`hands.provider`, and its default is `console`. For a docker node, set
`hands.provider` to `docker` or add `--provider docker`.

Only the host creates, recreates, or destroys a brain. Inside a brain, each of
these operations on a brain exits 1 before any change. The host recreates a
hand of either mode. See [Docker hands](#docker-hands).

A brain create runs the workspace step and the harness step itself. Only a
graduated brain needs the equip step.

`agro node recreate` keeps the name, the image, and
[the home](#the-home-of-a-docker-node) of the node. Only a brain gets the host
Docker socket. The socket gives host root. The guards `cc-safety-net` and the
hooks reduce accidents, but the guards are not a security boundary.

Each login shell on a `mifunetu` node prints a banner with the lines `name:`,
`profile:`, `volume:`, and `next:`. The image also sets a colored `zsh`
prompt and colored `ls` and `grep` output. A user `~/.zshrc` overrides that
default.

## The verbs

| Verb | Runs |
|---|---|
| `agro node shell [name]` | an interactive `zsh` in the sandbox container, an SSH login shell on a hand, or a `docker exec` login shell on a docker base — see below |
| `agro restart [name]` | `docker-compose.sh restart` |
| `agro node destroy <name> [--keep-volume] [--yes\|-y] [--provider <provider>] [--operator]` | for a name with a registry entry, `docker-compose.sh down -v`, then remove the registry entry; for each other name, the node destroy — see below |
| `agro compose config` | `docker-compose.sh config` — the resolved compose file |
| `agro egress log [name]` | print the last 1000 lines of the proxy access log; mark each denied line `DENIED` — needs `access.egress: "allowlist"` |
| `agro egress reload [name]` | rewrite `egress-allow.txt` and send the proxy `squid -k reconfigure`; the sandbox container keeps running — needs `access.egress: "allowlist"` |
| `agro self-upgrade [--dry-run] [--version <X.Y.Z> \| --rollback]` (alias `agro update`) | upgrade the installed `agro` executable through the mechanism that installed it — see below |
| `agro vendor [--from <dir> \| --from-remote [--ref <ref>]] [--dry-run] [--force]` | equip an empty checkout with `.agro/`, and upgrade an equipped one |
| `agro config show [--sandbox <name>]` · `agro config set <field> <value> [--sandbox <name>]` | read and write `agro.json` |
| `agro config repo` · `agro config <integration>` | create a GitHub repo and point `origin` at it; run an integration wizard |
| `agro secret set <KEY> [--sandbox <name>]` · `agro secret list [--sandbox <name>]` | read and write the gitignored `.env` |
| `agro config langfuse` | the interactive Langfuse tracing wizard — see below |
| `agro langfuse apply` · `agro langfuse status` · `agro langfuse disable` | render, check, or remove the Langfuse tracing files — see below |
| `agro clipboard start [--port <port>]` · `agro clipboard stop` | start or stop the project-scoped file upload service inside the sandbox; default port 3500 |
| `agro gateway pi [--headless] [--session <id\|path>\|--resume [id\|path]\|--continue]` · `agro gateway <hermes\|openclaw>` · `agro gateway status` | `.agro/scripts/gateway.sh` (`pi` launches Pi in foreground or `--headless` tmux, with optional session reattachment; bare `hermes`/`openclaw` print native setup guidance; `slack`/`msg-bridge` deprecated aliases) |
| `agro escalate --summary <text> --needs <text> [--severity warn\|critical\|info] [--key <slug>] [--dry-run]` · `agro escalate --clear-key <slug>` | `.agro/skills/escalate/scripts/escalate.sh` — send an operator escalation (default severity `warn`) or clear a dedupe key |
| `agro harness` · `agro tool` | install and inspect harnesses and tooling |
| `agro tool setup t3-mobile <enable\|pair\|disable\|status>` | reach T3 Code from a phone over Tailscale Serve — see below |
| `agro workspace create [<name>] [--path <dir>] [--ref <ref>] [--json]` · `agro workspace list [--json]` | create and list host AGRO workspaces under `~/.agro/workspaces/` — see below |
| `agro auth login [--url <url>]` · `agro auth status` · `agro auth logout` · `agro auth token` | sign in to agro-console and manage the console token — see below |
| `agro node list [--provider console\|exedev\|docker] [--all] [--json]` · `agro node create [--name <name>] [--spec <spec>] [--profile base\|hand\|brain] [--docker] [--t3] [--code-server] [--disposable] [--desktop] [--ssh-key <uuid>]... [--count <N>] [--idle-timeout <minutes\|off\|default>] [--json] [--project <owner>/<repo> \| --clone <owner>/<repo>] [--desc "<text>"]` · `agro node create --provider docker [--name <name>] [--spec <spec>] [--profile base\|hand\|brain] [--cpus <n>] [--memory <size>] [--project <owner>/<repo> \| --clone <owner>/<repo>] [--desc "<text>"] [--volume <volume\|absolute path>] [--allow-host-home] [--harness <id>]` · `agro node describe <hand> "<text>"` · `agro node exec <hand> [--project <owner>/<repo>] -- <command...>` · `agro node fetch <hand> --project <owner>/<repo>` · `agro node fork <hand> [--spec <spec>] [--name <name>]` · `agro node fork <hand> --provider docker [--spec <spec>] [--cpus <n>] [--memory <size>] [--name <name>]` · `agro node recreate <hand> [--discard-container-changes] [--profile brain]` · `agro node update <hand> [--json]` · `agro node pause\|resume <hand>` · `agro node cold-pause <hand> [--status] [--json]` · `agro node check [--ssh-key <uuid>]...` · `agro node lifecycle <hand> [--idle-timeout <minutes\|off\|default>] [--json]` · `--provider console\|exedev\|docker` · `--operator` | create and manage docker nodes, hands, and console VMs, and move projects to them over SSH — see below |
| `agro app create [<app>] --node <node> --port <port>` · `agro app list --node <node>` · `agro app publish\|unpublish\|delete [<app>] --node <node>` · `agro app promote [<app>] --node <node> --to <fork>` · `--operator` · `--json` | manage the apps of a console node — see below |
| `agro domain add <domain> --node <node> [--app <app>]` · `agro domain list --node <node>` · `agro domain verify\|remove <domain> --node <node>` · `--operator` · `--json` | manage the custom domains of a console app — see below |
| `agro access setup --account <account> [--clear-logins]` · `agro access setup --remove` · `agro access status [--json]` · `agro access listen` | set up and check `git` and `gh` without a GitHub token on the node, or run the access helper of the node — see below |
| `agro --help` · `agro --version` | usage and version |

`agro <verb> -- <args>` forwards extra arguments to `docker compose`, e.g.
`agro restart -- --timeout 5`.

### Node verbs

`agro node <verb>` holds each node verb: `list`, `create`, `fork`,
`recreate`, `update`, `pause`, `resume`, `cold-pause`, `destroy`, `describe`,
`exec`, `fetch`, `check`, `lifecycle`, and `shell`.

`agro node destroy <name>` selects its target by the name:

- When `<name>` has a registry entry under `~/.agro/sandboxes/`,
  `agro node destroy <name>` removes the registry sandbox. It accepts only
  `--keep-volume`, `--yes`, and `-y` there. It asks for the typed name.
- For each other name, `agro node destroy <name>` destroys the node of the
  selected provider. `--provider` or `--operator` always selects this path.
- To remove a docker brain, run
  `agro node destroy <brain> --provider docker` on the host. The command asks
  for the typed brain name. `--keep-volume` applies only to a brain on this
  path. See
  [the confirmation policy](#agro-node-destroy-and-its-confirmation-policy).

## Removed verbs

The node lifecycle replaces four verbs. Each removed verb exits 1 and prints
its door. Each lifecycle step keeps a door:

| Step | Removed verb | Door |
|---|---|---|
| create a brain | `sandbox install` | `agro node create --provider docker --profile brain`, on the host |
| list nodes | `sandbox list`, `ps` | `agro node list` |
| stop and start | `stop` | `agro node pause <name>`, then `agro node resume <name>` |
| upgrade the CLI | none | `agro update` in the node, `agro node update <hand>` for a hand |
| change the baselayer | `sandbox upgrade` | for a registry sandbox, the [move to a node](node-migration.md); for a node, replace the node as [NEEDS-IMAGE](#needs-image-a-release-that-needs-a-new-image) states, because a recreate keeps the image |
| enter | none | `agro node shell <name>` |
| tear down | none | `agro node destroy <name>`; for a docker brain, `agro node destroy <name> --provider docker` on the host |
| read logs | `logs` | no door: Herdr panes and named tmux sessions hold the process output |

AGRO removed the aliases `hands`, `shell`, and `destroy`. Each
exits 1 and prints its door: `agro node <verb>`, `agro node shell [name]`, and
`agro node destroy <name>`. AGRO removed the flag `--docker-socket`. The flag
exits 1 and names `--profile brain`. To graduate a hand, run
`agro node recreate <hand> --profile brain` on the host.

`agro node` verbs other than `shell` and `destroy` act only on a node that
`agro node create` made. A registry
sandbox, for example `agro-sbx-local`, uses these paths on the host:

- To stop and start the sandbox, run `docker stop <name>` and
  `docker start <name>`, or run `agro restart <name>`.
- To read the container log, run `docker logs <name>`. `docker logs` is a
  recovery path.
- To change the baselayer or apply a configuration change, move the sandbox
  to a node as [Move a legacy sandbox to an agro node](node-migration.md)
  states. For a baselayer change, first run `agro update --version <target>` on
  the host.

## How a verb finds your sandbox

`agro node shell [name]` and `agro restart [name]` resolve in this order:

1. the `name` you passed;
2. the single registered entry, when exactly one exists;
3. the entry whose `checkout` contains the current directory, under either that
   field or the alias `repo`;
4. otherwise an error listing every registered name.

## Attaching to a sandbox or a hand: `agro node shell <sandbox|hand>`

`agro node shell <sandbox|hand>` opens a shell in a registered sandbox or on a hand.
Without a name, `agro node shell` resolves only a sandbox, in the order above.

With a name, `agro node shell` resolves the name in this order:

1. `agro node shell` checks the registered sandboxes for the name.
2. `agro node shell` looks up the hands of every provider with the same fan-out as
   `agro node list`: `console`, `exedev`, then `docker`. This lookup also runs
   when the name matches a registered sandbox. For a failed provider,
   `agro node shell` prints `skipped <provider>: <reason>` on stderr and continues
   the lookup.
3. `agro node shell` acts on the result in this table:

| Result | Action |
|---|---|
| A registered sandbox and no hand | run `docker exec -it -u <user> <container> zsh` |
| No registered sandbox and one hand with sshd | run `ssh -t <ssh options> -- <ssh destination>` with `zsh -l`, or with the login shell of the user when the hand has no `zsh` |
| No registered sandbox and one docker base | run the same login shell through `docker exec -it --user <user> -w /home/<user> <container id>` |
| A registered sandbox and a hand | exit 1 with an `ambiguous` error that names the provider of the hand |
| Hands of two or more providers | exit 1 with an `ambiguous` error that names each provider |
| No sandbox and no hand | exit 1 with an error that lists the registered sandboxes, the hand names, and each failed provider |
| One hand with no SSH destination, or one stopped base | exit 1 with an error that names `agro node resume <name> --provider <provider>` |

- The SSH options are the options of `agro node exec`: the pinned host key
  alias, and the port of a host-mode docker hand.
- A docker base has no sshd. Run `agro node shell <base>` for a docker base
  on the host or a brain, where Docker is reachable. A console base keeps
  sshd, so `agro node shell` opens an SSH login shell on it.
- On a docker node or a registered sandbox, `<user>` is the
  [node user](#the-node-user-mifune-and-sandbox) and the home is
  `/home/<user>`. On a console hand, the shell runs as the
  [console login user](#the-node-user-mifune-and-sandbox) with the home
  `/home/<user>`.
- On an exe.dev hand, the user comes from the SSH destination of the exe.dev
  hand.
- A bare `docker exec` into a docker hand runs as `root`. For recovery on the
  Docker host of the brain, run
  `docker exec -it -u mifune -w /home/mifune <name> zsh -l`. For a
  hand without the label `agro.node.user`, use `sandbox` in place of `mifune`.
  For a [legacy container](#docker-hands), use `agro-hand-<name>` in place of
  `<name>`.

## The node user: `mifune` and `sandbox`

- A node on a new image logs in as the user `mifune`, with uid 1000, the home
  `/home/mifune`, and the prompt `mifune@<node name>`. The new images are
  `mifunetu` and the agro image. A sandbox on a new image shows the harness
  folder at `/home/mifune/harness`.
- The image label `agro.node.user` names the login user. `agro node create`
  copies the label to each docker node. Each verb reaches a docker node as the
  user of that label. A node without the label, made before this change, is
  reached as `sandbox`.
- An existing node keeps the user `sandbox`, the home `/home/sandbox`, and the
  harness folder `/home/sandbox/harness` until a recreate on an image with the
  label. For a docker hand, run `agro node recreate <hand> --provider docker`
  when the image ref of the hand resolves to a new image.
- A new image keeps the symlink `/home/sandbox -> /home/mifune` for one
  release. A path that names `/home/sandbox` resolves through the symlink. The
  next release removes the symlink.
- Compose mounts the home at `${AGRO_NODE_HOME}` and the harness at
  `${AGRO_NODE_HOME}/harness`. `agro` and `.agro/scripts/docker-compose.sh`
  set `AGRO_NODE_HOME` from the label of the sandbox image: `/home/<label>` for
  an image with the label, `/home/sandbox` for an image without the label, and
  `/home/mifune` for an absent image.
- For `up`, `pull`, `create`, and `run`, `docker-compose.sh` follows
  `AGRO_PULL_POLICY` for a registry image before it reads the label. Without
  `AGRO_PULL_POLICY`, the script uses the `pull_policy` default of
  `.devcontainer/docker-compose.yml`. `always`
  pulls first. `missing` pulls only an absent image. `never` does not pull.
  An image that stays absent gives `/home/mifune`. With `build` or `--build`,
  the local build tag gives `/home/mifune`.
- A direct `docker compose` run skips the wrapper and uses the compose default
  `/home/mifune`. For an image without the label, pass
  `AGRO_NODE_HOME=/home/sandbox` on the same command line.
- After a recreate, each stored git remote
  `sandbox@<host>:projects/<owner>/<repo>` needs the new URL
  `mifune@<host>:projects/<owner>/<repo>`. If the CLI marked a stored remote,
  `agro node create --project` sets the expected URL and prints
  `remote <name> pointed <old> -> <new>`.
- If an unmarked remote differs from the expected URL only in the user,
  `agro node create --project` adds no mark and exits 1. The new hand exists,
  so the command adds a destroy hint to the `agro node fetch` line, for
  example:
  `agro node create: remote hand-7 points at sandbox@calm-lynx:projects/acme/widget, not mifune@calm-lynx; run: git -C <project> remote set-url hand-7 mifune@calm-lynx:projects/acme/widget; the hand exists: delete it with agro node destroy calm-lynx --provider console`.
  This rule applies to docker and console hands.
- `agro node fetch` refuses a remote with another user and prints the
  `git remote set-url` command that fixes it. The `fetch` line has no destroy
  hint.
- Each verb reaches a console node as the console login user. The login user
  is `loginUser` from the console response. If `loginUser` is absent, the
  login user is `sshUser`. If both are absent, the login user is `sandbox`.
  The home is `/home/<login user>`.
- A new console node gets `mifune` only when agro-console turns on the switch
  for the node. An existing console node stays `sandbox`. A node behind the
  console SSH proxy uses the proxy user. The CLI never refuses a proxy node
  for its login user.
- A login user that does not match `^[a-z_][a-z0-9_-]{0,31}$` is malformed.
  For a malformed login user, `exec`, `shell`, `fetch`, `create --project`,
  and `update` exit 1 with
  `hand <ref>: the console returned an invalid login user "<value>"`. The CLI
  JSON-escapes `<value>`.
- If `create --project` refuses a new console hand for a malformed login
  user, the hand stays in the console. The hand exists, so the error ends
  with the destroy hint
  `; the hand exists: delete it with agro node destroy <name> --provider <provider>`.
- For a malformed login user, `create` and `describe` exit 0. `create` prints
  `ssh -`, and `create --json` prints `"ssh": null`.
- exe.dev hands do not change.

## Upgrading the CLI: `agro self-upgrade`

`agro self-upgrade` (alias: `agro update`) upgrades exactly one thing: the running `agro` executable.
The upgrade writes no project file — no `.agro/`, no `agro.json`, no `.env` — and
the upgrade never asks for `sudo`. The install of the running executable selects
the upgrade path:

| Installation | Detected as | What `agro self-upgrade` does |
|---|---|---|
| user-space install | `~/.agro/install-set.json` exists, the realpath is under `/opt/agro/`, or the command is `--rollback` | stages the target version, verifies it, and makes it live with one rename. See [The staged update](#the-staged-update). |
| `npm install -g @mifune/agro` | realpath under `node_modules/@mifune/agro/` | compares the owning prefix with the realpath of `npm prefix -g`. When the two prefixes are equal, runs `npm i -g @mifune/agro@<X.Y.Z>` for `--version <X.Y.Z>`, else `npm i -g @mifune/agro@latest`, and prints the version that the executable reports. |
| `install.sh` | a regular file named `agro`, not a symbolic link | checks that the directory of the file is writable. Then downloads `AGRO_JS_URL` (default `https://github.com/mifunedev/agro/releases/latest/download/agro.js`) into that directory, checks the `#!` line, and runs `--version` on the new file with a 30 second limit. The version must be a SemVer version. When the version is equal to the running version, the upgrade keeps the executable and prints `already current`. When the version is higher, the upgrade renames the new file over the executable. A pinned absolute Node shebang stays. |

The first install through `install.sh` checks the SHA-256 checksum of the
download against the checksum at `<artifact URL>.sha256`. On a mismatch,
`install.sh` installs nothing.

`agro self-upgrade` refuses these cases:

- An npm install outside the global npm prefix, for example
  the npx cache, the pnpm global store, or a project `node_modules`. The error
  names both prefixes.
- An `npm i -g` failure with `EACCES`. The error tells you to re-run as the
  user who owns the prefix.
- An `install.sh` file in a directory without write access. The error tells you
  to re-run as the user who owns the file.
- A downloaded version lower than the running version.
- `--version <X.Y.Z>` for an `install.sh` file.
- `--version` together with `--rollback`.

`agro self-upgrade` refuses every other executable and tells you to upgrade it
with the mechanism that installed it. Examples are a source checkout's
`dist/agro.js`, a symbolic link such as a Homebrew or Nix link, and a path that
the CLI cannot resolve. For an unresolvable path, the error names the cause.
`--dry-run` prints the planned stage, the planned npm command (after the prefix
check), or the download URL and changes nothing.

The rollback floor is `0.50.0`, the first release with `--rollback`.
`agro update --version <X.Y.Z>` with a target below `0.50.0` exits 1 and
changes nothing, on every install kind:

```text
agro update: refusing 0.49.0: the rollback floor is 0.50.0, the first release with --rollback; nothing changed
```

`agro self-upgrade` rejects the payload flags `--from`, `--from-remote`, `--ref`,
and `--force` and points at `agro vendor`.

### The staged update

The staged update applies when `~/.agro/install-set.json` exists, when the
realpath of the running executable is under `/opt/agro/`, or for `--rollback`.
Thus the sandbox image executable (`/opt/agro`) and the `agro` of a docker hand
use the staged update. The staged update writes no file under `/opt/agro`.
`~/.local/bin` comes before `/opt/agro` on `PATH`, so the staged `agro` runs
after the first update.

`/etc/mifunetu-contract` does not select the staged update. On an image with
that file, an `npm install -g` executable keeps the npm path, and a source
checkout's `dist/agro.js` keeps the refusal. The update does not change the
`~/.local/bin/agro` of such an install.

```bash
agro update                    # stage the latest version, verify it, make it live
agro update --version 0.50.0   # stage version 0.50.0, verify it, make it live
agro update --rollback         # make the previous version live again
agro update --dry-run          # print the plan and change nothing
```

1. The command selects the target version: `--version <X.Y.Z>`, else the
   version that `npm view @mifune/agro@latest version` prints. When the target
   is the live version, the command prints `agro update: already at <version>`
   and exits 0.
2. The command checks the baselayer contract of the target. See
   [NEEDS-IMAGE](#needs-image-a-release-that-needs-a-new-image).
3. Stage: the command runs
   `npm i --prefix ~/.agro/cli/.<version>.staging-<pid> --save-exact @mifune/agro@<version> cc-safety-net@<pin>`.
   The pin is `SAFETY_NET_VERSION` in `.agro/cli/src/lib/install-set.ts`.
4. Verify: the staged `cc-safety-net` must have the pinned version and an
   executable `node_modules/.bin/cc-safety-net`. The command runs
   `npm audit signatures` in the staging folder. The
   audit must exit 0 and print `verified attestation`. The staged
   `agro --version` must print the target version. The predicate type of the
   npm provenance attestation must start with `https://slsa.dev/provenance/`.
   The staged `package-lock.json` and the package `package.json` must name the
   target version.
5. On the first install, when `~/.agro/install-set.json` does not exist, the
   command stages and verifies the running version in the same way. That
   version becomes `previous`. When this step fails, or when the running
   version is not a release version, the command prints
   `agro update: rollback is not available: <reason>`, and `previous` is
   `null`.
6. The command writes the new record to `~/.agro/install-set.json.tmp`.
7. The command renames each staging folder to `~/.agro/cli/<version>`.
8. Swap: one atomic rename points `~/.agro/cli/current` at the new version.
   `~/.local/bin/agro` and `~/.local/bin/cc-safety-net` point through
   `~/.agro/cli/current`, so the guard moves with the CLI, also on
   `--rollback`. A version from an earlier release has no user-space
   guard, so after `agro update --rollback` to an earlier version,
   `cc-safety-net` is not on the `PATH` until the next `agro update`, and a
   brain keeps its root guard.
9. Record: the command renames `~/.agro/install-set.json.tmp` to
   `~/.agro/install-set.json`. Then it deletes each version folder in
   `~/.agro/cli/` other than the new version and the previous version. It
   prints `agro update: staged <new>; verified; upgraded from <old> to <new>`.

When the stage, the verification, or the write of
`~/.agro/install-set.json.tmp` fails, the command exits 1 before the swap. The
command removes the staging folders of this run. The old version stays live,
and each version folder stays unchanged.

`~/.agro/install-set.json` records the live install:

| Field | Value |
|---|---|
| `version` | the live version |
| `integrity` | the `sha512-` integrity of the package in the staged `package-lock.json` |
| `provenance` | the predicate type of the npm provenance attestation |
| `previous` | the version before the last swap. On the first install, the staged running version, or `null` when the command cannot stage it. |
| `baselayerContract` | `agro.baselayerContract` of the live version |

`agro update --rollback` makes the `previous` version live with the same
rename. Then `install-set.json` names the old live version as `previous`, so a
second `--rollback` returns to it. The command exits 1 and prints
`nothing to roll back` when `install-set.json` is missing, when `previous` is
`null`, or when the folder of the previous version is missing.

### NEEDS-IMAGE: a release that needs a new image

Each release states an integer baselayer contract in `agro.baselayerContract`
of its `package.json`. A release without the field has contract 1. Each node
states its contract in `/etc/mifunetu-contract`. A node without the file has
contract 1.

Before the stage, the command reads the contract of the target with
`npm view`. When the contract of the target is above the contract of the node,
the command downloads no package, changes nothing, and exits 1:

```text
agro update: NEEDS-IMAGE: agro <version> needs baselayer contract <N>; this node runs <M>; nothing changed
next: agro node recreate keeps the image of the node; replace the node to get a new image
next (docker brain, on the host): agro update --version <version>, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; then agro node destroy <name> --provider docker --keep-volume, then agro node create --provider docker --name <name> --profile brain --volume <volume>
next (console brain): <name> is a console brain and keeps its image; a new image means moving the work off the brain and replacing the brain, with operator approval
next (hand, from its brain): agro update --version <version>, then agro node fetch <name> --provider <provider> --project <owner>/<repo> for each project; destroy deletes a home volume and keeps a host folder, so push or fetch any other work first; copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; then agro node destroy <name> --provider <provider>, then agro node create --provider <provider> --name <name> --project <owner>/<repo>; a home in a host folder needs --volume <folder> in place of --project <owner>/<repo>
```

When `SANDBOX_VOLUME` in the node is a host folder, the docker brain line names
that folder in `--volume`. The hand line then has the exact commands with
`--provider docker` and `--volume <folder>`, and ends with
`then agro node update <name> --provider docker`.

`<name>` is `SANDBOX_NAME` of the node, else the literal `<name>`. A
CLI-only release keeps the contract, so the update needs no new image and
recreates no container. Only a NEEDS-IMAGE release needs a new image.
`agro node recreate` keeps the image of the node. `agro node create` runs the
image of the CLI version. To move a registry sandbox to a node, see
[Removed verbs](#removed-verbs).

For a docker brain, `<volume>` is the home that the brain mounts:
`<name>_workspace`, `agro-hand-<name>` for a brain from an older CLI, or the
path of the folder for a home in a host folder.
`agro node destroy` names that home before it asks for the typed name. Use
the same `<name>` with each form. The new container has the name `<name>`, and
the volume or the folder keeps its name. For a docker hand with a home in a
host folder, `destroy` keeps the folder, and the new `create` needs
`--volume <folder>`. Then update `agro` in the brain, as the next section
states.

### Update `agro` in a brain that keeps its home

A kept home keeps its installed `agro`. In a brain container, `agro`
0.57.0 or older rejects the host name `<name>`, so its docker node verbs exit 1.
Each of these commands prints a `next:` line with the remedy:

- `agro node create --provider docker --profile brain --volume <volume>`
- `agro node recreate <brain>`, when it renames a legacy brain
- `agro node recreate <hand> --profile brain`, for each hand

```text
next: run agro update --version <version> in the brain <name>, because an older agro in its home volume rejects the new host name
```

`<version>` is the CLI version of the host. For a home in a host folder, the
line has `home folder` in place of `home volume`. On the host, run
`agro node shell <name>`. Then run the printed `agro update` command in the
brain.

## Equipping a checkout: `agro vendor`

`agro vendor` is the command that vendors the
`.agro/` control plane into the current directory. `agro vendor`
equips an empty directory from scratch and upgrades an equipped directory. Payload precedence:
`--from <dir>`, then `--from-remote [--ref <ref>]`, then the CLI's own bundled
payload, then a remote fetch announced on one line. `--dry-run` previews the
changes; `--force` overrides the up-to-date and downgrade gate.

It writes **nothing else** — no `agro.json`, no `.env`, no `AGENTS.md`, no
`.gitignore` line, no `.devcontainer/`, no provider configuration. Those files
are yours. `agro vendor` never prompts. `agro vendor` does not upgrade the CLI
itself; `agro update` does.

## Clipboard files: `agro clipboard`

Run these commands inside the existing sandbox, from the project directory.
The sandbox needs Node and tmux. The service runs detached in a named tmux
session scoped to the canonical project path.

```bash
agro clipboard start
agro clipboard start --port 3501
agro clipboard stop
```

Use either start command, not both. The default port is 3500.
`--port` accepts integers from 1 to 65535. Repeated start returns the same
credential URL. Stop the service before changing its port.
An occupied port causes an error; the command leaves its listener running.
Repeated stop is safe. These commands never provision or restart a sandbox.
Host execution refuses with an instruction to enter the sandbox.

The service binds only to `127.0.0.1`. The operator must configure private
forwarding or an authenticated proxy before remote browser access.
`agro node shell` forwards no ports. See [Clipboard access](connecting.md#clipboard-access).
Treat the printed URL fragment as a credential. Keep the full URL out of logs,
screenshots, chat, and commits. The page removes the fragment after loading.

Paste images, drop files, or select files in the browser.
Add a caption to each file, then select **Upload files**.
The page supports light and dark themes.
Only PNG, JPEG, and WebP receive image previews.
Other formats, including SVG and HTML, show inert metadata.

| Limit | Value |
|---|---|
| File formats | Arbitrary inert bytes; PNG, JPEG, and WebP require matching signatures |
| Empty files | Generic files allowed; declared raster images rejected |
| Files per batch | 1 to 10 |
| Bytes per file | 10 MiB |
| Raw HTTP request body | 50 MiB, including JSON and base64 encoding |
| Caption length | 2000 characters per file |
| Original name length | 1 to 1024 characters |
| MIME type length | At most 255 characters; valid type/subtype metadata |

Base64 and JSON consume request space. Total file bytes can require a smaller batch.
An empty browser MIME type becomes `application/octet-stream`.

Default state, startup logs, and batches live under `~/.agro/clipboard/<project-id>/`.
Set `AGRO_HOME` only to override the default AGRO state home.
Completed batches use `${AGRO_HOME:-$HOME/.agro}/clipboard/<project-id>/batches/<batch-id>/`.
The project ID hashes the canonical project path.
Private directories use mode `0700`; files and `manifest.json` use mode `0600`.
The schema-version-1 manifest contains an ordered `files[]` array.
Each entry records an ID, absolute path, MIME type, byte length, original name, caption, and `kind`.
Validated PNG, JPEG, and WebP entries use `kind: "image"`; other entries use `kind: "file"`.
The server generates basenames and preserves only a bounded alphanumeric suffix for generic files.

Copy the completed prompt to an agent with file-reading tools.
The agent must read every file in manifest order.
The agent must use an image-capable tool for each `kind: "image"` entry.
Paths alone do not provide file content.
For isolated workers, transfer the manifest and files or provide a shared mount.
Translate absolute paths for the target environment.
Copying only the manifest does not transfer attachments.
The service never serves, executes, extracts, converts, or scans uploaded content.

Stop preserves all batches. No retention job deletes uploads.
After `agro clipboard stop`, inspect the completed paths and manually delete
only the batch directories that you no longer need.
There is no file history browser, automatic publication, or agent dispatch.
See [Security considerations](security-considerations.md#clipboard-upload-boundary).

## Where you are standing when you type `agro`

`agro` runs on the host **and** inside the sandbox, and it resolves a different
execution target for each. On the host it drives the container through Docker
Compose. Inside the sandbox it runs commands directly, because the sandbox *is*
the environment those commands target.

Detection is automatic. `agro` treats itself as in-sandbox when the image marker
`/etc/agro/sandbox` exists. When the marker is absent, `agro` uses the fallback
rule: `/.dockerenv` exists **and** `SANDBOX_NAME` holds a value. The fallback
covers a newer CLI that runs on an older image. When only the fallback rule
matches, `agro` prints one warning line on stderr that names `/etc/agro/sandbox`.
Upgrade the sandbox image to remove the warning. Override the detection with
`AGRO_EXECUTION_TARGET=local` or `AGRO_EXECUTION_TARGET=docker-compose`.

| Verb | On the host | Inside the sandbox |
|---|---|---|
| `agro harness install` | installs into the running container over Docker Compose; offers a host install when the container is not reachable | installs live, in place |
| `agro harness uninstall` | removes from the running container over Docker Compose; removes the recorded host install when the container is not reachable | removes live, in place |
| `agro tool install` | installs into the running container over Docker Compose; offers a host install when the container is not reachable and the catalog entry allows one | installs live, in place |
| `agro tool uninstall` | removes from the running container over Docker Compose; removes the recorded host install when the container is not reachable | removes live, in place |
| `agro harness list/status` | probes the host install prefix `~/.local` when the container is not reachable; reports `?` when no harness root, `~/.local`, or recorded host tool exists | reports the real state of this environment |
| `agro tool list/status` | probes the host install prefix `~/.local` when the container is not reachable; reports `?` when no harness root, `~/.local`, or recorded host tool exists | reports the real state of this environment |
| `agro tool setup t3-mobile` | acts on the host | acts in the sandbox |
| `agro clipboard start/stop` | refuses; enter the existing sandbox | manages the detached project upload service |
| `agro node shell` | `docker exec` into the container or a docker base, or `ssh` to a hand | opens a local `zsh`, `docker exec` into a docker base, or `ssh` to a hand |

`agro harness` and `agro tool` treat an unspawnable container runtime as an
unreachable sandbox. On a host with no Docker, `install`, `uninstall`, `list` and
`status` all use the host path instead of failing.

On the host, when neither the current directory nor a parent directory contains
`.agro/`, `agro tool install` and `agro tool uninstall` act only on the host.
The two commands then change no container.

`agro harness install <id>` and `agro tool install <id>` are the only way a harness
or a tool enters the sandbox. Nothing installs at boot, so a fresh sandbox has
no `herdr` until you run `agro tool install herdr`. Each install lands in
`~/.local` in the persistent home. `agro node destroy <name>` removes it with a
home volume, and keeps it in [a host folder](#the-home-of-a-docker-node).

`agro harness install <id>` also installs on the host. When the sandbox is not
running it uses an existing AGRO workspace as the harness root — `--workspace <name>` or
`--path <dir>`, then `harnessRoot` in `~/.agro/config.json`, then the registry entry
`~/.agro/workspaces/harness` — and installs the harness
into `~/.local` for the invoking user. The install prefix is never derived from
the harness root, so the clone stays clean. A non-interactive run needs `--host`
or `--path`; without either it keeps the refusal. See
[Harnesses Overview](harnesses/overview.md#installing-a-harness).

A harness or tool counts as installed only after a complete install. In the
sandbox, `agro harness install` writes
`~/.local/share/agro/harnesses/<id>.installed` and `agro tool install` writes
`~/.local/share/agro/tools/<id>.installed` after the full install command
succeeds. On the host, each command records a receipt in `~/.agro/config.json`.
If an install fails after the binary appears, the next install runs the full
install again. The uninstall command removes the record. A host binary outside
`~/.local` still counts as installed. A root-level host tool, such as
`docker-engine` or `desktop`, also counts as installed when its check passes.

`agro tool install <id>` also installs on the host. A host tool install needs no
workspace. The host tools, their install levels, and the root-level tools are in
[Installation → Host tools](installation.md#host-tools).

## Phone access to T3 Code: `agro tool setup t3-mobile`

`agro tool setup t3-mobile` connects T3 Code to a phone over Tailscale Serve. The
verb acts on the machine that runs the verb. Each action passes the upstream
output and exit status through.

On a host, `enable` needs an AGRO workspace, because `enable` runs the
`tailscaled.sh` script of that workspace. If the host has no workspace, run
`agro workspace create` before `enable`.

| Action | Effect |
|---|---|
| `enable` | installs Tailscale when Tailscale is missing. Starts one userspace `tailscaled`: the systemd unit `agro-tailscaled.service` when systemd runs and `sudo -n true` succeeds, else the tmux session `agent-tailscaled`. Debug the unit with `journalctl -u agro-tailscaled.service`, or the session with `tmux capture-pane -pt agent-tailscaled`. Then runs `tailscale up`, `tailscale serve --bg --https=443 http://127.0.0.1:3773`, and the pair command |
| `pair` | runs the pair command only: `t3 pair --tailscale`, or `npx --yes t3@latest pair --tailscale` when `t3` is not on `PATH` |
| `disable` | runs `tailscale serve --https=443 off` |
| `status` | runs `tailscale status`, then `tailscale serve status` |

The verb has no `update` action. Run `t3 update` to update T3 Code. The full
procedure is in
[Connecting → Mobile access over Tailscale](connecting.md#mobile-access-over-tailscale).

## Host workspaces: `agro workspace`

A **host workspace** is an AGRO checkout under
`${AGRO_HOME:-~/.agro}/workspaces/<name>/`. It carries the control plane that a
harness on the host reads: `AGENTS.md`, `.agro/skills/`, the hooks, and task
state. `agro workspace` is the only verb that creates one.

```bash
agro workspace create                     # clone into ~/.agro/workspaces/harness
agro workspace create default             # clone into ~/.agro/workspaces/default
agro workspace create acme                # clone into ~/.agro/workspaces/acme
agro workspace create --path /srv/agro    # clone into /srv/agro, outside the registry
agro workspace create --ref v0.15.0       # clone tag v0.15.0 into ~/.agro/workspaces/harness
agro workspace list                       # every workspace, with the default marked
agro workspace list --json                # the same rows as JSON
```

- `agro workspace create [<name>]` clones
  `https://github.com/mifunedev/agro.git` into the target directory. The command
  reuses a target that already holds a `.git` checkout, and clones nothing.
- The implicit name is `harness`. Pass `default` to create a workspace named
  `default`. The name becomes a path segment, so it obeys the sandbox name rule:
  lowercase letters, digits and dashes, starting with a letter or a digit. The
  command refuses any other name and creates nothing.
- `--path <dir>` creates the workspace outside the registry. Pass a name or
  `--path <dir>`, never both.
- `--ref <ref>` clones the branch or tag `<ref>` instead of the default branch.
  A tag gives a detached checkout. If `<ref>` does not exist, the command exits
  1, names the ref, and leaves no target directory. The command reuses a target
  that already holds a `.git` checkout and does not change its ref. `list`
  refuses `--ref`.
- `create` records no default. The command leaves `harnessRoot` in
  `~/.agro/config.json` unchanged. Only `agro harness install` on the host writes
  `harnessRoot`.
- `agro workspace list` reports every child of `~/.agro/workspaces/` that obeys
  the name rule and holds a `.git` marker. The `DEFAULT` column marks the
  workspace that `harnessRoot` names. An empty registry prints one hint that
  names `agro workspace create`.
- `create` refuses a target directory equal to the state home `~/.agro`.
- `create` refuses a path in `~/.agro/nodes`, and `list` omits a link into it. See
  [The home of a docker node](#the-home-of-a-docker-node).
  See [the home of a docker node](#the-home-of-a-docker-node).

`agro harness install --host` creates no workspace. The command resolves an
existing workspace and exits 1 when none resolves. The refusal lists every
workspace that exists and names `agro workspace create`. See
[Harnesses Overview](harnesses/overview.md#installing-a-harness).
`agro tool install --host` needs no workspace.

## Console sign-in: `agro auth`

`agro auth` signs in to the agro-console API and manages the console token.
Run `agro auth` on the host that runs `agro node`.

```bash
agro auth login     # sign in through the browser, store the token
agro auth status    # show the signed-in identity
agro auth logout    # revoke the token, delete the credentials file
agro auth token     # print the token
```

- `agro auth login` starts a device authorization. The command prints
  `Open <link>`. The link is the sign-in URL with the code in the query
  parameter `code`. On a desktop terminal, the command also opens the link in
  the default browser.
- The command opens no browser when the link is not on the same console (scheme,
  host, and port), when stdout is not a terminal, when `SSH_CONNECTION` or
  `SSH_TTY` exists, or on Linux without `DISPLAY` and `WAYLAND_DISPLAY`. In
  these cases, open the link in a browser. If the browser does not start, the
  command prints no error and continues to wait.
- For manual entry, the command also prints the URL without the code, and the
  code. Open the URL and enter the code.
- Before you approve, compare the code in the browser with the code in the
  terminal. If the codes are different, deny the request.
- After the approval, the command writes the credentials file, prints
  `logged in to <url> as <login>`, and exits 0. If the operator denies the code
  or the code expires, the command writes no file and exits 1.
- `agro auth login --url <url>` signs in to that console. Without `--url`, the
  command uses `AGRO_CONSOLE_URL`, then `https://console.mifune.dev`.
- The credentials file is `$XDG_CONFIG_HOME/agro/console.json`. When
  `XDG_CONFIG_HOME` is not set, the file is `~/.config/agro/console.json`. The
  file has mode `0600`. The CLI does not read a console token from the project
  `.env`.
- `agro auth status` prints the URL, the login, the role, the org, the token
  source (`env` or `file`), and the token prefix. The command never prints the
  full token. When no token resolves or the console rejects the token, the
  command exits 1.
- `agro auth logout` revokes the token in the console, deletes the credentials
  file, and exits 0. If the console reports that the token is already revoked,
  the command deletes the credentials file, prints
  `token was already revoked; removed local credentials`, and exits 0.
- `agro auth token` prints the token on stdout. When no token resolves, the
  command exits 1.
- If the environment sets `AGRO_CONSOLE_TOKEN`, the CLI uses that token with
  `AGRO_CONSOLE_URL`, then `https://console.mifune.dev`. The CLI does not read
  the credentials file in this case. Use the environment variables in CI.
- If the environment does not set `AGRO_CONSOLE_TOKEN`, the CLI uses the token
  and the URL from the credentials file. `AGRO_CONSOLE_URL` does not change the
  URL of a token from the credentials file. When the file has no URL, the CLI
  uses `https://console.mifune.dev`.
- When the token comes from `AGRO_CONSOLE_TOKEN`, `agro auth logout` exits 1
  and prints `token comes from AGRO_CONSOLE_TOKEN; unset it to log out`.

## Hands from a brain: `agro node`

`agro node` runs on a brain or on an operator host. A brain is the AGRO node
that holds the project history. A hand is a node that the brain creates and
manages through `agro node`. The hand does the work. On an operator host
with `agro auth login` credentials, `agro node` creates and manages console
VMs with operator authority. The provider API lists the hands. `agro node`
keeps one file on the brain: the hand descriptions in
`${AGRO_HOME:-~/.agro}/hands.json`.

The field `hands.provider` in the host config
`${AGRO_HOME:-~/.agro}/config.json` selects the provider: `console` (the
default), `exedev`, or `docker`. `--provider console|exedev|docker` selects the
provider for one call and overrides `hands.provider`. Put `--provider` before or
after the verb. Run `agro config set hands.provider exedev` to select exe.dev
hands. Run `agro config set hands.provider docker` to select docker hands. See
[Configuration → Host config](configuration.md#host-config).
`agro node list` without `--provider` ignores `hands.provider` and lists the
hands of every provider.

Before application build/test/install workloads, inspect the hand's installed capabilities through SSH.
Creation and forks require operator authority.
Teardown applies only to the recorded task-owned hand within approved scope.
In the example, `4` means that recorded hand index, not an unrelated resource.
If a required tool is unavailable on the hand, stop and report the capability gap.

```bash
agro node create --project <owner>/<repo>   # create a hand, push the current branch
agro node list                              # every provider, in one table
agro node exec 4 --project <owner>/<repo> -- npm test
agro node fetch 4 --project <owner>/<repo>  # git fetch hand-4 in the brain project
agro node destroy 4                         # destroy one hand after a confirmation
```

On an exe.dev brain, `<hand>` is the VM name:

```bash
ssh exe.dev tag agro-sbx-dev-001 agro-hand   # enroll an existing VM as a hand
agro node exec agro-sbx-dev-001 --project <owner>/<repo> -- npm test
agro node fetch agro-sbx-dev-001 --project <owner>/<repo>  # git fetch hand-agro-sbx-dev-001
```

### List hands across providers

`agro node list` without `--provider` lists the hands of every provider:

1. The command runs the preflight and the list of `console`, `exedev`, and
   `docker`, in that order.
2. Each preflight stops after 5 seconds. Each list stops after 15 seconds. A
   stopped step counts as a failure of the provider.
3. Console has no preflight command. The console step fails when the brain
   has no console token and no `agro auth login` credentials.
4. For a failed provider, the command prints `skipped <provider>: <reason>`
   on stderr. The other providers still print their rows.

- The command exits 0 when at least one provider answers. The command exits 1
  when no provider answers.
- The text output is one table with the columns `NAME`, `PROVIDER`, `PROFILE`,
  `SIZE`, and `STATUS`. A list with no hand prints `no hands`.
- A `-` marks a value that the provider does not supply or that `agro` cannot
  read. An exe.dev row has no `PROFILE` and no `SIZE`.
- `SIZE` is the spec name. When the container limits of a docker node differ
  from the [`--spec` table](#docker-hands), `SIZE` shows the limits. For
  example, `2c/4g` means 2 CPUs and 4 GiB.
- This table replaces the per-provider text output of earlier releases. A
  script that parses the text output must change. Use `--json` in scripts.
- `--json` prints the keys of each provider, plus the keys `provider`,
  `profile`, `size`, and `desc`. An absent value is `null`. `desc` is the
  description of the hand. The text output does not show the description.
- `--provider <p>` lists only the hands of provider `<p>`, in the same table.
  When the preflight of `<p>` fails, the command exits 2.

### Hand descriptions

A description is a short text that tells agents the purpose of a hand. The key
`desc` of `agro node list --json` holds the description.

```bash
agro node create --provider docker --name web --desc "web app test runner"
agro node describe web "web app test runner" --provider docker
```

- `create --desc "<text>"` stores `<text>` for each created hand. With
  `--count <N>`, each created hand gets the same description.
- `agro node describe <hand> "<text>"` finds `<hand>` on any provider, like
  `agro node list`. With `--provider <p>`, it finds `<hand>` with provider
  `<p>` only. Then the command stores `<text>` and prints `described <hand>`.
  A second `describe` replaces the description.
- When the command does not find `<hand>`, it exits 1 and writes nothing. The
  result is the same when two or more providers have a hand with the name.
- When the write fails, `create` still prints the created hands, and both
  verbs exit 1.
- The descriptions are in `${AGRO_HOME:-~/.agro}/hands.json`. Each key is
  `<provider>:<name>`. Each value is the description. Only this brain reads
  the file. Other brains do not see the descriptions.
- The provider stays the source of truth for the hands that exist. After
  `docker` or `exedev` answers, `agro node list` removes the descriptions of
  the hands that the provider no longer lists. After `console` answers,
  `agro node list` removes a console description only when each console row
  with that name has the status `destroyed`. The console listing depends on
  the token. A brain token does not list the hands that `--operator` created.
  Thus `agro node list` keeps the description of a console hand that the
  listing does not show. A failed provider keeps its descriptions.

### Hand updates

`agro node update <hand>` updates the `agro` of a hand to the version of the
brain `agro`. The brain updates no container and changes no image.

```bash
agro node update web          # web: 0.49.0 -> 0.50.0
agro node update web --json   # one JSON line
```

- Without `--provider`, the command finds `<hand>` on any provider, like
  `agro node describe`. With `--provider <p>`, it finds `<hand>` with
  provider `<p>` only.
- The command runs `agro update --version <brain version>` on the hand over
  SSH. The hand runs [the staged update](#the-staged-update).
- The command refuses a base and exits 1. A docker base has no sshd and no
  `agro` CLI. A console base has no `agro` CLI.
- On success, the command prints `<hand>: <old> -> <new>`, or
  `<hand>: already at <version>`, and exits 0.
- When the hand needs a new image, the command prints
  `<hand>: NEEDS-IMAGE: agro <version> needs baselayer contract <N>; <hand> runs <M>; nothing changed`
  and a `next:` line, and exits 1. For a hand, the line is
  `next: agro node fetch <hand> --provider <provider> --project <owner>/<repo> for each project; destroy deletes the hand home, so push or fetch any other work first; copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; then agro node destroy <hand> --provider <provider>, then agro node create --provider <provider> --name <hand> --project <owner>/<repo>; agro node recreate keeps the image of the node`.
  With `--operator`, each `--provider <provider>` in the line is followed by
  `--operator`. For a docker brain, the line is
  `next: on the host: agro update --version <version>, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; then agro node destroy <brain> --provider docker --keep-volume, then agro node create --provider docker --name <brain> --profile brain --volume <volume>; agro node recreate keeps the image of the node`.
  When the home of the docker node is a host folder, the line names the folder in
  `--volume`. For a hand, the line then has
  `destroy keeps the hand home in the host folder <folder>` in place of the
  `destroy deletes the hand home` part. The `create` has no `--project`, because
  the folder keeps the project. The line then has
  `then agro node update <hand> --provider docker`, because the folder also keeps
  the old `agro`.
  For a console brain, the line is
  `next: <brain> is a console brain and keeps its image; a new image means moving the work off the brain and replacing the brain, with operator approval`.
- When the update on the hand fails, the command prints the error of the hand
  with the prefix `<hand>: ` and exits 1. The hand keeps its old version.
- `--json` prints one JSON line with the keys `hand`, `from`, `to`, `status`,
  `error`, and `next`. `status` is `updated`, `current`, `needs-image`, or
  `failed`. A key without a value is absent.

### Shared behavior

- The [`agro` skill](https://github.com/mifunedev/agro/blob/main/.agro/skills/agro/SKILL.md)
  gives agents a routing policy for application runs. When
  work needs isolation or its own resources, an agent sends a run of committed
  work to a hand with status `running` that holds the project. Otherwise, the
  agent runs the command on the host in `projects/<owner>/<repo>`. An explicit
  location in the request overrides this policy, and the policy never resumes or
  creates a hand. `agro node` does not forward runs on its own.
- `create --project <owner>/<repo>` needs the brain project at
  `<harness-root>/projects/<owner>/<repo>`. If the project does not exist, the
  command exits 1 before it creates a hand. The command prepares
  `~/projects/<owner>/<repo>` on the hand with `git init` and
  `receive.denyCurrentBranch updateInstead`, adds the brain remote to the brain
  project, and pushes the current branch.
- `create --clone <owner>/<repo>` clones
  `https://github.com/<owner>/<repo>.git` on the hand with the git credential of
  the hand. The brain pushes nothing.
- `agro node exec` is a transport, not a container or runtime boundary.
  It runs the command after the first `--` over SSH and exits with the command's exit status.
  For a docker base, it runs the command through `docker exec` as the [node user](#the-node-user-mifune-and-sandbox).
  `--project` runs the command in the project folder of the hand.
  The hand itself supplies the isolation from the brain.
- `create --project`, `create --clone`, `fetch`, and `update` refuse a docker
  base and exit 1. A console base keeps sshd, so these verbs and `exec` use
  SSH on it. `update` refuses a console base and exits 1.
- `agro node fetch` runs `git fetch` for the brain remote in the brain project.
  Commit the result on the hand before you fetch. A fetch transfers commits only.
- SSH uses the default brain key. The first contact accepts the host key, and
  the brain pins the key by the hand identity. A fork has a new identity and a
  new host key.
- `agro node fork <hand>` copies the hand with its credentials. `--name` sets
  the fork name.
- `agro node destroy` asks for a confirmation. For a docker brain, it asks for
  the typed brain name. `--yes` skips each confirmation. For a brain, `--yes`
  without `--keep-volume` deletes the home volume without a question. No verb
  deletes [a host folder](#the-home-of-a-docker-node).
- `agro node` owns hand selection, transport, and git movement. The
  command that `agro node exec` runs on the hand owns application execution:
  tests, builds, and installs.
- `create --project` is the only verb that pushes a branch. To put a project on
  an existing hand, prepare the hand folder with `agro node exec <hand> -- git
  init -q projects/<owner>/<repo>` and `agro node exec <hand> -- git -C
  projects/<owner>/<repo> config receive.denyCurrentBranch updateInstead`. Then
  add the brain remote and run `git push <remote> HEAD` with
  `GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=<alias>"`.
  The alias is the VM name for an exe.dev hand, the hand uuid for a console hand,
  and the full container id for a docker hand.

### Console hands

- A console verb runs with brain authority or operator authority. `--operator`
  selects operator authority. Put `--operator` before or after the verb. The
  exe.dev and docker providers refuse `--operator` and exit 1.
- With `--operator`, each verb reads the token and the URL as `agro auth` does:
  `AGRO_CONSOLE_TOKEN` with `AGRO_CONSOLE_URL`, else the `agro auth login`
  credentials with the credentials URL. Without a URL, the verb uses
  `https://console.mifune.dev`. The verb ignores the brain token. If no token
  resolves, the verb exits 2.
- Without `--operator`, `AGRO_CONSOLE_TOKEN` or the brain token
  `~/.agro/brain-token` gives brain authority. `~` is the home of the process
  that runs `agro`. The URL is
  `AGRO_CONSOLE_URL`, else `~/.agro/brain-console-url`. If neither
  gives a URL, the verb exits 2 and prints `no brain console URL: ...`. If no
  brain token resolves, the `agro auth login` credentials give operator
  authority, with the credentials URL or `https://console.mifune.dev`. If no
  token resolves, the verb exits 2 and prints
  `no console token: <home>/.agro/brain-token not found and no agro auth login credentials; run agro auth login`.
  `<home>` is the resolved home path.
  No output holds the token.
- `<hand>` is `#<index>`, `<index>`, an alias, or a uuid. Quote `#<index>` in a
  shell, or write the index without `#`.
- The brain remote is `hand-<index>`. SSH, `exec`, `fetch`, and the remote
  connect to `<user>@<alias>` over Tailscale. `<user>` is the
  [console login user](#the-node-user-mifune-and-sandbox): `loginUser`, then
  `sshUser`, then `sandbox`. The alias is the tailnet (MagicDNS) name of the
  hand. If the hand has no alias, SSH connects to `<user>@<sshHost>`, the
  console SSH host. The brain pins the Tailscale host key under
  `<uuid>.tailscale` and the console SSH host key under `<uuid>`.
- `fetch` reads the URL of the remote `hand-<index>` first. If the URL points
  at another host or another user, `fetch` runs no `git fetch` and exits 1. It
  prints the command that fixes the remote:
  `git -C <project> remote set-url hand-<index> <user>@<alias>:projects/<owner>/<repo>`.
- The brain must be in the same tailnet as the hand. To join a tailnet, run
  `agro tool install tailscale`, then `tailscale up`.
- The first connection can ask for a one-time Tailscale SSH check in a browser.
  SSH waits on the terminal until the check completes.
- `agro node create` requests a hand with the profile `hand`, waits up to
  15 minutes for the status `running`, then prints the index, the alias, and
  the SSH host. If the free tier does not offer the requested `--spec`, the
  command prints `spec <spec> is not in the free tier; creating n4` and
  creates `n4`.
- `create --profile base|hand|brain` sets the profile. The default is `hand`.
  A console `base` is a hand without the `agro` CLI. It keeps sshd and
  Docker. On both providers, the old profiles `agro` and `sandbox` exit 1
  before a request. The error names the new profile: `brain` for `agro`, and
  `hand` for `sandbox`. For a console node, `agro node list` shows the
  `profileName` of the console: `base`, `hand`, or `brain`. For any other
  value, the list shows `-`.
- `--docker`, `--t3`, and `--code-server` turn on Docker, T3, and
  code-server. Each of the three flags requires `--profile brain`. A brain
  token cannot create `--profile brain`; use `--operator`. A `base`
  refuses `--desktop` and `--disposable` before a request.
- `create --desktop` adds the desktop tool to a hand or a brain.
  The request sends the console role tools and no `docker` field:
  `tools: ["agro", "docker", "desktop"]` for the profile `hand`, and
  `tools: ["docker", "desktop"]` for the profile `brain`. With brain authority,
  the request always sends the `hand` tools, because the console forces the
  profile `hand` for brain authority. `--docker` adds nothing to `--desktop`. The
  desktop needs at least `n4`. With `--spec n2`, the command prints
  `the desktop needs at least n4 (4 GB); use --spec n4 or larger (n8 recommended)`
  and exits 1 before it sends a request. Without `--spec`, the console default
  `n4` fits. If the console returns HTTP 422 `SPEC_TOO_SMALL_FOR_TOOL`, the command prints
  `the desktop needs at least n4 (4 GB); use --spec n4 or larger (n8 recommended)`
  and exits 1. If the console returns HTTP 503 `DESKTOP_IMAGE_UNAVAILABLE`, the
  command prints
  `desktop hands are unavailable right now: the desktop image is missing` and
  exits 1.
- After the status `running`, `create --desktop` reads the hand up to 120
  seconds until `rdpListening` is true. If xrdp does not listen, the command
  prints `warning: hand <id> is running but xrdp is not listening after <seconds> s; check with agro node exec <id> -- systemctl status xrdp`
  to stderr and exits 0. If the last read fails, the command prints
  `warning: hand <id> desktop state unknown: <API error>` instead. Each HTTP
  4xx status except 408 and 429 stops the reads. If a read shows a status
  other than `running`, the reads stop and the command prints
  `warning: hand <id> is <status>; the desktop is not reachable` and exits 0.
  With `--project` or `--clone`, the command places the project before the
  reads. If the placement fails, the command still reads the hand and prints
  the desktop lines, then exits with the placement status. The command then prints a `desktop:`
  line and `next:` lines: SSH to the hand when the hand has an SSH host, run `tailscale up` and `sudo passwd <user>`,
  then download the `.rdp` file from the Connect card of the hand in the
  console. `<user>` is the login user of the hand. If the CLI does not know
  one login user, the line is `sudo passwd "$USER"`. `create --desktop --json` adds
  `desktop: {rdpListening, tailnetName, rdpAddress}`. `rdpAddress` is
  `<tailnetName or tailnetAddress>:3389` when `rdpListening` is true, else
  `null`. The text `desktop:` line shows the same address.
- `create --ssh-key <uuid>` adds a console SSH key to the hand. Repeat the flag
  for more keys. Without `--ssh-key` and with operator authority, `create` finds
  `~/.ssh/id_ed25519.pub` in the console SSH keys, or registers the file as
  `agro-cli@<host>`, and sends its id. If the file does not exist, `create`
  exits 1 and creates no hand. With brain authority, `create` sends only the
  `--ssh-key` ids.
- `create --json` prints one JSON line with `id`, `index`, `alias`, `name`,
  `status`, `spec`, `sshHost`, and `ssh`. `sshHost` is the alias, or the
  console SSH host when the hand has no alias. `ssh` is
  `ssh <user>@<sshHost>` only when the status is `running`, else `null`. After
  the free tier refuses the spec, `spec` is `n4`. If the console returns a hand id and
  the wait then fails, `create --json` prints the line with the last status and
  exits 1. `--json` excludes `--project` and `--clone`.
- `create --count <N>` requests N hands. N is an integer from 1 to 10. The
  default is 1. Another value makes the command print
  `--count must be an integer from 1 to 10` and exit 1. With N greater than 1,
  `--count` excludes `--project` and `--clone`, and `--name <name>` gives the
  names `<name>-1` to `<name>-N`. The command sends one request at a time. It
  sends the next request after the console returns the node id of the previous
  hand. A refusal without a node id stops the later requests. The waits run at
  the same time. The command then prints one line for each hand with a node id,
  in request order:
  `hand <index> alias <alias> status <status> ssh <user@host or ->`. With
  `--desktop`, each line adds `desktop <rdpAddress>` or
  `desktop not listening`, and the `next:` lines follow once. With `--json`,
  the command prints one JSON line for each hand in request order. A hand
  whose wait failed gets its last status. Each failure prints
  `hand <k> of <N>: <error>` to stderr. The command exits 0 only when all N
  hands reach `running`, else 1. With N equal to 1, the output does not change.
- `list --json` adds `name` and `profile` to each console row.
- The fork takes the spec of the source hand. `--spec` sets another spec. If
  the console response names the fork, the command waits for the fork as
  `create` does and prints the same lines. Otherwise, the command prints the
  job id and tells you to run `agro node list` to find the fork.
- `pause` and `resume` call the matching console route.
- `cold-pause <hand>` requests the move of a paused hand to cold storage before
  its cold delay ends. `<hand>` is an index, an alias, or a UUID. The command
  resolves `<hand>` to the UUID and reads the pause id before it sends the
  request. The command prints
  `requested cold storage for hand <hand> at <requestedAt>`.
- `cold-pause` needs operator authority. With brain authority, the command
  prints `cold-pause needs operator authority: rerun with --operator` and
  exits 1.
- The move starts at a later console check. The console runs a check every
  5 minutes, and the move can wait with no time limit. The command has no
  cancel action. A resume before the move starts ends the request. While the
  move runs, the console refuses a resume. A repeated request for the same pause
  keeps the first `requestedAt`.
- `cold-pause <hand> --status` sends only GET requests and prints four lines:
  `hand`, `move to cold`, `pause id`, and `requested at`. The value of
  `move to cold` is `available`, `requested`, or `unavailable`.
- `cold-pause --json` prints one JSON line with `id`, `index`, `alias`,
  `status`, and `requestedAt`. With `--status --json`, the keys are `id`,
  `index`, `alias`, `moveToCold`, `pauseId`, and `requestedAt`.
- `cold-pause` exits 0 on success. A console refusal, a request for a hand that
  is not paused, or a bad argument exits 1. Missing console credentials exit 2.
  For a console refusal such as HTTP 409 `COLD_PAUSE_CHANGED` or HTTP 409
  `NODE_OPERATION_CONFLICT`, the command prints the console line.
- If the console gives no pause id, `cold-pause <hand>` sends no request to
  move, prints its own line, and exits 1. A new pause can have no pause id until
  the console records the pause as complete.
- If the console returns HTTP 403 to `destroy` without an error code, the
  command prints `destroy needs the admin role in agro-console`. For other
  HTTP 403 responses, the command prints the console message and exits 1.
- `agro node check [--ssh-key <uuid>]...` sends only GET requests and creates
  nothing. The command exits 0 only when no line starts with `fail `.
- With brain authority, `check` reads `/api/nodes` and prints
  `ok console: <url>` or `fail console: ...`, then one line for each
  `--ssh-key` id in the console SSH keys.
- With operator authority, `check` finds each `--ssh-key` id in the console SSH
  keys. Without `--ssh-key`, `check` finds `~/.ssh/id_ed25519.pub` there. The
  command prints one line for the SSH key check, the free tier eligibility, and
  the org credit. The credit line never changes the exit status.
- `--docker`, `--t3`, `--code-server`, `--desktop`, `--disposable`,
  `--ssh-key`, `--count`, `--idle-timeout`, `--json` on `create`, and the
  `check`, `lifecycle`, and `cold-pause` verbs apply only to console hands. The
  exe.dev and docker providers refuse them and exit 1.
- The console and docker providers take the profiles `base`, `hand`, and
  `brain`. The default is `hand`. On the console, each app flag requires
  `brain`. A docker `base` has no sshd and no `agro` CLI. A console `base`
  is a hand without the `agro` CLI. It keeps sshd and Docker. The exe.dev
  provider refuses `--profile` and exits 1.

### exe.dev hands

- An exe.dev hand is a VM with the tag `agro-hand`. `agro node list` shows
  only tagged VMs. Enroll an existing VM with `ssh exe.dev tag <vm> agro-hand`.
  Enrollment changes no AGRO state.
- The verbs need no brain token. Each verb first runs `ssh exe.dev whoami`. If
  the check fails, the verb exits 2 and prints the remedy: register the brain
  SSH public key with the exe.dev account.
- `<hand>` is the VM name. The brain remote is `hand-<vm>`. SSH connects to
  the `ssh_dest` from `ssh exe.dev ls --json`, for example `<vm>.exe.xyz`, and
  the brain pins the host key by the VM name.
- Remote commands run in a login shell (`bash -lc`), so `agro` resolves on
  `PATH`.
- The verbs map to the exe.dev account API:

  | Verb | exe.dev command |
  |---|---|
  | `list` | `ssh exe.dev ls --json`, filtered by the tag `agro-hand` |
  | `create` | `ssh exe.dev new --json --name <name> --tag agro-hand` |
  | `fork` | `ssh exe.dev cp <hand> [<name>] --copy-tags` |
  | `pause` | `ssh exe.dev pause <hand>` |
  | `resume` | `ssh exe.dev resume <hand>` |
  | `destroy` | `ssh exe.dev rm <hand>` |

- `create` waits up to 15 minutes for the status `running`. `--spec` applies
  only to console hands and docker hands. The exe.dev verbs refuse `--spec`.
- Guards: `fork`, `pause`, `resume`, and `destroy` exit 1 without a change when
  the VM lacks the tag `agro-hand`. Each write verb exits 1 without a change
  when the hand, the fork name, or the create name names the brain. The brain
  is the VM whose name or SSH host label equals the host name.
- exe.dev account authority is broader than a brain token. The tag guard and the
  brain guard are the only fence.

### Docker hands

- A docker hand is a container on the Docker host of the brain. The hand uses
  local host resources and no paid provider. The verbs need no console token.
- Each verb first runs `docker version --format '{{.Server.Version}}'`. If the
  check fails, the verb exits 2 and prints the remedy:
  `start Docker or mount the Docker socket into this brain`.
- `<hand>` is the hand name. `create --name <name>` sets the name. The name
  must match `^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$`: 2 to 40 characters,
  with no dash at the start or the end. `fork --name` has the same rule. Each
  verb except `recreate` accepts a legacy hand with a name of 1 character.
  Without `--name`, the name is 6 lowercase hex characters, and the brain
  remote is `hand-<hex>`.
- A hand reference is the hand name or the full 64-character container id.
  The container name is not a reference: `agro-hand-foo` names a hand called
  `agro-hand-foo`. A short id prefix never matches a hand. After the label
  check, each verb acts on the hand by its full container id.
- Identity: the container name and the host name are `<name>`. The container
  has the labels `agro.hand=1`,
  `agro.hand.name=<name>`, `agro.hand.spec=<spec>`,
  `agro.hand.profile=<profile>`, and `agro.node.user=<user>`. `<user>` is the
  [node user](#the-node-user-mifune-and-sandbox): `mifune` on a new image,
  `sandbox` on an older node. A host folder or a named volume holds
  `/home/<user>`; see [the home of a docker node](#the-home-of-a-docker-node).
  For a host folder, the container has the label `agro.hand.volume=<folder>`.
  For a volume that `--volume` mounted, the container has the label
  `agro.hand.volume=mounted`. `recreate` keeps this label. For each other node, `create`, `fork`, and
  `recreate` set the label to an empty value. The brain remote is `hand-<name>`.
  The brain pins the host key by the full container id.
- Legacy names: `agro` 0.57.0 or older named the container and the volume
  `agro-hand-<name>`. Each verb finds a legacy container by `<name>`.
  `agro node recreate <name>` renames the container to `<name>`. The volume
  keeps its name, because no verb renames a volume.
- The label `agro.hand.name` owns the identity. A verb with the reference
  `<name>` never acts on a container whose label names another node.
- Each hand has the label `agro.hand.mode=container` or
  `agro.hand.mode=host`. A brain in one mode cannot reach a hand from the
  other mode. `list` shows no SSH host for that hand. `exec` and `fetch` exit
  1 with
  `hand <name> was created by a brain in <mode> mode; run this verb from a brain in <mode> mode`.
  `agro node shell` reaches a base of either mode through `docker exec`. The
  host recreates a hand of either mode, and the new container keeps the mode.
- Host keys: a fork and a recreated hand get new sshd host keys. A restart of
  a hand keeps the sshd host keys.
- Name collisions: `create` and `fork` exit 1 before any change when a
  container named `<name>` or `agro-hand-<name>` exists. They also exit 1 when
  a volume named `<name>_workspace` or `agro-hand-<name>` exists, unless
  `create --volume` names that volume. The volume refusal names the volume,
  says that the volume can hold kept data, and names two remedies:
  - To keep the data, run `create --name <name> --volume <volume>`. When both
    volumes exist, use another node name.
  - To delete the data, run `docker volume rm <volume>`.

  For a volume whose labels do not name the node, the refusal also says that
  the volume is not a hand volume. If the command cannot verify the owner of
  the new volume, the command exits 1, keeps the volume, and names the same two
  remedies.
- Each call labels its new volume and its new container with the same owner
  value. When `create` or `fork` fails, the command removes only the resources
  with its own owner value. If `docker run` fails after Docker creates the
  container, the command removes that container and its own volume. The
  command never removes a resource with another owner value. If the command
  cannot remove its own container, volume, or image, the error names the
  cleanup failure and a remedy. Cleanup removes the container first, then the
  fork image, then the volume. The remedy depends on the resources that stay:
  - The container, alone or with the others:
    `agro node destroy <name> --provider docker`. For a brain on a volume that
    `--volume` mounted, the remedy is
    `agro node destroy <name> --provider docker --keep-volume`, which keeps
    that volume. For a hand or a base, `destroy` keeps such a volume without
    the flag. For a home in a host folder, no node needs the flag.
  - Only the volume: `docker volume rm <name>_workspace`.
  - The fork image and the volume: `docker volume rm <name>_workspace`, then
    `agro node destroy <name> --provider docker`.
  - Only the fork image:
    `docker image rm agro-hand-<name>:fork-<owner value>`.
- If a volume inspect fails with an error other than "not found", `create`,
  `fork`, and `destroy` exit 1 with that error.
- When two calls use the same name, the losing call never removes the hand or
  the volume of the winning call. `fork` commits the stopped source to the
  unique image tag `agro-hand-<name>:fork-<owner value>`. Then `fork` claims
  the name with the owner-labeled volume and copies the volume. A losing
  `fork` removes only its own image.
- `fork` copies the home volume or the host folder that the source mounts.
  The copy is always the new volume `<new>_workspace`. If the source mounts no
  home at `/home/<user>`, or if that volume or folder is missing, `fork` exits 1
  and creates nothing.
- `fork` needs a stopped source. For a running, paused, or restarting source,
  `fork` exits 1 with
  `fork needs a stopped source; run agro node pause <source> --provider docker first`.
- `agro node recreate <hand>` replaces the container of a docker hand with a
  container from the current `docker run` spec of the provider. The spec
  includes the label `devcontainer.metadata=[{"remoteUser":"<user>"}]`, so
  VS Code "Attach to Running Container" attaches as `<user>`. The spec also
  includes `SANDBOX_NAME=<name>` and the agro `zsh` prompt seed. The new
  container keeps the hand name, the image, the home, the profile, the
  spec label, and the network mode. It also
  keeps the CPU and memory limits of the old container. It
  gets a new owner value and a new container id. `<user>` comes from the label
  `agro.node.user` of the image. The new container mounts the same volume or
  host folder at `/home/<user>`.
- Before a change, `recreate` runs `docker diff` on the old container. It
  ignores the paths that each start writes: `/etc/ssh` and below,
  `/run/sshd`, and `/run/sshd.pid` from the start script, and the `--init`
  mount point `/usr/sbin/docker-init`. It ignores the login records that sshd
  writes at each SSH login: `/var/log/wtmp`, `/var/log/wtmp.db`,
  `/var/log/btmp`, `/var/log/lastlog`, `/run/utmp`, and `/run/motd.dynamic`.
  For a brain, it ignores the guard files, the group files in `/etc`, and the
  socket mount point that each brain start writes.
  It also ignores the `C` entries of
  their parent folders, such as `/etc`, `/run`, `/usr`, `/usr/sbin`, `/var`,
  and `/var/log`, when no other change is below them. It also ignores the
  home of the old container, `/home/<old user>`.
  When another path remains, `recreate` lists each path with its change kind
  (`A`, `C`, or `D`), sorted by path, and exits 1 without a change. Above 20
  paths, a count per path prefix comes before the list.
  `--discard-container-changes` lists the same paths, then recreates the
  hand. Recreate discards these changes.
- `recreate` stops a running old container and renames it to
  `<name>-recreate-old`. A legacy container gets the name
  `agro-hand-<name>-recreate-old`. Then `recreate` starts the new container as
  `<name>`, waits for sshd, and seeds the prompt. A base has no sshd, so
  `recreate` does not wait for it. On success it removes the
  old container. On failure it removes the new container, renames the old
  container back, starts the old container if the old container was running, and exits 1.
  `recreate` never removes the hand home. `recreate` keeps the run state:
  for a stopped hand, it stops the new container after the sshd wait and the
  prompt seed, then removes the old container.
- `recreate` of a legacy container exits 1 before it stops the hand when
  another container has the name `<name>`. Rename or remove the other
  container, then run `recreate` again.
- `recreate` of a legacy hand with a name of 1 character exits 1 before it stops
  the hand. Docker needs a container name of 2 characters or more. Copy the hand
  to a longer name:
  1. Run `agro node pause <name> --provider docker`.
  2. Run `agro node fork <name> --provider docker --name <new name>`.
  3. For a brain, run
     `agro node recreate <new name> --provider docker --profile brain` on the
     host.
- When `recreate` renames a legacy hand of container mode, the SSH host of the
  hand changes. The git remote `hand-<name>` in a brain project then points at
  the old host `agro-hand-<name>`. `agro node fetch` runs no `git fetch`, exits
  1, and prints the command that fixes the remote:
  `git -C <project> remote set-url hand-<name> <user>@<name>.agro-hands:projects/<owner>/<repo>`.
- If `recreate` stops before the end, the old container can stay as
  `<name>-recreate-old` or `agro-hand-<name>-recreate-old`, and
  `agro node list` does not show it.
  Run `agro node recreate <name> --provider docker` to restore it. When the
  hand has no other container, the command gives the backup its original name,
  prints `restored hand <name> from an interrupted recreate`, and exits 0
  without a recreate. When the hand has another container, the command exits 1,
  names both containers and their ids, and names the remedy
  `docker rm <backup container>` after you check the new container.
- `recreate` exits 1 for a paused hand. It also exits 1 for a hand that mounts
  no home at `/home/<user>`, and for a hand whose volume or host folder is
  missing.
- The host recreates a hand of either mode, and the new container keeps the
  mode of the old container. A brain in a container recreates only a hand of
  its own mode, and exits 1 for a hand of the other mode.
- `recreate` of a hand or a brain changes the SSH key. The new container gets
  the `~/.ssh/id_ed25519.pub` of the machine that runs `recreate`, in place of
  the key of the old container. Without that file, `recreate` exits 1.
- When the host recreates a hand of a brain in a container, the host key
  replaces the brain key. If the two keys differ, `exec`, `fetch`, `update`, and
  `shell` from that brain lose SSH access. The brain keeps access only when
  `~/.ssh/authorized_keys` in the hand home holds the brain key.
  To write the brain key again, run
  `agro node recreate <hand> --provider docker` from that brain. This remedy does
  not apply to a graduated brain, because only the host recreates a brain.
- `recreate` and `--discard-container-changes` apply only to docker hands. With
  another provider, the command exits 1.
- `fork` copies the home in a temporary copy container. The copy container
  has empty `agro.hand`, `agro.hand.name`, `agro.hand.spec`, and
  `agro.hand.owner` labels. The copy container has fixed caps: 1 GiB memory
  with swap off, 1 CPU, and 256 processes. The caps of the new hand do not
  apply to the copy container. The copy container runs with no network
  (`--network none`).
- Readiness: before `create` and `fork` return, the command waits up to 30
  seconds for sshd on IPv4 or IPv6. For a brain, the limit is 180 seconds. For
  a base, the command does not wait for sshd. If sshd does not start, the command
  removes the new hand and exits 1. The error adds the `docker exec` failure
  detail after the time limit message.
- The image is `ghcr.io/mifunedev/mifunetu:<CLI version>`. A dev or prerelease
  CLI build refuses `create` with `docker hands need a released CLI version`.
- `create` pulls the image only when the image is missing. The pull uses an
  empty `DOCKER_CONFIG`, because the image is public. The pull keeps the active
  Docker endpoint: `DOCKER_HOST`, else the endpoint of the current docker
  context. A context that `DOCKER_CONTEXT` selects counts as the current
  context. The pull runs without `DOCKER_CONTEXT`, so the empty
  `DOCKER_CONFIG` works.
- For a `tcp://` endpoint with `DOCKER_TLS_VERIFY` set, the pull keeps
  `DOCKER_TLS_VERIFY`. The cert path is `DOCKER_CERT_PATH`, else the original
  Docker config folder: `DOCKER_CONFIG`, else `~/.docker`. The pull does not
  change these settings for a `unix://` or `npipe://` endpoint.
- `create` installs the pinned `@mifune/agro@<CLI version>` and the pinned
  `cc-safety-net` in a hand or a brain as the node user. A base gets no
  install. The install has four steps:
  1. install: stage both packages in `~/.agro/cli/<CLI version>/` with one
     `npm i`.
  2. verify: the staged `cc-safety-net` must have the pinned version and an
     executable `node_modules/.bin/cc-safety-net`. `npm audit signatures`
     must report a `verified attestation`. The
     staged `package-lock.json` and the package `package.json` must name
     `<CLI version>`. The lock must hold a `sha512-` integrity. The predicate
     type of the npm provenance attestation must start with
     `https://slsa.dev/provenance/`. `agro.baselayerContract` must be a
     positive integer. Then the step writes the record to
     `~/.agro/cli/<CLI version>/.install-set.pending` with `previous` set to
     `null`. The staged `agro --version` must print `<CLI version>`.
  3. link: point `~/.agro/cli/current` at the version, and
     `~/.local/bin/agro` and `~/.local/bin/cc-safety-net` through `current`.
  4. record: move `.install-set.pending` to `~/.agro/install-set.json`.
     See [The staged update](#the-staged-update).

  If a step fails, `create` exits 1. The error names the failed step and ends
  with
  `the hand container stays; run agro node destroy <name> --provider docker`.
  For a brain on a volume that `--volume` mounted, the command in the error
  also has `--keep-volume`, which keeps that volume. For a hand, `destroy`
  keeps such a volume without the flag. For a home in a host folder, the error
  also ends with `the host folder <folder> stays; mount it with --volume <folder>`.
- A brain is a docker node with the host Docker socket mounted at
  `/var/run/docker.sock`. Two doors make a brain:

  | Door | Where | Result |
  |---|---|---|
  | `agro node create --provider docker --name <brain> --profile brain` | the host | a new brain with a home, the pinned `agro` install, a workspace, and a harness |
  | `agro node recreate <hand> --profile brain` | the host | the hand graduates to a brain and keeps its name and its home |

  Only the host creates, recreates, or destroys a brain. Inside a brain,
  `create --profile brain`, `recreate` of a brain, and `destroy` of a brain
  exit 1 before any change. Inside any container, `recreate --profile brain`
  exits 1 before any change.
- After the `agro` install, `create --profile brain` runs two setup steps in
  the brain:
  1. The workspace step runs `agro workspace create`.
  2. The harness step runs `agro harness install <id>` in
     `~/.agro/workspaces/harness`.

  `--harness <id>` selects the harness. The default harness is `claude`.
  `--harness` applies only to `--profile brain`. An unknown id exits 1 before
  any change. When a setup step fails, `create` keeps the brain and exits 1.
  The error names the failed step and the commands that complete the setup.
- The graduation runs the `recreate` checks first. When `recreate` refuses,
  the graduation exits 1 and mounts no socket. A base cannot graduate. A later
  `agro node recreate <brain>` keeps the socket. After a graduation, run
  `agro node shell <brain>`, then `agro workspace create` and
  `agro harness install <harness>` in the brain. The host cannot reach a brain
  of container mode over SSH. For that brain, use the `docker exec` command in
  [Attaching](#attaching-to-a-sandbox-or-a-hand-agro-node-shell-sandboxhand).
- `agro workspace create` and `agro harness install` add their
  versions to `~/.agro/install-set.json`. `agro harness uninstall <harness>`
  removes the harness from that file.
- AGRO removed `--docker-socket`. On each node verb, the flag exits 1 and names
  `--profile brain`. `recreate` accepts only `--profile brain`. A plain
  `recreate` keeps the profile of the node.
- A brain mounts `/var/run/docker.sock`. When the Docker endpoint is
  another unix socket, for example rootless Docker or a custom `DOCKER_HOST`,
  `create --profile brain` and `recreate` to a brain exit 1.
- At each start, a brain runs these steps as root, in this order:
  1. Install the pinned `cc-safety-net` in `/usr/local` and the Claude Code
     managed settings in `/etc/claude-code`.
  2. Give the group `docker` access to the socket.
  3. Restore `hermes` and `openclaw` gateways in the background when
     `~/.pi/gateway/<gateway>.state` exists (boot does not autostart
     `pi` or `slack`). The restore runs `agro gateway <gateway>` as the
     node user with the cached CLI in `~/.agro/cli/current`. A failed
     gateway prints `[brain] gateway <gateway> was not restored` to the
     container log.
  4. Start sshd.

  When step 1 or step 2 fails, the start stops before sshd. The node user
  cannot write the root-owned guard files without `sudo`. The `sudo` rule of
  the node user stays. `docker-init` is PID 1, so Herdr and named tmux
  sessions stay alive after each client disconnects.
- `create --volume <volume>` mounts an existing home volume at
  `/home/<user>`. For an absolute path in `--volume`, see
  [the home of a docker node](#the-home-of-a-docker-node). `create` refuses a missing
  volume. `create` also refuses a volume in use by a container, running or
  stopped. When the home of a hand or a brain has no `~/.local/bin/agro`,
  `create` runs the pinned `agro` install. Other home files stay.
  `agro node destroy` of a hand keeps a volume that `--volume` mounted, also
  after a recreate and with volume labels that name the hand. For another
  volume, `destroy` checks the volume labels. It removes the volume only when
  the labels are `agro.hand=1` and `agro.hand.name=<name>`. `agro node destroy`
  of a brain without `--keep-volume` removes the mounted volume with any label.
  `destroy` never removes a host folder.
- On the host, `agro node destroy <brain> --provider docker` asks for the typed
  brain name. Then it removes the brain container and the mounted home volume.
  The command keeps a host folder.
  Without a terminal and without `--yes`, the command exits 1 and removes
  nothing. `--keep-volume` keeps the home volume of a brain. For another node,
  `--keep-volume` exits 1. See
  [the confirmation policy](#agro-node-destroy-and-its-confirmation-policy).
- `create` and `fork` write the agro `zsh` prompt to `/home/<user>/.zshrc`
  as the node user, only when the file is empty or missing. A non-empty
  `~/.zshrc` stays unchanged. Each hand gets `SANDBOX_NAME=<name>` in the
  container and in its SSH sessions, so the prompt shows the hand name. A
  hand from an earlier release keeps its `~/.zshrc`. A `fork` of that hand
  gets the prompt when the copied `~/.zshrc` is empty.
- Only the default brain SSH public key goes to the hand. No token, secret
  file, or private key goes to the hand. If the brain SSH public key does not
  exist, `create` exits 1. A base gets no key and needs no key.
- Each start of a hand or a brain writes one public key to the root-owned file
  `/etc/ssh/agro_authorized_keys/<user>`. The key comes from the machine that
  ran `create`, `fork`, or the last `recreate`. sshd reads that file and the
  `.ssh/authorized_keys` file of the user. The start script never writes to
  the hand home. A key that a user adds to the user `authorized_keys`
  file on the hand stays after a restart.
- `--spec` sets the CPUs and the memory of a docker node:

  | `--spec` | CPUs | Memory |
  |---|---|---|
  | `n2` | 1 | 2 GiB |
  | `n4` | 2 | 4 GiB |
  | `n8` | 4 | 8 GiB |
  | `n16` | 4 | 16 GiB |
  | `n32` | 8 | 32 GiB |
  | `n64` | 8 | 64 GiB |

  The default spec is `n4`. Another value exits 1. With `--spec`, `create` and
  `fork` print one line on stderr with the new meaning and the old meaning:
  `--spec <spec> on docker now means <new size>; it meant <old size> before this release`.
- `--cpus <n>` sets the CPUs: a positive number up to the host CPU count, with
  at most two decimals. `--memory <size>` sets the memory: `<N>g` or `<N>m`, at
  least `512m`. Each flag replaces the value of the spec. The label keeps the
  spec name. Without `--cpus`, a spec with more CPUs than the host exits 1.
- Without `--spec`, `--cpus`, and `--memory`, `fork` keeps the CPU and memory
  limits of the source. `recreate` keeps the limits of the old container and
  takes none of these flags.
- Each docker node always gets these caps:

  | Cap | `docker run` flags |
  |---|---|
  | Memory | `--memory <memory> --memory-swap <memory>` (swap off) |
  | CPU | `--cpus <cpus>` |
  | Processes | `--pids-limit 1024` |
  | OOM priority | `--oom-score-adj 1000` |
  | Restart | `--restart unless-stopped` |
  | Init process | `--init` |

  A process that goes above the memory cap gets the OOM kill inside the hand.
  The host and the hand container continue to run.
- Admission: `create` and `fork` add the memory caps of all labeled hands,
  running or stopped, to the new cap. `fork` also adds 1 GiB for the temporary
  copy container. If the total is more than 75% of the
  `docker info` MemTotal, the command exits 1 and creates no hand. The command
  does the check again after `docker run`. Each concurrent create does this
  second check. If concurrent creates go above the 75% limit, one hand or
  both hands roll back, and each call that rolls back exits 1.
- Network: the brain uses container mode when `/.dockerenv` or
  `/run/.containerenv` (Podman) exists. In
  container mode, the provider accepts two host names for the brain container:
  - The default host name, which is the first 12 characters of the container
    id. The provider checks that the container id starts with the host name.
  - The container name, which `agro node create --profile brain` and
    `agro node recreate <hand> --profile brain` set. The container name is
    `<name>`, or `agro-hand-<name>` for a legacy brain. The provider checks that
    the container name and the configured host name equal the host name. The
    provider also checks the labels `agro.hand=1` and `agro.hand.name=<name>`
    and the Docker socket mount.

  The provider does this identity check before a network connect. `pause`,
  `resume`, and `destroy` do the same check. If the check fails, or for any
  other host name, the verbs exit 1 with the remedy: run the brain container
  with its default host name.
- In container mode, each hand runs only on the Docker network `agro-hands`.
  The network has the label `agro.hand.network=1`. The provider creates the
  network when the network is missing. The provider refuses a network named
  `agro-hands` without that label. SSH connects to `<user>@<name>.agro-hands`
  on port 22. For a legacy container, SSH connects to
  `<user>@agro-hand-<name>`. Each new container also gets the network alias
  `<name>.agro-hands`.
- Before `create`, `fork`, `recreate`, and each verb that resolves a hand, the
  provider connects the brain container to `agro-hands` when the brain is not on the
  network. The verbs that resolve a hand include `exec`, `fetch`, and
  `create --project`. Thus a recreated brain container reaches its hands again
  on its next verb that resolves a hand. `list` does not connect the brain to
  `agro-hands` and does not create the network.
- Exposure: all hands and the brain container share the `agro-hands` bridge.
  A hand can reach a service that the brain or another hand listens on, on
  any interface. Bind a service for the brain only to `127.0.0.1`.
- The brain container needs one network that the provider accepts. For each
  brain container, the provider accepts a user-defined network other than
  `agro-hands`, without `internal: true`. Only for a brain container whose host
  name is its container name, the provider also accepts these networks:
  - The default `bridge` network.
  - `agro-hands` as the only network. For example, a brain that the host
    graduated from a hand of container mode has only `agro-hands`. The provider
    then makes no network connect.

  The provider refuses `host`, `none`, and internal networks for each brain
  container. If the provider accepts no network of the brain, the verbs that
  connect the brain exit 1. The provider never connects that brain to
  `agro-hands`. A brain in egress mode has only an internal network, so the
  brain cannot run docker hands.
- Concurrent first calls are safe. A `docker network create` or
  `docker network connect` that finds the network or the endpoint already
  there counts as a success, after the label check.
- The labeled network and the brain connection stay after the last hand is
  gone. `destroy` does not disconnect the brain and does not remove
  `agro-hands`. To remove the network when no hand remains, run
  `docker network disconnect agro-hands <brain>`, then
  `docker network rm agro-hands`.
- For a registry sandbox, `agro node destroy <name>` runs
  `docker compose down -v` and removes the sandbox network. The hands are not on the sandbox network, so the hands do not stop
  the removal. The hands continue to run on `agro-hands` after the brain is
  gone. Run `agro node destroy <hand> --provider docker` to remove each hand.
- Without `/.dockerenv` and `/run/.containerenv`, the brain uses host mode. A
  VM booted from the AGRO image has neither file and uses host mode. In host mode, the hand publishes sshd on `127.0.0.1`
  with an ephemeral port. Each call reads the port with `docker port`. A base
  publishes no port.
- In host mode, the Docker endpoint must be local. The endpoint is
  `DOCKER_HOST`, else the endpoint of the current docker context. The
  endpoint must be a `unix://` or `npipe://` socket, or a local TCP endpoint:
  `tcp://127.0.0.1`, `tcp://localhost`, or `tcp://[::1]`, on any port. The
  provider refuses a remote endpoint, for example `ssh://` or a `tcp://`
  address on another host, with
  `docker hands need a local Docker endpoint in host mode; <endpoint> is remote`.
  `list`, `pause`, `resume`, and `destroy` also need a local Docker endpoint
  in host mode. If `DOCKER_HOST` is not set and the endpoint of the docker
  context is not readable, the verbs exit 1 with
  `could not read the Docker endpoint: <detail>`.
- In host mode, the remote `hand-<name>` stores
  `<user>@127.0.0.1:projects/<owner>/<repo>` with no port. The port changes
  after `pause` and `resume`. Use `agro node fetch` or `agro node exec` for
  the hand. A plain `git fetch hand-<name>` does not know the port.
- Remote commands run in a login shell (`bash -lc`), so `agro` resolves on
  `PATH`. `exec`, `fetch`, and `create --project` use SSH as for the other
  providers. `exec` on a base uses `docker exec` and `sh -lc`. Docker `create --project` marks each remote that it creates with
  `git config remote.<remote>.agroHand docker`. If the brain remote
  `hand-<name>` exists and has this marker, `create --project` points the
  remote at the new hand. The command then prints
  `agro node create: remote <remote> pointed <old-url> -> <new-url>` to
  stderr. If the remote already has the new URL, the command keeps the remote
  and prints no notice. A host-mode remote URL never changes, so
  `create --project` keeps that remote without a notice. For an existing
  remote without the marker, and for console and exe.dev hands,
  `create --project` fails when the remote exists.
- `create` prints the name, the status, the spec, and the SSH host. A host
  brain also gets the SSH port. For a home in a host folder, `create` also
  prints `home folder: <path>`. `list --json` prints `name`, `provider`,
  `profile`, `size`, `status`, `spec`, `sshHost`, `sshPort`, `desc`, and
  `installSet` for each docker node. `spec` is the spec label. `installSet` is
  the parsed `~/.agro/install-set.json` of a running node. `installSet` is
  `null` when the node does not run, or when the CLI cannot read or parse the
  file.
- The verbs map to Docker commands:

  | Verb | Docker command |
  |---|---|
  | `list` | `docker ps -a --filter label=agro.hand=1` |
  | `create` | `docker volume create`, `docker run`, then the agro install in a hand or a brain, then the setup steps of a brain. For a host folder, a temporary container prepares the folder in place of `docker volume create`. |
  | `fork` | `docker commit` of the stopped source to `agro-hand-<new>:fork-<owner value>`, a copy of the home into a new volume, then `docker run` |
  | `pause` | `docker stop`; for a paused hand, `docker unpause`, then `docker stop` |
  | `resume` | `docker start`; for a paused hand, `docker unpause` |
  | `destroy` | `docker rm -f`, then `docker image rm` of the fork image, then `docker volume rm` of a volume that `create` or `fork` made; for a brain, `docker rm -f`, then `docker volume rm` of the home volume. A host folder stays. |

- Without a container, `destroy` never deletes a volume. The labels of a kept
  volume `<name>_workspace` or `agro-hand-<name>` can name the hand. In that
  case, `destroy <name>` exits 1 and changes nothing. The
  error says that the volume stays and names the same two remedies as a name
  collision. When only a leftover fork image `agro-hand-<name>:fork-...`
  remains, `destroy <name>` removes the image. After an interrupted recreate,
  the container `<name>-recreate-old` or `agro-hand-<name>-recreate-old` can
  hold the volume. In that case, both remedies fail. If one of these containers
  exists, run
  `agro node recreate <name> --provider docker` instead. The command gives the
  container its old name back.
- If `destroy` removes the container but exits 1, the volume can stay. To
  delete the data in the volume, run `docker volume rm <volume>` with the home
  volume that the container mounted. If a fork image also stays,
  then run `agro node destroy <name> --provider docker`.
- The volume stays by design after a destroy with `--keep-volume`. It also stays
  after a destroy of a hand when `--volume` mounted the volume, or when the
  volume labels do not name the hand. In these cases, delete the volume only when
  you no longer need its data.
- Guards: no verb changes a container without the label `agro.hand=1`. A
  refused verb exits 1 without a change.
- Operator exception: the operator allows two changes to the brain container:
  `docker network connect agro-hands <brain>` and
  `docker network disconnect agro-hands <brain>`. The provider runs only
  `docker network connect agro-hands <brain>`. A verb that runs in a brain
  makes no other change to the container of that brain.
- The two brain guards apply only to a brain in a container. One guard
  compares the host name, and the other guard compares the container id. A
  brain in host mode can give a hand the host name of the brain.
- The docker provider refuses `--operator`, the `check`, `lifecycle`, and
  `cold-pause` verbs, and the console-only `create` flags: `--disposable`,
  `--docker`, `--t3`, `--code-server`, `--desktop`, `--ssh-key`, `--count`,
  `--idle-timeout`, and `--json`. Each refusal exits 1.
- Docker hands have no disk or IO caps, no GPUs, no desktop, and no Docker
  inside the hand. The provider uses only the local Docker host, not a remote
  Docker host.

### The home of a docker node

The home `/home/<user>` of a docker node is a host folder or a named volume. On
a new node, `<user>` is `mifune`. The command `agro node create --provider docker`
selects the home:

| Where `create` runs | `--volume` | Home |
|---|---|---|
| on the host | absent | the host folder `~/.agro/nodes/<name>`, or `$AGRO_HOME/nodes/<name>` when `AGRO_HOME` has a value |
| in a brain container | absent | the named volume `<name>_workspace` |
| on the host or in a brain container | a volume name | that existing volume |
| on the host or in a brain container | an absolute path | that folder on the Docker host |

`create` makes the default folder when the folder is missing. For a host folder,
`create` prints `home folder: <path>`. A node that exists keeps its volume.

The node homes have their own folder, because the host runs scripts from
`~/.agro/workspaces` and a node can write to its home. When a host command needs a
project or a harness root, the command refuses a path in `~/.agro/nodes`, also
through a link. `agro vendor` also refuses a target or a source folder there. The
check uses the current `AGRO_HOME`, so use the same `AGRO_HOME` for each command.

For a host path in `--volume`, these rules apply:

- The folder must exist. `create` exits 1 for a missing folder and for a file.
- `create` refuses a relative path, `/`, and a path with a character outside
  `A-Z a-z 0-9 . _ / @ + -`.
- `create` refuses a folder that a container uses, running or stopped. On the
  host, the check compares the exact path and the real path, so the check finds a
  link to the same folder. In a brain container, the check compares only the exact
  path. The check does not find a container that uses a parent folder or a child
  folder.
- Without `--allow-host-home`, `create` refuses a whole host home: `/root`,
  `/home`, `/home/<x>`, `/Users`, and `/Users/<x>`. On the host, `create` also
  refuses your home, the real path of your home, and each parent of these paths.
  In a brain container, the CLI does not know the host home, so the CLI refuses
  only the listed paths.

**Warning:** with `--allow-host-home`, the node can change and delete each file
in the host home, SSH keys and logins included. Give a folder inside the home
instead.

**Warning:** the node can write to a folder in `--volume`, and AGRO does not protect
the host from that folder. Do not give a folder whose scripts or git hooks the host
runs, for example a host workspace.

The content of the folder sets the owner:

- When the folder is empty, `create` gives the folder to the node user and copies
  the home files of the image into it.
- When the folder has content, `create` changes no owner and no home file before
  the node starts. When the node user does not own the folder or cannot write to
  it, `create` exits 1 and prints the command that changes the owner:
  `sudo chown -R <uid>:<gid> <path>`. For a whole host home, `create` prints no
  `chown` command and tells you to give a folder inside the host home.

On native Linux, when your uid is not the uid of the node user, you cannot read a
folder that `create` gave to the node user. After a successful `create` on the
host, the command then prints one note on stderr with the path and the reason. The
command does not change a mode or an owner to give you access.

If `create` fails after it makes or prepares the folder, the folder stays. The
error names the `--volume <folder>` option that mounts it. For a whole host home,
the error does not name the option.

The host folder has three limits:

1. **A brain container keeps the named volume.** Without `--volume`, `create` in
   a brain container uses `<name>_workspace`, because the CLI cannot know the
   host home there. To use a host folder, give `--volume <path>` with a path on
   the Docker host.
2. **`fork` always makes a named volume.** `fork` copies the home into
   `<new>_workspace`, also on the host and also from a host folder.
3. **The default folder must be empty.** `create` refuses the default folder when
   the folder has content or is a symbolic link. Use another node name, or give the
   real path with `--volume`. `~/.agro` and `~/.agro/nodes` can be links.

The checks have these known limits:

- In a brain container, the folder check does not follow an absolute symlink in
  the path. The check can also fail to find a macOS host path. If `create`
  reports a missing folder that exists, give the real path or run the command on
  the host.
- For a container from another tool, Docker Desktop can report another source
  name. The in-use check can then miss the container.
- AGRO sets no SELinux relabel option on the folder, and no test ran on an SELinux
  host. On an SELinux host, use a named volume. Run `docker volume create <v>`,
  then give `--volume <v>`.

The host folder has this lifecycle:

- `recreate` mounts the same folder again. When the folder is missing,
  `recreate` exits 1 before it stops the node.
- On the host, `resume` checks the folder of a stopped node. When the folder is
  missing, `resume` exits 1 before it starts the node.
- `resume` does no check for a paused node or in a brain container. When Docker
  itself restarts the node, no `agro` check runs. Without the check, Docker Desktop
  can start a stopped node on a new empty folder. On native Linux, the
  documentation of Docker says that Docker refuses a missing folder. No run
  confirmed the native Linux case.
- No verb deletes a host folder. `destroy` removes the container and keeps the
  folder. The next `create` with the same name needs `--volume <folder>`,
  because the default folder has content.
- `--keep-volume` has no effect on the host folder of a brain. For a hand or a
  base, `--keep-volume` exits 1.
- To delete the data, first destroy the node. Then remove the folder on the host.
  The deletion is permanent.

## Apps and domains: `agro app` and `agro domain`

`agro app` and `agro domain` manage the apps and the custom domains of a
console node. Only console nodes have apps. Each verb needs `--node <node>`.
`<node>` and `<fork>` accept an index, an alias, or a UUID. A display name does
not resolve. Without `<app>`, a verb acts on the default app of the node.

The console refuses a brain token for each app and domain route. On a brain,
add `--operator` to use the credentials of `agro auth login`.

| Verb | Console role | Console flags |
|---|---|---|
| `app create` | `operator` | `features.appAliases`; with `<app>`, also `features.multiApps` |
| `app list` | `viewer` | `features.appAliases`, `features.multiApps` |
| `app delete` | `admin` | `features.appAliases`, `features.multiApps` |
| `app publish` | `admin` | `features.appAliases`, `features.multiApps`, `features.publicApps` |
| `app unpublish` | `operator` | `features.appAliases`, `features.multiApps`, `features.publicApps` |
| `app promote` | `admin` | `features.appAliases`, `features.multiApps`, `features.appPromotion` |
| `domain list` | `viewer` | `features.appAliases`, `features.customDomains` |
| `domain add`, `domain verify`, `domain remove` | `admin` | `features.appAliases`, `features.customDomains`; `add --app` also `features.multiApps` |

Publish, unpublish, delete, and promote read the app list to get the app
revision, so these verbs need `features.multiApps` also for the default app.
A 404 after a successful node read names the flags of the route.

Run the steps in this order. The app must exist before the fork, because
`promote` needs the copy of the app that the fork made.

```bash
agro app create web --node 4 --port 3000 --operator
agro domain add app.example.com --node 4 --app web --operator
agro domain verify app.example.com --node 4 --operator
agro app publish web --node 4 --operator
agro node fork 4 --operator
agro app promote web --node 4 --to 7 --operator
```

- `domain add` prints a CNAME record and a TXT record. Create both records at
  the DNS provider, then run `domain verify`. `verify` exits 0 only when the
  console finds both records.
- The domain serves traffic only when its state is `active` and the app is
  public.
- `--to` takes the index that `agro node fork` prints. The console offers no
  promotion back to the source, so `promote` asks for confirmation.
- After a promotion, `agro app list` on the fork can show the wrong URL.
  `promote` prints the URL that it read before the promotion.
- If a write has a network failure, the result is unknown. Run the `list` verb
  to read the state.

## GitHub access through Console: `agro access`

`agro access` connects `git` and `gh` on a node to the access service, without a
GitHub token on the node. The access needs a Console that offers GitHub access
for the node. The guide is in
[GitHub → A computer that Console connects](integrations/github.md#a-computer-that-console-connects).

Run each verb as the same user with the same `AGRO_HOME`.

### `agro access setup`

| Form | Result |
|---|---|
| `agro access setup --account <account>` | Set up `git` and `gh` for one GitHub account. A second run changes nothing. Another account replaces the first account. |
| `agro access setup --account <account> --clear-logins` | Do the setup, and remove an existing login. See [Replace an existing login](integrations/github.md#replace-an-existing-login). |
| `agro access setup --remove` | Remove the setup. The command restores no old login and no old `http_unix_socket` value. A second run exits `0`. |

`<account>` is a GitHub login with at most 39 letters, digits, and single
hyphens.

In each of these cases, `agro access setup --account` exits `1` and changes
nothing:

- `git` or `gh` is missing.
- A GitHub login exists and `--clear-logins` is absent. See
  [Replace an existing login](integrations/github.md#replace-an-existing-login).
- `GH_TOKEN` or `GITHUB_TOKEN` has a value, also with `--clear-logins`.
- `NO_PROXY` or `no_proxy` covers `github.com`, also with `--clear-logins`. With
  such a value, `git` skips the helper and uses plain HTTP.
- `git` or `gh` cannot read its configuration.

If another git setting overrides the settings of AGRO, the command names the
cause, restores the git settings, and exits `1`. If a later step fails, a part of
the setup can stay. Correct the cause that the error names, then run the command
again.

### `agro access status`

`agro access status` checks four parts. If a part is not ready, the command names
the next step for that part. `--json` prints one JSON object, also on
failure.

| Field of `--json` | True when |
|---|---|
| `helper` | The access helper runs. |
| `connector` | Console has a live connection to the helper. |
| `git` | The `git` settings of `agro access setup` are in effect, `git` uses no credential helper for `github.com`, and neither `NO_PROXY` nor `no_proxy` covers `github.com`. |
| `gh` | The settings of `gh` have the socket and the placeholder. |

The object also has the field `account`. Without a setup, `account` is `null`.
The command does not check `GH_TOKEN` and `GITHUB_TOKEN`.

### `agro access listen`

`agro access listen` runs the access helper in the foreground. Console starts
the helper on a node. SIGTERM or SIGINT stops the helper.

| Endpoint | Purpose | Who can connect |
|---|---|---|
| `127.0.0.1:17893` | the connection from Console | only the local account `agroaccess`, not root |
| `127.0.0.1:17894` | the HTTP proxy for `git` | only the user of the helper, not root |
| `${AGRO_HOME:-~/.agro}/run/access.sock` | the socket for `gh` | the user of the helper, and root |

- The helper opens no outbound connection and holds no token. Before the helper
  sends a request, the helper removes the `Authorization` header.
- If the helper cannot find the owner of a connection to port 17893 or port
  17894, the helper refuses the connection.
- The proxy accepts only requests for `http://github.com/`. Each other request,
  and each `CONNECT` request, gets status 403. The settings of
  `agro access setup` change the HTTPS and SSH URLs of the account to this form.
- The helper cannot protect a port before the helper starts. Give local accounts
  only to trusted users. Until the operator frees the port, a local program that
  takes a port before the helper starts has these effects:
  - On port 17893, the program can send requests as this computer.
  - On port 17894, the program can read what `git` sends and can send false
    answers. The program gets no GitHub token, because `git` has none.
- A new connection from Console replaces the old connection.
- At most 16 requests are open at the same time. Each other request waits.
- The helper never repeats a request. If a write fails, read the state at GitHub
  before you run the command again.
- The helper prints only its endpoints and the state of its connections.
- If a port is in use or another helper has the socket, `agro access listen`
  exits `1` and names the port or the socket.

The helper itself gives `git` and `gh` these answers:

| Status | Meaning |
|---|---|
| 503 | Console has no connection to this node, or the access service has too many open requests. Run `agro access status`. |
| 502 | The connection ended before the answer, or the access service did not complete the request. |
| 504 | No data moved for 90 seconds. |

### Exit codes of `agro access`

| Exit | Meaning |
|---|---|
| `0` | `setup` is complete, all four parts of `status` are ready, or a signal stopped `listen`. |
| `1` | `setup` refused or failed, a part of `status` is not ready, or `listen` did not start. |
| `2` | The input is invalid. |

## Langfuse tracing: `agro config langfuse` and `agro langfuse`

`agro config langfuse` is the interactive wizard. It writes the non-secret
fields to the `langfuse` section of `agro.json` and both keys to `.env`, then
applies the configuration. Without a TTY it runs `agro langfuse apply`.

| Verb | Runs |
|---|---|
| `agro langfuse apply` | render the credential fragment and one tracing file per harness |
| `agro langfuse status` | print the settings and the state of every generated file; exit non-zero on drift |
| `agro langfuse disable` | set `langfuse.enabled=false` and delete the credential fragment |

These verbs write under the `$HOME` of the user who runs them, in the sandbox or
on a host. Full reference: [Langfuse](integrations/langfuse.md).

## `agro node destroy` and its confirmation policy

For a name with a registry entry, `agro node destroy <name>` removes the
registry sandbox. You must give `<name>`. See [Node verbs](#node-verbs).

`down -v` wipes the sandbox home volume, and that volume holds provider
authentication. `agro node destroy` is therefore the only lifecycle verb that
asks before it runs. For a registry sandbox, `agro node destroy` names the
volumes to delete, as read from `.devcontainer/docker-compose.yml`, not
hardcoded. Next, the command requires you to type the sandbox name. Any other
input, including a blank line or a wrong name, aborts with a non-zero exit and
removes nothing.

After `down -v` succeeds, `agro node destroy` also removes the registry entry under
`${AGRO_HOME:-~/.agro}/sandboxes/<name>/`, so the name becomes free again.

When `storage.homePath` points the home mount at a host path, `down -v` cannot
delete the host directory. `agro node destroy` says so and leaves the directory in place.
To delete the directory, remove the directory yourself.

Non-interactive use requires an explicit flag. When stdin is not a terminal
and `--yes` is absent, `agro node destroy` refuses and removes nothing.

`agro node destroy` of a registry sandbox runs only on the host.

`agro node destroy <brain> --provider docker` applies the same policy to a
brain, also only on the host:

- The command names the home volume or the host folder and asks for the typed
  brain name. Another input exits 1 and removes nothing.
- `--yes` skips the typed name. Without `--keep-volume`, the command then
  deletes the home volume.
- The command keeps a home in a host folder, with or without `--keep-volume`.
  See [the home of a docker node](#the-home-of-a-docker-node).
- Without a terminal and without `--yes`, the command exits 1 and removes
  nothing.

For a hand or a base, `agro node destroy` asks a yes or no question.

`agro node destroy --keep-volume` makes no backup. To move a registry sandbox
to a node, follow [Move a legacy sandbox to an agro node](node-migration.md).

With `--keep-volume`, both commands keep the home volume. For a registered
sandbox, the command runs `docker-compose.sh down` without `-v` and removes
the registry entry. For a brain, the command removes only the container. Mount
the kept volume on a new brain with
`agro node create --provider docker --name <name> --profile brain --volume <volume>`.
`<volume>` is `<name>_workspace`, `agro-hand-<name>` for a legacy volume, the
volume that `--volume` mounted, or the path of the host folder. The new brain can have the name of the old
brain. If both `<name>_workspace` and `agro-hand-<name>` exist, `create` refuses
`<name>`, so use another node name. Then
[update `agro` in the brain](#update-agro-in-a-brain-that-keeps-its-home).

A second `agro node destroy <name> --provider docker` keeps the volume. With no
container, the command exits 1 and changes nothing. When the labels of
`<name>_workspace` or `agro-hand-<name>` name the brain, the error names the
volume.

**Warning:** `docker volume rm <volume>` permanently deletes the logins
and the projects in the volume. Run `docker volume rm <volume>` on the
host only to delete the kept volume.

## `agro compose config`, not `agro config`

`agro config` already means *"read, write, or configure configuration"*
(`agro config show`, `agro config set`, `agro config <integration>`), so the
resolved-compose printer lives under its own namespace: `agro compose config`.
That leaves room for further `agro compose <passthrough>` verbs without ever
colliding with the config and integration verbs.

## VS Code "Reopen in Container" applies no overlays

Attaching VS Code to a container that `agro` already
started is safe and is the recommended editor path — see
[Connecting to the sandbox](connecting.md).

**Provisioning** from VS Code is different. *Dev Containers: Reopen in
Container* reads `.devcontainer/devcontainer.json`, whose `dockerComposeFile`
lists `docker-compose.yml` and nothing else. It never runs
`.agro/scripts/docker-compose.sh`, so **no overlay applies on that path**:

- `access.ssh` → no `docker-compose.ssh.yml`, so no sshd and no published SSH port
- `access.dockerSocket` → no `docker-compose.docker-sock.yml`, so no host Docker socket
- `composeOverrides[]` → no extra overlay path applies

Secrets still reach that container: compose auto-loads the `.devcontainer/.env`
beside the compose file, and that file is a symlink to the root `.env`.
Non-secret `agro.json` settings only reach compose when `agro` renders them, so
on this path each variable falls back to its default in
`.devcontainer/docker-compose.yml`.

:::danger This path ignores `storage.homePath`
`AGRO_HOME_MOUNT` is one of those rendered-only variables, so *Reopen in
Container* falls back to the Docker-managed `<name>_workspace` volume even when
`storage.homePath` points the sandbox home at a host directory. The volume becomes a
**second, separate home**: agent logins in the sandbox home are not there,
and the two diverge silently from then on.

If you set `storage.homePath`, always start the sandbox through `agro` and
attach.
:::

If you need any overlay, start the sandbox through `agro`. Then use
*Dev Containers: Attach to Running Container* instead of *Reopen in Container*.

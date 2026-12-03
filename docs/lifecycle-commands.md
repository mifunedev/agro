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
`agro sandbox create` writes it. Every later verb finds it by name from
any directory. See
[Configuration → the two `agro.json` files](configuration.md#the-two-agrojson-files).

Host prerequisites and the CLI install are in [Installation](installation.md).
For execution route selection, hand offload, and remote validation, use the
[Sandbox skill](https://github.com/mifunedev/agro/blob/main/.agro/skills/sandbox/SKILL.md).
The routes are `local/docker`, `local/msb`, `hands`, and `exedev`.
Here, `local` means the host running `agro`, even on a remote VM.

## The verbs

| Verb | Runs |
|---|---|
| `agro sandbox create [name] [--name <name>] [--checkout <dir>] [--home-mount <dir>] [--docker-socket] [--yes] [--version <X.Y.Z>] [--image[=<ref>]] [--no-build]` | write the registry entry, then `docker-compose.sh up -d` inside it |
| `agro sandbox install docker [flags]` | the deprecated alias of `agro sandbox create` for one release — see below |
| `agro sandbox list [--json]` | every registry entry: name, status, checkout |
| `agro sandbox rename <old> <new>` | recreate the container of `<old>` as `<new>`; keep the node id, the home volume, and the brain network — see below |
| `agro sandbox upgrade <name> --version <X.Y.Z>` | recreate one image-mode sandbox with the specified official release image; keep its home and named volumes |
| `agro shell [name] [--provider console\|exedev\|docker]` | a login shell as the user `sandbox` on a brain or a hand — see below |
| `agro stop [name]` | `docker-compose.sh stop` — containers down, volumes kept |
| `agro restart [name]` | `docker-compose.sh restart` |
| `agro logs [name]` | `docker-compose.sh logs -f` |
| `agro ps [name]` | `docker-compose.sh ps` |
| `agro destroy [name] [--yes] [--with-hands]` | `docker-compose.sh down -v`, then remove the registry entry; refuses while the brain has hands — see below |
| `agro compose config` | `docker-compose.sh config` — the resolved compose file |
| `agro run [--isolation container\|microvm] [--image <ref>] [--sandbox <name>] -- <command...>` | run one command in a disposable container or microVM, or in an existing sandbox, on the host — see below |
| `agro egress log [name]` | print the last 1000 lines of the proxy access log; mark each denied line `DENIED` — needs `access.egress: "allowlist"` |
| `agro egress reload [name]` | rewrite `egress-allow.txt` and send the proxy `squid -k reconfigure`; the sandbox container keeps running — needs `access.egress: "allowlist"` |
| `agro self-upgrade [--dry-run]` (alias `agro update`) | upgrade the installed `agro` executable through the mechanism that installed it — see below |
| `agro vendor [--from <dir> \| --from-remote [--ref <ref>]] [--dry-run] [--force]` | equip an empty checkout with `.agro/`, and upgrade an equipped one |
| `agro config show [--sandbox <name>]` · `agro config set <field> <value> [--sandbox <name>]` | read and write `agro.json` |
| `agro config repo` · `agro config <integration>` | create a GitHub repo and point `origin` at it; run an integration wizard |
| `agro secret set <KEY> [--sandbox <name>]` · `agro secret list [--sandbox <name>]` | read and write the gitignored `.env` |
| `agro config langfuse` | the interactive Langfuse tracing wizard — see below |
| `agro langfuse apply` · `agro langfuse status` · `agro langfuse disable` | render, check, or remove the Langfuse tracing files — see below |
| `agro clipboard start [--port <port>]` · `agro clipboard stop` | start or stop the project-scoped file upload service inside the sandbox; default port 3500 |
| `agro gateway <pi\|hermes>` · `agro gateway status` | `.agro/scripts/gateway.sh` |
| `agro harness` · `agro tool` | install and inspect harnesses and tooling |
| `agro tool setup t3-mobile <enable\|pair\|disable\|status>` | reach T3 Code from a phone over Tailscale Serve — see below |
| `agro auth login [--url <url>]` · `agro auth status` · `agro auth logout` · `agro auth token` | sign in to agro-console and manage the console token — see below |
| `agro hands list [--json]` · `agro hands create [--name <name>] [--spec <spec>] [--profile agro\|sandbox] [--docker] [--t3] [--code-server] [--disposable] [--desktop] [--ssh-key <uuid>]... [--count <N>] [--json] [--project <owner>/<repo> \| --clone <owner>/<repo>]` · `agro hands exec <hand> [--project <owner>/<repo>] -- <command...>` · `agro hands fetch <hand> --project <owner>/<repo>` · `agro hands fork <hand> [--spec <spec>] [--name <name>]` · `agro hands pause\|resume <hand>` · `agro hands destroy <hand> [--yes]` · `agro hands check [--ssh-key <uuid>]...` · `--provider console\|exedev\|docker` · `--brain <name>` · `--operator` | create and manage hands and console VMs, and move projects to them over SSH — see below |
| `agro --help` · `agro --version` | usage and version |

`agro <verb> -- <args>` forwards extra arguments to `docker compose`, e.g.
`agro logs -- --tail 50`.

![The editor terminal runs agro ps for one sandbox and shows its running container.](img/lifecycle-commands-ps.png)
Callouts: 1 is the command. 2 is the running sandbox container.

## Creating a sandbox

`agro sandbox create` is the one command that creates a sandbox. Run the command
on the host, from **any** directory:

```bash
agro sandbox create              # wizard: name, timezone, git identity, SSH, home path
agro sandbox create <name> --yes # no questions; keep every default
agro shell <name>                # attach as the sandbox user
```

- The entry lands in `${AGRO_HOME:-~/.agro}/sandboxes/<name>/`, holding its own
  `agro.json`, its `.env`, and the compose files plus the wrapper script the CLI
  re-materialises on every lifecycle call. Edit `agro.json`; the CLI generates the rest.
- The positional `[name]` and `--name <name>` set the same name. If both are
  present and differ, the command exits 1 and creates nothing.
- The default name is `agro-sbx-<n>`, the lowest unused number. `--yes` prompts
  zero times and keeps every default.
- The name is an RFC 1123 label: 1 to 63 lowercase letters, digits, and dashes,
  with a letter or a digit at the start and at the end. Brains and docker hands
  use the same rule. For another name, the command exits 1 before Docker runs
  and writes no file.
- The name is the Compose project, the container name, and the hostname in the
  container.
- A new entry gets a stable `nodeId` of 12 lowercase hex characters and the
  home volume `agro-home-<nodeId>`. Compose puts the labels `agro.node=1`,
  `agro.node.id=<nodeId>`, `agro.name=<name>`, `agro.role=brain`, and
  `agro.provider=docker` on the container, and sets `AGRO_NODE_ID` in the
  container. The brain network is `agro-net-<nodeId>`. See
  [Configuration](configuration.md) for `nodeId` and `storage.homeVolume`.
- A host verb takes the Compose project, the container name, and the hostname
  from `name` in its target entry. When the entry has no `name`, the verb uses
  `SANDBOX_NAME` from the environment, else `agro`. An inherited `SANDBOX_NAME`
  never overrides a configured `name`.
- The wizard asks no Docker socket question. `--docker-socket` sets
  `access.dockerSocket` to `true`. The command first prints a warning: the
  socket gives the sandbox root access on the host. With `--yes`, the command
  continues. On a terminal without `--yes`, the command asks yes or no. A "no"
  exits 1 and writes no entry. Without a terminal and without `--yes`, the
  command exits 1 and writes no entry. Without `--docker-socket`,
  `access.dockerSocket` keeps the value of the existing entry or of the
  `--checkout` seed. For a new entry, the socket stays unmounted.
- Without `--checkout` the sandbox runs the prebuilt image and the image's
  `/opt/agro-seed` seeds the workspace volume. With `--checkout <dir>`, the CLI
  bind-mounts that checkout at `/home/sandbox/harness`, and the sandbox can build
  locally.
  `--repo <dir>` is a deprecated alias. Recipes:
  [Creating a sandbox](deployment-prebuilt-image.md).
- `docker` is the only provisionable runtime.
- `agro sandbox install docker` is an alias of `agro sandbox create` for one
  release. The alias takes the same flags and prints one line on stderr that
  names `agro sandbox create`. `agro sandbox install` with another runtime
  exits 1. Inside a sandbox, `agro tool install microsandbox` installs the
  `msb` binary.

`agro sandbox` with no subcommand prints help and exits non-zero.

### A sandbox from an earlier release

An entry from an earlier release has no `nodeId` and no `storage.homeVolume`.
The first lifecycle verb that resolves the entry writes a `nodeId` and records
`<name>_workspace` as the home volume before Compose runs. Docker gave the home
volume that name, so the sandbox keeps its home.

The running container of such a brain has no label `agro.node.id` and no
`AGRO_NODE_ID`. Docker hands refuse in that brain until a recreate. Recreate
the brain on the host:

```bash
agro stop <name>
agro sandbox create <name>
```

## How a verb finds your sandbox

`agro stop|restart|logs|ps|destroy [name]` resolve in this order:

1. the `name` you passed;
2. the single registered entry, when exactly one exists;
3. the entry whose `checkout` contains the current directory, under either that
   field or the alias `repo`;
4. otherwise an error listing every registered name.

`agro sandbox list` prints that list, with the container status of each.

`agro sandbox list --json` prints the same entries as JSON. Each entry carries the
bound directory under the key `checkout`. The JSON output keeps the key `repo` as
a deprecated key. It holds the identical value and stays present for existing consumers. Read
`checkout`.

`agro shell` finds a node in its own order. See
[Opening a shell: `agro shell`](#opening-a-shell-agro-shell).

## Renaming a sandbox: `agro sandbox rename`

Run `agro sandbox rename <old> <new>` on the host. The command changes the
container name, the hostname, and the registry entry of a brain together.

```bash
agro sandbox rename agro-sbx-1 research   # agro-sbx-1 becomes research
agro shell research
```

**The command recreates the container. Every active agent session, server, and
job inside the container stops.**

The command does these steps:

1. Take the lock files `.rename-<old>.lock` and `.rename-<new>.lock` in
   `${AGRO_HOME:-~/.agro}/sandboxes/`.
2. Remove the container of `<old>`. The command does not run `down -v`.
3. Remove each network with the label `com.docker.compose.project=<old>`,
   except `agro-net-<nodeId>`.
4. Move the entry directory to `<new>`.
5. Set `name` in `agro.json` to `<new>`.
6. Write the compose files again.
7. Create the container `<new>` with the hostname `<new>`. When `<old>` ran
   before the rename, start `<new>`. When `<old>` did not run, leave `<new>`
   stopped.
8. Read the label `agro.node.id` and the state of `<new>`. The label must be
   `<nodeId>`, and the state must match the state of `<old>`.

After a rename, the node id, the home volume, and the network
`agro-net-<nodeId>` are the same as before. The command prints
`renamed <old> to <new>` and the next step `agro shell <new>`.

The command exits 1 and changes nothing in these cases:

- `<new>` fails the name rule, `<new>` equals the hostname of the host, or
  `<new>` equals `<old>`. `<old>` can be an entry name from an earlier release
  that ends with a dash or has more than 63 characters.
- The command runs inside a sandbox, or `SANDBOX_NAME` equals `<old>`.
- No entry named `<old>` exists.
- A lock file of `<old>` or `<new>` exists. Remove the lock file that the
  message names only when no rename runs.
- A registry entry or a docker container already uses `<new>`.

If a step after step 1 fails, the command removes the container `<new>`, moves
the entry back to `<old>`, recreates `<old>` in its earlier state, and exits 1. If that restore
fails too, the command prints the recovery commands for the host and exits 1.

## Opening a shell: `agro shell`

`agro shell [name] [--provider console|exedev|docker]` opens a login shell as
the user `sandbox` on any node: a brain or a hand.

```bash
agro shell research                       # a brain or a docker hand
agro shell 4 --provider console           # console hand 4
agro shell agro-sbx-dev-001 --provider exedev
```

The command finds `[name]` in this order:

1. A docker container with the labels `agro.node=1` and `agro.name=<name>`. A
   docker hand also matches on its hand name.
2. A registry entry from `agro sandbox list`.
3. A hand from the provider in `--provider`, else from `hands.provider` in the
   host config.

`--provider` skips steps 1 and 2. `--provider` must be `console`, `exedev`, or
`docker`. Outside a container, `--provider docker` finds the docker hand by
the label `agro.hand.name=<name>`, else `agro.name=<name>`, and opens the hand
with `docker exec`.
Inside a brain, `--provider docker` opens the hand with `ssh -t`.

Without `[name]`, the command opens the single registered entry, or the entry
whose `checkout` contains the current directory. Without `[name]`,
`--provider` exits 1.

A docker node opens with `docker exec -it --user sandbox <container>`. A
remote hand opens with `ssh -t` to the SSH destination that the provider
gives. The shell starts in `~/.agro/workspaces/harness`, else in `~/harness`,
else in `~`. Then the command runs the login shell of the user. In a brain,
the harness folder is `/home/sandbox/harness`. In a hand, the shell starts in
`~`.

The command exits 1 in these cases:

- `--provider` has another value.
- No node matches. The message lists the node names that the command found.
- The docker hand is paused or stopped. The message names
  `agro hands resume <hand>`.
- The brain is stopped. The message names `agro restart <name>`.
- The brain is paused. The message names `docker unpause <container>`.

Without a Docker socket, the command finds no docker node and continues with
the registry and the hand provider.

## Upgrading a sandbox image: `agro sandbox upgrade`

Run `agro sandbox upgrade <name> --version X.Y.Z` on the host to apply a specific
AGRO release image to a registered image-mode sandbox. The command also accepts
a leading `v` or a release prerelease suffix. The command requires an explicit
version and never selects `latest`. The command refuses build-mode sandboxes
and missing entries.

**The command recreates the container immediately. Every active agent session,
server, and job inside that container stops.** Choose a time when the interruption
is acceptable. The new container keeps the sandbox home mount, named volumes,
checkout, `.env`, and unrelated configuration. The command does not use `down -v`.

The command records `image.ref` only after a successful start. On a failure it
keeps the old `image.ref` and tries to restore the old image. If the restore
fails, inspect the sandbox with `agro ps <name>` and repair it.

The command holds `.sandbox-upgrade.lock` in the entry while it runs. A crash or
`SIGKILL` can leave the lock, and the next upgrade of that entry refuses and
prints the lock path. To recover on the host:

1. Confirm that no upgrade process owns the entry.
2. Remove the exact lock path that the command printed.
3. Run `agro sandbox upgrade <name> --version X.Y.Z` again.

A conflicting `AGRO_SANDBOX_IMAGE` in the host shell or entry `.env` causes a
refusal before recreation.

`agro sandbox upgrade` changes the sandbox image, not the installed host CLI.
Use `agro update` to upgrade the installed CLI without changing a sandbox.

## Upgrading the CLI: `agro self-upgrade`

`agro self-upgrade` (alias: `agro update`) upgrades exactly one thing: the running `agro` executable.
The upgrade writes no project file — no `.agro/`, no `agro.json`, no `.env` — and
the upgrade never asks for `sudo`. The realpath of the running executable selects
the upgrade path:

| Installation | Detected as | What `agro self-upgrade` does |
|---|---|---|
| `npm install -g @mifune/agro` | realpath under `node_modules/@mifune/agro/` | compares the owning prefix with the realpath of `npm prefix -g`. When the two prefixes are equal, runs `npm i -g @mifune/agro@latest` and prints the version that the executable reports. |
| `install.sh` | a regular file named `agro`, not a symbolic link | checks that the directory of the file is writable. Then downloads `AGRO_JS_URL` (default `https://github.com/mifunedev/agro/releases/latest/download/agro.js`) into that directory, checks the `#!` line, and runs `--version` on the new file with a 30 second limit. The version must be a SemVer version. When the version is equal to the running version, the upgrade keeps the executable and prints `already current`. When the version is higher, the upgrade renames the new file over the executable. A pinned absolute Node shebang stays. |

`agro self-upgrade` refuses these cases:

- An npm install outside the global npm prefix, for example
  the npx cache, the pnpm global store, or a project `node_modules`. The error
  names both prefixes.
- An `npm i -g` failure with `EACCES`. The error tells you to re-run as the
  user who owns the prefix.
- An `install.sh` file in a directory without write access. The error tells you
  to re-run as the user who owns the file.
- A downloaded version lower than the running version.

`agro self-upgrade` refuses every other executable and tells you to upgrade it
with the mechanism that installed it. Examples are the sandbox image executable
(`/opt/agro`), a source checkout's `dist/agro.js`, a symbolic link such as a
Homebrew or Nix link, and a path that the CLI cannot resolve. For an unresolvable
path, the error names the cause. For the image executable, refresh the image from
the host with `agro stop <name>`, then `agro sandbox create <name>`.
`--dry-run` prints the planned npm command (after the prefix check) or the
download URL and changes nothing.

`agro self-upgrade` rejects the payload flags `--from`, `--from-remote`, `--ref`,
and `--force` and points at `agro vendor`.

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

## Running a command in a disposable container: `agro run`

Run `agro run [--image <ref>] -- <command...>` on the host. The command refuses
inside a sandbox and exits 1. `agro run` runs the command in a `docker run --rm`
container named `agro-run-<id>-cmd`, with a fresh ID for each invocation.

The image is `--image <ref>`, else `image.ref` in `agro.json`, else the official
image for the CLI version.

The container gets these limits:

- The container mounts the Git repository root writable at the same path.
  Outside a repository, the container mounts the current directory writable at the same path.
  For a linked worktree, Docker also mounts the external Git common directory writable.
  This exception lets Git resolve shared repository metadata.
  Review mounted paths for credentials before execution.
  Isolation does not remove image environment variables or credentials already inside the mounted checkout.
- The container runs the command in the current directory as the host uid and gid, with
  `HOME=/tmp`.
- The container gets no host environment variables, no home directory, and no Docker socket.
- When `access.egress` is `open`, the container uses the default Docker network if
  `agro.json` declares no services. The container then has open egress.

### Services: `run.services` and `run.env`

Declare services in `run.services` of `agro.json`. Each key is the service name. Each
service has these fields:

- `image`: the image of the service container. Each service must have an `image`.
- `env`: environment variables for the service container. This field is optional.
- `ready`: a shell command that `agro run` executes in the service container with
  `sh -c`. Exit code 0 means that the service is ready. This field is optional.

`run.env` holds environment variables for the command container.
It applies when `run.services` declares at least one service or `access.egress` is `allowlist`.
With neither services nor an allowlist, `run.env` does not apply.

This example starts PostgreSQL for a test command:

```json
{
  "run": {
    "services": {
      "postgres": {
        "image": "postgres:17-alpine",
        "env": { "POSTGRES_PASSWORD": "agro" },
        "ready": "pg_isready -U postgres"
      }
    },
    "env": {
      "TEST_DATABASE_URL": "postgres://postgres:agro@postgres:5432/postgres"
    }
  }
}
```

When services exist, each `agro run` does these steps:

1. Create one Docker network with the name `agro-run-<id>`, where `<id>` is new for each invocation.
2. Start a new container for each service on that network. The container name is
   `agro-run-<id>-<service>` (`agro-run-<id>-svc.cmd` or `agro-run-<id>-svc.proxy`
   for a service named `cmd` or `proxy`, respectively).
   The network alias is the service name, so the command reaches the service at
   the host name `postgres` in the example.
3. Execute the `ready` command of each service with the readiness limits below.
   If all attempts fail, `agro run` exits 1 and names the service.
4. Run the command on the same network with the variables from `run.env`.
5. Attempt to remove the run's containers and network when the command exits or
   setup fails. Cleanup errors go to stderr.

For services and proxy, readiness defaults to 60 attempts with 1 second between failed attempts.
Probe execution time adds to the wait. Each probe has a 10-second timeout;
the attempt limit is not a hard 60-second wall-clock limit. Before execution,
set and record a deadline within the operator-approved scope and use a monitor
with a completion notice. At the deadline, the agent stops the run and inspects
cleanup errors and owned resources.

### Interrupting a run

`agro run` attempts to clean up its containers, networks, temporary proxy
configuration, and disposable microVM on `SIGINT`, `SIGTERM`, or `SIGHUP`,
including during setup. It forwards the first signal to the active child. One
exception applies: while stdin is a TTY, the CLI does not forward `SIGINT`,
because the terminal sends Ctrl-C to the child too. A `SIGINT` sent with `kill`
while stdin is a TTY therefore reaches only the CLI, and the grace period
applies. A second signal or a 10-second grace period forces the command to
stop. After cleanup, the CLI exits with the code for the first
signal: 130, 143, or 129, respectively. Cleanup errors go to stderr. Each cleanup
call has a 30-second timeout; further signals do not shorten cleanup.

With `--sandbox`, the CLI forwards signals to its local `docker exec` or
`msb exec` client. The client does not pass them to the process inside the
sandbox, so that process can keep running. The sandbox stays running.

All containers and networks created by a run carry `agro.run.id`, `agro.run.pid`,
`agro.run.host`, and `agro.run.started` (ISO 8601). `SIGKILL`, an OOM kill, or
host failure can leave resources behind.

Before each command, `agro run` removes the resources of dead runs on this host.
A run is dead when `agro.run.host` (or the `host` of a microVM run record) equals
this host and no process has the recorded PID. The sweep removes the labeled
containers, then the labeled networks, then the microVM of each run record. The
sweep skips a live PID, another host, and a resource with a missing or malformed
label or record, and prints a warning for each skipped label or record. Sweep
errors go to stderr and do not change the exit code of the command.

`agro run --prune` runs only the sweep and starts no command. The prune prints
one line for each removed resource. The prune exits 1 when a removal fails, and
0 otherwise.

To remove the resources of a run on another host, run `agro run --prune` on the
recorded host. To remove the resources of a single run by hand, first look on
the recorded host for a process with the recorded PID. If no such process runs,
set the variables `run_id` and `run_host` to the exact label values, inspect the
matches, then remove containers before networks:

```bash
docker rm -f $(docker ps -aq --filter "label=agro.run.id=$run_id" --filter "label=agro.run.host=$run_host")
docker network rm $(docker network ls -q --filter "label=agro.run.id=$run_id" --filter "label=agro.run.host=$run_host")
```

Skip either command if its listing is empty. Remove only the failed run's own
temporary proxy directory if it remains.

### Egress allowlist: `access.egress: "allowlist"`

When `agro.json` sets `access.egress` to `allowlist`, `agro run` removes the direct
route out. This applies with or without services. Each `agro run` does these steps:

1. Create the network `agro-run-<id>` with `--internal`. The network has no route to
   the internet. The command and the services use this network.
2. Create the network `agro-run-<id>-out` for the proxy.
3. Start the squid proxy container `agro-run-<id>-proxy` on `agro-run-<id>-out`. The
   proxy uses the same pinned image and `squid.conf` as the sandbox egress overlay.
   `agro run` writes `squid.conf` and the host list to a temporary directory and mounts
   them read-only.
4. Connect the proxy to `agro-run-<id>` with the network alias `proxy`.
5. Start the services as described above.
6. Wait for the proxy to accept connections on port 3128 with the readiness limits above.
   If all attempts fail, `agro run` exits 1.
   Then wait for the services and run the command on `agro-run-<id>`.

The proxy permits the hosts in [`.devcontainer/egress-policy.yaml`](../.devcontainer/egress-policy.yaml) plus the hosts in `access.egressAllow`.
The command gets these environment variables in addition to `run.env`:

- `HTTPS_PROXY`, `HTTP_PROXY`, `https_proxy`, and `http_proxy`: `http://proxy:3128`.
- `NO_PROXY` and `no_proxy`: `localhost`, `127.0.0.1`, and each service name.
- `NODE_USE_ENV_PROXY`: `1`.

A client that ignores the proxy variables cannot reach the internet.

Cleanup removes the proxy and service containers before the networks, then
removes the temporary proxy configuration. Inspect cleanup errors. Remove only
resources that belong to the approved run.

`agro.json` is a tracked file. Do not put secrets in `run.services` or `run.env`.

### MicroVM isolation

Run `agro run --isolation microvm -- <command...>` on the host to run the command in
an msb microVM. The microVM has its own kernel. The default is `--isolation container`.

Before the run, `agro run` does these checks. If a check fails, `agro run` exits 1 and
prints the remedy:

- `msb --version` must report exactly `0.7.13`. Remedy: install msb 0.7.13 with
  `agro tool install microsandbox` and keep it pinned at 0.7.13.
- `/dev/kvm` must open for read and write. Remedy: add the user to the `kvm` group
  (`sudo usermod -aG kvm $USER`) and start a new login session.

The image is `--image <ref>`, else `run.microvm.image` in `agro.json`, else
`ghcr.io/mifunedev/mifunetu:<version>` for the CLI version. The `mifunetu` image has
Node and the general tools, but no `agro`. The `mifunetu` image has no `latest` tag.
If the CLI version has no release tag, `agro run` exits 1 before `msb run` and tells
you to pass `--image`.

```json
{
  "run": {
    "microvm": { "image": "ghcr.io/mifunedev/mifunetu:0.38.0" }
  }
}
```

An existing `run.microvm.image` pin to an old `ghcr.io/mifunedev/agro` image keeps
working at that version. If a guest command needs `agro`, pass `--image` with an
image that holds `agro`, or install `@mifune/agro` in the guest with
`npm i -g @mifune/agro`.

The microVM gets these limits:

- The microVM mounts only the git repository root at the same path. Outside a
  repository, the microVM mounts only the current directory at the same path.
- The microVM runs the command in the current directory as the guest user `sandbox`.
- The microVM gets no host environment variables, no host home directory, and no
  Docker socket.

Each run has the VM name `agro-run-<id>`, where `<id>` is new for each
invocation. Before starting the VM, `agro run` writes a record to
`${AGRO_HOME:-~/.agro}/runs/<id>.json` with the run ID, PID, host, kind, VM name,
and start time. The CLI removes the VM with `msb rm --force` on exit and deletes
the record only after removal succeeds. If the run was killed and the record
remains, the next `agro run` or `agro run --prune` on the recorded host removes
the VM and the record. A missing `msb` keeps every record.

When a command finishes without interruption, `agro run` appends one JSON line to
`${AGRO_HOME:-~/.agro}/runs/microvm.jsonl`. Each line has these fields:

- `time`: the start time in ISO 8601 format.
- `image`: the image reference.
- `digest`: the image digest from `msb image inspect`, or `null`.
- `bootToExitMs`: the time from the start of `msb run` to the exit of the command, in
  milliseconds.
- `exitCode`: the exit code of the command.

If `agro run` cannot write the log, it prints a warning and keeps the exit code of the
command.

With a cached image, the boot-to-exit time on a KVM host is about 1.4 s.

The microVM mode does not support `run.services` or `access.egress: "allowlist"` yet.
With either setting, `agro run --isolation microvm` exits 1.

Historical tests with msb 0.7.13 in the tested guest configuration observed host file mode 600 and directory mode 700.
The host file lost its executable bit.
Those tests observed guest owner/mode storage in the extended attribute `user.msb.override_stat`.
These observations are not a new live verification or a guarantee for other configurations.
Inspect actual host file modes after guest writes; do not infer modes from guest metadata.

The exit code of `agro run` is the exit code of the command. The decision is
[ADR #1575](https://github.com/mifunedev/agro/issues/1575).

### Existing sandbox: `--sandbox`

Add `--sandbox <name>` to run the command in an existing sandbox. `agro run` does not
create a disposable target. `--isolation` selects the runtime:

- `agro run --sandbox <name> -- <command...>` runs the command in the registered AGRO
  sandbox `<name>`, as `agro shell <name>` does. `agro run` runs
  `docker exec -u sandbox`.
- `agro run --isolation microvm --sandbox <name> -- <command...>` runs the command in
  the running msb microVM `<name>`. `agro run` runs `msb exec -u sandbox`. Before the
  run, `agro run` checks that `msb --version` reports exactly `0.7.13`. `agro run`
  does not check `/dev/kvm`.

In both modes, these rules apply:

- The command runs as the user `sandbox` in the default working directory of the
  sandbox. The command uses the workspace of the sandbox, not the host checkout.
- `agro run` mounts no host path.
- `agro run` never starts, stops, or removes the sandbox.
- `agro run` does not apply `run.services`, `run.env`, or `access.egress`.
- `agro run` writes no line to `microvm.jsonl`.
- The exit code of `agro run` is the exit code of the command.
- `agro run` runs only on the host. Inside a sandbox, `agro run` exits 1.

If the sandbox is not running, `agro run` runs no command and exits 1 with one of these
messages:

```text
agro run: sandbox <name> is not running — start it with `agro restart <name>`
agro run: microVM <name> is not running — start it with `msb start <name>`
```

If no registered AGRO sandbox has the name `<name>`, `agro run` prints the registry
error and exits 1.

`--image` and `--sandbox` together are a usage error, because the sandbox sets the
image. `agro run` prints `agro run: --image cannot be combined with --sandbox` and exits
1.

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
`agro shell` forwards no ports. See [Clipboard access](connecting.md#clipboard-access).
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
| `agro harness install` | installs into the running container over Docker Compose; exits 1 and names `agro shell` when the container is not reachable | installs live, in place |
| `agro harness uninstall` | removes from the running container over Docker Compose. Without a reachable container: removes the host install of a harness with a `hostHarnesses` record from an earlier release. Exits 1 and names `agro shell` for every other harness | removes live, in place |
| `agro tool install` | installs into the running container over Docker Compose; when the container is not reachable, installs a `hostOnly` tool on the host and refuses every other tool | installs live, in place; on a VM node, installs a `hostOnly` tool on the node |
| `agro tool uninstall` | removes from the running container over Docker Compose. Without a reachable container: removes the recorded host install of a `hostOnly` tool. Also removes the host install of a tool with a `hostTools` record from an earlier release. Refuses every other tool | removes live, in place |
| `agro harness list/status` | probes the host install prefix `~/.local` when the container is not reachable; reports `?` when that prefix does not exist | reports the real state of this environment |
| `agro tool list/status` | probes the host install prefix `~/.local` when the container is not reachable; reports `?` when that prefix does not exist | reports the real state of this environment |
| `agro tool setup t3-mobile` | acts on the host | acts in the sandbox |
| `agro clipboard start/stop` | refuses; enter the existing sandbox | manages the detached project upload service |
| `agro sandbox create` | provisions the sandbox | refuses with a host-only error |
| `agro sandbox rename` | recreates the brain under the new name | refuses with a host-only error |
| `agro sandbox upgrade` | recreates one image-mode sandbox with an explicit release image | refuses with a host-only error |
| `agro shell` | `docker exec` into a docker node, or `ssh -t` to a remote hand | the same lookup; without a Docker socket, only the registry and the hand provider |

`agro harness` and `agro tool` treat an unspawnable container runtime as an
unreachable sandbox. On a host with no Docker, `list` and `status` use the host
path instead of failing.

`agro sandbox create` and `agro sandbox rename` change the sandbox's own Docker
configuration, so they stay host-only rather than failing halfway.

`agro harness install <id>` and `agro tool install <id>` are the only way a harness
or a tool enters the sandbox. Nothing installs at boot, so a fresh sandbox has
no `herdr` until you run `agro tool install herdr`. Each install lands in
`~/.local` in the persistent home volume; `agro destroy` removes it.

A harness installs only in a node. `agro harness install` and
`agro harness uninstall` take no host flags. When no sandbox is reachable, the
command exits 1. Run `agro shell <name>`, then run the command in the node.
These exceptions apply on a host with no reachable sandbox:

- An on-demand harness runs through `npx`. `agro harness install` and
  `agro harness uninstall` of an on-demand harness exit 0 and change nothing.
- An earlier release installed harnesses on the host with `--host` and
  recorded each install under `hostHarnesses` in `~/.agro/config.json`.
  `agro harness uninstall` removes such an install and clears the record.

See
[Harnesses Overview](harnesses/overview.md#installing-a-harness).

### Host-only tools: the `hostOnly` rule

Three tools carry the catalog flag `hostOnly`: `docker-engine`, `desktop`, and
`microsandbox`. A `hostOnly` tool installs on a host or on a VM node. A VM node
has `/etc/agro/sandbox`, no `/.dockerenv`, and no `/run/.containerenv`. A
Podman container is not a VM node. `agro tool install` takes no
`--host` and no `--path`:

- On a VM node, a `hostOnly` tool installs on the node.
- On a host, `docker-engine` and `desktop` install on the host.
  `microsandbox` has a sandbox installer. On a host, `microsandbox` installs in
  the sandbox when the host reaches a sandbox, and on the host otherwise.
- A host install asks one yes/no question. `--yes` skips the question. Without
  a terminal and without `--yes`, the command installs nothing and exits 1.
- In a docker node, `docker-engine` and `desktop` exit 1.
- On a host, every other tool exits 1 when no sandbox is reachable. The message
  names `agro shell <name>`. Run the install in the node.

The host tools, their install levels, and the root-level tools are in
[Installation → Host tools](installation.md#host-tools).

A harness or tool counts as installed only after a complete install. In the
sandbox, `agro harness install` writes
`~/.local/share/agro/harnesses/<id>.installed` and `agro tool install` writes
`~/.local/share/agro/tools/<id>.installed` after the full install command
succeeds. On the host, `agro tool install` records a receipt under `hostTools`
in `~/.agro/config.json`.
If an install fails after the binary appears, the next install runs the full
install again. The uninstall command removes the record. A host binary outside
`~/.local` still counts as installed. A root-level host tool, such as
`docker-engine` or `desktop`, also counts as installed when its check passes.

The host config keeps no harness root. A host config file from an earlier
release with the field `harnessRoot` still loads, and the CLI ignores the
field. To put the harness folder on a host, clone it:

```bash
git clone https://github.com/mifunedev/agro.git ~/.agro/workspaces/harness
```

## Phone access to T3 Code: `agro tool setup t3-mobile`

`agro tool setup t3-mobile` connects T3 Code to a phone over Tailscale Serve. The
verb acts on the machine that runs the verb. Each action passes the upstream
output and exit status through.

| Action | Effect |
|---|---|
| `enable` | installs Tailscale when Tailscale is missing. Starts one userspace `tailscaled`: the systemd unit `agro-tailscaled.service` when systemd runs and `sudo -n true` succeeds, else the tmux session `agent-tailscaled`. Debug the unit with `journalctl -u agro-tailscaled.service`, or the session with `tmux capture-pane -pt agent-tailscaled`. Then runs `tailscale up`, `tailscale serve --bg --https=443 http://127.0.0.1:3773`, and the pair command |
| `pair` | runs the pair command only: `t3 pair --tailscale`, or `npx --yes t3@latest pair --tailscale` when `t3` is not on `PATH` |
| `disable` | runs `tailscale serve --https=443 off` |
| `status` | runs `tailscale status`, then `tailscale serve status` |

The verb has no `update` action. Run `t3 update` to update T3 Code. The full
procedure is in
[Connecting → Mobile access over Tailscale](connecting.md#mobile-access-over-tailscale).

## Console sign-in: `agro auth`

`agro auth` signs in to the agro-console API and manages the console token.
Run `agro auth` on the host that runs `agro hands`.

```bash
agro auth login     # sign in through the browser, store the token
agro auth status    # show the signed-in identity
agro auth logout    # revoke the token, delete the credentials file
agro auth token     # print the token
```

- `agro auth login` starts a device authorization. The command prints
  `Open <url> and enter the code <code>`. Open the URL in a browser and approve
  the code. After the approval, the command writes the credentials file, prints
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

## Hands from a brain: `agro hands`

`agro hands` runs on a brain or on an operator host. A brain is the AGRO node
that holds the project history. A hand is a node that the brain creates and
manages through `agro hands`. The hand does the work. On an operator host
with `agro auth login` credentials, `agro hands` creates and manages console
VMs with operator authority. `agro hands` keeps no state. The provider API
lists the hands.

The field `hands.provider` in the host config
`${AGRO_HOME:-~/.agro}/config.json` selects the provider: `console` (the
default), `exedev`, or `docker`. `--provider console|exedev|docker` selects the
provider for one call and overrides `hands.provider`. Put `--provider` before or
after the verb. Run `agro config set hands.provider exedev` to select exe.dev
hands. Run `agro config set hands.provider docker` to select docker hands. See
[Configuration → Host config](configuration.md#host-config).

Before application build/test/install workloads, inspect the hand's installed capabilities through SSH.
After remote `agro run --help` and runtime checks confirm support, use the application example below.
Creation and forks require operator authority.
Teardown applies only to the recorded task-owned hand within approved scope.
In the example, `4` means that recorded hand index, not an unrelated resource.
`agro run` runs on the remote host and refuses nested execution inside a sandbox.
If a supported runtime is unavailable or refuses execution, stop and report the capability gap or refusal.
Do not fall back to raw-host application execution.

```bash
agro hands create --project <owner>/<repo>   # create a hand, push the current branch
agro hands list                              # the hands: index, alias, status, spec, SSH host
agro hands exec 4 --project <owner>/<repo> -- agro run -- npm test
agro hands fetch 4 --project <owner>/<repo>  # git fetch hand-4 in the brain project
agro hands destroy 4                         # destroy one hand after a confirmation
```

On an exe.dev brain, `<hand>` is the VM name:

```bash
ssh exe.dev tag agro-sbx-dev-001 agro-hand   # enroll an existing VM as a hand
agro hands exec agro-sbx-dev-001 --project <owner>/<repo> -- agro run -- npm test
agro hands fetch agro-sbx-dev-001 --project <owner>/<repo>  # git fetch hand-agro-sbx-dev-001
```

### Shared behavior

- The `sandbox` skill gives agents a routing policy for application runs. An
  agent sends a run of committed work to a hand with status `running` that
  holds the project. Otherwise, the agent uses `agro run` on the brain. An
  explicit location in the request overrides this policy, and the policy never
  resumes or creates a hand. `agro run` and `agro hands` do not forward runs on
  their own.
- `create --project <owner>/<repo>` needs the brain project at
  `<harness-root>/projects/<owner>/<repo>`. If the project does not exist, the
  command exits 1 before it creates a hand. The command prepares
  `~/projects/<owner>/<repo>` on the hand with `git init` and
  `receive.denyCurrentBranch updateInstead`, adds the brain remote to the brain
  project, and pushes the current branch.
- `create --clone <owner>/<repo>` clones
  `https://github.com/<owner>/<repo>.git` on the hand with the git credential of
  the hand. The brain pushes nothing.
- `agro hands exec` is SSH transport, not a container or runtime boundary.
  It runs the command after the first `--` over SSH and exits with the command's exit status.
  `--project` runs the command in the project folder of the hand.
  The nested `agro run` in the application example supplies the runtime isolation; `exec` does not.
- `agro hands fetch` runs `git fetch` for the brain remote in the brain project.
  Commit the result on the hand before you fetch. A fetch transfers commits only.
- SSH uses the default brain key. The first contact accepts the host key, and
  the brain pins the key by the hand identity. A fork has a new identity and a
  new host key.
- `agro hands fork <hand>` copies the hand with its credentials. `--name` sets
  the fork name.
- `agro hands destroy` asks for a confirmation. `--yes` skips the confirmation.
- `agro hands` owns hand selection, SSH transport, and git movement. `agro run`
  on the hand owns application execution: tests, builds, and installs.
- `create --project` is the only verb that pushes a branch. To put a project on
  an existing hand, prepare the hand folder with `agro hands exec <hand> -- git
  init -q projects/<owner>/<repo>` and `agro hands exec <hand> -- git -C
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
  `/home/sandbox/.agro/brain-token` gives brain authority. The URL is
  `AGRO_CONSOLE_URL`, else `/home/sandbox/.agro/brain-console-url`. If neither
  gives a URL, the verb exits 2 and prints `no brain console URL: ...`. If no
  brain token resolves, the `agro auth login` credentials give operator
  authority, with the credentials URL or `https://console.mifune.dev`. If no
  token resolves, the verb exits 2 and prints
  `no console token: /home/sandbox/.agro/brain-token not found and no agro auth login credentials; run agro auth login`.
  No output holds the token.
- `<hand>` is `#<index>`, `<index>`, an alias, or a uuid. Quote `#<index>` in a
  shell, or write the index without `#`.
- The brain remote is `hand-<index>`. SSH connects to `sandbox@<sshHost>`, and
  the brain pins the host key by the hand uuid.
- `agro hands create` requests a hand with the profile `sandbox`, waits up to
  15 minutes for the status `running`, then prints the index, the alias, and
  the SSH host. If the free tier does not offer the requested `--spec`, the
  command prints `spec <spec> is not in the free tier; creating n4` and
  creates `n4`.
- `create --profile agro|sandbox` selects the hand profile. The default is
  `sandbox`. The request always sends the console profile `sandbox` and an
  explicit `tools` list. The list holds `agro` for `--profile agro`, `docker`
  for `--docker` or `--desktop`, and `desktop` for `--desktop`. Authority does
  not change the list. `--docker`, `--t3`, and `--code-server` turn on Docker,
  T3, and code-server. Each of the three flags requires `--profile agro`.
- `create --profile agro --disposable` exits 1 before it sends a request, with
  `only a sandbox-profile hand can be disposable: drop --disposable, or use --profile sandbox`.
  If the console refuses a disposable hand with HTTP 422
  `DISPOSABLE_PROFILE_UNSUPPORTED`, `create` exits 1.
- `create --desktop` adds the `docker` and `desktop` tools to the hand with
  either profile. The request sends no `docker` field. With `--profile agro`,
  the request sends `tools: ["agro", "docker", "desktop"]`. With
  `--profile sandbox`, the request sends `tools: ["docker", "desktop"]`.
  `--docker` adds nothing to `--desktop`. The desktop needs at least `n4`.
  With `--spec n2`, the command prints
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
  prints `warning: hand <id> is running but xrdp is not listening after <seconds> s; check with agro hands exec <id> -- systemctl status xrdp`
  to stderr and exits 0. If the last read fails, the command prints
  `warning: hand <id> desktop state unknown: <API error>` instead. Each HTTP
  4xx status except 408 and 429 stops the reads. If a read shows a status
  other than `running`, the reads stop and the command prints
  `warning: hand <id> is <status>; the desktop is not reachable` and exits 0.
  With `--project` or `--clone`, the command places the project before the
  reads. If the placement fails, the command still reads the hand and prints
  the desktop lines, then exits with the placement status. The command then prints a `desktop:`
  line and `next:` lines: SSH to the hand when it has an SSH host, run `tailscale up` and `sudo passwd sandbox`,
  then download the `.rdp` file from the Connect card of the hand in the
  console. `create --desktop --json` adds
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
  `status`, `spec`, `sshHost`, and `ssh`. `ssh` is `ssh sandbox@<sshHost>` only
  when the status is `running`, else `null`. After the free tier refuses the
  spec, `spec` is `n4`. If the console returns a hand id and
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
  `hand <index> alias <alias> status <status> ssh <sandbox@host or ->`. With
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
  job id and tells you to run `agro hands list` to find the fork.
- `pause` and `resume` call the matching console route.
- If the console returns HTTP 403 to `destroy` without an error code, the
  command prints `destroy needs the admin role in agro-console`. For other
  HTTP 403 responses, the command prints the console message and exits 1.
- `agro hands check [--ssh-key <uuid>]...` sends only GET requests and creates
  nothing. The command exits 0 only when no line starts with `fail `.
- With brain authority, `check` reads `/api/nodes` and prints
  `ok console: <url>` or `fail console: ...`, then one line for each
  `--ssh-key` id in the console SSH keys.
- With operator authority, `check` finds each `--ssh-key` id in the console SSH
  keys. Without `--ssh-key`, `check` finds `~/.ssh/id_ed25519.pub` there. The
  command prints one line for the SSH key check, the free tier eligibility, and
  the org credit. The credit line never changes the exit status.
- `--docker`, `--t3`, `--code-server`, `--desktop`, `--disposable`,
  `--ssh-key`, `--count`, `--json` on `create`, and the `check` verb apply only
  to console hands. The exe.dev and docker providers refuse them and exit 1.
- `--profile` applies to console hands and docker hands, with the same meaning.
  The exe.dev provider refuses `--profile` and exits 1.

### exe.dev hands

- An exe.dev hand is a VM with the tag `agro-hand`. `agro hands list` shows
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
  and the container name `agro-hand-<name>` must each be an RFC 1123 label: 1
  to 63 lowercase letters, digits, and dashes, with a letter or a digit at the
  start and at the end. Brains use the same rule. Thus a hand name has at most
  53 characters. For another name, `create` exits 1 and creates no container.
  Without `--name`, the name is 6 lowercase hex characters, and the brain
  remote is `hand-<hex>`.
- The hostname in the hand is the container name `agro-hand-<name>`.
- A hand reference is the hand name or the full 64-character container id.
  The container name is not a reference: `agro-hand-foo` names a hand called
  `agro-hand-foo`. A short id prefix never matches a hand. After the label
  check, each verb acts on the hand by its full container id.
- Identity: the container is `agro-hand-<name>` with the labels `agro.hand=1`,
  `agro.hand.name=<name>`, `agro.hand.spec=<spec>`,
  `agro.hand.profile=<profile>`, and `agro.brain=<brain id>`. The brain id is
  the `nodeId` of the brain. The named volume `agro-hand-<name>` holds
  `/home/sandbox` and has the label `agro.brain=<brain id>`. The brain remote
  is `hand-<name>`. The brain pins the host key by the full container id.
- Node labels: each hand also has the labels `agro.node=1`,
  `agro.node.id=<owner value>`, `agro.name=agro-hand-<name>`,
  `agro.role=hand`, and `agro.provider=docker`. The owner value is 6
  lowercase hex characters.
- Brain: the verbs run inside the brain container when `/.dockerenv` or
  `/run/.containerenv` (Podman) exists. Inside the brain, the brain id is
  `AGRO_NODE_ID`, and the verbs find the brain container by its label
  `agro.node.id`. `--brain` inside a brain exits 1.
- If the brain container has no `AGRO_NODE_ID` or no container has the label,
  the verbs exit 1 with the remedy
  `recreate the brain with the current agro: run agro sandbox create --name <name> on the host`.
  See [A sandbox from an earlier release](#a-sandbox-from-an-earlier-release).
- On the host, the verbs use the running brain container with the label
  `agro.role=brain`. `--brain <name>` selects the brain container with the label
  `agro.name=<name>`. Put `--brain` before or after the verb. Without
  `--brain`, the host needs exactly one brain container. With no brain or more
  than one brain, the verb exits 1 and lists the brain names. `--brain`
  applies only to docker hands.
- A VM booted from the AGRO image has no brain container, so docker hands do
  not run there.
- Brain filter: `list` shows only the hands with the label
  `agro.brain=<brain id>`. `fork`, `pause`, `resume`, `destroy`, `exec`, and
  `fetch` treat a hand of another brain as absent. They print
  `no docker hand named <hand>` and exit 1 without a change. `destroy` removes
  a leftover volume or fork image only when the volume or the image has the
  label of this brain.
- Host keys: a fork gets new sshd host keys. A restart of a hand keeps the
  sshd host keys.
- Name collisions: `create` and `fork` exit 1 when a container or a volume
  named `agro-hand-<name>` exists. For a labeled hand volume, the refusal
  names the remedy `agro hands destroy <name>` after the volume is 10 minutes
  old. For a volume without hand labels, the refusal says that the volume is
  not a hand volume and names the remedy `docker volume rm agro-hand-<name>`.
  If the command cannot verify the owner of the new volume, the command exits
  1 and names the remedy `agro hands destroy <name>` after the volume is 10
  minutes old.
- Each call labels its new volume and its new container with the same owner
  value. When `create` or `fork` fails, the command removes only the resources
  with its own owner value. If `docker run` fails after Docker creates the
  container, the command removes that container and its own volume. The
  command never removes a resource with another owner value. If the command
  cannot remove its own container, volume, or image, the error names the
  cleanup failure and the remedy `agro hands destroy <name>`. When cleanup
  removes the container but not the volume, the remedy applies after the
  volume is 10 minutes old. Cleanup removes fork images before the volume.
- If a volume inspect fails with an error other than "not found", `create`,
  `fork`, and `destroy` exit 1 with that error.
- When two calls use the same name, the losing call never removes the hand or
  the volume of the winning call. `fork` commits the stopped source to the
  unique image tag `agro-hand-<name>:fork-<owner value>`. Then `fork` claims
  the name with the owner-labeled volume and copies the volume. A losing
  `fork` removes only its own image.
- `fork` needs the labeled volume of the source hand. If that volume is
  missing or is not a hand volume, `fork` exits 1 and creates nothing.
- `fork` needs a stopped source. For a running, paused, or restarting source,
  `fork` exits 1 with
  `fork needs a stopped source; run agro hands pause <source> first`.
- `fork` copies the volume in a temporary copy container. The copy container
  has empty `agro.hand`, `agro.hand.name`, `agro.hand.spec`, and
  `agro.hand.owner` labels. The copy container has fixed caps: 1 GiB memory
  with swap off, 1 CPU, and 256 processes. The caps of the new hand do not
  apply to the copy container. The copy container runs with no network
  (`--network none`).
- Readiness: before `create` and `fork` return, the command waits up to 30
  seconds for sshd on IPv4 or IPv6. If sshd does not start, the command
  removes the new hand and exits 1. The error adds the `docker exec` failure
  detail after the 30-second message.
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
- `create --profile sandbox|agro` selects the profile. The default is
  `sandbox`. A `sandbox` hand is bare: the hand has the mifunetu image and no agro.
- `create` and `fork` write the clone rules of the CLI to
  `~/projects/AGENTS.md` in the hand when the file is missing.
- With `--profile agro`, `create` then installs `@mifune/agro@<CLI version>` in
  the hand with `npm install -g --ignore-scripts` under `~/.local`. The install
  checks that `agro --version` reports that version. After a successful check,
  the install writes the marker `~/.local/share/agro/installed-version`.
- If the write or the install fails, the verb removes its new container, its
  new volume, and its new fork image, and exits 1.
- `fork` copies the source volume, keeps the profile label of the source, and
  installs nothing.
- Only the default brain SSH public key goes to the hand. No token, secret
  file, or private key goes to the hand. If the brain SSH public key does not
  exist, `create` exits 1.
- Each container start writes the brain public key to the root-owned file
  `/etc/ssh/agro_authorized_keys/sandbox`. sshd reads that file and the
  `.ssh/authorized_keys` file of the user. The start script never writes to
  the hand volume. A key that a user adds to the user `authorized_keys`
  file on the hand stays after a restart.
- `--spec nN` gives the hand N CPUs and 2N GiB memory. N is an integer from 1
  to the host CPU count. The default spec is `n2`. `fork` takes the spec of the
  source hand. `fork --spec` sets another spec.
- Each hand always gets these caps:

  | Cap | `docker run` flags |
  |---|---|
  | Memory | `--memory 2Ng --memory-swap 2Ng` (swap off) |
  | CPU | `--cpus N` |
  | Processes | `--pids-limit 1024` |
  | OOM priority | `--oom-score-adj 1000` |
  | Restart | `--restart unless-stopped` |
  | Init process | `--init` |

  A process that goes above the memory cap gets the OOM kill inside the hand.
  The host and the hand container continue to run.
- Admission: `create` and `fork` add the memory caps of all labeled hands of
  every brain on the host, running or stopped, to the new cap. `fork` also adds
  1 GiB for the temporary copy container. If the total is more than 75% of the
  `docker info` MemTotal, the command exits 1 and creates no hand. The command
  does the check again after `docker run`. Each concurrent create does this
  second check. If concurrent creates go above the 75% limit, one hand or
  both hands roll back, and each call that rolls back exits 1.
- Network: Compose attaches each brain to its own network
  `agro-net-<brain id>`, with the labels `agro.network=1` and
  `agro.brain=<brain id>`. A recreate of the brain keeps the network.
  `.agro/scripts/docker-compose.sh up` exits 1 when a network with that name
  exists without the label `agro.brain=<brain id>`.
- Each hand joins only `agro-net-<brain id>`. SSH connects from the brain to
  `sandbox@agro-hand-<name>` on port 22. The provider changes no network of the
  brain container.
- Exposure: the brain and its hands share `agro-net-<brain id>`. A hand can
  reach a service that the brain or another hand of the same brain listens on,
  on any interface. Bind a service for the brain only to `127.0.0.1`. A hand of
  another brain is on another network.
- `create` and `fork` exit 1 and create no container and no volume in two
  cases. In case 1, every network of the brain is `bridge`, `host`, `none`, or
  internal. In case 2, the brain is not attached to `agro-net-<brain id>`. The
  remedy for case 2 is `agro sandbox create <name>` on the host.
- With `access.egress` `allowlist`, the egress overlay replaces the network list
  of the brain. The brain stays only on its internal network, so `create` and
  `fork` exit 1. Docker hands have no egress allowlist.
- `agro destroy` refuses while the brain has hands. `agro destroy --with-hands`
  removes the hands first. Then `down -v` removes `agro-net-<brain id>`. See
  [`agro destroy` and its confirmation policy](#agro-destroy-and-its-confirmation-policy).
- A hand from an AGRO release before `agro.brain` has no `agro.brain` label.
  No brain lists the hand, and no verb changes the hand. On the host, remove
  the container `agro-hand-<name>` and the volume `agro-hand-<name>`. Then run
  `agro hands create` inside the brain.
- On the host, a hand has no SSH host. `exec`, `fetch`, and `create` with
  `--project` or `--clone` exit 1 with
  `docker hands are reachable only on the network of their brain; run this verb inside the brain`.
  `create` then creates no container and no volume.
- On the host, `create` reads the public key
  `/home/sandbox/.ssh/id_ed25519.pub` of the selected brain with
  `docker exec`. `list`, `fork`, `pause`, `resume`, and `destroy` work on the
  host for the selected brain.
- Remote commands run in a login shell (`bash -lc`). On a hand with the
  profile `agro`, `agro` resolves on `PATH`. A hand with the profile `sandbox`
  has no `agro`. `exec`, `fetch`, and `create --project` use SSH as for the other
  providers. Docker `create --project` marks each remote that it creates with
  `git config remote.<remote>.agroHand docker`. If the brain remote
  `hand-<name>` exists and has this marker, `create --project` points the
  remote at the new hand. The command then prints
  `agro hands create: remote <remote> pointed <old-url> -> <new-url>` to
  stderr. If the remote already has the new URL, the command keeps the remote
  and prints no notice. For an existing
  remote without the marker, and for console and exe.dev hands,
  `create --project` fails when the remote exists.
- `create` prints the name, the status, the spec, and the SSH host.
  `list --json` prints `name`, `profile`, `status`, `spec`, and `sshHost` for
  each hand. On the host, `sshHost` is `null`.
- The verbs map to Docker commands:

  | Verb | Docker command |
  |---|---|
  | `list` | `docker ps -a --filter label=agro.hand=1 --filter label=agro.brain=<brain id>` |
  | `create` | `docker volume create`, `docker run --network agro-net-<brain id>`, the `~/projects/AGENTS.md` write, then the agro install for `--profile agro` |
  | `fork` | `docker commit` of the stopped source to `agro-hand-<new>:fork-<owner value>`, a volume copy, then `docker run` |
  | `pause` | `docker stop`; for a paused hand, `docker unpause`, then `docker stop` |
  | `resume` | `docker start`; for a paused hand, `docker unpause` |
  | `destroy` | `docker rm -f`, then `docker volume rm` of the labeled hand volume and the fork image |

- If `destroy` removes the container but not the volume, run
  `agro hands destroy <name>` again. The second call removes the leftover
  labeled volume and the fork image. `destroy` refuses a leftover volume
  less than 10 minutes old, because the volume can belong to a create in
  progress. `destroy` also refuses a leftover volume while a container uses
  the volume, with `volume agro-hand-<name> is in use by a container; retry later`.
  If only a leftover fork image `agro-hand-<name>:fork-...` remains,
  `destroy <name>` removes the image.
- Guards: no verb changes a container without the label `agro.hand=1`, or a
  hand without the label `agro.brain=<brain id>` of the current brain. A
  refused verb exits 1 without a change.
- No verb changes the brain container.
- Inside a brain, the brain guards refuse a hand name equal to the host name of
  the brain, and a reference to the brain container id.
- The docker provider refuses `--operator`, the `check` verb, and the
  console-only `create` flags except `--spec` and `--profile`: `--disposable`,
  `--docker`, `--t3`, `--code-server`, `--desktop`, `--ssh-key`, `--count`,
  and `--json`. Each refusal exits 1.
- Docker hands have no disk or IO caps, no GPUs, no desktop, and no Docker
  inside the hand. The provider uses only the local Docker host, not a remote
  Docker host.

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

## `agro destroy` and its confirmation policy

`down -v` wipes the sandbox home volume, and that volume holds provider
authentication. `agro destroy` is therefore the only lifecycle verb that asks
before it runs. `agro destroy` names the volumes to delete, as read
from `.devcontainer/docker-compose.yml`, not hardcoded. Next, `agro destroy`
requires you to type the sandbox name. Any other input, including a blank line or
a wrong name, aborts with a non-zero exit and removes nothing.

`down -v` also removes the brain network `agro-net-<nodeId>`. A brain with
`access.egress` set to `allowlist` has no such network, and the prompt does not
name it. Before `agro destroy` asks, it lists the containers with the labels
`agro.hand=1` and `agro.brain=<nodeId>`. While such hands exist,
`agro destroy` names them and exits 1. `agro destroy` then removes nothing,
because an attached hand blocks the removal of `agro-net-<nodeId>`.

`agro destroy --with-hands` names the hands in the prompt. After the
confirmation, it removes each hand container. Then it removes each
`agro-hand-*:fork*` image and each hand volume with the label
`agro.brain=<nodeId>`, also when no hand container exists. Then it runs
`down -v`. If a removal fails, `agro destroy` exits 1 and keeps the brain. An
entry without `nodeId` skips the hand check.

After `down -v` succeeds, `agro destroy` removes the home volume in
`storage.homeVolume` and the network `agro-net-<nodeId>` when each still
exists. After `agro sandbox rename`, Compose labels both with the old project
name, so `down -v` alone leaves them. `agro destroy` removes only the volume
and the network of its own entry. If a removal fails, or a container is still
attached to the network, `agro destroy` exits 1 and keeps the entry. Fix the
cause, then run `agro destroy <name> --yes` again.

Then `agro destroy` removes the registry entry under
`${AGRO_HOME:-~/.agro}/sandboxes/<name>/`, so the name becomes free again.

When `storage.homePath` points the home mount at a host path, `down -v` cannot
delete the host directory. `agro destroy` says so and leaves the directory in place.
To delete the directory, remove the directory yourself.

Non-interactive use requires an explicit flag. When stdin is not a terminal
and `--yes` is absent, `agro destroy` refuses outright rather than assume consent.

## `agro compose config`, not `agro config`

`agro config` already means *"read, write, or configure configuration"*
(`agro config show`, `agro config set`, `agro config <integration>`), so the
resolved-compose printer lives under its own namespace: `agro compose config`.
That leaves room for further `agro compose <passthrough>` verbs without ever
colliding with the config and integration verbs.

## VS Code "Reopen in Container" applies no overlays

Attaching VS Code to a container that `agro sandbox create` already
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

:::danger This path uses a second home
Only `agro` renders `AGRO_HOME_MOUNT` and `AGRO_HOME_VOLUME`, so
*Reopen in Container* falls back to the Docker-managed `<name>_workspace`
volume. A sandbox that `agro sandbox create` made has the home volume
`agro-home-<nodeId>`, or a home at `storage.homePath`. The `<name>_workspace`
volume becomes a **second, separate home**: agent logins made through
`agro sandbox create` are not there, and the two diverge silently from then on.

Always provision with `agro sandbox create` and attach.
:::

If you need any overlay, provision with `agro sandbox create`. Then use
*Dev Containers: Attach to Running Container* instead of *Reopen in Container*.

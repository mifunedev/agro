# Manual review: US-003

- Date: 2026-12-24 (17:58 UTC).
- Branch: `feat/1840-remove-node-aliases`.
- Commit: `e481f08c`.
- Execution location: the sandbox, in the worktree `/home/sandbox/harness/.worktrees/task/remove-node-aliases`.

Each command runs from the worktree root with stdin from `/dev/null`. No command got a prompt answer. Each block shows stdout and stderr together. The exit status follows each block.

## Build

`pnpm run build:harness` exits 0. The build writes `.agro/cli/dist/agro.js` (543.0kb).

## Removed aliases

```console
$ node .agro/cli/dist/agro.js hands list
agro hands: removed. Manage nodes with `agro node <verb>`.
```

Exit status: 1.

```console
$ node .agro/cli/dist/agro.js shell
agro shell: removed. Open a shell with `agro node shell [name]`.
```

Exit status: 1.

```console
$ node .agro/cli/dist/agro.js destroy
agro destroy: removed. Remove a node or a registry sandbox with `agro node destroy <name>`.
```

Exit status: 1.

## Help

```console
$ node .agro/cli/dist/agro.js --help
agro — AGRO CLI (v0.54.0)

Usage:
  agro config <args...>       Read and write agro.json (show|set), or run a wizard
  agro secret <args...>       Read and write the gitignored root .env (set|get|list)
  agro langfuse <args...>     Render, check, or disable Langfuse tracing files (apply|status|disable)
  agro self-upgrade           Upgrade the installed agro CLI
  agro vendor                 Vendor or upgrade the .agro/ control plane
  agro restart [name]         Restart the sandbox service
  agro compose config         Print the resolved docker compose configuration
  agro egress <args...>       Read the egress proxy log or reload its allowlist (log|reload)
  agro workspace <args...>    Create and list host AGRO workspaces (create|list)
  agro node <args...>         Manage nodes (list|create|check|exec|fetch|fork|pause|resume|update|destroy|shell)
  agro auth <args...>         Sign in to agro-console (login|status|logout|token)
  agro harness <args...>      Install and inspect agent CLI harnesses
  agro tool <args...>         Install and inspect sandbox tooling
  agro gateway <args...>      Manage a messaging client session (pi [--headless]|hermes|openclaw|status)
  agro escalate <args...>     Send an operator escalation or clear a dedupe key
  agro clipboard <args...>    Upload file batches in the sandbox (start|stop)
  agro --version              Print version
  agro --help                 Show this help

Integrations:
  langfuse  Configure Langfuse tracing: enable, base URL, keys, segmentation, verify
```

Exit status: 0. The help names no `hands`, `shell`, or `destroy` verb.

```console
$ node .agro/cli/dist/agro.js node destroy --help
agro node destroy — Remove a node, or remove a registry sandbox and wipe its named volumes

Usage:
  agro node destroy <name> [--keep-volume] [--yes|-y] [--provider <provider>] [--operator]

When <name> has a registry entry under ~/.agro/sandboxes/, and neither
--provider nor --operator is given, `agro node destroy` removes the registry
sandbox. It accepts only --keep-volume and --yes or -y there, and it runs only
on the host. Every other name removes the node with that name. A node destroy
asks for the typed name of a docker brain and takes --keep-volume for a docker
brain only.

For a registry sandbox, it runs .agro/scripts/docker-compose.sh with `down -v`. This is the one destructive
lifecycle verb: `-v` deletes the named
volumes, and those volumes hold every agent CLI login, the gh CLI token, and
the SSH keys. Pass --keep-volume when you only want the containers gone.

Before removing anything it names the volumes it will delete and asks you to
type the sandbox name. A blank line, or any other answer, aborts and changes
nothing. Once `down -v` succeeds the registry entry is removed too.

Flags:
  --keep-volume  Run `down` without `-v`. It removes the containers and the
                 registry entry and keeps the volumes. For a mifunetu brain, it
                 removes the container and keeps the home volume. To move the
                 brain to mifunetu, then run `agro node create --provider docker
                 --name <name> --profile brain --volume <name>_workspace`.
  --yes, -y      Skip the prompt. Required when stdin is not a terminal — without a
                 terminal and without --yes, `agro node destroy` refuses rather than guess.

See https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md for the full mapping.
```

Exit status: 0.

`node .agro/cli/dist/agro.js node recreate --help` prints the full `agro node` help. The full output is in the appendix. These lines are the graduation lines:

```text
  agro node recreate <hand> [--discard-container-changes] [--profile brain]
`recreate --profile brain` graduates a hand to a brain: the new container
`recreate` accepts only --profile brain: a plain `recreate` keeps the
profile of the node.
`--docker-socket` is removed: use `--profile brain`.
```

Exit status: 0.

## Docker refusals

The random name is `agro-missing-e4c0f932`.

Before the docker commands, `docker ps -a --format '{{.Names}}'` lists no name equal to `agro-missing-e4c0f932`. The `grep -c -x` count is 0.

```console
$ node .agro/cli/dist/agro.js node destroy agro-missing-e4c0f932 --provider docker
agro node destroy: no docker hand named agro-missing-e4c0f932
```

Exit status: 1. The command asked no question.

```console
$ node .agro/cli/dist/agro.js node create --provider docker --name agro-missing-e4c0f932 --docker-socket
agro node create: --docker-socket: removed. Use --profile brain
```

Exit status: 1.

The plan names the positional form. That form gives the same refusal:

```console
$ node .agro/cli/dist/agro.js node create agro-missing-e4c0f932 --provider docker --docker-socket
agro node create: --docker-socket: removed. Use --profile brain
```

Exit status: 1.

```console
$ node .agro/cli/dist/agro.js node recreate agro-missing-e4c0f932 --docker-socket
agro node recreate: --docker-socket: removed. Graduate the hand with `agro node recreate agro-missing-e4c0f932 --profile brain`
```

Exit status: 1.

After the docker commands, `docker ps -a --format '{{.Names}}'` lists no name that contains `e4c0f932`. `docker volume ls --format '{{.Name}}'` lists no volume that contains `e4c0f932`. Both counts are 0.

## Result

- The three removed aliases exit 1 and name their `agro node` door.
- The top-level help names no removed verb.
- `agro node destroy` of a missing docker name prints "no docker hand named" and exits 1.
- `--docker-socket` exits 1 on `create` and on `recreate`. Each refusal names `--profile brain`.
- The review created no container and no volume. The review touched no existing node.

## Appendix: full output of `node .agro/cli/dist/agro.js node recreate --help`

```console
$ node .agro/cli/dist/agro.js node recreate --help
agro node — Create and manage hands and console VMs from a brain or an operator host

Usage:
  agro node list [--provider console|exedev|docker] [--all] [--json]
  agro node create [--name <name>] [--spec <spec>] [--profile base|hand|brain] [--docker] [--t3] [--code-server] [--disposable] [--desktop] [--ssh-key <uuid>]... [--count <N>] [--idle-timeout <minutes|off|default>] [--json] [--project <owner>/<repo> | --clone <owner>/<repo>] [--desc "<text>"]
  agro node create --provider docker [--name <name>] [--spec <spec>] [--profile base|hand|brain] [--cpus <n>] [--memory <size>] [--project <owner>/<repo> | --clone <owner>/<repo>] [--desc "<text>"] [--volume <volume>] [--harness <id>]
  agro node fork <hand> [--spec <spec>] [--name <name>]
  agro node fork <hand> --provider docker [--spec <spec>] [--cpus <n>] [--memory <size>] [--name <name>]
  agro node recreate <hand> [--discard-container-changes] [--profile brain]
  agro node update <hand> [--json]
  agro node pause <hand>
  agro node resume <hand>
  agro node destroy <name> [--yes] [--keep-volume]
  agro node describe <hand> "<text>"
  agro node exec <hand> [--project <owner>/<repo>] -- <command...>
  agro node fetch <hand> --project <owner>/<repo>
  agro node check [--ssh-key <uuid>]...
  agro node lifecycle <hand> [--idle-timeout <minutes|off|default>] [--json]
  agro node shell [name]

Providers:
  `hands.provider` in the host config ${AGRO_HOME:-~/.agro}/config.json
  selects the provider: `console` (the default), `exedev`, or `docker`.
  Run `agro config set hands.provider exedev` to select exe.dev hands.
  `--provider console|exedev|docker` selects the provider for one call and
  overrides `hands.provider`. Put it before or after the verb.

Listing:
  `list` without `--provider` ignores `hands.provider`. It runs the
  preflight and the list of console, exedev, and docker, in that order.
  Each preflight stops after 5 seconds and each list after
  15 seconds. Console fails without a sign-in. A failed provider
  prints `skipped <provider>: <reason>` on stderr. `list` exits 0 when at
  least one provider answers, else 1. With `--provider <p>`, `list` shows
  only provider <p> and exits 2 when its preflight fails.
  `list` prints one table with NAME, PROVIDER, PROFILE, SIZE, and STATUS.
  A - marks a value that the provider does not supply or that agro cannot
  read. An exe.dev row has no PROFILE and no SIZE. SIZE is the spec name. For
  a docker hand whose container limits differ from the `--spec` table, SIZE
  is the limits, for example 2c/4g for 2 CPUs and 4 GiB.
  `list --json` prints the keys of each provider plus provider, profile,
  size, and desc. An absent value is null. desc is the description of the
  hand in ${AGRO_HOME:-~/.agro}/hands.json.
  `list` removes the descriptions of the hands that an answering provider
  no longer lists.

Descriptions:
  `create --desc "<text>"` stores <text> as the description of each created
  hand. `describe <hand> "<text>"` finds <hand> and stores <text> as its
  description. `describe` without `--provider` finds <hand> on any provider,
  like `list`. With `--provider <p>`, it finds <hand> with provider <p>
  only. Both verbs write ${AGRO_HOME:-~/.agro}/hands.json. `describe` exits
  1 and writes nothing when it does not find <hand> or when hands with the
  name exist on two or more providers. When the write fails, `create`
  still prints the created hands, and both verbs exit 1.

Updates:
  `update <hand>` finds <hand> like `describe` and runs
  `agro update --version <brain version>` on it over SSH. It prints
  `<hand>: <old> -> <new>`, or `<hand>: already at <version>`, and exits 0.
  When the hand needs a new image, it prints the NEEDS-IMAGE line and
  `next: agro node recreate <hand>`, and exits 1. When the update on the
  hand fails, it prints the hand error and exits 1; the hand keeps its old
  version. `--json` prints one JSON line with hand, from, to, status
  (updated, current, needs-image, or failed), error, and next.

Authority:
  Console hands run with brain authority or operator authority.
  `--operator` selects operator authority. Put it before or after the verb.
  `--operator` applies only to console hands.

  With `--operator`, the verbs read the token and the URL like
  `agro auth`: AGRO_CONSOLE_TOKEN, then the credentials that
  `agro auth login` writes. The URL is AGRO_CONSOLE_URL with the env
  token, else the credentials URL, else https://console.mifune.dev. The verbs
  ignore the brain token. Without a token, the verbs exit 2.

  Without `--operator`, AGRO_CONSOLE_TOKEN gives brain authority. Else the
  brain token /home/sandbox/.agro/brain-token gives brain authority. With brain
  authority, the URL is AGRO_CONSOLE_URL, else
  /home/sandbox/.agro/brain-console-url. Else the credentials that
  `agro auth login` writes give operator authority. The URL is the
  credentials URL, else https://console.mifune.dev. Without a token, the verbs
  exit 2.

Console hands:
<hand> is an index (4), an alias, or a uuid.
Quote '#4' if you write the # sign: an unquoted #4 starts a shell comment.

`create` requests a hand with the profile `hand`, waits up to 15 minutes
for it to reach `running`, then prints its index, alias, and SSH host. When the free tier
does not offer the requested spec, `create` creates `n4` and says so.
`destroy` asks for confirmation unless --yes is given. `destroy` needs the
admin role in agro-console.

For a console node, `--profile base|hand|brain` sets the node profile. The
profile defaults to hand. A docker base has no sshd and no agro CLI. A
console base is a hand without the agro CLI; it keeps sshd and Docker.
`shell`, `exec`, `fetch`, `create --project`, and `create --clone` reach
a console base over SSH. `update` refuses a console base.
On both providers, `--profile agro` and `--profile sandbox` exit 1 and
name the new profile.
`--docker` turns on Docker. `--t3` turns on T3. `--code-server` turns on
code-server. Each app flag requires `--profile brain`. A brain token cannot
create `--profile brain`; use `--operator`. `--ssh-key <uuid>`
adds a console SSH key to the hand. Repeat it for more keys. Without
`--ssh-key` and with operator authority, `create` finds
~/.ssh/id_ed25519.pub in the console SSH keys, or registers it as
agro-cli@<host name>, and sends its id. When the file does not exist,
`create` exits 1 and creates no hand. With brain authority, `create`
sends only the `--ssh-key` ids.

`--desktop` adds the desktop tool to the hand. It applies to a hand and a
brain. A base refuses `--desktop` and `--disposable` before a request.
`create` sends the console role tools: agro, docker, and desktop for the
profile hand, and docker and desktop for the profile brain. With brain
authority, `create` always sends the hand tools, because the console
forces the profile hand for brain authority. `--docker` adds nothing to
`--desktop`. The desktop needs at least `n4`. With `--spec n2`, `create`
exits 1 before it sends a request. Without `--spec`, the console default
`n4` fits. The console refuses a smaller spec with HTTP 422
SPEC_TOO_SMALL_FOR_TOOL, and HTTP 503 DESKTOP_IMAGE_UNAVAILABLE when the
region has no desktop image. After `running`, `create` waits up to 120
seconds for rdpListening. If xrdp does not listen or the hand leaves
running, `create` prints a warning and exits 0. `create` then prints a
desktop line and the next steps, also when the project placement fails, and
exits with the placement status. The next steps: `tailscale up` and
`sudo passwd sandbox` on the hand, then the .rdp file from the Connect
card of the hand in the console. With `--json`,
the line adds desktop with rdpListening, tailnetName, and rdpAddress
(<tailnet name or address>:3389 when xrdp listens, else null).

`--json` prints one JSON line with id, index, alias, name, status, spec,
sshHost, and ssh. The ssh field is null unless the status is running.
When the console returns a hand id and the wait then fails,
`create --json` prints the line with the last status and exits 1.
`--json` excludes --project and --clone.

`--count <N>` requests N hands. N is an integer from 1 to 10. The default
is 1. Another value exits 1 with `--count must be an integer from 1 to 10`.
With N greater than 1, `--count` excludes --project and --clone, and
`--name <name>` gives the names <name>-1 to <name>-N. `create` sends one
request at a time. It sends the next request after the console returns the
node id of the previous hand. A refusal without a node id stops the later
requests. The waits run at the same time. Then `create` prints one line for
each hand with a node id, in request order:
`hand <index> alias <alias> status <status> ssh <sandbox@host or ->`. With
`--desktop`, each line adds `desktop <rdpAddress>` or
`desktop not listening`, and the next steps follow once. With `--json`,
`create` prints one JSON line for each hand in request order. A hand whose
wait failed gets its last status. Each failure prints
`hand <k> of <N>: <error>` on stderr. `create` exits 0 only when all N
hands reach `running`, else 1. With N equal to 1, the output does not change.

`create --disposable` requests a disposable hand with no data volume.
--disposable applies only to console hands. Only a hand can be
disposable: the console refuses `--profile brain --disposable` with
HTTP 422 DISPOSABLE_PROFILE_UNSUPPORTED. On a disposable hand, `pause`,
`resume`, and `fork` exit 1 when the console returns
HTTP 409 NODE_DISPOSABLE. Delete the hand with `agro node destroy <hand>`.
The platform deletes a running disposable hand at the end of the
credit grace window after the low-balance email, or at the end of the
free-tier allowance.

`fork` copies a hand with its credentials. The fork takes the spec of the
source unless --spec is given. When the console names the fork, `fork`
waits for it like `create`. Otherwise, run `agro node list` to find it.

`lifecycle` prints the auto-pause setting of a console hand: the effective
idle timeout, the stored value, the range of the tier, and the last
auto-pause. `--idle-timeout <minutes>` sets the idle timeout. `off` turns
auto-pause off. `default` removes the stored value, so the console default
applies. The console checks the range for the tier and refuses a value
outside it. `lifecycle` needs operator authority.

`lifecycle` prints five lines: hand, tier, auto-pause, range, and last
auto-pause. With `--json`, it prints one JSON line with id, index, alias,
tier, autoPauseApplies, idleTimeoutMinutes, storedIdleTimeoutMinutes,
idleMinutes, and lastAutoPauseAt. `create --idle-timeout` sets the idle
timeout of the new hand with brain or operator authority. With `default`,
`create` sends no value. The `create --json` line does not change. A
value other than a whole number of minutes greater than 0, `off`, or
`default` exits 1 and sends no request. `lifecycle` and
`--idle-timeout` apply only to console hands.

`check` applies only to console hands. It sends only GET requests and
creates nothing. `check` prints one line for each check and exits 0 only
when no line starts with `fail `.

With brain authority, `check` reads /api/nodes for the console line. It
finds each `--ssh-key` id in the console SSH keys.

With operator authority, `check` finds each `--ssh-key` id in the console
SSH keys. Without `--ssh-key`, it finds ~/.ssh/id_ed25519.pub there. It
reads the free tier eligibility. It reads the org credit from
/api/billing/balance for the credit line. An account outside the free tier
gets a warn line. The credit line is ok or warn and never changes the exit
status.

exe.dev hands:
<hand> is an exe.dev VM name. A hand is a VM with the tag agro-hand.
`list` shows only tagged VMs. Enroll an existing VM with
`ssh exe.dev tag <vm> agro-hand`. The verbs run `ssh exe.dev` with the
brain SSH key and exit 2 when `ssh exe.dev whoami` fails.

`create` runs `ssh exe.dev new --json --name <name> --tag agro-hand`,
waits up to 15 minutes for the VM to reach `running`, then prints its name
and SSH host. `fork` runs `ssh exe.dev cp <hand> [<name>] --copy-tags`.
`pause`, `resume`, and `destroy` run `ssh exe.dev pause`, `resume`,
and `rm`. `destroy` asks for confirmation unless --yes is given.
--spec and --profile apply only to console and docker hands.
--disposable, --docker, --t3, --code-server, --desktop,
--ssh-key, --count, and --json apply only to console hands.

Guards: `fork`, `pause`, `resume`, and `destroy` exit 1 without a
change when the VM lacks the agro-hand tag. Each write verb exits 1 without a
change when <hand>, the fork name, or the create name names this brain. The
brain is the VM whose name or SSH host label equals the host name. Inside a
container, `fork`, `pause`, `resume`, and `destroy` exit 1 when the host
name matches no VM; run them from the brain host.

docker hands:
<hand> is a hand name. A hand is the container agro-hand-<name> with the
label agro.hand=1 on the Docker host of the brain. `list` shows only labeled
containers. The verbs need no console token. They exit 2 when
`docker version` fails.

`create` runs the mifunetu image of this CLI version, installs agro in the
hand, and prints its name, status, spec, and SSH host. The brain public key
goes to /etc/ssh/agro_authorized_keys/sandbox in the hand. `--spec` takes
n2 (1 CPU, 2 GiB), n4 (2 CPUs, 4 GiB), n8 (4 CPUs, 8 GiB), n16 (4 CPUs,
16 GiB), n32 (8 CPUs, 32 GiB), or n64 (8 CPUs, 64 GiB). The default is n4.
`--cpus <n>` sets the CPUs: a positive number up to the host CPU count,
with at most two decimals. `--memory <size>` sets the memory: <N>g or <N>m,
at least 512m. Each flag replaces the value of the spec. The label keeps the
spec name. Swap is off. `create` and `fork` exit 1 when the memory
caps of all hands would pass 75% of the host memory.
`fork` needs a stopped source; run `agro node pause`
first. It runs `docker commit` and copies the hand volume. The fork keeps
the CPU and memory limits of the source unless --spec, --cpus, or --memory
is given. `pause` runs `docker stop`.
`resume` runs `docker start`, or `docker unpause` for a paused container.
`destroy` runs `docker rm -f`, also removes the hand volume, and asks for
confirmation unless --yes is given. Without a container, `destroy` keeps the
hand volume and exits 1.
For a brain, `destroy` asks for the typed brain name instead, and
`docker volume rm` removes its home volume. Without a terminal, it exits 1
unless --yes is given. --keep-volume keeps the home volume of a brain and
applies to no other node. --disposable, --docker,
--t3, --code-server, --desktop, --ssh-key, --count, and --json apply only
to `create` for console hands. `--profile` applies to `create` for the
console and docker providers. `list --json` prints name, provider,
profile, size, status, spec, sshHost, sshPort, desc, and installSet. spec is
the spec label. installSet is the parsed
/home/sandbox/.agro/install-set.json of a running hand, else null.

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

`recreate --profile brain` graduates a hand to a brain: the new container
mounts the host Docker socket and keeps the name and the volume. The
recreate runs first; when it refuses, nothing changes and no socket mounts.
At each start, the container installs cc-safety-net in /usr/local and the
Claude Code managed settings in /etc/claude-code as root, then gives the
docker group the socket, then starts sshd. A later `recreate` of a brain
keeps the socket. The socket is host root: the guards reduce accidents only.
`recreate` accepts only --profile brain: a plain `recreate` keeps the
profile of the node.
`agro workspace create` and `agro harness install` add their versions
to the install set.

For a docker node, `--profile` sets the role. The profile defaults to hand.
A hand serves the dev environment: sshd and the pinned agro install. A base
runs build and test: it has no sshd and no agro, and `agro node shell` and
`agro node exec` reach it through docker exec from the host or a brain.
`fetch`, `update`, `create --project`, and `create --clone` refuse a base.
`exec --project` accepts a base. A brain holds
the host Docker socket.

`create --profile brain` creates a brain: on the host,
`agro node create --provider docker --name <brain> --profile brain` starts
mifunetu with the host Docker socket, the same start script as a graduated
brain, and the pinned agro install. Then create runs `agro workspace create`
and `agro harness install <id>` in the brain. `--harness <id>` selects the
harness; the default is `claude`. --harness applies only to docker brains.
After a graduation with `recreate --profile brain`, run `agro node shell <brain>`,
`agro workspace create`, and `agro harness install <harness>` in the brain.
`--docker-socket` is removed: use `--profile brain`.

`create --volume <volume>` mounts an existing home volume at /home/sandbox
instead of a new hand volume. It refuses a volume that does not exist and a
volume that any container uses, running or stopped. When the home has no
~/.local/bin/agro, create runs the pinned agro install into it. Other home
files stay. To move an agro-sbx brain to mifunetu, run on the host:
`agro node destroy <old> --keep-volume`, then
`agro node create --provider docker --name <old> --profile brain --volume <old>_workspace`,
then `agro node shell <old>`. The container is agro-hand-<old>.
`agro node destroy` of a hand on such a
volume removes the container and keeps the volume. `agro node destroy` of a
brain removes its mounted home volume, <old>_workspace included, unless
--keep-volume is given. --volume applies only to docker hands.

Guards: no verb touches a container without the agro.hand=1 label or the
brain container. A brain in a container reaches the hand by its container
name on the agro-hands network. The provider connects the brain container
to that network. Another brain reaches the hand on a port of 127.0.0.1 and
needs a local Docker endpoint. `exec` and `fetch` refuse a hand that a brain in
the other mode created.
A brain container needs one of two host names: the first 12 characters of the
container id, or agro-hand-<name>, which `create --profile brain` and
`recreate --profile brain` set. For agro-hand-<name>, the provider checks
the container name, the configured host name, the label agro.hand=1, and the
Docker socket mount. The verbs refuse each other host name.
Only a brain container with the host name agro-hand-<name> can use the
default bridge network, or agro-hands as its only network, for example after
`recreate --profile brain` of a hand. Each other brain container needs a
user-defined network other than agro-hands that is not internal. The provider
refuses host, none, and a brain with only internal networks (egress mode) for
each host name.
Only the host creates, recreates to, or destroys a docker brain. Inside a
brain, where /etc/mifunetu-contract and the Docker socket exist,
`create --profile brain`, `recreate --profile brain`, `recreate` of a brain,
and `destroy` of a brain exit 1 before any change. Inside any other container,
`recreate --profile brain` exits 1 before any change too.

For a brain on the host, the remote hand-<name> has no port, and the port
changes after `pause` and `resume`. Use `agro node fetch` or
`agro node exec` for the remote. A plain `git fetch hand-<name>` does
not know the published port.

Projects:
A project lives at ~/projects/<owner>/<repo> on the hand and at
<harness-root>/projects/<owner>/<repo> on the brain. The harness root is
`harnessRoot` in ~/.agro/config.json, else ~/.agro/workspaces/harness.
`create --project` prepares the hand folder, adds the remote hand-<index>
(hand-<name> for exe.dev and docker hands) to the brain project, and pushes
the current branch. `create --clone` clones
https://github.com/<owner>/<repo>.git on the hand with the hand's own git
credential. `exec` runs the command over SSH,
in the project folder with --project, and exits with its status. `fetch`
runs `git fetch hand-<index>` in the brain project. For console hands, SSH
connects to sandbox@<alias> over Tailscale. The alias is the tailnet name of
the hand. If the hand has no alias, SSH connects to the console SSH host. The
brain must be in the same tailnet as the hand. The first connection can ask
for a one-time Tailscale SSH check in a browser. SSH waits until the check
completes. For exe.dev hands, SSH connects to <vm>.exe.xyz in a login shell.
For docker hands, it connects to sandbox@<container name> or sandbox@127.0.0.1
on the published port in a login shell. SSH uses the
default brain key. The brain pins a console hand host key under
<uuid>.tailscale over Tailscale and under <uuid> at the console SSH host. It
pins an exe.dev hand host key by its VM name and a docker hand host key by
its container id. `fetch` refuses a remote that points at another host and
prints the `git remote set-url` command that fixes it.
```

Exit status: 0.

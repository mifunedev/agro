# E1 manual review transcript (US-009)

Captured on 2026-12-17 from branch `task/1789-agro-node-noun` at commit
`fd20a9adc1ffacf3c993d7d8fa73e1c68ff740bf`.

## How the commands ran

Prerequisites: a checkout of the branch, Node.js v24.22.1, and `pnpm build`
(exit 0, output `dist/agro.js 516.5kb`).

Location: the sandbox, local, in the worktree
`/home/sandbox/harness/.worktrees/task/agro-node-noun`.

Entry point: each `agro` command runs as `node .agro/cli/dist/agro.js <args>`.
That file is the built bundle of this branch. It is the single-file artifact
that `install.sh` installs to `~/.local/bin/agro`, so it is the entry point
that a user gets after install. The `agro` on PATH is the released CLI and
was not used.

Each command ran with stdout and stderr captured to separate files. The exit
code is the shell status `$?`. No output held a token or other secret value,
so nothing is redacted.

No command created, changed, or deleted a container, volume, or node. No
environment value was written to an env file.

## 1. `agro node --help`

```bash
node .agro/cli/dist/agro.js node --help
```

Exit code: 0. Stderr: empty. Stdout: 307 lines. The lines that matter are
below. The full stdout is in the appendix.

```text
agro node — Create and manage hands and console VMs from a brain or an operator host

Usage:
  agro node list [--provider console|exedev|docker] [--all] [--json]
  agro node create [--name <name>] [--spec <spec>] [--profile agro|sandbox] [--docker] [--t3] [--code-server] [--disposable] [--desktop] [--ssh-key <uuid>]... [--count <N>] [--idle-timeout <minutes|off|default>] [--json] [--project <owner>/<repo> | --clone <owner>/<repo>] [--desc "<text>"] [--docker-socket] [--volume <volume>]
  agro node fork <hand> [--spec <spec>] [--name <name>]
  agro node recreate <hand> [--discard-container-changes] [--docker-socket]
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
```

## 2. `agro node list --provider docker --json`

```bash
node .agro/cli/dist/agro.js node list --provider docker --json
```

Exit code: 0. Docker access succeeded. The command is read-only.

Stdout (1 line, 235 bytes):

```json
[{"name":"mifune","status":"running","spec":"n2","sshHost":"agro-hand-mifune","sshPort":null,"installSet":null,"provider":"docker","desc":"Local docker hand, mifunetu 0.48.0. VS Code attaches as sandbox. No project checked out yet."}]
```

Stderr: empty.

## 3. `agro hands list --provider docker --json` (alias)

```bash
node .agro/cli/dist/agro.js hands list --provider docker --json
```

Exit code: 0.

Stdout: byte-identical to item 2 (`cmp` reported no difference).

```json
[{"name":"mifune","status":"running","spec":"n2","sshHost":"agro-hand-mifune","sshPort":null,"installSet":null,"provider":"docker","desc":"Local docker hand, mifunetu 0.48.0. VS Code attaches as sandbox. No project checked out yet."}]
```

Stderr (the alias line):

```text
agro hands list: alias of `agro node list`; use `agro node list` instead
```

## 4. `agro shell --help` and `agro node shell --help`

```bash
node .agro/cli/dist/agro.js shell --help
```

Exit code: 0. Stderr: empty. Stdout:

```text
agro shell — Open a shell in the running sandbox container

Usage:
  agro shell [name]

`agro shell` is an alias of `agro node shell` for one release.

Runs `docker exec -it -u sandbox <container> zsh`. [name] is a registry entry
under ~/.agro/sandboxes/ or a node from `agro node list`; with exactly one
registered sandbox, or from inside a checkout a sandbox was created for, it can be
omitted. The container is the
entry's own name, or "agro" when the entry sets none. Exits with docker's
exit code.

When [name] is not a registered sandbox, `agro shell` looks up the hands of
every provider, as `agro node list` does, and runs `ssh -t <sandbox@host> zsh -l`
on the one hand with that name. When the hand has no zsh, it runs the login shell
of the user with `-l` instead. A name that matches a sandbox and a hand, or
hands of two providers, is ambiguous and exits 1.
```

```bash
node .agro/cli/dist/agro.js node shell --help
```

Exit code: 0. Stderr: empty. Stdout: the same text as above, except the
first two lines:

```text
agro node shell — Open a shell in the running sandbox container

Usage:
  agro node shell [name]

`agro shell` is an alias of `agro node shell` for one release.
```

## 5. `agro node destroy --help`

```bash
node .agro/cli/dist/agro.js node destroy --help
```

Exit code: 0. Stderr: empty. No destroy ran. Stdout:

```text
agro node destroy — Remove the sandbox and wipe its named volumes

Usage:
  agro node destroy [name] [--keep-volume] [--yes]

`agro destroy` is an alias of `agro node destroy` for one release. [name]
resolves like `agro node shell`: a registry entry under ~/.agro/sandboxes/
first, then the hands of each provider. A brain asks for its typed name. Any
other hand runs `agro node destroy <hand> --provider <provider>` and refuses
--keep-volume. A name that matches hands of two providers exits 1.

Runs .agro/scripts/docker-compose.sh with `down -v`. This is the one destructive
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
                 --name <name> --docker-socket --volume <name>_workspace`.
  --yes          Skip the prompt. Required when stdin is not a terminal — without a
                 terminal and without --yes, `agro destroy` refuses rather than guess.

See https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md for the full mapping.
```

## 6. Retired verbs: `sandbox install`, `sandbox`, `stop`, `ps`, `logs`

Each command prints nothing on stdout and exits 1.

```bash
node .agro/cli/dist/agro.js sandbox install
```

Exit code: 1. Stdout: empty. Stderr:

```text
agro sandbox install: removed. Create a brain on the host with `agro node create --provider docker --docker-socket`.
```

```bash
node .agro/cli/dist/agro.js sandbox
```

Exit code: 1. Stdout: empty. Stderr:

```text
agro sandbox: removed. Use the node lifecycle doors:
  create a brain        agro node create --provider docker --docker-socket (on the host)
  list nodes            agro node list
  change the baselayer  agro node recreate <name>
```

```bash
node .agro/cli/dist/agro.js stop
```

Exit code: 1. Stdout: empty. Stderr:

```text
agro stop: removed. Stop and start a node with `agro node pause <name>` and `agro node resume <name>`.
agro stop: for a registry sandbox, run `docker stop <name>` and `docker start <name>` on the host, or `agro restart <name>`.
```

```bash
node .agro/cli/dist/agro.js ps
```

Exit code: 1. Stdout: empty. Stderr:

```text
agro ps: removed. List nodes with `agro node list`.
```

```bash
node .agro/cli/dist/agro.js logs
```

Exit code: 1. Stdout: empty. Stderr:

```text
agro logs: removed. No lifecycle door reads logs: Herdr panes and named tmux sessions hold the process output, and `docker logs <name>` on the host is a recovery path.
```

## 7. Failure path: `agro node bogus`

```bash
node .agro/cli/dist/agro.js node bogus
```

Exit code: 1. Stdout: empty. Stderr:

```text
agro node: unknown subcommand "bogus" — expected list, create, fork, recreate, update, pause, resume, destroy, describe, exec, fetch, check, lifecycle, shell
```

## 8. Secret-exposure hook on a synthetic `agro node exec` input

Status: BLOCKED.

The capture fed `.agro/hooks/deny-env-dump.sh` the payload shape of
`.agro/scripts/__tests__/hooks.test.ts`, `JSON.stringify({ tool_input: { command } })`
on stdin to `bash <hook>`, with the command
`agro node exec box -- printenv GH_TOKEN`. The capturing session's own tool
permission system denied that call with:

```text
Permission for this tool use was denied. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). Try a different approach or report the limitation to complete your task.
```

The capture did not rephrase, encode, or relocate the command. The same
reason applies to the `agro hands exec box -- printenv GH_TOKEN` input, so
the capture did not try it. Nothing ran the inner command.

The test coverage in `hooks.test.ts` stands as the evidence. The
`remote exec secret guard (deny-env-dump.sh)` block holds both cases
(lines 365-366) and asserts a `deny` decision for each. A run of that block
on this commit:

```bash
npx vitest run .agro/scripts/__tests__/hooks.test.ts -t "remote exec secret guard" --reporter=verbose
```

Exit code: 0. Lines that matter:

```text
 ✓ .agro/scripts/__tests__/hooks.test.ts > remote exec secret guard (deny-env-dump.sh) > deny: agro hands exec box -- printenv GH_TOKEN 36ms
 ✓ .agro/scripts/__tests__/hooks.test.ts > remote exec secret guard (deny-env-dump.sh) > deny: agro node exec box -- printenv GH_TOKEN 37ms
 ✓ .agro/scripts/__tests__/hooks.test.ts > remote exec secret guard (deny-env-dump.sh) > names the operator remedy in the denial reason 35ms
 Test Files  1 passed (1)
      Tests  23 passed | 381 skipped (404)
```

The hook matches both nouns with
`REMOTE_EXEC+='|\bagro[[:space:]]+(hands|node)[[:space:]]+exec([[:space:]]|$)'`
in `.agro/hooks/deny-env-dump.sh`.

## 9. `install.sh --help`

```bash
bash .agro/scripts/install.sh --help
```

Exit code: 0. Stderr: empty. Nothing was installed. The new next-step line
is `Then: agro node create --provider docker --docker-socket (on the host)`.
Stdout:

```text
AGRO — install the standalone 'agro' CLI

Usage:
  curl -fsSL https://mifune.dev/install.sh | bash
  curl -fsSL -o install.sh https://mifune.dev/install.sh
  # Review install.sh in your editor or pager, then:
  bash install.sh

Installs the prebuilt single-file 'agro' artifact to ~/.local/bin/agro. Nothing
is cloned or built on this host. The artifact must match the SHA-256 checksum
published next to it at <artifact URL>.sha256; on a mismatch nothing is installed.
Then: agro node create --provider docker --docker-socket (on the host)

Prerequisites:
  curl
  sha256sum or shasum (to verify each download before it runs)
  Node.js >= 22   (to RUN 'agro'; if missing, this script offers to install fnm + Node 24)
  unzip           (to install fnm; added with apt-get as root or with passwordless sudo)

Flags:
  -y, --yes            Accept prompts (e.g. auto-install fnm + Node 24).
  -n, --no             Decline prompts.
  -h, --help           Show this help and exit.

Env vars:
  AGRO_BIN_DIR         Where to install 'agro' (default: ~/.local/bin)
  AGRO_JS_URL          Prebuilt artifact URL; its checksum is read from <URL>.sha256
                       (default: https://github.com/mifunedev/agro/releases/latest/download/agro.js)
  AGRO_GITHUB_REPO     <owner>/<repo> whose latest GitHub release hosts the artifacts
                       (default: mifunedev/agro)
  AGRO_FNM_VERSION     fnm release tag for the Node install (default: v1.39.0)
  AGRO_FNM_INSTALL_SHA256
                       SHA-256 of the fnm installer script; required when
                       AGRO_FNM_VERSION is not the default
  FNM_DIR              Where fnm and its Node versions live (default: ~/.local/share/fnm)
  AGRO_ASSUME_YES      Non-empty accepts prompts (same as --yes)

Alternative:
  npm install -g @mifune/agro

Examples:
  curl -fsSL https://mifune.dev/install.sh | bash -s -- --yes
  AGRO_BIN_DIR=/usr/local/bin bash install.sh
```

## Live docker hand round trip

Not run: no operator approval for a live resource. The capture created no
docker hand, ran no `agro node exec` against a real node, and ran no
`agro node destroy`. Because no create was attempted, the `docker info`
pre-check for that step did not run. The capture touched no protected node:
`agro-sbx-local`, `local`, `agro-sbx-grad`, or `agro-sbx-local_workspace`.

## Cleanup

None. No step created a resource.

## Appendix: full stdout of `agro node --help`

```text
agro node — Create and manage hands and console VMs from a brain or an operator host

Usage:
  agro node list [--provider console|exedev|docker] [--all] [--json]
  agro node create [--name <name>] [--spec <spec>] [--profile agro|sandbox] [--docker] [--t3] [--code-server] [--disposable] [--desktop] [--ssh-key <uuid>]... [--count <N>] [--idle-timeout <minutes|off|default>] [--json] [--project <owner>/<repo> | --clone <owner>/<repo>] [--desc "<text>"] [--docker-socket] [--volume <volume>]
  agro node fork <hand> [--spec <spec>] [--name <name>]
  agro node recreate <hand> [--discard-container-changes] [--docker-socket]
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
  `list` prints one table with NAME, PROVIDER, STATUS, and DESC. DESC is
  the description of the hand in ${AGRO_HOME:-~/.agro}/hands.json, else -.
  `list --json` prints the keys of each provider plus provider and desc.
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

`create` requests a sandbox hand, waits up to 15 minutes for it to reach
`running`, then prints its index, alias, and SSH host. When the free tier
does not offer the requested spec, `create` creates `n4` and says so.
`destroy` asks for confirmation unless --yes is given. `destroy` needs the
admin role in agro-console.

`--profile` sets the hand profile. The profile defaults to sandbox.
`--docker` turns on Docker. `--t3` turns on T3. `--code-server` turns on
code-server. Each app flag requires `--profile agro`. `--ssh-key <uuid>`
adds a console SSH key to the hand. Repeat it for more keys. Without
`--ssh-key` and with operator authority, `create` finds
~/.ssh/id_ed25519.pub in the console SSH keys, or registers it as
agro-cli@<host name>, and sends its id. When the file does not exist,
`create` exits 1 and creates no hand. With brain authority, `create`
sends only the `--ssh-key` ids.

`--desktop` adds the desktop tool to the hand. It applies to both profiles.
`create` sends the console role tools: agro, docker, and desktop for the
profile sandbox, and docker and desktop for the profile agro. With brain
authority, `create` always sends the sandbox tools, because the console
forces the profile sandbox for a brain. `--docker` adds nothing to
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
--disposable applies only to console hands. Only a sandbox-profile hand can
be disposable: the console refuses `--profile agro --disposable` with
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
--spec, --disposable, --profile, --docker, --t3, --code-server, --desktop,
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
goes to /etc/ssh/agro_authorized_keys/sandbox in the hand. `--spec nN` gives
the hand N CPUs and 2N GiB memory. The default is n2. Swap is off. `create`
and `fork` exit 1 when the memory caps of all hands would pass 75% of the
host memory. `fork` needs a stopped source; run `agro node pause`
first. It runs `docker commit` and copies the hand volume. The fork takes
the spec of the source unless --spec is given. `pause` runs `docker stop`.
`resume` runs `docker start`, or `docker unpause` for a paused container.
`destroy` runs `docker rm -f`, also removes the hand volume, and asks for
confirmation unless --yes is given. --disposable, --profile, --docker,
--t3, --code-server, --desktop, --ssh-key, --count, and --json apply only
to `create` for console hands. `list --json` prints name, status, spec,
sshHost, sshPort, and installSet: the parsed
/home/sandbox/.agro/install-set.json of a running hand, else null.

`recreate` replaces the container of a docker hand with a container from
the current `docker run` spec. The hand keeps its name, image, volume,
spec, network mode, and run state. First it runs `docker diff` on the old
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

`recreate --docker-socket` graduates a hand to a brain: the new container
mounts the host Docker socket and keeps the name and the volume. The
recreate runs first; when it refuses, nothing changes and no socket mounts.
At each start, the container installs cc-safety-net in /usr/local and the
Claude Code managed settings in /etc/claude-code as root, then gives the
docker group the socket, then starts sshd. A later `recreate` of a brain
keeps the socket. The socket is host root: the guards reduce accidents only.
`agro workspace create` and `agro harness install` add their versions
to the install set.

`create --docker-socket` creates a brain: on the host,
`agro node create --provider docker --name <brain> --docker-socket` starts
mifunetu with the host Docker socket, the same start script as a graduated
brain, and the pinned agro install. Then run `agro shell <brain>`,
`agro workspace create`, and `agro harness install <harness>` in the brain.
--docker-socket applies only to docker hands.

`create --volume <volume>` mounts an existing home volume at /home/sandbox
instead of a new hand volume. It refuses a volume that does not exist and a
volume that any container uses, running or stopped. When the home has no
~/.local/bin/agro, create runs the pinned agro install into it. Other home
files stay. To move an agro-sbx brain to mifunetu, run on the host:
`agro destroy <old> --keep-volume`, then
`agro node create --provider docker --name <old> --docker-socket --volume <old>_workspace`,
then `agro shell <old>`. The container is agro-hand-<old>. `agro node destroy`
of a hand on such a volume removes the container and keeps the volume.
--volume applies only to docker hands.

Guards: no verb touches a container without the agro.hand=1 label or the
brain container. A brain in a container reaches the hand by its container
name on the agro-hands network. The provider connects the brain container
to that network. Another brain reaches the hand on a port of 127.0.0.1 and
needs a local Docker endpoint. `exec` and `fetch` refuse a hand that a brain in
the other mode created. A brain container needs a user-defined network that is
not internal.
`create` refuses the default bridge and internal networks. The verbs
refuse a brain container with a custom host name.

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

# P2-US-007: Manual review, part A (before the merge)

Story P2-US-007 of task tier-model (issue #1757, PR #1758, ADR #1756).
Date: 2026-12-14. Branch `feat/1757-tier-model` at `e5b9af56`.

Execution location: the operator brain `agro-sbx-local` (a container), against
the host Docker daemon through the socket. There is no host shell. The worker
did not touch `agro-sbx-local`, its volume, or any resource in
`.agro/tasks/tier-model/evidence/pre-docker.txt`. No `agro hands list` ran.

The CLI under test is the build of this checkout:

```console
$ pnpm build
  dist/agro.js  510.4kb
# exit 0
$ A="node $PWD/.agro/cli/dist/agro.js"
$ $A --version
0.50.0
```

The `agro` on PATH (released 0.50.0) was never run. Each command lists its
output (excerpt) and its exit status (`# exit N`). Every created resource has
the prefix `p2tm-007`.

## Banner and terminal method (advisor decision)

The built CLI is version 0.50.0, so `hands create` starts the published
`ghcr.io/mifunedev/mifunetu:0.50.0`. That image predates the tier banner
(P2-US-003) and the colored prompt (P2-US-012). The CLI has no image override,
and the worker tagged no `ghcr.io/mifunedev/*` image.

- Part A (this file) proves the CLI flow with the branch CLI on the published
  0.50.0 image.
- Part A proves the image-side banner and colored prompt on a local build,
  `p2tm-007-mifunetu:local`, used only through `docker run` (section 4a).
- On the 0.50.0 nodes, the banner is the branch
  `.devcontainer/mifunetu/tier-banner.sh`, copied into the home volume
  (`~/.p2tm-tier-banner.sh`) and sourced with
  `emulate sh -c '. <banner>'` in an interactive login `zsh`. That is the line
  that the branch `.devcontainer/Dockerfile` appends to `/etc/zsh/zprofile`
  (the host-brain.md method). The copy goes into the home volume, not the
  container layer, so it does not change the recreate diff check.
- Part B (the advisor runs it after the 0.51.0 release) repeats the end-user
  walkthrough with the released CLI on the published 0.51.0 image.

## Pre-checks

```console
$ docker ps -a --filter name=p2tm --format '{{.Names}}'
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format '{{.Name}}'
# exit 0            (empty)
$ docker images --format '{{.Repository}}:{{.Tag}}' | grep p2tm
# exit 1            (empty)
$ docker network ls --filter name=p2tm --format '{{.Name}}'
# exit 0            (empty)
$ ls /.dockerenv
/.dockerenv         (this session is a container: each create uses container mode)
```

## 1. Hand to brain

### Create the hand

```console
$ docker ps -a --filter name=p2tm --format '{{.Names}}'
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format '{{.Name}}'
# exit 0            (empty)
$ $A hands create --provider docker --name p2tm-007-hand
name: p2tm-007-hand
status: running
spec: n2
ssh host: agro-hand-p2tm-007-hand
# exit 0
$ docker inspect --format '{{.Id}} {{.Config.Image}} init={{.HostConfig.Init}} net={{.HostConfig.NetworkMode}} {{json .Mounts}}' agro-hand-p2tm-007-hand
f173acbc25d7... ghcr.io/mifunedev/mifunetu:0.50.0 init=true net=agro-hands [{"Destination":"/home/sandbox",...,"Name":"agro-hand-p2tm-007-hand","Type":"volume"}]
# exit 0            (no socket mount)
```

### Hand state

```console
$ $A hands exec --provider docker p2tm-007-hand -- sh -c 'readlink ~/.local/bin/cc-safety-net; ~/.local/bin/cc-safety-net --version; ~/.local/bin/agro --version; cat ~/.agro/install-set.json'
Warning: Permanently added 'f173acbc25d7...' (ED25519) to the list of known hosts.
../../.agro/cli/current/node_modules/.bin/cc-safety-net
2.6.8
0.50.0
{
  "version": "0.50.0",
  "integrity": "sha512-cToo+Jk0zA1sURGdxewTqon8lIeidcw6BmS5iFopAgsa1N/hGl2wdXVqWDzW2iCw1vVMNa+lOztqhfGOg4U9+g==",
  "provenance": "https://slsa.dev/provenance/v1",
  "previous": null,
  "baselayerContract": 1
}
# exit 0
```

### Hand banner (method: branch `tier-banner.sh` sourced in the node)

The published image prints no banner:

```console
$ docker exec --user sandbox agro-hand-p2tm-007-hand zsh -il -c 'echo login-ok; tail -n 3 /etc/zsh/zprofile; ls /etc/profile.d/'
login-ok
#
# Global Order: zshenv, zprofile, zshrc, zlogin
emulate sh -c '. /etc/profile.d/mifunetu-path.sh'
70-systemd-shell-extra.sh
bash_completion.sh
mifunetu-path.sh
# exit 0            (no mifunetu-tier.sh, no banner line)
$ docker cp .devcontainer/mifunetu/tier-banner.sh agro-hand-p2tm-007-hand:/home/sandbox/.p2tm-tier-banner.sh
# exit 0
$ $A hands exec --provider docker p2tm-007-hand -- zsh -il -c "emulate sh -c '. ~/.p2tm-tier-banner.sh'"
name: p2tm-007-hand
tier: hand
volume: agro-hand-p2tm-007-hand → /home/sandbox (persists across recreate)
next: agro workspace create
# exit 0
```

A first attempt wrapped the argument in an extra pair of double quotes; `hands
exec` quotes each argument, so zsh read the whole string as one command name:
`zsh:1: no such file or directory: emulate sh -c '. ~/.p2tm-tier-banner.sh'`,
exit 127. The run above is the corrected quoting.

### Graduate: `agro hands recreate <hand> --docker-socket`

```console
$ docker ps -a --filter name=p2tm --format '{{.Names}}'
agro-hand-p2tm-007-hand
$ docker volume ls --filter name=p2tm --format '{{.Name}}'
agro-hand-p2tm-007-hand
$ $A hands recreate p2tm-007-hand --docker-socket --provider docker
name: p2tm-007-hand
status: running
spec: n2
ssh host: agro-hand-p2tm-007-hand
docker socket: mounted
# exit 0
$ docker inspect --format '{{.Id}} {{.Config.Image}} init={{.HostConfig.Init}} net={{.HostConfig.NetworkMode}} {{json .Mounts}}' agro-hand-p2tm-007-hand
cd2e9292533f... ghcr.io/mifunedev/mifunetu:0.50.0 init=true net=agro-hands [{"Destination":"/home/sandbox",...,"Name":"agro-hand-p2tm-007-hand","Type":"volume"},{"Destination":"/var/run/docker.sock",...,"Source":"/run/desktop/mnt/host/wsl/docker-desktop-bind-mounts/Ubuntu-24.04/docker.sock","Type":"bind"}]
# exit 0
```

Same name, same volume `agro-hand-p2tm-007-hand`, new container id, socket bound.
`--provider docker` is needed because `hands.provider` of this brain is `console`.

### Brain banner

```console
$ $A hands exec --provider docker p2tm-007-hand -- zsh -il -c "emulate sh -c '. ~/.p2tm-tier-banner.sh'; id; command -v cc-safety-net; cc-safety-net --version; /usr/local/bin/cc-safety-net --version"
Warning: Permanently added 'cd2e9292533f...' (ED25519) to the list of known hosts.
name: p2tm-007-hand
tier: brain
volume: agro-hand-p2tm-007-hand → /home/sandbox (persists across recreate)
next: agro workspace create
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),117(docker)
/home/sandbox/.local/bin/cc-safety-net
2.6.8
2.6.8
# exit 0
```

The banner file in the home volume survived the recreate. The user-space guard
(P2-US-013) and the root guard of the brain start script (P2-US-004) are both
at the pin.

### Gateway tmux session, then `docker restart` (brain-boot.md method)

The test gateway is a stub `openclaw` (`#!/bin/sh`,
`echo "p2tm-007 test gateway: $*"`, `exec sleep infinity`), written with the
Write tool to the scratchpad and copied into the home volume. It connects to
nothing.

```console
$ $A hands exec --provider docker p2tm-007-hand -- zsh -il -c "cd ~ && agro workspace create"
agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.
cloning https://github.com/mifunedev/agro.git into /home/sandbox/.agro/workspaces/harness…
host workspace cloned into /home/sandbox/.agro/workspaces/harness
# exit 0
$ docker cp <scratchpad>/fixture/openclaw agro-hand-p2tm-007-hand:/home/sandbox/.local/bin/openclaw
# exit 0
$ $A hands exec --provider docker p2tm-007-hand -- zsh -il -c "cd ~/.agro/workspaces/harness && agro gateway openclaw"
[gateway] starting client-openclaw …
[gateway] client-openclaw started
[gateway] attach with:  tmux attach -t client-openclaw
# exit 0
$ $A hands exec --provider docker p2tm-007-hand -- sh -c "tmux ls; cat ~/.pi/gateway/openclaw.state"
client-openclaw: 1 windows (created Mon Dec 14 11:04:13 2026)
backend=openclaw
session=client-slack-openclaw
bridge_token=n/a
started=2026-12-14T18:04:13Z
last_launch=2026-12-14T18:04:13Z
launches=1
# exit 0
$ docker inspect --format '{{.Id}} {{.State.StartedAt}}' agro-hand-p2tm-007-hand
cd2e9292533f... 2026-12-14T18:03:57.07404779Z
$ docker restart agro-hand-p2tm-007-hand
agro-hand-p2tm-007-hand
# exit 0
$ docker inspect --format '{{.Id}} {{.State.StartedAt}} {{.RestartCount}}' agro-hand-p2tm-007-hand
cd2e9292533f... 2026-12-14T18:04:21.858302407Z 0      (same container, new start)
$ docker exec agro-hand-p2tm-007-hand ps -p 1 -o comm=
docker-init
$ $A hands exec --provider docker p2tm-007-hand -- sh -c "tmux ls; pgrep -af openclaw"
client-openclaw: 1 windows (created Mon Dec 14 11:04:22 2026)
1 /sbin/docker-init -- sh -c { test "$(node -p ...cc-safety-net/package.json').version" ...)" = 2.6.8 || ... } && ... && { ( for b in pi hermes openclaw; do if [ -f /home/sandbox/.pi/gateway/$b.state ] && ... agro gateway $b") || echo "[brain] gateway $b was not restored" >&2; fi; done ) </dev/null & } && ... && exec /usr/sbin/sshd -D -e
61 tmux new-session -d -s client-openclaw bash -c ... exec bash "$HARNESS/.devcontainer/client-slack-supervise.sh"
# exit 0
```

The session `client-openclaw` is back after the restart (created 11:04:22, after
the restart at 18:04:21Z; before: 11:04:13). The brain start script restored it
from the state file.

Guard block (disclosed): the first attempt at the restart was one compound
command with a `case` name check on the target. The guard blocked it
(`analysis.strict-unparseable`, "Simplify the command and retry"). The named
remedy was taken: the restart ran as the plain literal commands above, with the
target name `agro-hand-p2tm-007-hand` checked by reading.

## 2. Host brain

Divergence: the door runs on the host. This session is a container, so the
create ran in container mode (`agro.hand.mode=container`, network
`agro-hands`). Host mode differs only in `-p 127.0.0.1::22` and the label
`agro.hand.mode=host`; the unit tests of P2-US-009 pin that argv
(host-brain.md § C1).

```console
$ docker ps -a --filter name=p2tm --format '{{.Names}}'
agro-hand-p2tm-007-hand
# exit 0
$ docker volume ls --filter name=p2tm --format '{{.Name}}'
agro-hand-p2tm-007-hand
# exit 0            (no p2tm-007-brain resource)
$ $A hands create --provider docker --name p2tm-007-brain --docker-socket
name: p2tm-007-brain
status: running
spec: n2
ssh host: agro-hand-p2tm-007-brain
docker socket: mounted
# exit 0
$ docker inspect --format '{{.Id}} {{.Config.Image}} init={{.HostConfig.Init}} net={{.HostConfig.NetworkMode}} mode={{index .Config.Labels "agro.hand.mode"}} {{json .Mounts}}' agro-hand-p2tm-007-brain
a8d92fe0aa77... ghcr.io/mifunedev/mifunetu:0.50.0 init=true net=agro-hands mode=container [{"Destination":"/home/sandbox",...,"Name":"agro-hand-p2tm-007-brain","Type":"volume"},{"Destination":"/var/run/docker.sock",...,"Type":"bind"}]
# exit 0
```

### Guard right after the create, and the first banner

```console
$ docker cp .devcontainer/mifunetu/tier-banner.sh agro-hand-p2tm-007-brain:/home/sandbox/.p2tm-tier-banner.sh
# exit 0
$ $A hands exec --provider docker p2tm-007-brain -- zsh -il -c "command -v cc-safety-net; cc-safety-net --version; /usr/local/bin/cc-safety-net --version; agro --version; emulate sh -c '. ~/.p2tm-tier-banner.sh'"
Warning: Permanently added 'a8d92fe0aa77...' (ED25519) to the list of known hosts.
/home/sandbox/.local/bin/cc-safety-net
2.6.8
2.6.8
0.50.0
name: p2tm-007-brain
tier: brain
volume: agro-hand-p2tm-007-brain → /home/sandbox (persists across recreate)
next: agro workspace create
# exit 0
```

### Workspace and harness

`agro workspace --help` and `agro harness --help` (run with `HOME` set to an
empty scratch directory) show that `agro workspace create` clones the public
repository and `agro harness install claude` installs the CLI only. Neither
needs operator credentials, so both ran in full.

```console
$ $A hands exec --provider docker p2tm-007-brain -- zsh -il -c "cd ~ && agro workspace create"
agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.
cloning https://github.com/mifunedev/agro.git into /home/sandbox/.agro/workspaces/harness…
host workspace cloned into /home/sandbox/.agro/workspaces/harness
Install a harness into it: agro harness install <harness> --workspace harness
# exit 0
$ $A hands exec --provider docker p2tm-007-brain -- zsh -il -c "cd ~/.agro/workspaces/harness && agro harness install claude"
installing Claude Code into the sandbox…
added 2 packages in 12s
npm warn install-scripts 1 package has install scripts not yet covered by allowScripts:
npm warn install-scripts   @anthropic-ai/claude-code@2.1.346 (postinstall: node install.cjs)
claude: installed — see https://github.com/mifunedev/agro/blob/main/docs/harnesses/claude-code.md for authentication
# exit 0
```

### Brain banner after both installs

```console
$ $A hands exec --provider docker p2tm-007-brain -- zsh -il -c "emulate sh -c '. ~/.p2tm-tier-banner.sh'; ls ~/.local/share/agro/harnesses/; git -C ~/.agro/workspaces/harness rev-parse HEAD; command -v claude; docker version --format '{{.Server.Version}}'"
name: p2tm-007-brain
tier: brain
volume: agro-hand-p2tm-007-brain → /home/sandbox (persists across recreate)
next: agro hands create <hand> --provider docker
claude.installed
ce6588adb1190bcae008228f099b61aca1830ab5
alias claude='claude --dangerously-skip-permissions'
29.9.3
# exit 0
```

The `next:` line moved from `agro workspace create` to
`agro hands create <hand> --provider docker` after both installs.

## 3. Refusals

Each retired verb and the `update --version 0.49.0` ran with `HOME` set to an
empty scratch directory `$S/home`, so that nothing real could change. The
directory was still empty after the runs. The Removed verbs table of
`docs/lifecycle-commands.md` names `sandbox install`, `sandbox list`, `ps`,
`stop`, `sandbox upgrade`, and `logs`; the CLI list `RETIRED_VERBS` is
`sandbox`, `stop`, `logs`, `ps`, so the bare `sandbox` ran too.

```console
$ HOME=$S/home $A sandbox install
agro sandbox install: removed. Create a brain on the host with `agro hands create --provider docker --docker-socket`.
# exit 1
$ HOME=$S/home $A sandbox list
agro sandbox list: removed. List nodes with `agro hands list`.
# exit 1
$ HOME=$S/home $A sandbox upgrade
agro sandbox upgrade: removed. Change the baselayer with `agro hands recreate <name>`.
# exit 1
$ HOME=$S/home $A sandbox
agro sandbox: removed. Use the node lifecycle doors:
  create a brain        agro hands create --provider docker --docker-socket (on the host)
  list nodes            agro hands list
  change the baselayer  agro hands recreate <name>
# exit 1
$ HOME=$S/home $A stop
agro stop: removed. Stop and start a node with `agro hands pause <name>` and `agro hands resume <name>`.
agro stop: for a registry sandbox, run `docker stop <name>` and `docker start <name>` on the host, or `agro restart <name>`.
# exit 1
$ HOME=$S/home $A logs
agro logs: removed. No lifecycle door reads logs: Herdr panes and named tmux sessions hold the process output, and `docker logs <name>` on the host is a recovery path.
# exit 1
$ HOME=$S/home $A ps
agro ps: removed. List nodes with `agro hands list`.
# exit 1
$ HOME=$S/home $A update --version 0.49.0
agro update: refusing 0.49.0: the rollback floor is 0.50.0, the first release with --rollback; nothing changed
# exit 1
$ ls -A $S/home
# exit 0            (empty)
```

`agro hands destroy <brain>`:

```console
$ $A hands destroy p2tm-007-brain --provider docker
agro hands destroy: refusing to destroy p2tm-007-brain: it mounts the Docker socket, so it is a brain, and its home volume agro-hand-p2tm-007-brain holds the operator history; run agro destroy p2tm-007-brain on the host to remove the brain and its volume
# exit 1
$ docker ps -a --filter name=p2tm-007-brain --format '{{.Names}} {{.State}}'
agro-hand-p2tm-007-brain running
```

The refusal comes before the confirmation prompt, so no `--yes` was needed.
`--provider docker` was added because `hands.provider` of this brain is
`console`; without it the verb goes to the console provider.

## 4. End-user walkthrough rehearsal (part A)

From an empty `mifunetu` node to a brain. Shipping verbs only; raw `docker run`
only for the baselayer, where no verb exists.

### 4a. Empty `mifunetu` node: banner, colored prompt, colored `ls` (local build)

```console
$ docker images --filter reference='p2tm*' --format '{{.Repository}}:{{.Tag}}'
# exit 0            (empty)
$ docker ps -a --filter name=p2tm-007-term --format '{{.Names}}'
# exit 0            (empty)
$ docker build --target mifunetu -t p2tm-007-mifunetu:local -f .devcontainer/Dockerfile .
Successfully built 8afc1f8c078c
Successfully tagged p2tm-007-mifunetu:local
# exit 0
$ docker run --rm -t --name p2tm-007-term --hostname p2tm-007 p2tm-007-mifunetu:local zsh -lic 'print -rP -- "$PROMPT"; print -r -- "$PROMPT"; alias ls grep; ls --color=auto /; command -v agro || echo agro=absent; cat /etc/mifunetu-contract' | cat -v
name: p2tm-007^M
tier: sandbox^M
volume: unknown M-bM-^FM-^R /home/sandbox^M
next: npm i -g @mifune/agro^M
^[[1m^[[32msandbox@p2tm-007^[[39m^[[0m:^[[1m^[[34m~^[[39m^[[0m$ ^M
%B%F{green}%n@%m%f%b:%B%F{blue}%~%f%b$ ^M
ls='ls --color=auto'^M
grep='grep --color=auto'^M
^[[0m^[[01;36mbin^[[0m   ^[[01;34mdev^[[0m  ^[[01;34mhome^[[0m  ^[[01;36mlib64^[[0m  ...  ^[[30;42mtmp^[[0m  ^[[01;34mvar^[[0m^M
agro=absent^M
1^M
# exit 0
```

`cat -v` shows the escape codes as `^[[`; `^M` is the carriage return of `-t`.
The empty node has no `agro`, so the banner prints tier `sandbox` and the next
step. The prompt is green `user@host` and a blue path; `ls` and `grep` are
colored aliases. The container ran with `--rm`.

### 4b. Brain create, guard, workspace, harness, brain banner

Reuse of section 2 (branch CLI, published 0.50.0 image):

1. `$A hands create --provider docker --name p2tm-007-brain --docker-socket`,
   exit 0 (section 2).
2. Guard present right after the create, before any other install:
   `command -v cc-safety-net` = `/home/sandbox/.local/bin/cc-safety-net`, at
   `2.6.8`, and the root guard `/usr/local/bin/cc-safety-net` at `2.6.8`
   (section 2, "Guard right after the create"). The guard arrives with the
   first `agro` install, which `hands create` runs.
3. `agro workspace create`, exit 0; `agro harness install claude`, exit 0
   (section 2).
4. Brain banner after both installs: tier `brain`, next
   `agro hands create <hand> --provider docker` (section 2).

### Which image proved what

| Part | Image | Proven |
|---|---|---|
| Baselayer banner, colored prompt, `ls`/`grep` color | local build `p2tm-007-mifunetu:local` (branch `.devcontainer/Dockerfile`, target `mifunetu`) | yes, image-side (4a) |
| `hands create`, `recreate --docker-socket`, `docker restart` with gateway restore, guard after create, workspace, harness, `hands destroy` refusal | published `ghcr.io/mifunedev/mifunetu:0.50.0`, branch CLI | yes, CLI flow (sections 1, 2, 3) |
| Banner on the hand and the brains | published 0.50.0 with the branch `tier-banner.sh` sourced from the home volume | yes, banner logic; not the image wiring |
| Colored prompt on a CLI-created node | none | no: the published 0.50.0 image has no default prompt; part B on 0.51.0 proves it |
| Released CLI on a released image, end to end | none | no: part B |

## 5. Cleanup

Both test nodes mount the socket (the hand graduated), so `hands destroy`
refuses each. Cleanup path: `worker-rules.md` § Live Docker resources (the
`p2tm` brain rule). The refusal for `p2tm-007-brain` is in section 3.

```console
$ $A hands destroy p2tm-007-hand --yes --provider docker
agro hands destroy: refusing to destroy p2tm-007-hand: it mounts the Docker socket, so it is a brain, and its home volume agro-hand-p2tm-007-hand holds the operator history; run agro destroy p2tm-007-hand on the host to remove the brain and its volume
# exit 1
$ docker rm -f agro-hand-p2tm-007-hand
agro-hand-p2tm-007-hand
# exit 0
$ docker rm -f agro-hand-p2tm-007-brain
agro-hand-p2tm-007-brain
# exit 0
$ docker volume rm agro-hand-p2tm-007-hand
agro-hand-p2tm-007-hand
# exit 0
$ docker volume rm agro-hand-p2tm-007-brain
agro-hand-p2tm-007-brain
# exit 0
$ docker rmi p2tm-007-mifunetu:local
Untagged: p2tm-007-mifunetu:local
Deleted: sha256:8afc1f8c078c72f4292a93616edc100b13a829e6f92128941d661d4b78713405
# exit 0
$ docker ps -a --filter name=p2tm --format '{{.Names}}'
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format '{{.Name}}'
# exit 0            (empty)
$ docker images | grep p2tm
# exit 1            (empty)
$ docker network ls --filter name=p2tm --format '{{.Name}}'
# exit 0            (empty)
$ docker ps -a --filter name=agro-hand- --format '{{.Names}}'
agro-hand-mifune
$ docker ps --filter name=agro-sbx-local --format '{{.Names}} {{.Status}}'
agro-sbx-local Up 10 hours (healthy)
```

Created: containers `agro-hand-p2tm-007-hand` and `agro-hand-p2tm-007-brain`,
volumes `agro-hand-p2tm-007-hand` and `agro-hand-p2tm-007-brain`, image
`p2tm-007-mifunetu:local`, the transient `--rm` container `p2tm-007-term`.
Removed: all of them. The shared image `ghcr.io/mifunedev/mifunetu:0.50.0` and
the build cache stay.

Not removed: `hands exec` added three host-key lines (aliases `f173acbc25d7...`,
`cd2e9292533f...`, `a8d92fe0aa77...`) to the known-hosts file of this
session, as in P2-US-013. A read of `~/.ssh` to locate them was blocked by the
guard (`secret.home.ssh`, "do not retry"); the worker did not retry and left
the lines in place.

## Divergences

- Host brain create ran in container mode, not on the host (section 2).
- The nodes run the published 0.50.0 image, which has no banner wiring and no
  colored prompt. The banner on the nodes is the branch script sourced from
  the home volume; the image-side banner and prompt are proven on the local
  build only (section 4).
- The CLI is the branch build at version 0.50.0, not a released CLI. The cached
  CLI in each node is the released 0.50.0, so `install-set.json` has the
  Phase 1 shape.
- Each `hands` verb needed `--provider docker`, because `hands.provider` of this
  brain is `console`.
- `agro hands destroy p2tm-007-brain` ran with `--provider docker`.
- The released CLI in the nodes warns that `/etc/agro/sandbox` is missing; the
  warning does not change any exit status.
- No `agro shell` and no `agro hands list` ran (worker rule: the lookup lists the
  operator hand). Each login shell used `agro hands exec`.

## Guard blocks

- `analysis.strict-unparseable` on the compound restart command: remedy taken
  (plain literal commands).
- `secret.home.ssh` on a read of `~/.ssh`: not retried; reported above.

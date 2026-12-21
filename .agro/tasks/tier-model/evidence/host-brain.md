# P2-US-009: Create a brain from the host

Story P2-US-009 of task tier-model (issue #1757). Date: 2026-12-14.
Execution location: the sandbox, against the host Docker daemon through the socket.
There is no host shell. The CLI under test is the build of this checkout:
`pnpm build`, then `node .agro/cli/dist/agro.js`. Each command lists its output
(excerpt) and its exit status (`# exit N`). Every created resource has the
prefix `p2tm`. The story did not touch `agro-sbx-local`, its volume, the
`agro-hands` network, or any resource in `pre-docker.txt`.

## Design

- `agro hands create --docker-socket` (ADR #1756 D2, OQ-3 A) adds one boolean
  flag to the existing docker create. No new verb.
- `HandRequest.dockerSocket` (provider.ts) carries the flag. The docker
  provider `create` sets `dockerSocket` on the start plan. `start()` already
  builds the brain spec of P2-US-004 from that field: `-v
  /var/run/docker.sock:/var/run/docker.sock`, `AGRO_GUARD_SETTINGS`, and
  `BRAIN_START_SCRIPT` (guard install as root, then the socket group step, then
  the gateway restore, then sshd). `--init`, `--user root`, and the home volume
  `agro-hand-<name>:/home/sandbox` are the same as for every docker node.
- Host mode is the existing mode of the docker provider outside a container: it
  publishes `127.0.0.1::22` and labels `agro.hand.mode=host`. Inside a
  container, the same create uses container mode on `agro-hands`.
- The create then runs the existing flow: wait for sshd (so the guards ran
  first), seed the zshrc, and run the Phase 1 pinned install
  (`installSteps`), which writes `/home/sandbox/.agro/install-set.json`.
  A failed guard step stops the start before sshd, so the sshd wait fails and
  the create removes its container and volume.
- `agro hands create` prints `docker socket: mounted` after the node lines.
- `--docker-socket` with `--provider console` or `exedev` exits 1 with
  `--docker-socket applies only to docker hands` before any call.
- `agro shell <brain>` and `agro hands list` need no change: on the host, the
  docker provider lists every container with the label `agro.hand=1` (the
  brain is a brain-guard match only inside a container), and `agro shell`
  runs `ssh -t ... sandbox@127.0.0.1` with `HAND_LOGIN_SHELL` on the
  published port. New unit tests pin both for a socket-mounted node.
- `agro hands --help` documents `create --docker-socket` and the next steps.
- `cli.ts` is unchanged: the top-level help names the `hands` verbs only.

## Red run (before the implementation)

`npx vitest run .agro/cli/src/lib/hands/__tests__/docker-provider.test.ts .agro/cli/src/commands/__tests__/hands-docker.test.ts`:
`Tests 7 failed | 314 passed (321)`. Failed:

- hands-docker > create --docker-socket on the host > starts mifunetu in host mode with the socket, the home volume, docker-init, and the brain start script, then installs agro
- hands-docker > refuses --docker-socket on create with --provider console and runs nothing
- hands-docker > refuses --docker-socket on create with --provider exedev and runs nothing
- hands-docker > documents create --docker-socket in the help
- docker-provider > create of a brain on the host > runs mifunetu in host mode with the socket, the home volume, docker-init, and the brain start script
- docker-provider > installs agro with the pinned install as sandbox only after sshd listens, so the guards run first
- docker-provider > removes the container and volume of a brain whose guard step stops the start before sshd

The tests "lists the brain on the host with agro hands list", "lists the brain
on the host in the provider fan-out", "opens a login shell as user sandbox on
the brain with agro shell on the host", "mounts no socket ... without
--docker-socket", and "mounts no socket for a plain create" passed at red: that
behavior already existed. Green: `Tests 692 passed (692)` on the three owned
test files.

## Gates

`pnpm typecheck` exit 0. `pnpm build` exit 0. `pnpm test` exit 0
(`Test Files 139 passed (139)`, `Tests 4574 passed | 2 skipped (4576)`).

## Pre-checks

```console
$ node .agro/cli/dist/agro.js --version
0.50.0
# exit 0
$ docker ps -a --filter name=p2tm --format {{.Names}}
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker network ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker images --format {{.Repository}}:{{.Tag}} | grep -c p2tm
0
$ docker ps -a --filter name=p2tm-hb --format {{.Names}}
# exit 0            (empty)
$ docker volume ls --filter name=p2tm-hb --format {{.Name}}
# exit 0            (empty)
$ ls /.dockerenv
/.dockerenv         (this session runs in a container, so the live create uses container mode)
```

No `agro hands list` ran live.

## C1: create starts mifunetu with the socket, the home volume, and docker-init

```console
$ node .agro/cli/dist/agro.js hands create --provider docker --name p2tm-hb --docker-socket
name: p2tm-hb
status: running
spec: n2
ssh host: agro-hand-p2tm-hb
docker socket: mounted
# exit 0
$ docker inspect --format '{{.Id}} {{.Config.Image}} init={{.HostConfig.Init}} net={{.HostConfig.NetworkMode}} user={{.Config.User}} labels-mode={{index .Config.Labels "agro.hand.mode"}} {{json .Mounts}}' agro-hand-p2tm-hb
98e21c7f1e1d... ghcr.io/mifunedev/mifunetu:0.50.0 init=true net=agro-hands user=root labels-mode=container [{"Destination":"/home/sandbox",...,"Name":"agro-hand-p2tm-hb","RW":true,"Type":"volume"},{"Destination":"/var/run/docker.sock",...,"Source":"/run/desktop/mnt/host/wsl/docker-desktop-bind-mounts/Ubuntu-24.04/docker.sock","Type":"bind"}]
# exit 0
$ docker exec agro-hand-p2tm-hb ps -p 1 -o comm=
docker-init
# exit 0
$ docker exec agro-hand-p2tm-hb ps -o pid,ppid,user,comm -e
    PID    PPID USER     COMMAND
      1       0 root     docker-init
      7       1 root     sshd
```

Host mode (reasoned and unit-tested): this session is a container, so the live
create ran in container mode (`agro.hand.mode=container`, network
`agro-hands`). The only difference in host mode is `-p 127.0.0.1::22` and the
label `agro.hand.mode=host`; the socket mount, the home volume, `--init`, and
the start script are the same code path. The unit tests inject the host
context (`inContainer: () => false`):
`docker-provider.test.ts` "runs mifunetu in host mode with the socket, the
home volume, docker-init, and the brain start script" asserts the exact argv
(`--restart unless-stopped --init`, `-v agro-hand-alpha:/home/sandbox`,
`-v /var/run/docker.sock:/var/run/docker.sock`, `-p 127.0.0.1::22`,
`agro.hand.mode=host`, `BRAIN_START_SCRIPT`), and `hands-docker.test.ts`
"starts mifunetu in host mode ..." asserts the same through
`agro hands create --provider docker --name hb --docker-socket`.

## C2: the Phase 1 install and install-set.json

```console
$ docker exec --user sandbox agro-hand-p2tm-hb cat /home/sandbox/.agro/install-set.json
{
  "version": "0.50.0",
  "integrity": "sha512-cToo+Jk0zA1sURGdxewTqon8lIeidcw6BmS5iFopAgsa1N/hGl2wdXVqWDzW2iCw1vVMNa+lOztqhfGOg4U9+g==",
  "provenance": "https://slsa.dev/provenance/v1",
  "previous": null,
  "baselayerContract": 1
}
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-hb ls -l /home/sandbox/.agro/cli/ /home/sandbox/.local/bin/agro
/home/sandbox/.local/bin/agro -> ../../.agro/cli/current/node_modules/.bin/agro
current -> 0.50.0
$ docker exec --user sandbox agro-hand-p2tm-hb bash -lc 'agro --version'
0.50.0
# exit 0
```

Unit test: "installs agro with the pinned install as sandbox only after sshd
listens, so the guards run first" asserts the exec order probe, seed, install,
verify, link, record.

## C3: guards installed as root before the socket is usable; writes as sandbox fail

```console
$ docker logs agro-hand-p2tm-hb      (first lines, in order)
added 1 package in 550ms                         (cc-safety-net, root, guard step)
ssh-keygen: generating new host keys: RSA ECDSA ED25519
Server listening on 0.0.0.0 port 22.
$ docker exec --user 0 agro-hand-p2tm-hb ls -ld /usr/local/bin/cc-safety-net /usr/local/lib/node_modules/cc-safety-net /etc/claude-code /etc/claude-code/managed-settings.json
drwxr-xr-x 2 root root 4096 ... /etc/claude-code
-rw-r--r-- 1 root root  186 ... /etc/claude-code/managed-settings.json
lrwxrwxrwx 1 root root   59 ... /usr/local/bin/cc-safety-net -> ../lib/node_modules/cc-safety-net/dist/bin/cc-safety-net.js
drwxr-xr-x 3 root root 4096 ... /usr/local/lib/node_modules/cc-safety-net
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-hb cat /etc/claude-code/managed-settings.json
{"hooks":{"PreToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"sh -c '[ \"$CC_SAFETY_NET_OFF\" = \"1\" ] || exec /usr/local/bin/cc-safety-net hook --claude-code'"}]}]}}
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-hb node -p 'require("/usr/local/lib/node_modules/cc-safety-net/package.json").version'
2.6.8
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-hb id
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),117(docker)
$ docker exec --user sandbox agro-hand-p2tm-hb stat -c '%a %U:%G %g %n' /var/run/docker.sock
660 root:docker 117 /var/run/docker.sock
$ docker exec --user sandbox agro-hand-p2tm-hb docker version --format '{{.Server.Version}}'
29.9.3
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-hb sh -c 'echo x >> /etc/claude-code/managed-settings.json'
sh: 1: cannot create /etc/claude-code/managed-settings.json: Permission denied
# exit 2
$ docker exec --user sandbox agro-hand-p2tm-hb sh -c 'echo x >> /usr/local/lib/node_modules/cc-safety-net/package.json'
sh: 1: cannot create /usr/local/lib/node_modules/cc-safety-net/package.json: Permission denied
# exit 2
$ docker exec --user sandbox agro-hand-p2tm-hb rm -f /etc/claude-code/managed-settings.json
rm: cannot remove '/etc/claude-code/managed-settings.json': Permission denied
# exit 1
$ docker exec --user sandbox agro-hand-p2tm-hb ln -sf /bin/true /usr/local/bin/cc-safety-net
ln: failed to create symbolic link '/usr/local/bin/cc-safety-net': Permission denied
# exit 1
```

The socket group step runs after the guard steps, and sshd and the agro install
run after both. Unit test: "removes the container and volume of a brain whose
guard step stops the start before sshd".

## C4: login shell as sandbox, workspace, harness, banner

`agro shell <brain>` on the host runs
`ssh -t -o StrictHostKeyChecking=accept-new -o HostKeyAlias=<id> -o Port=<port> -- sandbox@127.0.0.1 'command -v zsh >/dev/null 2>&1 && exec zsh -l; exec "${SHELL:-/bin/sh}" -l'`.
Unit test `hands-docker.test.ts` "opens a login shell as user sandbox on the
brain with agro shell on the host" asserts that argv for a socket-mounted node
in host mode. The live run used the same SSH path in container mode, with a
throwaway known_hosts file, so the operator known_hosts stayed unchanged.
The live run did not call `agro shell`, because its hand lookup lists every
provider, including the operator hand.

```console
$ ssh -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=/tmp/p2tm-hb-known_hosts -o HostKeyAlias=98e21c7f... -- sandbox@agro-hand-p2tm-hb 'id; echo "shell=$0"; echo "SANDBOX_NAME=$SANDBOX_NAME SANDBOX_VOLUME=$SANDBOX_VOLUME MIFUNETU_ROOT=${MIFUNETU_ROOT-unset}"; command -v zsh'
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),117(docker)
shell=zsh
SANDBOX_NAME=p2tm-hb SANDBOX_VOLUME=agro-hand-p2tm-hb MIFUNETU_ROOT=unset
/usr/bin/zsh
# exit 0
$ docker cp .devcontainer/mifunetu/tier-banner.sh agro-hand-p2tm-hb:/tmp/p2tm-tier-banner.sh
# exit 0
$ docker cp .devcontainer/mifunetu/tier-banner.sh agro-hand-p2tm-hb:/etc/profile.d/mifunetu-tier.sh
# exit 0
$ docker exec --user 0 agro-hand-p2tm-hb chmod 0644 /etc/profile.d/mifunetu-tier.sh
# exit 0
$ ssh ... sandbox@agro-hand-p2tm-hb 'command -v zsh >/dev/null 2>&1 && exec zsh -il -c true'
# exit 0            (no banner: the published 0.50.0 /etc/zsh/zprofile has no banner line; see Divergences)
$ ssh ... sandbox@agro-hand-p2tm-hb "zsh -il -c \"echo MIFUNETU_ROOT=\${MIFUNETU_ROOT-unset}; emulate sh -c '. /tmp/p2tm-tier-banner.sh'\""
MIFUNETU_ROOT=unset
name: p2tm-hb
tier: brain
volume: agro-hand-p2tm-hb → /home/sandbox (persists across recreate)
next: agro workspace create
# exit 0
$ ssh ... sandbox@agro-hand-p2tm-hb 'zsh -il -c "cd ~ && agro workspace create"'
agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.
cloning https://github.com/mifunedev/agro.git into /home/sandbox/.agro/workspaces/harness…
host workspace cloned into /home/sandbox/.agro/workspaces/harness
Install a harness into it: agro harness install <harness> --workspace harness
# exit 0
$ ssh ... sandbox@agro-hand-p2tm-hb 'zsh -il -c "cd ~/.agro/workspaces/harness && agro harness install claude"'
installing Claude Code into the sandbox…
added 2 packages in 10s
claude: installed — see https://github.com/mifunedev/agro/blob/main/docs/harnesses/claude-code.md for authentication
# exit 0
$ ssh ... sandbox@agro-hand-p2tm-hb "zsh -il -c \"emulate sh -c '. /tmp/p2tm-tier-banner.sh'; ls ~/.local/share/agro/harnesses/; git -C ~/.agro/workspaces/harness rev-parse HEAD\""
name: p2tm-hb
tier: brain
volume: agro-hand-p2tm-hb → /home/sandbox (persists across recreate)
next: agro hands create <hand> --provider docker
claude.installed
ce6588adb1190bcae008228f099b61aca1830ab5
# exit 0
```

The `emulate sh -c '. <banner>'` form is the line that the branch
`.devcontainer/Dockerfile:91-92` appends to `/etc/zsh/zprofile`. The P2-US-003
unit tests cover each tier of the banner. A first attempt that stored the ssh
command in a variable was blocked by the guard (`shell.dynamic-executable`);
the rerun used the named remedy, a literal `ssh`.

## C5: `agro hands list` on the host lists the brain

Not run live (worker rule: no live `agro hands list` with the docker provider).
Unit tests in `hands-docker.test.ts`, host context (`inContainer: () => false`)
with a socket-mounted node `agro-hand-hb`:

- "lists the brain on the host with agro hands list":
  `agro hands list --provider docker` prints `hb    docker    running  -`.
- "lists the brain on the host in the provider fan-out of agro hands list": the
  docker source of the fan-out that `agro hands list` (no `--provider`) uses
  returns `["docker", "hb", "sandbox@127.0.0.1"]`.

Live, the brain carries the label that the provider list filters on:

```console
$ docker ps -a --filter name=p2tm --format '{{.Names}}\t{{.State}}'
agro-hand-p2tm-hb	running
# exit 0
$ docker ps -a --no-trunc --filter label=agro.hand=1 --filter name=p2tm --format '{{.ID}}\t{{.Names}}\t{{.State}}\t{{.Label "agro.hand.name"}}\t{{.Label "agro.hand.spec"}}\t{{.Label "agro.hand.mode"}}'
98e21c7f1e1d...	agro-hand-p2tm-hb	running	p2tm-hb	n2	container
# exit 0
```

## C6: typecheck

`pnpm typecheck` exit 0.

## Divergences

- The published image `ghcr.io/mifunedev/mifunetu:0.50.0` has no tier banner:
  its `/etc/zsh/zprofile` sources only `mifunetu-path.sh`. A plain
  `zsh -il` login prints no banner. The banner ships with the next `mifunetu`
  release from this branch (`.devcontainer/Dockerfile:91-92`). The worker did
  not retag the image.
- The cached CLI in the brain is the released 0.50.0, so `install-set.json`
  has the Phase 1 shape. The `workspaces` and `harnesses` maps of P2-US-004
  arrive with the next CLI release. The worker did not copy this branch's CLI
  into the brain.
- The released CLI warns that `/etc/agro/sandbox` is missing. That marker is
  part of the agro image, not of `mifunetu`; the warning does not change the
  exit status.

## Cleanup

```console
$ node .agro/cli/dist/agro.js hands destroy p2tm-hb --yes --provider docker
agro hands destroy: refusing to destroy p2tm-hb: it mounts the Docker socket, so it is a brain, and its home volume agro-hand-p2tm-hb holds the operator history; run agro destroy p2tm-hb on the host to remove the brain and its volume
# exit 1
$ docker rm -f agro-hand-p2tm-hb
agro-hand-p2tm-hb
# exit 0
$ docker volume rm agro-hand-p2tm-hb
agro-hand-p2tm-hb
# exit 0
$ rm -f /tmp/p2tm-hb-known_hosts
# exit 0
$ docker ps -a --filter name=p2tm --format {{.Names}}
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker network ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker images --format {{.Repository}}:{{.Tag}} | grep -c p2tm
0
$ docker ps -a --filter name=agro-hand- --format {{.Names}}
agro-hand-mifune
$ docker network ls --filter name=agro-hands --format {{.Name}}
agro-hands
```

Cleanup path: `worker-rules.md` § Live Docker resources (the `p2tm` brain
rule). Created: container `agro-hand-p2tm-hb`, volume `agro-hand-p2tm-hb`,
file `/tmp/p2tm-hb-known_hosts` in this sandbox. Removed: all three. The
image `ghcr.io/mifunedev/mifunetu:0.50.0` is shared with earlier stories and
stays.

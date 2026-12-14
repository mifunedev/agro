# P2-US-005: Boot a brain without the agro image

Story P2-US-005 of task tier-model (issue #1757). Date: 2026-12-14.
Execution location: the sandbox, against the host Docker daemon through the socket.
The CLI under test is the build of this checkout: `pnpm build`, then
`node .agro/cli/dist/agro.js`. Each command lists its output (excerpt) and its
exit status (`# exit N`). Every created resource has the prefix `p2tm`.

## Design

- `--init` was already in the docker run spec of every docker node
  (`docker-provider.ts` `start()`, after `--restart unless-stopped`). This story
  adds a test that the brain run carries `--init` and the brain start script.
- `GATEWAY_RESTORE_SCRIPT` (new, exported):
  `for b in pi hermes openclaw; do if [ -f /home/sandbox/.pi/gateway/$b.state ] && [ -x /home/sandbox/.agro/cli/current/node_modules/.bin/agro ]; then (cd /home/sandbox/.agro/workspaces/harness && gosu sandbox bash -lc "exec /home/sandbox/.agro/cli/current/node_modules/.bin/agro gateway $b") || echo "[brain] gateway $b was not restored" >&2; fi; done`
  - The declaration is the state file that `client-slack-supervise.sh` writes
    for each gateway that `gateway.sh` started (`$HOME/.pi/gateway/<b>.state`).
    It lives in the home volume.
  - The restore runs the cached CLI of the home volume (OQ-13 A) through the
    lifecycle door `agro gateway <b>`, as user `sandbox`, from the harness folder
    `/home/sandbox/.agro/workspaces/harness`. `gateway.sh` comes from that
    workspace. Nothing comes from the agro image.
  - A failed gateway prints `[brain] gateway <b> was not restored` to the
    container log and the loop continues. No cached CLI or no state: no-op.
- `BRAIN_START_SCRIPT` = guard steps && socket group step &&
  `{ ( GATEWAY_RESTORE_SCRIPT ) </dev/null & }` && `START_SCRIPT` (sshd).
  The restore runs after the guards are installed and in the background, so a
  slow gateway never delays sshd (the 30 s sshd wait of recreate). A failed
  guard step still stops the start before the restore and before sshd.
  The hand `START_SCRIPT` is unchanged.
- At `docker restart`, docker-init (PID 1) forwards SIGTERM to the start shell;
  every process ends; the container command runs again and restores each
  declared gateway. The tmux server is reparented to docker-init.

## Red run (before the implementation)

`npx vitest run .agro/cli/src/lib/hands/__tests__/docker-provider.test.ts`:
`Tests 6 failed | 248 passed (254)`. Failed:

- docker brain start script > restores the gateway sessions in the background after the guards and the socket step, before sshd
- docker brain start script > reads the gateway state and runs the cached CLI of the home volume as sandbox from the harness folder
- docker brain gateway restore on a local home > starts each gateway that has a state file, through the cached CLI, from the harness folder
- docker brain gateway restore on a local home > starts nothing without gateway state
- docker brain gateway restore on a local home > starts nothing and exits 0 without the cached CLI
- docker brain gateway restore on a local home > reports a failed gateway and still restores the next one

(`GATEWAY_RESTORE_SCRIPT` undefined.) The new test "starts the brain with
docker-init as PID 1 and the brain start script" passed at red: `--init` was
already in the spec. Green: `Tests 254 passed (254)`.

## Gates

`pnpm typecheck` exit 0. `pnpm build` exit 0. `pnpm test` exit 0
(`Test Files 139 passed (139)`, `Tests 4562 passed | 2 skipped (4564)`).

## Pre-checks

```console
$ docker ps -a --filter name=p2tm --format {{.Names}}
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker network ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker images --format {{.Repository}}:{{.Tag}} | grep -c p2tm
0
$ docker ps -a --filter name=p2tm-boot --format {{.Names}}
# exit 0            (empty)
```

No `agro hands list` ran.

## Setup: a hand, graduated to a brain

```console
$ node .agro/cli/dist/agro.js hands create --name p2tm-boot --provider docker
name: p2tm-boot
status: running
spec: n2
ssh host: agro-hand-p2tm-boot
# exit 0
$ node .agro/cli/dist/agro.js hands recreate p2tm-boot --docker-socket --provider docker
name: p2tm-boot
...
docker socket: mounted
# exit 0
$ docker inspect --format "{{.Id}} {{.Config.Image}} {{.HostConfig.Init}} {{json .HostConfig.NetworkMode}} {{json .Mounts}}" agro-hand-p2tm-boot
c96945b9ca32... ghcr.io/mifunedev/mifunetu:0.50.0 true "agro-hands" [{"Destination":"/home/sandbox",...,"Name":"agro-hand-p2tm-boot","Type":"volume"},{"Destination":"/var/run/docker.sock",...,"Type":"bind"}]
$ docker exec --user sandbox agro-hand-p2tm-boot ls -l /home/sandbox/.agro/cli/ /home/sandbox/.local/bin/
current -> 0.50.0
agro -> ../../.agro/cli/current/node_modules/.bin/agro
$ docker exec --user sandbox -w /home/sandbox agro-hand-p2tm-boot bash -lc "agro workspace create"
cloning https://github.com/mifunedev/agro.git into /home/sandbox/.agro/workspaces/harness…
host workspace cloned into /home/sandbox/.agro/workspaces/harness
# exit 0
```

The cached CLI is the released 0.50.0 that `hands create` installed. The
restore logic lives in the start spec of this branch, not in the CLI, so the
worker did not copy this branch's CLI into the volume.

## C1: docker-init is PID 1

```console
$ docker exec agro-hand-p2tm-boot ps -p 1 -o comm=
docker-init
# exit 0
$ docker exec agro-hand-p2tm-boot ps -o pid,ppid,comm -e
    PID    PPID COMMAND
      1       0 docker-init
      7       1 sshd
```

Again after each `docker restart` below: `docker-init`.

## Test gateway (harmless)

A stub `openclaw` (`#!/bin/sh`, `echo "p2tm test gateway: $*"`,
`exec sleep infinity`) was written with the Write tool to
`/tmp/p2tm-boot-fixture/openclaw` and copied into the home volume. It connects
to nothing.

```console
$ docker cp /tmp/p2tm-boot-fixture/openclaw agro-hand-p2tm-boot:/home/sandbox/.local/bin/openclaw
# exit 0
$ docker exec --user sandbox -w /home/sandbox/.agro/workspaces/harness agro-hand-p2tm-boot bash -lc "agro gateway openclaw"
[gateway] starting client-openclaw …
[gateway] client-openclaw started
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot tmux ls
client-openclaw: 1 windows (created Mon Dec 14 00:06:05 2026)
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot cat /home/sandbox/.pi/gateway/openclaw.state
backend=openclaw
session=client-slack-openclaw
bridge_token=n/a
started=2026-12-14T07:06:05Z
launches=1
```

## C2: Herdr server and a named tmux session survive every client disconnect

```console
$ docker exec --user sandbox -w /home/sandbox agro-hand-p2tm-boot bash -lc "agro tool install herdr"
herdr: installed
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot bash -lc "tmux new-session -d -s p2tm-svc 'sleep infinity' && tmux new-session -d -s p2tm-herdr-client -x 200 -y 50 herdr"
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot bash -lc "herdr status server"
status: running
version: 0.7.4
# exit 0
$ docker exec agro-hand-p2tm-boot ps -o pid,ppid,user,args -e   (excerpt)
    332     233 sandbox  herdr                                  (the Herdr client)
    333     332 sandbox  /home/sandbox/.local/bin/herdr server
$ docker exec -d --user sandbox agro-hand-p2tm-boot bash -lc "TERM=xterm script -qfc 'tmux attach -t p2tm-svc' /dev/null"
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot tmux list-clients
/dev/pts/4: p2tm-svc [80x24 xterm] (attached,focused)
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot tmux detach-client -s p2tm-svc
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot tmux kill-session -t p2tm-herdr-client      (ends the only Herdr client)
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot tmux list-clients
# exit 0            (empty: no tmux client)
$ docker exec --user sandbox agro-hand-p2tm-boot tmux ls
client-openclaw: 1 windows (created Mon Dec 14 00:06:05 2026)
p2tm-svc: 1 windows (created Mon Dec 14 00:06:20 2026)
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot bash -lc "herdr status server"
status: running
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot pgrep -a herdr
333 /home/sandbox/.local/bin/herdr server
# exit 0            (the client 332 is gone; the server stays)
$ docker exec --user sandbox agro-hand-p2tm-boot pgrep -af "tmux attach"
# exit 1            (no attach client left)
```

## C3: after docker restart, tmux ls lists each gateway session again

```console
$ docker exec --user sandbox agro-hand-p2tm-boot tmux ls -F '#{session_name}'      (before)
client-openclaw
p2tm-svc
$ docker inspect --format "{{.Id}} {{.State.StartedAt}}" agro-hand-p2tm-boot
c96945b9ca32... 2026-12-14T07:05:43.448662951Z
$ docker restart agro-hand-p2tm-boot
# exit 0
$ docker inspect --format "{{.Id}} {{.State.StartedAt}} {{.RestartCount}}" agro-hand-p2tm-boot
c96945b9ca32... 2026-12-14T07:06:43.844055845Z 0      (same container, new start)
$ docker exec agro-hand-p2tm-boot ps -p 1 -o comm=
docker-init
$ docker exec --user sandbox agro-hand-p2tm-boot tmux ls      (after)
client-openclaw: 1 windows (created Mon Dec 14 00:06:44 2026)
# exit 0
$ docker logs --since 30s agro-hand-p2tm-boot      (excerpt)
Received signal 15; terminating.
Server listening on 0.0.0.0 port 22.
[gateway] starting client-openclaw …
[gateway] client-openclaw started
$ docker exec agro-hand-p2tm-boot ps -o pid,ppid,user,args -e      (excerpt)
      8       1 root     sshd: /usr/sbin/sshd -D -e
     62       1 sandbox  tmux new-session -d -s client-openclaw ...
     63      62 sandbox  bash /home/sandbox/.agro/workspaces/harness/.devcontainer/client-slack-supervise.sh
     77      63 sandbox  sleep infinity
$ docker exec --user sandbox agro-hand-p2tm-boot tail -3 /tmp/client-openclaw.log
p2tm test gateway: gateway run --bind loopback
[bridge-supervisor] launching openclaw bridge (2026-12-14T07:06:44Z)
p2tm test gateway: gateway run --bind loopback
```

The gateway session `client-openclaw` came back from the brain start spec,
the state file in the home volume, the cached CLI, and the `gateway.sh` of the
harness workspace. `p2tm-svc` is not a gateway session and is not restored.

## C4: a boot with no network runs the cached CLI; agro --version exits 0

```console
$ docker network disconnect agro-hands agro-hand-p2tm-boot      (own p2tm container only)
# exit 0
$ docker inspect --format "{{json .NetworkSettings.Networks}}" agro-hand-p2tm-boot
{}
$ docker restart agro-hand-p2tm-boot
# exit 0
$ docker inspect --format "{{.State.Status}} {{.State.StartedAt}} {{json .NetworkSettings.Networks}}" agro-hand-p2tm-boot
running 2026-12-14T07:07:01.698570131Z {}
$ docker exec agro-hand-p2tm-boot sh -c "ls /sys/class/net"
lo
$ docker exec agro-hand-p2tm-boot cat /proc/net/route
(header only: no route)
$ docker exec --user sandbox agro-hand-p2tm-boot curl -sS -m 5 -o /dev/null https://github.com
curl: (6) Could not resolve host: github.com
# exit 6
$ docker exec --user sandbox agro-hand-p2tm-boot tmux ls
client-openclaw: 1 windows (created Mon Dec 14 00:07:01 2026)
# exit 0
$ docker logs --since 20s agro-hand-p2tm-boot      (excerpt: the boot ran the cached CLI)
Server listening on 0.0.0.0 port 22.
agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.
[gateway] starting client-openclaw …
[gateway] client-openclaw started
$ docker exec --user sandbox agro-hand-p2tm-boot /home/sandbox/.agro/cli/current/node_modules/.bin/agro --version
0.50.0
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-boot bash -lc 'readlink -f "$(command -v agro)"; agro --version'
/home/sandbox/.agro/cli/0.50.0/node_modules/@mifune/agro/dist/agro.js
0.50.0
# exit 0
```

The guard step also passed offline: `cc-safety-net@2.6.8` was already in the
container layer, so the start skipped the npm install.

## C5: VM image mode and ADR #1393 stay

```console
$ git diff --stat eb81559c
 .../lib/hands/__tests__/docker-provider.test.ts    | 99 ++++++++++++++++++++++
 .agro/cli/src/lib/hands/docker-provider.ts         |  6 +-
$ git diff --stat eb81559c -- .devcontainer docs/deployment-prebuilt-image.md
# exit 0            (empty)
```

The VM image mode files (`.devcontainer/Dockerfile`,
`.devcontainer/agro-bootstrap.service`, `.devcontainer/agro-env-generator.sh`,
`.devcontainer/entrypoint.sh`) are unchanged.

## C6: typecheck

`pnpm typecheck` exit 0.

## Findings

- F1: `gateway.sh <b> --stop` kills the tmux session but keeps
  `$HOME/.pi/gateway/<b>.state`. The next brain start restores a gateway that
  the operator stopped. The agro image has the same shape (its entrypoint starts
  `client-slack-pi` at each start when Slack is configured). The small fix is in
  `.agro/scripts/gateway.sh` (remove the state file at `--stop`), outside the
  owned paths of this story.
- F2: a Herdr server does not survive `docker restart` (status after the
  restart: `not running`). Criterion 2 covers a client disconnect, which it
  survives. The start spec restores gateway sessions only; Herdr starts at the
  next operator attach (bare `herdr`).
- F3: an offline `agro hands recreate` of a brain makes a new container whose
  guard step runs `npm install cc-safety-net@2.6.8`; offline, that step fails
  and the recreate rolls back. An offline restart (C4) is not affected.
- F4: `client-slack-supervise.sh` writes `session=client-slack-openclaw` in the
  openclaw state file; the real session is `client-openclaw`. The restore keys
  on the file name, not on this field.

## Cleanup

```console
$ node .agro/cli/dist/agro.js hands destroy p2tm-boot --yes --provider docker
agro hands destroy: refusing to destroy p2tm-boot: it mounts the Docker socket, so it is a brain, and its home volume agro-hand-p2tm-boot holds the operator history; run agro destroy p2tm-boot on the host to remove the brain and its volume
# exit 1
$ docker rm -f agro-hand-p2tm-boot
agro-hand-p2tm-boot
# exit 0
$ docker volume rm agro-hand-p2tm-boot
agro-hand-p2tm-boot
# exit 0
$ rm -rf /tmp/p2tm-boot-fixture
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

Cleanup path: `worker-rules.md` § Live Docker resources (the `p2tm` brain rule).

| Resource | Created by | Removed by | Exit |
|---|---|---|---|
| container `agro-hand-p2tm-boot` (create, then the graduation recreate) | `agro hands create`, `agro hands recreate --docker-socket` | `docker rm -f agro-hand-p2tm-boot` | 0 |
| volume `agro-hand-p2tm-boot` | `agro hands create` | `docker volume rm agro-hand-p2tm-boot` | 0 |
| scratch file `/tmp/p2tm-boot-fixture/openclaw` (sandbox) | Write tool | `rm -rf /tmp/p2tm-boot-fixture` | 0 |
| images, networks | none created (`mifunetu:0.50.0` and `agro-hands` existed); the network detach touched only `agro-hand-p2tm-boot` | not removed | - |

Not touched: `agro-sbx-local`, `agro-sbx-local_workspace`, `agro-hand-mifune`,
`pgadmin`, the network `agro-hands`, and every resource in `pre-docker.txt`.
No `agro hands list` ran. No public tunnel; no external service.

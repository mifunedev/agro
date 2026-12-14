# P2-US-004: Graduate a hand to a brain

Story P2-US-004 of task tier-model (issue #1757). Date: 2026-12-14.
Execution location: the sandbox, against the host Docker daemon through the socket.
The CLI under test is the build of this checkout: `pnpm build`, then
`node .agro/cli/dist/agro.js`. Each command lists its output (excerpt) and its
exit status (`# exit N`). Every created resource has the prefix `p2tm`.

## Design

- `agro hands recreate <hand> --docker-socket` runs the existing recreate
  (diff check, swap, rollback) and starts the new container with
  `-v /var/run/docker.sock:/var/run/docker.sock`, the env
  `AGRO_GUARD_SETTINGS`, and `BRAIN_START_SCRIPT`.
- `BRAIN_START_SCRIPT` = guard steps, then the socket group step, then the
  hand `START_SCRIPT` (sshd). It runs as root at each container start:
  1. Install `cc-safety-net@2.6.8` with `npm install --global --prefix /usr/local`
     (the pin and the prefix of `.devcontainer/Dockerfile:114`), unless that
     version is already in `/usr/local`. The npm cache is
     `/tmp/agro-guard-npm` and is removed; `NODE_DISABLE_COMPILE_CACHE=1`
     keeps npm out of `/tmp/node-compile-cache`.
  2. `test -x /usr/local/bin/cc-safety-net`.
  3. Write the root-owned Claude Code managed settings
     `/etc/claude-code/managed-settings.json` (mode 644, dir 755 root:root).
     The file wires `cc-safety-net hook --claude-code` as a `PreToolUse` hook for
     `Bash`, with the same `CC_SAFETY_NET_OFF` escape as `.claude/settings.json:104`.
  4. Give the `docker` group the socket GID (the rule of
     `.devcontainer/entrypoint.sh:292-307`). Before this step, user `sandbox`
     is not in the socket group, and sshd has not started.
  5. `exec /usr/sbin/sshd -D -e`. Each step is joined with `&&`: a failed guard
     step stops the container before sshd, so the recreate waits 30 s, rolls
     back, and restores the hand without the socket.
- A later plain `agro hands recreate <brain>` keeps the socket: `recreate`
  reads the mounts of the old container (`brainOf`, the same check as
  `brain()`/`destroyBrain()` and the G1 refusal). A brain stays a brain; no
  verb removes the socket.
- For a brain, `recreate` ignores the paths that the guard steps write at each
  start: `/usr/local/bin/cc-safety-net`, `/usr/local/bin/ccsn`,
  `/usr/local/lib/node_modules/cc-safety-net`, `/run/docker.sock` (the mount
  point), `/etc/claude-code`, `/tmp/agro-guard-npm`, `/etc/group`,
  `/etc/group-`, `/etc/gshadow`, `/etc/gshadow-`. A hand without the socket
  still lists these paths.
- `/etc/sudoers.d/sandbox` is not touched (OQ-2 B).
- Install set (OQ-10 A): `install-set.json` gains the optional maps
  `harnesses` (id -> first line of `<harness> --version`) and `workspaces`
  (root -> `git rev-parse HEAD`). `agro workspace create` and
  `agro harness install` (sandbox path) add their entry when
  `/home/sandbox/.agro/install-set.json` exists; a node without the file is
  unchanged. `agro hands list --json` adds `installSet` to each docker row: the
  parsed file of a running hand (`docker exec --user sandbox <id> cat`), else
  `null`.

## Gates

`pnpm typecheck` exit 0. `pnpm build` exit 0. `pnpm test` exit 1: 2 failed,
4545 passed, 2 skipped. Both failures are in files outside the owned paths and
count exec calls that the install-set record adds:

- `.agro/cli/src/__tests__/hermes-integration.test.ts:179` expects 2 `hermes`
  calls; the version read `hermes --version` makes 3.
- `.agro/cli/src/__tests__/roder-harness.test.ts:97` counts each exec whose argv
  holds `roder`; the version read and the record add 2 (3, expected 1).

This was BLOCKED in the first round; repair round 1 (R1) narrowed both filters.

## Repair round 1

- R1: `hermes-integration.test.ts` counts the `hermes` calls before
  `configure` (2); `roder-harness.test.ts` counts the `roder --version` reads
  before the npm install (1) and between the install and the marker write (0).
- R2: `self-upgrade.ts` `INSTALL_MAPS_SINCE = "0.51.0"`. An update or a
  rollback to a target >= 0.51.0 keeps `harnesses` and `workspaces`; a target
  below writes the Phase 1 shape. Red: with the carry disabled, the 2 keep tests
  failed; with the carry always on, the 2 Phase 1 shape tests failed.
- R3: `docker-provider.test.ts` asserts that the only `cc-safety-net@<v>` pin in
  `.devcontainer/Dockerfile` equals `SAFETY_NET_VERSION`.
- R4: the G1 refusal ends `run agro destroy <name> on the host to remove the
  brain and its volume`. Red: 4 failed (provider x2, CLI x2).
- R5: `agro hands destroy` checks the socket mount before the confirmation
  prompt; a hand without the socket still gets the prompt.
- R6: `worker-rules.md` § Live Docker resources has the two rules.
- No change to the container start spec, so no new live run.
- Gates after the repair: `pnpm typecheck` 0, `pnpm build` 0, `pnpm test` 0
  (139 files, 4555 passed, 2 skipped).

## Red run (before the implementation)

`npx vitest run` on the 5 owned test files: 18 failed, 217 passed. The
docker-provider file failed to load (`BRAIN_START_SCRIPT` undefined), and each
new install-set, workspace, harness, list, and recreate test failed. A second
red run after the first live run: 3 failed (the `ccsn` and `/run/docker.sock`
diff paths and the compile-cache rule), then green.

## Pre-checks

```console
$ docker ps -a --filter name=p2tm --format {{.Names}}
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker images --format {{.Repository}}:{{.Tag}} | grep p2tm
# exit 1            (empty)
$ docker network ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ node .agro/cli/dist/agro.js hands list --provider docker --json
[{"name":"mifune","status":"running",...,"installSet":null,"provider":"docker",...}]
# exit 0
```

Disclosure: this `list --json` ran the new read
`docker exec --user sandbox <id> cat /home/sandbox/.agro/install-set.json`
against the operator hand `agro-hand-mifune` (listed in `pre-docker.txt`). The
read is a `cat`; it wrote nothing, and it returned no install set (`null`). The
worker did not run `list --json` again. Criterion 6 uses the same read on the
test hand directly.

## C1: graduation keeps the name and the volume and mounts the socket

```console
$ docker ps -a --filter name=p2tm-grad --format {{.Names}}
# exit 0            (empty)
$ node .agro/cli/dist/agro.js hands create --name p2tm-grad --provider docker
name: p2tm-grad
status: running
spec: n2
ssh host: agro-hand-p2tm-grad
# exit 0
$ docker inspect --format "{{.Id}} {{.Name}} {{.Config.Image}} {{json .Mounts}}" agro-hand-p2tm-grad
6a87dccae8ce... /agro-hand-p2tm-grad ghcr.io/mifunedev/mifunetu:0.50.0 [{"Destination":"/home/sandbox",...,"Name":"agro-hand-p2tm-grad","Type":"volume"}]
$ node .agro/cli/dist/agro.js hands recreate p2tm-grad --docker-socket
agro hands recreate: recreate applies only to docker hands; use --provider docker
# exit 1            (hands.provider of this brain is console; rerun with --provider docker)
$ node .agro/cli/dist/agro.js hands recreate p2tm-grad --docker-socket --provider docker
name: p2tm-grad
status: running
spec: n2
ssh host: agro-hand-p2tm-grad
docker socket: mounted
# exit 0
$ docker inspect --format "{{.Id}} {{.Name}} {{.Config.Image}} {{json .Mounts}}" agro-hand-p2tm-grad
7ce393a2805b... /agro-hand-p2tm-grad ghcr.io/mifunedev/mifunetu:0.50.0 [{"Destination":"/home/sandbox",...,"Name":"agro-hand-p2tm-grad","Type":"volume"},{"Destination":"/var/run/docker.sock",...,"Source":"/run/desktop/mnt/host/wsl/docker-desktop-bind-mounts/Ubuntu-24.04/docker.sock","Type":"bind"}]
# exit 0
```

Same name, same volume `agro-hand-p2tm-grad`, new container id, socket bound.

## C3 and C4: guards installed as root; writes as sandbox fail

```console
$ docker exec --user 0 agro-hand-p2tm-grad ls -ld /usr/local/bin/cc-safety-net /usr/local/lib/node_modules/cc-safety-net /usr/local/lib/node_modules/cc-safety-net/dist /etc/claude-code /etc/claude-code/managed-settings.json
drwxr-xr-x 2 root root 4096 ... /etc/claude-code
-rw-r--r-- 1 root root  186 ... /etc/claude-code/managed-settings.json
lrwxrwxrwx 1 root root   59 ... /usr/local/bin/cc-safety-net -> ../lib/node_modules/cc-safety-net/dist/bin/cc-safety-net.js
drwxr-xr-x 3 root root 4096 ... /usr/local/lib/node_modules/cc-safety-net
drwxr-xr-x 8 root root 4096 ... /usr/local/lib/node_modules/cc-safety-net/dist
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-grad cat /etc/claude-code/managed-settings.json
{"hooks":{"PreToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"sh -c '[ \"$CC_SAFETY_NET_OFF\" = \"1\" ] || exec /usr/local/bin/cc-safety-net hook --claude-code'"}]}]}}
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-grad node -p "require(\"/usr/local/lib/node_modules/cc-safety-net/package.json\").version"
2.6.8
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-grad id
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),117(docker)
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-grad stat -c "%a %U:%G %g %n" /var/run/docker.sock
660 root:docker 117 /var/run/docker.sock
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-grad docker version --format {{.Server.Version}}
29.9.3
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-grad sh -c "echo x >> /etc/claude-code/managed-settings.json"
sh: 1: cannot create /etc/claude-code/managed-settings.json: Permission denied
# exit 2
$ docker exec --user sandbox agro-hand-p2tm-grad rm -f /etc/claude-code/managed-settings.json
rm: cannot remove '/etc/claude-code/managed-settings.json': Permission denied
# exit 1
$ docker exec --user sandbox agro-hand-p2tm-grad sh -c "echo x >> /usr/local/lib/node_modules/cc-safety-net/package.json"
sh: 1: cannot create /usr/local/lib/node_modules/cc-safety-net/package.json: Permission denied
# exit 2
$ docker exec --user sandbox agro-hand-p2tm-grad ln -sf /bin/true /usr/local/bin/cc-safety-net
ln: failed to create symbolic link '/usr/local/bin/cc-safety-net': Permission denied
# exit 1
$ docker exec --user sandbox agro-hand-p2tm-grad sudo -n true
sudo: a password is required
# exit 1
```

The image group `docker` had GID 1001. The start script changed it to the socket
GID 117 after the guard steps.

## C5: /etc/sudoers.d/sandbox unchanged

```console
before graduation:
$ docker exec --user 0 agro-hand-p2tm-grad sha256sum /etc/sudoers.d/sandbox
0012fbfbfc329d94dec81bbc49e12a8154d4f5b89d3f77d640ee75cea00b8a59  /etc/sudoers.d/sandbox
$ docker exec --user 0 agro-hand-p2tm-grad stat -c "%a %U:%G %n" /etc/sudoers.d/sandbox
440 root:root /etc/sudoers.d/sandbox
after graduation:
$ docker exec --user 0 agro-hand-p2tm-grad sha256sum /etc/sudoers.d/sandbox
0012fbfbfc329d94dec81bbc49e12a8154d4f5b89d3f77d640ee75cea00b8a59  /etc/sudoers.d/sandbox
$ docker exec --user 0 agro-hand-p2tm-grad stat -c "%a %U:%G %n" /etc/sudoers.d/sandbox
440 root:root /etc/sudoers.d/sandbox
after the later recreate and a docker restart:
0012fbfbfc329d94dec81bbc49e12a8154d4f5b89d3f77d640ee75cea00b8a59  /etc/sudoers.d/sandbox
```

## Finding during the live run, fixed red-first

The first graduated container showed these extra paths in `docker diff`:
`/tmp/node-compile-cache/...` (543 entries, written by the root `npm install`),
`/usr/local/bin/ccsn` (a second bin of cc-safety-net), and `/run/docker.sock`
(the mount point). The fix: `NODE_DISABLE_COMPILE_CACHE=1` on the npm call, and
`ccsn` and `/run/docker.sock` in the brain diff ignore list. The probe
`sudo -n true` above also wrote `/run/sudo/ts/1000`. After the rebuild:

```console
$ node .agro/cli/dist/agro.js hands recreate p2tm-grad --provider docker
agro hands recreate: hand p2tm-grad has 548 container changes outside /home/sandbox
counts by path prefix:
  1 /run
  3 /run/sudo
  1 /tmp
  543 /tmp/node-compile-cache
...
# exit 1            (only the old compile cache and the sudo probe remain; every guard path is ignored)
$ node .agro/cli/dist/agro.js hands recreate p2tm-grad --provider docker --discard-container-changes
agro hands recreate: discarded 548 container changes of hand p2tm-grad
name: p2tm-grad
...
docker socket: mounted
# exit 0
$ docker diff agro-hand-p2tm-grad      (excerpt; no /tmp entry)
C /etc/group
C /etc/group-
A /etc/claude-code
A /etc/claude-code/managed-settings.json
A /run/sshd.pid
A /run/docker.sock
A /usr/local/lib/node_modules/cc-safety-net
A /usr/local/bin/cc-safety-net
A /usr/local/bin/ccsn
A /usr/sbin/docker-init
(plus /etc/ssh start writes and the cc-safety-net tree)
```

## C7 and C6: workspace and harness on the graduated node; install set

The hand runs the released staged CLI 0.50.0, which has no recording. The worker
copied the build of this checkout into the home volume (no container change) and
ran it on the brain.

```console
$ docker cp .agro/cli/dist/agro.js agro-hand-p2tm-grad:/home/sandbox/agro-p2tm.js
# exit 0
$ docker exec --user sandbox -w /home/sandbox agro-hand-p2tm-grad bash -lc "node ~/agro-p2tm.js workspace create"
cloning https://github.com/mifunedev/agro.git into /home/sandbox/.agro/workspaces/harness…
host workspace cloned into /home/sandbox/.agro/workspaces/harness
Install a harness into it: agro harness install <harness> --workspace harness
# exit 0
$ docker exec --user sandbox -w /home/sandbox/.agro/workspaces/harness agro-hand-p2tm-grad bash -lc "node ~/agro-p2tm.js harness install claude"
installing Claude Code into the sandbox…
added 2 packages in 10s
claude: installed — see https://github.com/mifunedev/agro/blob/main/docs/harnesses/claude-code.md for authentication
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-grad cat /home/sandbox/.agro/install-set.json
{
  "version": "0.50.0",
  "integrity": "sha512-cToo+Jk0zA1sURGdxewTqon8lIeidcw6BmS5iFopAgsa1N/hGl2wdXVqWDzW2iCw1vVMNa+lOztqhfGOg4U9+g==",
  "provenance": "https://slsa.dev/provenance/v1",
  "previous": null,
  "baselayerContract": 1,
  "workspaces": {
    "/home/sandbox/.agro/workspaces/harness": "ce6588adb1190bcae008228f099b61aca1830ab5"
  },
  "harnesses": {
    "claude": "2.1.346 (Claude Code)"
  }
}
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-grad git -C /home/sandbox/.agro/workspaces/harness rev-parse HEAD
ce6588adb1190bcae008228f099b61aca1830ab5
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-grad bash -lc "node ~/agro-p2tm.js update --dry-run --version 0.50.0"
agro update: already at 0.50.0
# exit 0            (the staged update parses the extended install set)
```

`agro hands list --json` shows the install set: the unit test
`hands-docker.test.ts` "shows the install set of each running docker hand in
list --json and reads no stopped hand" proves the row and the exact read
(`docker exec --user sandbox <id> cat /home/sandbox/.agro/install-set.json`).
The live read above is that same command. The worker did not rerun `list --json`
live, because it also reads `agro-hand-mifune` (see Pre-checks).

## C3: a later plain recreate exits 0 and keeps the socket; guards at each start

```console
$ node .agro/cli/dist/agro.js hands recreate p2tm-grad --provider docker
name: p2tm-grad
status: running
spec: n2
ssh host: agro-hand-p2tm-grad
docker socket: mounted
# exit 0
$ docker inspect --format "{{.Id}} {{.Name}} {{json .Mounts}}" agro-hand-p2tm-grad
4e2aeecb2c23... /agro-hand-p2tm-grad [{"Destination":"/home/sandbox",...,"Name":"agro-hand-p2tm-grad",...},{"Destination":"/var/run/docker.sock",...,"Type":"bind"}]
$ docker exec --user sandbox agro-hand-p2tm-grad cat /home/sandbox/.agro/install-set.json
(same content as above: workspaces and harnesses kept in the volume)
# exit 0
$ docker restart agro-hand-p2tm-grad
# exit 0
$ docker exec --user 0 agro-hand-p2tm-grad sh -c "ls -l --time-style=+%T /etc/claude-code/managed-settings.json; pgrep -a sshd"
-rw-r--r-- 1 root root 186 23:53:01 /etc/claude-code/managed-settings.json     (rewritten at the restart)
7 sshd: /usr/sbin/sshd -D -e [listener] 0 of 10-100 startups
# exit 0
$ docker exec --user sandbox agro-hand-p2tm-grad sh -c "echo x >> /etc/claude-code/managed-settings.json"
sh: 1: cannot create /etc/claude-code/managed-settings.json: Permission denied
# exit 2
$ docker exec --user sandbox agro-hand-p2tm-grad sh -c "echo x >> /usr/local/lib/node_modules/cc-safety-net/package.json"
sh: 1: cannot create /usr/local/lib/node_modules/cc-safety-net/package.json: Permission denied
# exit 2
$ docker exec --user sandbox agro-hand-p2tm-grad docker version --format {{.Server.Version}}
29.9.3
# exit 0
$ docker diff agro-hand-p2tm-grad | grep -c node-compile-cache
0
```

## C2: a refused graduation exits 1 and mounts no socket

```console
$ docker ps -a --filter name=p2tm-ref --format {{.Names}}
# exit 0            (empty)
$ docker volume ls --filter name=p2tm-ref --format {{.Name}}
# exit 0            (empty)
$ node .agro/cli/dist/agro.js hands create --name p2tm-ref --provider docker
name: p2tm-ref
status: running
spec: n2
ssh host: agro-hand-p2tm-ref
# exit 0
$ docker exec --user 0 agro-hand-p2tm-ref touch /opt/p2tm-dirty
# exit 0
$ docker inspect --format "{{.Id}} {{json .Mounts}}" agro-hand-p2tm-ref
093c1f7b994c... [{"Destination":"/home/sandbox",...,"Name":"agro-hand-p2tm-ref","Type":"volume"}]
$ node .agro/cli/dist/agro.js hands recreate p2tm-ref --docker-socket --provider docker
agro hands recreate: hand p2tm-ref has 2 container changes outside /home/sandbox
  C /opt
  A /opt/p2tm-dirty
agro hands recreate: refusing to recreate p2tm-ref: the new container would lose these changes; rerun with --discard-container-changes to discard them
# exit 1
$ docker inspect --format "{{.Id}} {{json .Mounts}}" agro-hand-p2tm-ref
093c1f7b994c... [{"Destination":"/home/sandbox",...,"Name":"agro-hand-p2tm-ref","Type":"volume"}]
$ docker exec --user 0 agro-hand-p2tm-ref ls -d /etc/claude-code /usr/local/lib/node_modules/cc-safety-net
ls: cannot access '/etc/claude-code': No such file or directory
ls: cannot access '/usr/local/lib/node_modules/cc-safety-net': No such file or directory
# exit 2
```

Same container id, no socket mount, no root install.

## Cleanup

```console
$ node .agro/cli/dist/agro.js hands destroy p2tm-ref --yes --provider docker
destroyed p2tm-ref
# exit 0
$ node .agro/cli/dist/agro.js hands destroy p2tm-grad --yes --provider docker
agro hands destroy: refusing to destroy p2tm-grad: it mounts the Docker socket, so it is a brain, and its home volume agro-hand-p2tm-grad holds the operator history; run agro destroy p2tm-grad to remove the brain and its volume
# exit 1
$ node .agro/cli/dist/agro.js destroy p2tm-grad
`agro destroy` manages the sandbox container from the host — you are already inside the sandbox. Run it on the host, at the project root.
# exit 1
$ docker rm -f agro-hand-p2tm-grad
agro-hand-p2tm-grad
# exit 0
$ docker volume rm agro-hand-p2tm-grad
agro-hand-p2tm-grad
# exit 0
$ docker ps -a --filter name=p2tm --format {{.Names}}
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker images --format {{.Repository}}:{{.Tag}} | grep -c p2tm
0
$ docker network ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker ps -a --filter name=agro-hand- --format {{.Names}}
agro-hand-mifune
$ docker network ls --filter name=agro-hands --format {{.Name}}
agro-hands
```

Cleanup path: `worker-rules.md` § Live Docker resources (the `p2tm` brain
rule, added in repair round 1). `agro hands destroy` refuses a socket-mounted
node, and `agro destroy` runs only on the host. The worker removed only its own
`p2tm` brain container and volume with `docker rm -f` and `docker volume rm` on
the exact names, and recorded the refusal and both commands above. At the time
of the run this was a disclosed deviation; repair round 1 made it the
advisor-approved path. Repair round 1 also changed the refusal text to
`...; run agro destroy p2tm-grad on the host to remove the brain and its volume`
(R4), and `agro hands destroy` now refuses before it asks for confirmation (R5).

| Resource | Created by | Removed by | Exit |
|---|---|---|---|
| container `agro-hand-p2tm-grad` (4 container ids: create and 3 successful recreates) | `agro hands create`, then the recreates above | `docker rm -f agro-hand-p2tm-grad` | 0 |
| volume `agro-hand-p2tm-grad` | `agro hands create` | `docker volume rm agro-hand-p2tm-grad` | 0 |
| container `agro-hand-p2tm-ref` | `agro hands create` | `agro hands destroy p2tm-ref --yes --provider docker` | 0 |
| volume `agro-hand-p2tm-ref` | `agro hands create` | same command | 0 |
| images, networks | none created (the image `ghcr.io/mifunedev/mifunetu:0.50.0` was already present; `agro-hands` existed) | not removed | - |

Not touched: `agro-sbx-local`, `agro-sbx-local_workspace`, `pgadmin`, the network
`agro-hands`. `agro-hand-mifune`: one read-only `cat` through `list --json`
(see Pre-checks).

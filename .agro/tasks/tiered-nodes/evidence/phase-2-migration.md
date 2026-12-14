# P2-US-010: Move an `agro-sbx-*` brain to `mifunetu` with its home volume

Story P2-US-010 of task tier-model (issue #1757, ADR #1756 Decision 11). Date: 2026-12-14.
Execution location: the sandbox, against the host Docker daemon through the socket.
There is no host shell. The CLI under test is the build of this checkout:
`pnpm build`, then `node .agro/cli/dist/agro.js` (printed as `agro` below).
Each command lists its output (excerpt) and its exit status (`# exit N`).
Every created resource has the prefix `p2tm` and the story number `010`.

The story did not move the operator brain `agro-sbx-local`. It did not stop,
exec into, mount, or copy `agro-sbx-local` or `agro-sbx-local_workspace`, and
it touched no resource in `.agro/tasks/tier-model/evidence/pre-docker.txt`.
The external criterion stays open: after the Phase 2 release, the operator runs
the three host steps of ADR #1756 Decision 11 to move `agro-sbx-local`.

## Design

- `agro destroy <name> --keep-volume`. For a registry sandbox, it runs
  `docker-compose.sh ... down` without `-v`, then removes the registry entry.
  For a mifunetu brain (a docker hand with the socket), it runs
  `docker rm -f <id>` and no `docker volume rm`. The prompt names the kept
  volumes. Without the flag, the behavior is unchanged (`down -v`, or
  `docker rm -f` plus `docker volume rm`). The verb stays host-only.
- `agro hands create --volume <volume>` (docker provider only). Before any
  mutation, it checks that the value is a Docker volume name
  (`^[A-Za-z0-9][A-Za-z0-9_.-]+$`, so no path or bind source), that the
  volume exists (`docker volume inspect`), and that no container uses it
  (`docker ps -a --filter volume=<volume>`, running or stopped). Then it
  creates no hand volume. It mounts `<volume>:/home/sandbox` and sets
  `SANDBOX_VOLUME=<volume>`. After sshd, it seeds `.zshrc` only when the file
  is empty or missing (unchanged rule). It probes
  `test -x /home/sandbox/.local/bin/agro` as `sandbox`. When the CLI is
  missing, it runs the Phase 1 pinned install (`installSteps`). That install
  writes only `~/.agro/cli/<version>`, `~/.agro/cli/current`,
  `~/.local/bin/agro`, and `~/.agro/install-set.json`. When a start fails, the
  cleanup removes the container and never the volume, because the create did
  not claim it.
- Console and exedev refuse `--volume` with
  `--volume applies only to docker hands`, before any call.
- `agro hands recreate` of a hand on a moved volume keeps that volume. It reads
  the home mount and passes it to the new container. Before this change,
  recreate refused such a hand ("the volume agro-hand-<name> ... is missing").
  That refusal would leave a moved brain with no baselayer door (Decision 10).
- Naming: the docker provider names every hand container `agro-hand-<name>`.
  `--name agro-sbx-p2tm-010` gives the container
  `agro-hand-agro-sbx-p2tm-010` and the hand name `agro-sbx-p2tm-010`.
  `agro shell <old>` resolves the hand by its hand name (the
  `agro-hand-` prefix is added by the provider). On the host, `agro destroy
  <old> --keep-volume` removes the registry entry first, so the name is not
  ambiguous. The unit test "resolves agro shell <old> to the moved brain"
  shows this.
- `agro hands destroy` of a hand created with `--volume`:
  - With the socket (a brain), the G1 guard refuses (`brainOf` reads the
    socket mount). Shown live below.
  - Without the socket, `destroy` runs `docker rm -f <id>`, then removes only
    a volume named `agro-hand-<name>` with the labels `agro.hand=1` and
    `agro.hand.name=<name>` (`handVolume`). A moved volume has neither that
    name nor those labels, so it stays. The create refuses a name whose
    `agro-hand-<name>` volume exists (`plan`), so no such volume shadows it.
    Unit test: "destroy of a hand on that volume removes the container and
    keeps the volume" (passed at red too: existing behavior).
  - `agro destroy <old>` on the host without `--keep-volume` removes the
    container and the moved volume after the typed-name prompt (`brainOf`
    names the mounted home volume). That is the intended teardown.

## Red run (before the implementation)

`npx vitest run .agro/cli/src/__tests__/destroy.test.ts .agro/cli/src/lib/hands/__tests__/docker-provider.test.ts .agro/cli/src/commands/__tests__/hands-docker.test.ts`:
`Test Files 3 failed (3)`, `Tests 25 failed | 366 passed (391)`. The failed
tests cover `--keep-volume` (parse, help, registry `down`, kept-volume
prompt, brain container only) and `--volume` (mount, no hand volume, install
when the CLI is missing, no install when present, hand without socket, in-use
refusal for one and two users, missing volume, non-volume values, cleanup
keeps the volume, recreate keeps the volume, console and exedev refusal,
missing value, help). After the implementation, one red case
(`--count excludes --volume`) was removed: `--count` is already refused for
docker hands, so the check was dead code.

## Gates

`pnpm typecheck` exit 0. `pnpm build` exit 0. `pnpm test` exit 0 (`Test Files 139 passed (139)`, `Tests 4599 passed | 2 skipped (4601)`).

## Pre-checks

```console
$ agro --version
0.50.0
# exit 0
$ docker ps -a --filter name=p2tm --format {{.Names}}
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker network ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker images --format {{.Repository}}:{{.Tag}} | grep -E "agro:0.50.0|mifunetu:0.50.0|p2tm"
ghcr.io/mifunedev/agro:0.50.0
ghcr.io/mifunedev/mifunetu:0.50.0
$ ls /.dockerenv
/.dockerenv         (this session runs in a container, so the create uses container mode)
$ docker network inspect agro-hands --format '{{range .Containers}}{{.Name}} {{end}}'
agro-hand-mifune agro-sbx-local
# exit 0            (this brain is already on agro-hands, so create runs no network connect)
```

## Seed: an agro-image home with test files

```console
$ docker volume ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker ps -a --filter name=p2tm --format {{.Names}}
# exit 0            (empty)
$ docker run --rm --name p2tm-010-seed --network none --user sandbox -v p2tm-010-home:/home/sandbox --entrypoint bash ghcr.io/mifunedev/agro:0.50.0 -c 'mkdir -p ~/p2tm-010/nested && printf "p2tm-010 move test\n" > ~/p2tm-010/a.txt && head -c 65536 /dev/urandom > ~/p2tm-010/nested/b.bin && printf "export P2TM_010=1\n" > ~/.p2tm-010-dotfile && cd ~ && sha256sum p2tm-010/a.txt p2tm-010/nested/b.bin .p2tm-010-dotfile && ls -A ~'
0dd7621615954982ef125f0682a5e6f43072dd1e1b86bbae14df96d9f0e0fb54  p2tm-010/a.txt
db335c07831319e0092c53dc626a613f89f1fcf9f99356b6199903c41bf8a74e  p2tm-010/nested/b.bin
33a01124ae1417fc8eb4d7780eddd493e0d098e72ccc457d7788c25d73bdfaa5  .p2tm-010-dotfile
.p2tm-010-dotfile
harness
p2tm-010
# exit 0
```

Docker created the volume `p2tm-010-home` on first mount and copied the image
content of `/home/sandbox` into it.

## The old brain: `agro-sbx-p2tm-010` on the agro image

Plain `docker run` with the agro image entrypoint, as in the P2-US-001 probe.
No compose of the current project.

```console
$ docker ps -a --filter name=p2tm --format {{.Names}}
# exit 0            (empty)
$ docker run -d --init --name agro-sbx-p2tm-010 -v p2tm-010-home:/home/sandbox -e SANDBOX_NAME=agro-sbx-p2tm-010 -e TZ=America/Los_Angeles --entrypoint /usr/local/bin/sandbox-main.sh ghcr.io/mifunedev/agro:0.50.0
17c490789fb2af53f827f76304b259e5e327edf06b163515ed4abfa6f6e521d3
# exit 0
```

A bounded wait (`docker exec agro-sbx-p2tm-010 test -f /run/agro/bootstrap.ready`,
every 5 s) found the readiness file at poll 2.

```console
$ docker logs --tail 12 agro-sbx-p2tm-010
[entrypoint] attach banner wired into .bashrc
[entrypoint] Slack not configured (or pi missing) — skipping client-slack-pi
[entrypoint] tailscaled start launched; log: /tmp/agro-tailscaled-boot.log
  │  First boot detected.                           │
# exit 0
$ docker exec --user sandbox agro-sbx-p2tm-010 bash -c 'cd ~ && ls -A && sha256sum p2tm-010/a.txt p2tm-010/nested/b.bin .p2tm-010-dotfile && command -v agro && agro --version && id'
.bash_logout .bashrc .cache .config .gemini .gitconfig .herdr .local .oh-my-zsh .p2tm-010-dotfile .profile .ssh .tmux.conf .zprofile .zshenv .zshrc harness install p2tm-010
0dd7621615954982ef125f0682a5e6f43072dd1e1b86bbae14df96d9f0e0fb54  p2tm-010/a.txt
db335c07831319e0092c53dc626a613f89f1fcf9f99356b6199903c41bf8a74e  p2tm-010/nested/b.bin
33a01124ae1417fc8eb4d7780eddd493e0d098e72ccc457d7788c25d73bdfaa5  .p2tm-010-dotfile
/usr/local/bin/agro
0.50.0
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),1001(docker)
# exit 0
$ docker inspect --format '{{.Config.Image}} {{json .Mounts}}' agro-sbx-p2tm-010
ghcr.io/mifunedev/agro:0.50.0 [{"Type":"volume","Name":"p2tm-010-home",...,"Destination":"/home/sandbox",...,"RW":true}]
# exit 0
$ docker exec --user sandbox agro-sbx-p2tm-010 bash -c 'cd ~ && sha256sum .bashrc .zshrc .profile .gitconfig .tmux.conf .zprofile .zshenv; ls -la .local/bin; ls .agro 2>&1'
a938f9f0c7a769cfcf9719e37eb33d55cfd043150229e32394002564261582b9  .bashrc
5319850c4792be5d68d00ce96de39215874e1fdd6c9160bdedabc186e545bbdf  .zshrc
d93208696305c4277bcdf2d4df91f7ba99df1891509ae9557abb3841e6e231b2  .profile
93b31fc23e5e718bfd77658174d34247d49f640bb3c7486c23019688a95d22fe  .gitconfig
e6b79f2c86cecaeb4ff9e4ad787c4ec93dc3b84f0bd30dc9ef2e2952ed91c1d6  .tmux.conf
30a605971505eab00dcf50814c6f6820472265b8bc9ab6e4e1b587172af03899  .zprofile
d692857033d4635d9f6e2e8c5012806cead614f169c36ba93832270e0d5401ec  .zshenv
python -> ... python3 -> ... python3.13 -> ...      (no ~/.local/bin/agro)
ls: cannot access '.agro': No such file or directory
# exit 2            (expected: the agro-image home has no user-space CLI)
```

## Step 1: `agro destroy <old> --keep-volume`

```console
$ agro destroy agro-sbx-p2tm-010 --keep-volume --yes
`agro destroy` manages the sandbox container from the host — you are already inside the sandbox. Run it on the host, at the project root.
# exit 1
```

The CLI refuses in a sandbox as its first step (`runningInsideSandbox()`),
before any lookup, so it cannot address `agro-sbx-local`. The story did not
bypass the refusal. Deviation: the equivalent removal for the test brain is a
plain `docker rm -f`, which keeps the volume, as `--keep-volume` does:

```console
$ docker rm -f agro-sbx-p2tm-010
agro-sbx-p2tm-010
# exit 0
$ docker ps -a --filter name=p2tm --format {{.Names}}
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format {{.Name}}
p2tm-010-home
# exit 0
```

On the host, the test brain had no registry entry, so step 1 there would have
reported "no sandbox named". The unit tests prove step 1 for both kinds of
brain (`destroy.test.ts`):

- "runs `down` without -v under --keep-volume, keeps the volumes, and removes
  the registry entry": exit 0, argv `... down`, entry directory gone.
- "names the kept volumes before it asks under --keep-volume".
- "removes the brain container and keeps its home volume under
  --keep-volume": exit 0, only `docker rm -f <id>`, no `docker volume rm`.
- "runs `down -v` through the vendored script once the name matches" and
  "removes the brain container and its home volume under --yes" stay green:
  without the flag, the volume is removed as before.

## Step 2: `agro hands create --provider docker --name <old> --docker-socket --volume <volume>`

The zero-cost check is the last one above (no p2tm container, volume kept).

```console
$ agro hands create --provider docker --name agro-sbx-p2tm-010 --docker-socket --volume p2tm-010-home
name: agro-sbx-p2tm-010
status: running
spec: n2
ssh host: agro-hand-agro-sbx-p2tm-010
docker socket: mounted
home volume: p2tm-010-home
# exit 0
$ docker ps -a --filter name=p2tm --format '{{.Names}}\t{{.Image}}\t{{.State}}'
agro-hand-agro-sbx-p2tm-010	ghcr.io/mifunedev/mifunetu:0.50.0	running
# exit 0
$ docker volume ls --filter name=p2tm --format {{.Name}}
p2tm-010-home
# exit 0            (no volume agro-hand-agro-sbx-p2tm-010 was created)
$ docker inspect --format 'init={{.HostConfig.Init}} net={{.HostConfig.NetworkMode}} {{json .Mounts}}' agro-hand-agro-sbx-p2tm-010
init=true net=agro-hands [{"Type":"volume","Name":"p2tm-010-home",...,"Destination":"/home/sandbox",...,"RW":true},{"Type":"bind","Source":"/run/desktop/mnt/host/wsl/docker-desktop-bind-mounts/Ubuntu-24.04/docker.sock","Destination":"/var/run/docker.sock",...}]
# exit 0
```

The container name for `--name agro-sbx-p2tm-010` is
`agro-hand-agro-sbx-p2tm-010`. The hand name is `agro-sbx-p2tm-010`.

## Step 3: `agro shell <old>`

`agro shell` lists the hands of every provider, including the operator hand,
so the story did not run it live (worker rule: no live hand list with the
docker provider). It used the same SSH path in container mode, as P2-US-009
did, with a throwaway known_hosts file. The unit test "resolves agro shell
<old> to the moved brain" (`hands-docker.test.ts`) asserts that
`agro shell agro-sbx-old` on the host runs
`ssh -t ... -- sandbox@127.0.0.1 <login shell>` for the hand
`agro-hand-agro-sbx-old`.

```console
$ ssh -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=/tmp/p2tm-010-known_hosts -o HostKeyAlias=eeb83ac5958b6a0cdbb3c2093a2a9463d86876fb39e3e1d2a08d3f9bf1fb4b9b -- sandbox@agro-hand-agro-sbx-p2tm-010 'zsh -l -c "id; echo shell=\$0; echo SANDBOX_NAME=\$SANDBOX_NAME SANDBOX_VOLUME=\$SANDBOX_VOLUME; command -v agro; agro --version; cd ~ && sha256sum p2tm-010/a.txt p2tm-010/nested/b.bin .p2tm-010-dotfile .bashrc .zshrc .profile .gitconfig .tmux.conf .zprofile .zshenv"'
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),117(docker)
shell=zsh
SANDBOX_NAME=agro-sbx-p2tm-010 SANDBOX_VOLUME=p2tm-010-home
/home/sandbox/.local/bin/agro
0.50.0
0dd7621615954982ef125f0682a5e6f43072dd1e1b86bbae14df96d9f0e0fb54  p2tm-010/a.txt
db335c07831319e0092c53dc626a613f89f1fcf9f99356b6199903c41bf8a74e  p2tm-010/nested/b.bin
33a01124ae1417fc8eb4d7780eddd493e0d098e72ccc457d7788c25d73bdfaa5  .p2tm-010-dotfile
a938f9f0c7a769cfcf9719e37eb33d55cfd043150229e32394002564261582b9  .bashrc
5319850c4792be5d68d00ce96de39215874e1fdd6c9160bdedabc186e545bbdf  .zshrc
d93208696305c4277bcdf2d4df91f7ba99df1891509ae9557abb3841e6e231b2  .profile
93b31fc23e5e718bfd77658174d34247d49f640bb3c7486c23019688a95d22fe  .gitconfig
e6b79f2c86cecaeb4ff9e4ad787c4ec93dc3b84f0bd30dc9ef2e2952ed91c1d6  .tmux.conf
30a605971505eab00dcf50814c6f6820472265b8bc9ab6e4e1b587172af03899  .zprofile
d692857033d4635d9f6e2e8c5012806cead614f169c36ba93832270e0d5401ec  .zshenv
# exit 0
$ docker exec --user sandbox agro-hand-agro-sbx-p2tm-010 bash -lc 'id; agro --version; ls -l ~/.local/bin/agro ~/.agro/cli/; cat ~/.agro/install-set.json'
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),117(docker)
0.50.0
/home/sandbox/.local/bin/agro -> ../../.agro/cli/current/node_modules/.bin/agro
0.50.0  current -> 0.50.0
{ "version": "0.50.0", "integrity": "sha512-cToo+Jk0...U9+g==", "provenance": "https://slsa.dev/provenance/v1", "previous": null, "baselayerContract": 1 }
# exit 0
$ docker exec agro-hand-agro-sbx-p2tm-010 ps -p 1 -o comm=
docker-init
# exit 0
```

### SHA-256 before and after

| File under `/home/sandbox` | Before (seed and old brain) | After (mifunetu brain) | Same |
|---|---|---|---|
| `p2tm-010/a.txt` | `0dd76216...e0fb54` | `0dd76216...e0fb54` | yes |
| `p2tm-010/nested/b.bin` | `db335c07...bf8a74e` | `db335c07...bf8a74e` | yes |
| `.p2tm-010-dotfile` | `33a01124...bdfaa5` | `33a01124...bdfaa5` | yes |
| `.bashrc` | `a938f9f0...1582b9` | `a938f9f0...1582b9` | yes |
| `.zshrc` | `5319850c...5bbdf` | `5319850c...5bbdf` | yes |
| `.profile` | `d9320869...1b2` | `d9320869...1b2` | yes |
| `.gitconfig` | `93b31fc2...22fe` | `93b31fc2...22fe` | yes |
| `.tmux.conf` | `e6b79f2c...1d6` | `e6b79f2c...1d6` | yes |
| `.zprofile` | `30a60597...899` | `30a60597...899` | yes |
| `.zshenv` | `d6928570...01ec` | `d6928570...01ec` | yes |

The full hashes are in the transcripts above. The story wrote the first three
files. The other seven are agro-image home files that the move must not
overwrite. The install added only `~/.agro/` and `~/.local/bin/agro`.

## In-use and missing-volume refusals

```console
$ docker ps -a --filter name=p2tm --format {{.Names}}
agro-hand-agro-sbx-p2tm-010
# exit 0
$ agro hands create --provider docker --name p2tm-010-second --docker-socket --volume p2tm-010-home
agro hands create: refusing to mount volume p2tm-010-home: it is in use by agro-hand-agro-sbx-p2tm-010; remove the container first, for example with agro destroy <name> --keep-volume on the host
# exit 1
$ docker ps -a --filter name=p2tm --format {{.Names}}
agro-hand-agro-sbx-p2tm-010
# exit 0            (no second container)
$ docker volume ls --filter name=p2tm --format {{.Name}}
p2tm-010-home
# exit 0            (no second volume)
$ docker volume ls --filter name=p2tm-010-absent --format {{.Name}}
# exit 0            (empty)
$ agro hands create --provider docker --name p2tm-010-absent --volume p2tm-010-absent
agro hands create: no volume named p2tm-010-absent; list the volumes with docker volume ls
# exit 1
$ docker ps -a --filter name=p2tm --format {{.Names}}
agro-hand-agro-sbx-p2tm-010
# exit 0
```

The check uses `docker ps -a`, so it also counts a stopped container. Unit
test: "refuses a volume that a stopped container and another uses and creates
nothing".

## Deviations

- Step 1 ran as a `docker rm -f` of the test brain, because `agro destroy`
  refuses inside a sandbox. Unit tests prove `--keep-volume`.
- Step 3 ran as SSH with the `agro shell` destination form, plus `docker exec`.
  A unit test proves `agro shell <old>` resolution.
- The old brain had no Docker socket and no registry entry. It ran from the
  agro image with the agro entrypoint, and its home is a real agro-image home.
- Two guard blocks, both followed without a workaround: a `python3` heredoc
  edit (the remedy: the Edit tool), and a `docker inspect` template that
  named `.Config.Image` with `printenv` (narrowed to `.HostConfig` fields and
  `.Mounts`, with no env read). A read-only `ls` of `~/.ssh` was blocked and
  not retried.

## Target-name check for each destroy and volume command

The operator reminder (sent during the story) requires that each destroy or
volume command name only a `p2tm-010` resource. The reminder arrived after the
live commands ran. This table checks every such command against its literal
target. No command named `agro-sbx-local`, `local`, `agro-sbx-local_workspace`,
or a default or current project.

| Command | Literal target | Target is a p2tm-010 resource |
|---|---|---|
| `docker run --rm ... -v p2tm-010-home:/home/sandbox` (seed) | `p2tm-010-home`, `p2tm-010-seed` | yes |
| `docker run -d ... --name agro-sbx-p2tm-010 -v p2tm-010-home:/home/sandbox` | `agro-sbx-p2tm-010`, `p2tm-010-home` | yes |
| `agro destroy agro-sbx-p2tm-010 --keep-volume --yes` | explicit name `agro-sbx-p2tm-010`; the CLI refused before any lookup | yes (refused, exit 1) |
| `docker rm -f agro-sbx-p2tm-010` | `agro-sbx-p2tm-010` | yes |
| `agro hands create ... --name agro-sbx-p2tm-010 ... --volume p2tm-010-home` | `agro-hand-agro-sbx-p2tm-010`, `p2tm-010-home` | yes (see note) |
| `agro hands create ... --name p2tm-010-second ... --volume p2tm-010-home` | `p2tm-010-home` | yes (refused, exit 1) |
| `agro hands create ... --name p2tm-010-absent --volume p2tm-010-absent` | `p2tm-010-absent` | yes (refused, exit 1) |
| `agro hands destroy agro-sbx-p2tm-010 --yes --provider docker` | `agro-hand-agro-sbx-p2tm-010` | yes (refused, exit 1) |
| `docker rm -f agro-hand-agro-sbx-p2tm-010` | `agro-hand-agro-sbx-p2tm-010` | yes (see note) |
| `docker volume rm p2tm-010-home` | `p2tm-010-home` | yes |

Note: the docker provider names the container of hand `agro-sbx-p2tm-010`
`agro-hand-agro-sbx-p2tm-010`. That is the ADR step-2 name form
(`--name <old>`), not the form `agro-hand-p2tm-010`. The name holds
`p2tm-010`, and the zero-cost check `docker ps -a --filter name=p2tm` listed
it as the only p2tm container before its removal.

## Cleanup

```console
$ agro hands destroy agro-sbx-p2tm-010 --yes --provider docker
agro hands destroy: refusing to destroy agro-sbx-p2tm-010: it mounts the Docker socket, so it is a brain, and its home volume p2tm-010-home holds the operator history; run agro destroy agro-sbx-p2tm-010 on the host to remove the brain and its volume
# exit 1
$ docker rm -f agro-hand-agro-sbx-p2tm-010
agro-hand-agro-sbx-p2tm-010
# exit 0
$ docker volume rm p2tm-010-home
p2tm-010-home
# exit 0
$ rm -f /tmp/p2tm-010-known_hosts
# exit 0
$ docker ps -a --filter name=p2tm --format {{.Names}}
# exit 0            (empty)
$ docker volume ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker network ls --filter name=p2tm --format {{.Name}}
# exit 0            (empty)
$ docker images --format {{.Repository}}:{{.Tag}} | grep -c p2tm
0
$ docker ps -a --format {{.Names}} | grep -E '^(agro-sbx-local|agro-hand-mifune|pgadmin)$'
agro-sbx-local
agro-hand-mifune
pgadmin
$ docker network inspect agro-hands --format '{{range .Containers}}{{.Name}} {{end}}'
agro-hand-mifune agro-sbx-local
```

Cleanup path: `worker-rules.md` § Live Docker resources (the `p2tm` brain
rule). Created: container `p2tm-010-seed` (`--rm`, removed on exit), volume
`p2tm-010-home`, container `agro-sbx-p2tm-010`, container
`agro-hand-agro-sbx-p2tm-010`, and the files `/tmp/p2tm-010-known_hosts` and
`/tmp/p2tm-010-build.log` in this sandbox. Removed: all of them. The images
`ghcr.io/mifunedev/agro:0.50.0` and `ghcr.io/mifunedev/mifunetu:0.50.0` were
already present, were used read-only, and stay.

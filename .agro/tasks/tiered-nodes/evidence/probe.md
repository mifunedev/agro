# US-001 probe: user-space `agro` install

- Date: 2026-12-13
- Host Docker: server 29.9.3, client 29.10.2
- Location: local Docker on the brain sandbox. No cloud, no hand, no tunnel.
- Durations come from `date +%s.%N` deltas, in seconds. `/usr/bin/time` is not installed in the brain sandbox.

## Images

The default `docker pull` failed with `error getting credentials - err: exit status 255` from the client credential helper. The probe pulled the public images anonymously with `DOCKER_CONFIG` set to an empty scratch directory.

| Command | Exit | Duration (s) |
| --- | --- | --- |
| `docker pull -q ghcr.io/mifunedev/agro:0.49.0` | 0 | 30.65 |
| `docker pull -q ghcr.io/mifunedev/mifunetu:0.49.0` | 0 | 1.28 |
| `docker pull -q debian:bookworm-slim` | 0 | 5.41 |

| Image | RepoDigest | Image ID | Config.User | Config.Cmd | Config.Volumes |
| --- | --- | --- | --- | --- | --- |
| `ghcr.io/mifunedev/agro:0.49.0` | `ghcr.io/mifunedev/agro@sha256:cc7181ce63bd5751739c4b1b0a35da9d21504d09c6dab772bd8fb2462334c1b2` | `sha256:6bcb38b2f4567d9a7e30bcf3d47bc4f2db479c232309db6c147ad988f62371d1` | `root` | `["/sbin/init"]` | null |
| `ghcr.io/mifunedev/mifunetu:0.49.0` | `ghcr.io/mifunedev/mifunetu@sha256:4e803388ce5081c01cf53bc08fd140443753be735bfc315dad2ac42232729b30` | `sha256:6cba5c3a14a8ce028d8762eafc1e5f59fc4d58987ab5ffdf7b8a5fbce89b8805` | `sandbox` | `["/bin/bash","-l"]` | null |
| `debian:bookworm-slim` | `debian@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e` | `sha256:b1cc73e64d14d8ef890b767427fe0cc67eb4b78ee513cc7166e739f25e2de095` | `""` | `["bash"]` | null |

No image declares a `VOLUME`. Docker created no anonymous volume.

## Setup

| Command | Exit |
| --- | --- |
| `docker volume create agro-probe-agro-home` | 0 |
| `docker volume create agro-probe-mifunetu-home` | 0 |
| `docker run -d --name agro-probe-agro --user sandbox -v agro-probe-agro-home:/home/sandbox --entrypoint sleep ghcr.io/mifunedev/agro:0.49.0 infinity` | 0 |
| `docker run -d --name agro-probe-mifunetu --user sandbox -v agro-probe-mifunetu-home:/home/sandbox --entrypoint sleep ghcr.io/mifunedev/mifunetu:0.49.0 infinity` | 0 |

Each container has one mount: its named volume at `/home/sandbox`. Neither container mounts the Docker socket. The entrypoint override keeps both containers idle, so no bootstrap runs.

## Image `ghcr.io/mifunedev/agro:0.49.0`

Login shell: `docker exec agro-probe-agro bash -lc '...'` (exit 0).

```
$ id
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),1001(docker)
$ npm prefix -g
/home/sandbox/.local
$ df -h "$(npm prefix -g)"
df: /home/sandbox/.local: No such file or directory
$ df -h /home/sandbox
Filesystem      Size  Used Avail Use% Mounted on
/dev/sde       1007G  114G  843G  12% /home/sandbox
$ echo $PATH
/home/sandbox/.local/bin:/home/sandbox/.local/share/pnpm:/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games
$ command -v agro          # exit 0
/usr/local/bin/agro
$ readlink -f /usr/local/bin/agro
/opt/agro/dist/agro.js
$ agro --version           # exit 0
0.49.0
$ node --version; npm --version
v24.22.1
11.19.1
```

| Command (as `sandbox`, no `sudo`) | Exit | Duration (s) | Output (trimmed) |
| --- | --- | --- | --- |
| `npm i --prefix /home/sandbox/.agro-probe @mifune/agro@0.49.0` | 0 | 1.10 | `added 1 package in 929ms` |
| `cd /home/sandbox/.agro-probe && npm audit signatures` | 0 | | `audited 1 package in 1s` / `1 package has a verified registry signature` / `1 package has a verified attestation` |
| `npm view @mifune/agro@0.49.0 dist.integrity` | 0 | | `sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==` |
| `/home/sandbox/.agro-probe/node_modules/.bin/agro --version` | 0 | | `0.49.0` |
| `du -sh /home/sandbox/.agro-probe` | 0 | | `568K` |
| `df -h /home/sandbox/.agro-probe` | 0 | | `/dev/sde 1007G 114G 843G 12% /home/sandbox` |

`node_modules/.bin/agro` is a symlink to `../@mifune/agro/dist/agro.js`. The written `package.json` pins `"@mifune/agro": "^0.49.0"`.

## Image `ghcr.io/mifunedev/mifunetu:0.49.0`

Login shell: `docker exec agro-probe-mifunetu bash -lc '...'` (exit 0).

```
$ id
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),1001(docker)
$ npm prefix -g
/home/sandbox/.local
$ df -h "$(npm prefix -g)"
df: /home/sandbox/.local: No such file or directory
$ df -h /home/sandbox
Filesystem      Size  Used Avail Use% Mounted on
/dev/sde       1007G  114G  843G  12% /home/sandbox
$ echo $PATH
/home/sandbox/.local/bin:/home/sandbox/.local/share/pnpm:/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games
$ command -v agro          # exit 1, no output
$ agro --version           # exit 127
bash: line 1: agro: command not found
$ node --version; npm --version
v24.22.1
11.19.1
```

| Command (as `sandbox`, no `sudo`) | Exit | Duration (s) | Output (trimmed) |
| --- | --- | --- | --- |
| `npm i --prefix /home/sandbox/.agro-probe @mifune/agro@0.49.0` | 0 | 0.61 | `added 1 package in 461ms` |
| `cd /home/sandbox/.agro-probe && npm audit signatures` | 0 | | `audited 1 package in 0s` / `1 package has a verified registry signature` / `1 package has a verified attestation` |
| `npm view @mifune/agro@0.49.0 dist.integrity` | 0 | | `sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==` |
| `grep -m1 '"integrity"' /home/sandbox/.agro-probe/package-lock.json` | 0 | | `sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==` |
| `/home/sandbox/.agro-probe/node_modules/.bin/agro --version` | 0 | | `0.49.0` |
| `du -sh /home/sandbox/.agro-probe` | 0 | | `568K` |
| `df -h /home/sandbox/.agro-probe` | 0 | | `/dev/sde 1007G 113G 844G 12% /home/sandbox` |

Both installs printed an npm notice: `New major version of npm available! 11.19.1 -> 12.2.3`.

## Recreate check

| Command | Exit | Output |
| --- | --- | --- |
| `docker rm -f agro-probe-agro` | 0 | `agro-probe-agro` |
| `docker rm -f agro-probe-mifunetu` | 0 | `agro-probe-mifunetu` |
| `docker run -d --name agro-probe-agro --user sandbox -v agro-probe-agro-home:/home/sandbox --entrypoint sleep ghcr.io/mifunedev/agro:0.49.0 infinity` | 0 | new container ID |
| `docker run -d --name agro-probe-mifunetu --user sandbox -v agro-probe-mifunetu-home:/home/sandbox --entrypoint sleep ghcr.io/mifunedev/mifunetu:0.49.0 infinity` | 0 | new container ID |
| `docker exec agro-probe-agro /home/sandbox/.agro-probe/node_modules/.bin/agro --version` | 0 | `0.49.0` |
| `docker exec agro-probe-mifunetu /home/sandbox/.agro-probe/node_modules/.bin/agro --version` | 0 | `0.49.0` |

## Nodeless node `debian:bookworm-slim`

| Command | Exit | Duration (s) | Output |
| --- | --- | --- | --- |
| `docker run -d --name agro-probe-nodeless --entrypoint sleep debian:bookworm-slim infinity` | 0 | | container ID |
| `command -v node` (in `agro-probe-nodeless`) | 127 | | none |
| `command -v curl` (in `agro-probe-nodeless`) | 127 | | none |
| `apt-get update -qq && apt-get install -y -qq --no-install-recommends curl ca-certificates` (as root) | 0 | 8.22 | quiet |
| `docker exec agro-probe-nodeless sh -c 'curl -fsSL https://mifune.dev/install.sh \| sh'` | not run | not measured | BLOCKED by a hook, see below |

The brain hook refused the fallback command before it ran:

```
PreToolUse:Bash hook error: BLOCKED by CC Safety Net

Reason: shell execution source cannot be verified safely. Use a literal command string or ask the user to run it manually.

Rule: analysis.dynamic-shell-source

Segment: docker exec agro-probe-nodeless sh -c curl -fsSL https://mifune.dev/install.sh | sh

Do not brute-force variants. Simplify or restructure the command so it can be analyzed, or report the block to the user.
```

The probe did not retry a variant. The exit code and the duration of the fallback are not recorded. Operator decision: criterion 7 is accepted as not measured, because the guard refused the command. No agent retried a variant.

## Cleanup

| Command | Exit |
| --- | --- |
| `docker rm -f -v agro-probe-agro` | 0 |
| `docker rm -f -v agro-probe-mifunetu` | 0 |
| `docker rm -f -v agro-probe-nodeless` | 0 |
| `docker volume rm agro-probe-agro-home` | 0 |
| `docker volume rm agro-probe-mifunetu-home` | 0 |

```
$ docker ps -a --filter name=agro-probe
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
$ docker volume ls --filter name=agro-probe
DRIVER    VOLUME NAME
```

The pulled images stay on the host. The probe touched no other container or volume.

## Findings

- On both images, user `sandbox` installs `@mifune/agro@0.49.0` into a home-volume prefix with no `sudo`. The install takes 1.10 s on the agro image and 0.61 s on the mifunetu image.
- On both images, `npm prefix -g` prints `/home/sandbox/.local`. That directory does not exist in a fresh container, so `df` on it fails. Its parent `/home/sandbox` is the named home volume.
- On both images, the login shell `PATH` starts with `/home/sandbox/.local/bin`.
- On the agro image, the login shell resolves `command -v agro` to `/usr/local/bin/agro`, a symlink to `/opt/agro/dist/agro.js`, version `0.49.0`.
- On the mifunetu image, the login shell does not resolve `agro` (`command -v agro` exits 1).
- On both images, `npm audit signatures` exits 0 and reports a verified registry signature and a verified attestation for the package.
- `npm view @mifune/agro@0.49.0 dist.integrity` matches the `integrity` field in the probe `package-lock.json`.
- The probe `agro --version` exits 0 and prints `0.49.0` on both images after the container is removed and created again on the same home volume.
- Both images run user `sandbox` as uid 1000 in group `docker` (gid 1001).
- `debian:bookworm-slim` has no `node` and no `curl`.
- The fallback `curl -fsSL https://mifune.dev/install.sh | sh` was not measured. A hook blocked it. The operator accepted it as not measured.
- `.agro/scripts/install.sh` documents the invocation `curl -fsSL https://mifune.dev/install.sh | bash` (line 59), not `| sh`.

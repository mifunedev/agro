# US-006 manual review: hand install, update, rollback, and refusals

- Date: 2026-12-14, 03:28 to 03:30 UTC (brain clock).
- Branch: `feat/1752-tiered-nodes`, head `c4f94350a01066aaceed55a9f5fb16b32af75b8f`.
- `BR` means the branch build: `node /home/sandbox/harness/.worktrees/feat/1752-tiered-nodes/.agro/cli/dist/agro.js`. `pnpm run build` in `.agro/cli` exited 0 before the run.
- `BR --version` printed `0.49.0` (exit 0).
- Location: local Docker on the brain sandbox. One docker hand, `tiered-nodes-review`. No cloud provider, no tunnel. Cost: 0 USD.
- `HAND` below means `docker exec --user sandbox agro-hand-tiered-nodes-review bash -lc '<command>'`. Every hand command runs as user `sandbox` in a login shell. Step 1 records why the transcript uses `docker exec` and not `agro shell`.
- The published `@mifune/agro@0.49.0` predates this branch, so its `agro update` is the old updater. Steps 3 to 6 run the branch updater on the hand as `node /tmp/agro-branch.js`. The update targets come from the real npm registry (published 0.48.0 and 0.49.0).

## 0. Read-only Docker check (before any create)

| Command | Exit | Output |
| --- | --- | --- |
| `docker network ls --filter name=agro-hands` | 0 | `3b609a4869cd   agro-hands   bridge    local` |
| `docker ps -a --filter name=agro-hand-tiered-nodes-review` | 0 | header only (no container) |
| `docker volume ls --filter name=agro-hand-tiered-nodes-review` | 0 | header only (no volume) |
| `docker image inspect --format '{{.Id}}' ghcr.io/mifunedev/mifunetu:0.49.0` | 0 | `sha256:6cba5c3a14a8ce028d8762eafc1e5f59fc4d58987ab5ffdf7b8a5fbce89b8805` |
| `BR --version` | 0 | `0.49.0` |

The name was free and the network existed.

## 1. `agro hands create`

```text
$ BR hands create tiered-nodes-review --provider docker
agro hands create: unexpected argument "tiered-nodes-review"
exit=1   duration=0s
```

The verb takes the name only as `--name`. The command created nothing. The same hand (same name, same provider) was then created with `--name`:

```text
$ BR hands create --name tiered-nodes-review --provider docker
name: tiered-nodes-review
status: running
spec: n2
ssh host: agro-hand-tiered-nodes-review
exit=0   duration=4s
```

`agro shell <name> -- <command>` is not available on this branch:

```text
$ BR shell tiered-nodes-review -- cat /home/sandbox/.agro/install-set.json
agro shell: unknown flag "--"
exit=1
```

`BR shell --help` documents only `agro shell [name]`, an interactive shell. The same `unknown flag "--"` exit 1 came back for `agro --version`, `ls -l`, both `test -e` checks, and `docker ps`. The rest of the transcript uses `HAND`.

```text
$ HAND 'cat /home/sandbox/.agro/install-set.json'
{
  "version": "0.49.0",
  "integrity": "sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==",
  "provenance": "https://slsa.dev/provenance/v1",
  "previous": null,
  "baselayerContract": 1
}
exit=0
```

| Command | Exit | Output |
| --- | --- | --- |
| `HAND 'agro --version'` | 0 | `0.49.0` (the brain `BR --version` prints `0.49.0`) |
| `HAND 'command -v agro'` | 0 | `/home/sandbox/.local/bin/agro` |
| `HAND 'ls -l ~/.agro/cli ~/.local/bin/agro'` | 0 | `~/.local/bin/agro -> ../../.agro/cli/current/node_modules/.bin/agro`; `~/.agro/cli`: `0.49.0/`, `current -> 0.49.0` |
| `HAND 'test -e ~/.agro/brain-token'` | 1 | (none) |
| `HAND 'test -e ~/.agro/brain-console-url'` | 1 | (none) |
| `HAND 'docker ps'` | 1 | `failed to connect to the docker API at unix:///var/run/docker.sock; ... dial unix /var/run/docker.sock: connect: no such file or directory` |
| `HAND 'cat /etc/mifunetu-contract'` | 1 | `cat: /etc/mifunetu-contract: No such file or directory` |
| `docker inspect --format '{{json .Mounts}}' agro-hand-tiered-nodes-review` (brain) | 0 | one mount: volume `agro-hand-tiered-nodes-review` at `/home/sandbox`, RW. No `docker.sock`. |

## 2. `agro hands update` (published 0.49.0 updater on the hand)

```text
$ BR hands update tiered-nodes-review
tiered-nodes-review: Warning: Permanently added 'db4b0898f277...' (ED25519) to the list of known hosts.
tiered-nodes-review: agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.
tiered-nodes-review: agro self-upgrade: unexpected argument "--version"
exit=1

$ BR hands update tiered-nodes-review --json
{"hand":"tiered-nodes-review","to":"0.49.0","status":"failed","error":"agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.\nagro self-upgrade: unexpected argument \"--version\""}
exit=1
```

This is the pre-release bootstrap case: the brain verb sends `agro update --version 0.49.0` over SSH, and the published 0.49.0 updater on the hand does not know `--version`. The verb exits 1 and prints the hand error.

```text
$ HAND 'cat /home/sandbox/.agro/install-set.json'
{
  "version": "0.49.0",
  "integrity": "sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==",
  "provenance": "https://slsa.dev/provenance/v1",
  "previous": null,
  "baselayerContract": 1
}
exit=0
$ HAND 'agro --version'
0.49.0
exit=0
$ HAND 'ls ~/.agro/cli'
0.49.0  current
```

## 3. `agro update --version 0.48.0` (branch updater run as `node /tmp/agro-branch.js`)

```text
$ docker cp /home/sandbox/harness/.worktrees/feat/1752-tiered-nodes/.agro/cli/dist/agro.js agro-hand-tiered-nodes-review:/tmp/agro-branch.js
exit=0
$ HAND 'node /tmp/agro-branch.js update --version 0.48.0'
agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.
agro update: staged 0.48.0; verified; upgraded from 0.49.0 to 0.48.0
exit=0
$ HAND 'cat /home/sandbox/.agro/install-set.json'
{
  "version": "0.48.0",
  "integrity": "sha512-FVYGyy03VZdrSyBrnvI3RCRhdJDBOsTHRQiiLgCJznupZAGQlOiYSzNnHi5bUt20djhpsbJGoMLkLYJe1WlfqA==",
  "provenance": "https://slsa.dev/provenance/v1",
  "previous": "0.49.0",
  "baselayerContract": 1
}
exit=0
$ HAND 'agro --version'
0.48.0
exit=0
$ HAND 'ls -l ~/.agro/cli'
drwxr-xr-x 3 sandbox sandbox 4096 Dec 13 20:29 0.48.0
drwxr-xr-x 3 sandbox sandbox 4096 Dec 13 20:28 0.49.0
lrwxrwxrwx 1 sandbox sandbox    6 Dec 13 20:29 current -> 0.48.0
exit=0
```

## 4. `agro update --rollback` (branch updater run as `node /tmp/agro-branch.js`)

```text
$ HAND 'node /tmp/agro-branch.js update --rollback'
agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.
agro update: rolled back from 0.48.0 to 0.49.0
exit=0
$ HAND 'cat /home/sandbox/.agro/install-set.json'
{
  "version": "0.49.0",
  "integrity": "sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==",
  "provenance": "https://slsa.dev/provenance/v1",
  "previous": "0.48.0",
  "baselayerContract": 1
}
exit=0
$ HAND 'agro --version'
0.49.0
exit=0
$ HAND 'ls -l ~/.agro/cli'
0.48.0/  0.49.0/  current -> 0.49.0
exit=0
```

## 5. Failed `agro update --version 9.9.9` (branch updater run as `node /tmp/agro-branch.js`)

```text
$ HAND 'node /tmp/agro-branch.js update --version 9.9.9'
agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.
agro update: npm view @mifune/agro@9.9.9 agro.baselayerContract exited 1 npm error code E404
npm error 404 No match found for version 9.9.9
npm error 404  The requested resource '@mifune/agro@9.9.9' could not be found or you do not have permission to access it.
...
exit=1
$ HAND 'cat /home/sandbox/.agro/install-set.json'
{
  "version": "0.49.0",
  "integrity": "sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==",
  "provenance": "https://slsa.dev/provenance/v1",
  "previous": "0.48.0",
  "baselayerContract": 1
}
exit=0
$ HAND 'agro --version'
0.49.0
exit=0
$ HAND 'ls -l ~/.agro/cli'
0.48.0/  0.49.0/  current -> 0.49.0
exit=0
```

No `9.9.9` directory exists. The update failed at the contract read (`npm view`), before the stage.

## 6. NEEDS-IMAGE refusal (fake-npm run; branch updater run as `node /tmp/agro-branch.js`)

The fake npm wrapper prints `2` for `npm view <pkg> agro.baselayerContract` and passes every other call to `$REAL_NPM`:

```sh
#!/bin/sh
if [ "$1" = "view" ] && [ "$3" = "agro.baselayerContract" ]; then
  echo 2
  exit 0
fi
exec "$REAL_NPM" "$@"
```

```text
$ HAND 'mkdir -p /tmp/fake-npm'
exit=0
$ docker cp /tmp/claude-1000/s/297812996972/scratchpad/fake-npm/npm agro-hand-tiered-nodes-review:/tmp/fake-npm/npm
exit=0
$ HAND 'REAL_NPM=$(command -v npm) PATH=/tmp/fake-npm:$PATH node /tmp/agro-branch.js update --version 0.48.0'
agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.
agro update: NEEDS-IMAGE: agro 0.48.0 needs baselayer contract 2; this node runs 1; nothing changed
next (on the host): agro hands recreate tiered-nodes-review
exit=1
$ HAND 'cat /home/sandbox/.agro/install-set.json'
{
  "version": "0.49.0",
  "integrity": "sha512-y69yeCKIqSd5gEYGvQO5ADPgQBin+anZEkwMI3AxjYNWu5aWH12wUtAC8PInb+HJyMDffUSsJRIuymM6MUIc4A==",
  "provenance": "https://slsa.dev/provenance/v1",
  "previous": "0.48.0",
  "baselayerContract": 1
}
exit=0
$ HAND 'agro --version'
0.49.0
exit=0
$ HAND 'ls -l ~/.agro/cli'
0.48.0/  0.49.0/  current -> 0.49.0
exit=0
```

## 7. Cleanup

```text
$ docker rm -f agro-hand-tiered-nodes-review
agro-hand-tiered-nodes-review
exit=0
$ docker ps -a --filter name=agro-hand-tiered-nodes-review
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
exit=0
$ docker volume ls --filter name=agro-hand-tiered-nodes-review
DRIVER    VOLUME NAME
local     agro-hand-tiered-nodes-review
exit=0
```

The run created one container and one volume. The container is removed. The volume `agro-hand-tiered-nodes-review` stays by operator decision. This decision overrides the volume half of US-006 criterion 3. `agro hands destroy` was not used, because on a docker hand it also deletes the volume. No other container or volume was touched.

## Observed

- `BR hands create tiered-nodes-review --provider docker` exits 1 with `unexpected argument`. The verb takes the name as `--name`.
- `agro shell <hand> -- <command>` exits 1 with `unknown flag "--"`. US-002 criterion 1 names this form. The transcript proves the same fact with `docker exec ... bash -lc 'agro --version'`.
- A fresh docker hand runs `agro` 0.49.0 from `~/.local/bin/agro -> ~/.agro/cli/current`, with `current -> 0.49.0`. This matches the brain version.
- `install-set.json` on the fresh hand holds `version`, `integrity`, `provenance`, `previous` (null), and `baselayerContract` (1).
- The hand has no `brain-token`, no `brain-console-url`, no Docker socket mount, and `docker ps` as `sandbox` exits 1.
- The mifunetu 0.49.0 image has no `/etc/mifunetu-contract`. The updater reports contract 1 for the node.
- `BR hands update` against the published 0.49.0 updater exits 1 with `agro self-upgrade: unexpected argument "--version"`. The hand stays at 0.49.0.
- The branch updater staged, verified, and swapped to 0.48.0, kept the 0.49.0 directory, and set `previous` to `0.49.0`.
- `--rollback` swapped back to 0.49.0 and swapped `version` and `previous`.
- `--version 9.9.9` exited 1 at the `npm view` contract read, created no directory, and left 0.49.0 live.
- With the fake npm, the NEEDS-IMAGE refusal printed `next (on the host): agro hands recreate tiered-nodes-review`, exited 1, and changed nothing.
- Every branch updater run prints `agro: warning: /etc/agro/sandbox is missing; ... Upgrade the sandbox image.` on the mifunetu hand.

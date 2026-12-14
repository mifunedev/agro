# P2-US-003 evidence: the tier banner

Story P2-US-003 of task tier-model (issue #1757). Date: 2026-12-14.
Execution location: the sandbox, against the host Docker daemon through the socket.
Each resource that this story created has the prefix `p2tm-003` or the tag
`p2tm-mifunetu:003`. The story did not touch `agro-sbx-local`, its volume, or
any resource in `pre-docker.txt`.

Each block shows the exact command, its combined stdout and stderr, and its
exit code (`# exit N`).

## Build

The release workflow builds the `mifunetu` stage from the repository root
context (`.github/workflows/release.yml:113-115`). The local build uses the same
context. The local daemon uses the legacy builder, which rejects
`COPY --chmod`, so the stage copies the file and sets the mode with `chmod 0644`
in the next `RUN`.

```console
$ docker image ls --filter reference='p2tm-mifunetu*' --format '{{.Repository}}:{{.Tag}}'

# exit 0
$ docker ps -a --filter name=p2tm-003 --format '{{.Names}}'

# exit 0
$ docker build --target mifunetu -t p2tm-mifunetu:003 -f .devcontainer/Dockerfile .
...
Successfully built d9fdaf5a65b3
Successfully tagged p2tm-mifunetu:003
# exit 0
```

## Sandbox tier login banners

With `SANDBOX_VOLUME`, zsh login shell:

```console
$ docker run --rm --network none -e SANDBOX_NAME=p2tm-003 -e SANDBOX_VOLUME=p2tm-003 p2tm-mifunetu:003 zsh -il -c true
name: p2tm-003
tier: sandbox
volume: p2tm-003 → /home/sandbox (persists across recreate)
next: npm i -g @mifune/agro
# exit 0
```

With `SANDBOX_VOLUME`, bash login shell:

```console
$ docker run --rm --network none -e SANDBOX_NAME=p2tm-003 -e SANDBOX_VOLUME=p2tm-003 p2tm-mifunetu:003 bash -il -c true
bash: cannot set terminal process group (-1): Inappropriate ioctl for device
bash: no job control in this shell
name: p2tm-003
tier: sandbox
volume: p2tm-003 → /home/sandbox (persists across recreate)
next: npm i -g @mifune/agro
# exit 0
```

Without `SANDBOX_VOLUME`:

```console
$ docker run --rm --network none -e SANDBOX_NAME=p2tm-003 p2tm-mifunetu:003 zsh -il -c true
name: p2tm-003
tier: sandbox
volume: unknown → /home/sandbox
next: npm i -g @mifune/agro
# exit 0
```

Without `SANDBOX_NAME`, the name comes from the hostname:

```console
$ docker run --rm --network none --hostname p2tm-003-host p2tm-mifunetu:003 zsh -il -c true
name: p2tm-003-host
tier: sandbox
volume: unknown → /home/sandbox
next: npm i -g @mifune/agro
# exit 0
```

A non-interactive login shell prints no banner, so `mifunetu-smoke.sh`, which
reads the stdout of `bash -lc`, stays unchanged:

```console
$ docker run --rm --network none -e SANDBOX_NAME=p2tm-003 -e SANDBOX_VOLUME=p2tm-003 p2tm-mifunetu:003 bash -lc 'echo non-interactive'
non-interactive
# exit 0
```

## Failed `npm i -g @mifune/agro` (criterion 11), round 0, superseded

This run failed criterion 11: npm wrote its cache outside the prefix. See
§ Repair round 1 for the fix and the passing run.

```console
$ docker ps -a --filter name=p2tm-003 --format '{{.Names}}'

# exit 0
$ docker run -d --init --network none --name p2tm-003-npm -e SANDBOX_NAME=p2tm-003 -e SANDBOX_VOLUME=p2tm-003 p2tm-mifunetu:003 sleep infinity
eed2da9f593cb3129cc6bcc160e30e96d3649bc080dc231045d0c8beb3cfcb2a
# exit 0
$ docker diff p2tm-003-npm
C /usr
C /usr/sbin
A /usr/sbin/docker-init
# exit 0
$ docker exec --user sandbox p2tm-003-npm bash -lc 'npm i -g @mifune/agro'
npm error code EAI_AGAIN
npm error syscall getaddrinfo
npm error errno EAI_AGAIN
npm error request to https://registry.npmjs.org/@mifune%2fagro failed, reason: getaddrinfo EAI_AGAIN registry.npmjs.org
npm error A complete log of this run can be found in: /home/sandbox/.npm/_logs/2026-12-14T06_28_03_837Z-debug-0.log
# exit 1
$ docker diff p2tm-003-npm
C /home
C /home/sandbox
A /home/sandbox/.local
A /home/sandbox/.local/lib
A /home/sandbox/.npm
A /home/sandbox/.npm/_logs
A /home/sandbox/.npm/_logs/2026-12-14T06_28_03_837Z-debug-0.log
A /home/sandbox/.npm/_update-notifier-last-checked
C /usr
C /usr/sbin
A /usr/sbin/docker-init
# exit 0
$ docker exec --user sandbox p2tm-003-npm bash -lc 'npm config get prefix; npm config get cache; ls -la /home/sandbox/.local 2>&1; command -v agro || echo "agro: absent"'
/home/sandbox/.local
/home/sandbox/.npm
total 12
drwxr-xr-x 3 sandbox sandbox 4096 Dec 13 23:28 .
drwx------ 1 sandbox sandbox 4096 Dec 13 23:28 ..
drwxr-xr-x 2 sandbox sandbox 4096 Dec 13 23:28 lib
agro: absent
# exit 0
$ docker exec --user sandbox p2tm-003-npm zsh -il -c true
name: p2tm-003
tier: sandbox
volume: p2tm-003 → /home/sandbox (persists across recreate)
next: npm i -g @mifune/agro
# exit 0
```

Result: the install exits 1. The only install write is the empty directory
`/home/sandbox/.local/lib` in the prefix. npm also writes its debug log and its
update-notifier stamp to its cache `/home/sandbox/.npm`, outside the prefix and
inside `/home/sandbox`. Nothing outside `/home/sandbox` changes (`/usr/sbin/docker-init`
is the `--init` mount and exists before the install). `agro` stays absent, and the
next login banner prints the tier `sandbox` and the install step.

## sshd accepts an empty `SetEnv` value

A host-mode hand has no `SANDBOX_NETWORK`, so the start script writes
`SANDBOX_NETWORK=` with an empty value into `agro.conf`.

```console
$ /usr/sbin/sshd -T -f /tmp/p2tm-003-sshd/c | grep -i setenv
setenv SANDBOX_NAME=alpha
setenv SANDBOX_VOLUME=agro-hand-alpha
setenv SANDBOX_NETWORK=
# exit 0
```

## Cleanup

```console
$ docker rm -f p2tm-003-npm
p2tm-003-npm
# exit 0
$ docker image rm p2tm-mifunetu:003
Untagged: p2tm-mifunetu:003
Deleted: sha256:d9fdaf5a65b3d6c501bd0a087cd32d70f21a8f68fbb090cd1a8cf5f6af71021e
...
# exit 0
$ docker ps -a --filter name=p2tm-003 --format '{{.Names}}'

# exit 0
$ docker image ls --filter reference='p2tm-mifunetu*' --format '{{.Repository}}:{{.Tag}}'

# exit 0
$ rm -rf /tmp/p2tm-003-sshd /tmp/p2tm-003-build.log
# exit 0
```

## Repair round 1

Date: 2026-12-14. Same execution location and resource prefix as above.

### R1: npm writes only inside its prefix (criterion 11)

The `mifunetu` stage now sets `NPM_CONFIG_CACHE="$NPM_USER_PREFIX/share/npm-cache"`
and `NPM_CONFIG_UPDATE_NOTIFIER=false`. npm keeps its debug logs in
`<cache>/_logs`, so both the cache and the logs land in the prefix
`/home/sandbox/.local`. The snapshot covers every path on the root filesystem
except `/proc`, `/sys`, `/dev`, and `/tmp` (the snapshot files live in `/tmp`).

```console
$ docker images p2tm-mifunetu
IMAGE   ID             DISK USAGE   CONTENT SIZE   EXTRA
# exit 0
$ docker ps -a --filter name=p2tm --format '{{.Names}}'

# exit 0
$ docker build --target mifunetu -t p2tm-mifunetu:003 -f .devcontainer/Dockerfile .
...
Successfully built aff9119ba9db
Successfully tagged p2tm-mifunetu:003
# exit 0
$ docker run -d --name p2tm-003-npm --network none -e SANDBOX_NAME=p2tm-003 -e SANDBOX_VOLUME=p2tm-003 p2tm-mifunetu:003 sleep infinity
# exit 0
$ docker exec -u root p2tm-003-npm sh -c 'touch /tmp/p2tm-mark && find / -xdev \( -path /proc -o -path /sys -o -path /dev -o -path /tmp \) -prune -o -print | sort > /tmp/before.txt; wc -l < /tmp/before.txt'
22054
# exit 0
$ docker exec p2tm-003-npm npm i -g @mifune/agro
npm error code EAI_AGAIN
npm error syscall getaddrinfo
npm error errno EAI_AGAIN
npm error request to https://registry.npmjs.org/@mifune%2fagro failed, reason: getaddrinfo EAI_AGAIN registry.npmjs.org
npm error A complete log of this run can be found in: /home/sandbox/.local/share/npm-cache/_logs/2026-12-14T06_36_20_068Z-debug-0.log
# exit 1
$ docker exec -u root p2tm-003-npm sh -c 'find / -xdev \( -path /proc -o -path /sys -o -path /dev -o -path /tmp \) -prune -o -print | sort > /tmp/after.txt; echo "new paths:"; comm -13 /tmp/before.txt /tmp/after.txt; echo "removed paths:"; comm -23 /tmp/before.txt /tmp/after.txt; echo "new or modified since mark (excluding dirs):"; find / -xdev \( -path /proc -o -path /sys -o -path /dev -o -path /tmp \) -prune -o ! -type d -newer /tmp/p2tm-mark -print'
new paths:
/home/sandbox/.local
/home/sandbox/.local/lib
/home/sandbox/.local/share
/home/sandbox/.local/share/npm-cache
/home/sandbox/.local/share/npm-cache/_logs
/home/sandbox/.local/share/npm-cache/_logs/2026-12-14T06_36_20_068Z-debug-0.log
removed paths:
new or modified since mark (excluding dirs):
/home/sandbox/.local/share/npm-cache/_logs/2026-12-14T06_36_20_068Z-debug-0.log
# exit 0
$ docker exec -u root p2tm-003-npm sh -c 'comm -13 /tmp/before.txt /tmp/after.txt | grep -Ev "^/home/sandbox/\.local(/|$)" | wc -l'
0
# exit 0
$ docker exec p2tm-003-npm zsh -il -c true
name: p2tm-003
tier: sandbox
volume: p2tm-003 → /home/sandbox (persists across recreate)
next: npm i -g @mifune/agro
# exit 0
$ docker exec p2tm-003-npm bash -il -c true
bash: cannot set terminal process group (-1): Inappropriate ioctl for device
bash: no job control in this shell
name: p2tm-003
tier: sandbox
volume: p2tm-003 → /home/sandbox (persists across recreate)
next: npm i -g @mifune/agro
# exit 0
```

Result: the install exits 1. Every new path is `/home/sandbox/.local` or under it.
No file outside the prefix is new or modified, and no path is removed. No
`~/.npm` and no `_update-notifier-last-checked` appear. The next zsh and bash
login banners print the tier `sandbox` and the install step.

### R2: the banner is silent on an agro image

The `agro` image is built from `mifunetu` and has `/etc/agro/sandbox`. The tier
banner now returns before it prints when `$MIFUNETU_ROOT/etc/agro/sandbox`
exists, so `.agro/install/banner.sh` stays the only banner on an agro image.
Unit test: `tier-banner.test.ts` › "prints nothing on an agro image node with
/etc/agro/sandbox". Live check on the same container:

```console
$ docker exec -u root p2tm-003-npm sh -c 'mkdir -p /etc/agro && touch /etc/agro/sandbox'
# exit 0
$ docker exec p2tm-003-npm zsh -il -c 'echo end-of-login'
end-of-login
# exit 0
```

### R3: CI shellcheck covers the banner

`.github/workflows/ci-harness.yml` boot-lint now runs shellcheck on
`.devcontainer/mifunetu/*.sh`. The banner is a sourced profile fragment with no
shebang, so it carries the directive `# shellcheck shell=sh` (SC2148 otherwise).

```console
$ shellcheck -S warning .devcontainer/*.sh .devcontainer/mifunetu/*.sh
# exit 0
$ hadolint --config .hadolint.yaml --failure-threshold warning .devcontainer/Dockerfile
.devcontainer/Dockerfile:79 SC2016 info: Expressions don't expand in single quotes, use double quotes for that.
# exit 0
```

### Cleanup

```console
$ docker rm -f p2tm-003-npm
p2tm-003-npm
# exit 0
$ docker rmi p2tm-mifunetu:003
Untagged: p2tm-mifunetu:003
Deleted: sha256:aff9119ba9db6407f0b3ad33808a551785e59d1bf5f54ad93ea706dd4bb1eff3
...
# exit 0
$ docker ps -a --filter name=p2tm --format '{{.Names}}'

# exit 0
$ docker images p2tm-mifunetu --format '{{.Repository}}:{{.Tag}}'

# exit 0
$ docker volume ls --filter name=p2tm -q

# exit 0
$ docker network ls --filter name=p2tm -q

# exit 0
```

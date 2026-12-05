# Manual review: the Tailscale install script against the live stable channel

- Date: 2026-12-05.
- Live stable version observed: `1.106.4` (`TarballsVersion` from `https://pkgs.tailscale.com/stable/?mode=json`).
- Script source: `.agro/cli/src/lib/tools/catalog.ts`, `tailscale` entry, `installArgv[2]`, at commit `5ee3cec8efa3e0ca40d93b1d92c6cc3380e7354f`.
- Location: host with Docker, local. Every install step runs in a throwaway `ubuntu:24.04` container started with `--rm`.
- Architecture: `amd64`.

## Setup

Prerequisites: a checkout of the branch, installed `.agro/cli/node_modules`, Docker. Runs on the host. Scratch directory: `/tmp/claude-1000/s/465169372859/scratchpad/us002`.

1. Render the install script from the catalog. The command bundles the catalog with esbuild, imports it, and writes `installArgv[2]` to a file.

   ```bash
   cd .agro/cli
   S=/tmp/claude-1000/s/465169372859/scratchpad/us002
   ./node_modules/.bin/esbuild src/lib/tools/catalog.ts --bundle --platform=node --format=esm --outfile=$S/catalog.mjs --log-level=warning
   node -e 'import("'$S'/catalog.mjs").then(m=>{const a=m.findTool("tailscale").installArgv;process.stdout.write(a[2]+"\n")})' > $S/tailscale-install.sh
   wc -l $S/tailscale-install.sh && bash -n $S/tailscale-install.sh && echo syntax-ok
   ```

   Output:

   ```text
   37 /tmp/claude-1000/s/465169372859/scratchpad/us002/tailscale-install.sh
   syntax-ok
   ```

   Exit status: 0. `sha256sum` of the rendered script: `0f0051314b79214a9c86e123acef3e34e35695cc66522239663e271938d415d3`.

2. Write two `curl` shims. `curl-log` logs each request and then runs the real `curl`. `curl-badjson` answers the `?mode=json` URL with a `TarballsVersion` that is not a version and passes other URLs to the real `curl`.

   `curl-log`:

   ```sh
   #!/bin/sh
   echo "curl $*" >> /tmp/h/curl.log
   exec /usr/bin/curl "$@"
   ```

   `curl-badjson`:

   ```sh
   #!/bin/sh
   for a in "$@"; do
     case "$a" in
       *'?mode=json') printf '{"TarballsVersion": "latest"}\n'; exit 0 ;;
     esac
   done
   exec /usr/bin/curl "$@"
   ```

3. Write the container driver `review.sh`. It installs only `curl ca-certificates` with apt-get. It runs the rendered script as the non-root user `ubuntu` (uid 1000) with `env -i HOME=/tmp/h NPM_USER_PREFIX=/tmp/h/.local` and `bash -lc "$script"`, the same argv shape as the catalog. Runs a, b, and c share one container, so the state of run a carries into runs b and c.

   ```bash
   #!/bin/bash
   set -u
   apt-get update -qq >/dev/null && apt-get install -y -qq --no-install-recommends curl ca-certificates >/dev/null 2>&1 || exit 90
   mkdir -p /tmp/h/shim-log/ /tmp/h/shim-bad && chown -R 1000:1000 /tmp/h
   install -m 0755 /work/curl-log /tmp/h/shim-log/curl
   install -m 0755 /work/curl-badjson /tmp/h/shim-bad/curl
   script="$(cat /work/tailscale-install.sh)"
   as_user() { setpriv --reuid=1000 --regid=1000 --init-groups env -i HOME=/tmp/h NPM_USER_PREFIX=/tmp/h/.local PATH="$1" bash -lc "$script"; }
   base=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
   echo "== whoami: $(setpriv --reuid=1000 --regid=1000 --init-groups id -un)"
   echo "== live TarballsVersion"
   curl -fsSL 'https://pkgs.tailscale.com/stable/?mode=json' | grep -o '"TarballsVersion"[^,]*'
   echo "== a. first run"
   as_user /tmp/h/shim-log:$base; echo "exit=$?"
   echo "== a. curl requests in first run"; cat /tmp/h/curl.log; : > /tmp/h/curl.log
   echo "== a. installed binaries"; ls -l /tmp/h/.local/bin
   echo "== a. tailscale --version"; /tmp/h/.local/bin/tailscale --version; echo "exit=$?"
   echo "== b. second run"
   as_user /tmp/h/shim-log:$base; echo "exit=$?"
   echo "== b. curl requests in second run"; cat /tmp/h/curl.log
   echo "== c. refusal with shim curl"
   as_user /tmp/h/shim-bad:$base; echo "exit=$?"
   echo "== daemon check"; ps -eo comm | grep -c '^tailscaled$' || true
   ```

## Run

Command, on the host:

```bash
S=/tmp/claude-1000/s/465169372859/scratchpad/us002
docker run --rm --name us002-tailscale-review -v $S:/work:ro ubuntu:24.04 bash /work/review.sh > $S/run.log 2>&1; echo "docker exit=$?"
```

Exit status: `docker exit=0`. The image pull lines are trimmed from the output below.

### Live version

```text
== whoami: ubuntu
== live TarballsVersion
"TarballsVersion": "1.106.4"
```

### A. The first run installs the latest stable version

```text
== a. first run
/tmp/tmp.xtXM8TADEB/tailscale_1.106.4_amd64.tgz: OK
exit=0
== a. curl requests in first run
curl -fsSL https://pkgs.tailscale.com/stable/?mode=json
curl -fsSL https://pkgs.tailscale.com/stable/tailscale_1.106.4_amd64.tgz -o /tmp/tmp.xtXM8TADEB/tailscale_1.106.4_amd64.tgz
curl -fsSL https://pkgs.tailscale.com/stable/tailscale_1.106.4_amd64.tgz.sha256
== a. installed binaries
total 77204
-rwxr-xr-x 1 ubuntu ubuntu 34493716 Dec  5 02:23 tailscale
-rwxr-xr-x 1 ubuntu ubuntu 44557429 Dec  5 02:23 tailscaled
== a. tailscale --version
1.106.4
  tailscale commit: 88274021ae9e516526b3ff9271d37a89bcb7c73a
  long version: 1.106.4-t88274021a-g0d21e28df
  other commit: 0d21e28dfbf45e3042587de678b97878e77b00bc
  go version: go1.27.4 (tailscale/go ee69129234)
exit=0
```

The script exits 0. It downloads the `1.106.4` tarball and its `.sha256`, and `sha256sum -c` reports `OK`. The first line of `tailscale --version` is `1.106.4`. That value equals the live `TarballsVersion`.

### B. The second run downloads nothing

```text
== b. second run
tailscale 1.106.4 is the latest stable
exit=0
== b. curl requests in second run
curl -fsSL https://pkgs.tailscale.com/stable/?mode=json
```

The script exits 0 and prints `tailscale 1.106.4 is the latest stable`. The only request is the version lookup. The script requests no tarball and no checksum.

### C. Failure path: the version does not resolve

```text
== c. refusal with shim curl
could not resolve the latest stable Tailscale version from https://pkgs.tailscale.com/stable/?mode=json
exit=1
```

The script exits 1. The stderr line names `https://pkgs.tailscale.com/stable/?mode=json`.

### Daemon check

```text
== daemon check
0
```

No `tailscaled` process runs in the container. The run never starts `tailscaled` and never runs `tailscale up`.

## Cleanup

1. Confirm that no container remains. Runs on the host.

   ```bash
   docker ps -a --filter name=us002-tailscale-review -q | wc -l
   ```

   Output: `0`. Exit status: 0. `--rm` removed the container.

2. Remove the `ubuntu:24.04` image that the run pulled. No container uses the image.

   ```bash
   docker ps -a --filter ancestor=ubuntu:24.04 -q | wc -l
   docker image rm ubuntu:24.04
   ```

   Output:

   ```text
   0
   Untagged: ubuntu:24.04
   Deleted: sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391
   ```

   Exit status: 0.

## Result

- The first run installs `tailscale` and `tailscaled` `1.106.4` into `/tmp/h/.local/bin`. `tailscale --version` prints `1.106.4`.
- The second run downloads nothing and reports the current version.
- An unresolved `TarballsVersion` stops the script with exit 1 and names the JSON URL.
- The host gets no Tailscale binary. No daemon starts. The container and the pulled image are removed.

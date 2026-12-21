# US-004 Manual Review Evidence: `agro harness` Pi Roam End-to-End in a Fresh Sandbox

Date: 2026-12-21
Branch: `feat/1825-pi-roam`
Container base image: `node:24.22.1-trixie-slim@sha256:43b9ba1142b8dcf33fa8f922ca1be85714adc444e0586c7cf7726daaeabc1bea` (reused from local cache with `--pull=never`; no other image pulled)
OS / Arch: `Debian GNU/Linux 13 (trixie)` (`Linux 6.12.115 x86_64`)
User: `uid=1000(sandbox) gid=1000(sandbox)` with `HOME=/home/sandbox`, `PATH="/home/sandbox/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"`, and no API keys, tokens, or `.env` files.

## Summary

| Check | Command | Exit Code | Result |
|---|---|---|---|
| Build task-branch CLI | `pnpm run build:harness` | `0` | Produced `.agro/cli/dist/agro.js` (`456.8kb`) |
| Fresh state | `command -v pi-roam` | `1` | Not installed |
| Install via task-branch CLI | `agro harness install pi-roam` | `0` | Installed Pi Roam `202612211633`; `command -v pi-roam` -> `/home/sandbox/.local/bin/pi-roam` |
| Status JSON | `agro harness status pi-roam --json` | `0` | `"installed": true`, `"location": "sandbox"` |
| Port `8799` free before start | `ss -tlnp \| grep ':8799'` | `1` | Port `8799` free |
| Start Pi Roam | `pi-roam` | `0` | Self-daemonized on `127.0.0.1:8799` (owner sign-in token redacted) |
| Verify listening socket | `ss -tlnp` | `0` | `LISTEN 0 0 127.0.0.1:8799` (`node-MainThread`, pid `3606`) |
| Check Pi Roam status | `pi-roam status` | `0` | `running`, port `8799`, version `1.10.0` |
| Stop Pi Roam | `pi-roam stop` | `0` | `stopped`; `ss -tlnp \| grep ':8799'` exited `1` |
| Uninstall via task-branch CLI | `agro harness uninstall pi-roam` | `0` | Removed `/home/sandbox/.local/bin/pi-roam` and `/home/sandbox/.local/share/pi/install`; fresh shell `command -v pi-roam` exited `1`; `agro harness status pi-roam --json` reports `"installed": false` |
| State preservation | `test -d ~/.local/share/pi/pis/default && test -f ~/.config/pi/server/marker.txt` | `0` | Both `/home/sandbox/.local/share/pi/pis` and `/home/sandbox/.config/pi/server` intact |
| Cleanup & host git state | `docker rm -f`, `docker rmi`, `git status --porcelain` | `0` | Container and cached image removed (`6.1G` free on `/`); zero modified tracked files |

---

## 1. Build Task-Branch CLI

Command (host, `/home/exedev/.agro/workspaces/harness/.worktrees/feat/pi-roam-spec`):
```bash
pnpm run build:harness
```
Exit code: `0`

Output excerpt:
```text
> @mifune/agro@0.48.0 build
> node build.mjs

  dist/agro.js  456.8kb

⚡ Done in 40ms
```

---

## 2. Fresh Sandbox Container Setup & Pre-Install Check

Commands (host):
```bash
docker run -d --pull=never --name pi-roam-review \
  node@sha256:43b9ba1142b8dcf33fa8f922ca1be85714adc444e0586c7cf7726daaeabc1bea sleep 3600
docker exec pi-roam-review bash -c '
  apt-get update -qq &&
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends curl ca-certificates iproute2 procps lsof >/dev/null &&
  rm -rf /var/lib/apt/lists/* &&
  userdel -r node 2>/dev/null || true &&
  useradd -m -u 1000 -s /bin/bash sandbox &&
  install -d -o sandbox -g sandbox /home/sandbox/.local /home/sandbox/.local/bin /home/sandbox/.local/share &&
  chown -R sandbox:sandbox /home/sandbox/.local &&
  mkdir -p /etc/agro && touch /etc/agro/sandbox
'
docker cp .agro/cli/dist/agro.js pi-roam-review:/usr/local/lib/agro.js
docker exec pi-roam-review bash -c '
  printf "#!/bin/sh\nexec node /usr/local/lib/agro.js \"\$@\"\n" > /usr/local/bin/agro &&
  chmod +x /usr/local/bin/agro
'
```
Exit code: `0`

Identity and environment inside container as `sandbox` (`HOME=/home/sandbox`, `PATH="/home/sandbox/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"`):
```text
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox)
Linux 75ce7a35ec7a 6.12.115 #1 SMP Tue Nov  3 05:28:18 UTC 2026 x86_64 GNU/Linux
PRETTY_NAME="Debian GNU/Linux 13 (trixie)"
NAME="Debian GNU/Linux"
VERSION="13 (trixie)"
HOME=/home/sandbox
HOSTNAME=75ce7a35ec7a
NODE_VERSION=24.22.1
PATH=/home/sandbox/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
PWD=/home/sandbox
SHLVL=1
YARN_VERSION=1.22.22
_=/usr/bin/env
```

Pre-install check:
```bash
command -v pi-roam
```
Output: *(empty)*
Exit code: `1`

---

## 3. Install via Task-Branch CLI & Status JSON

Note: `agro` requires an AGRO-equipped repo (a `.agro` directory in `cwd` or an ancestor), so `/home/sandbox/workspace/.agro` was created and all `agro` commands ran from `/home/sandbox/workspace`.

Command:
```bash
mkdir -p /home/sandbox/workspace/.agro && cd /home/sandbox/workspace
agro harness install pi-roam
```
Exit code: `0`

Output:
```text
installing Pi Roam into the sandbox…
System          linux-x64 - Debian GNU/Linux 13 (trixie) on x64
Pi Roam         not installed
Machine agent   not installed
Latest build    202612211633 - Node v26.15.1 - pi-env 1.10.0-build.202612211633

Downloading pi-roam-202612211633.tar.gz
Downloading node-v26.15.1-esbuild-0.28.2-linux-x64-atomic-5d56a4356945d72d0279f4c3.tar.gz
Downloading pi-env-1.10.0-build.202612211633-android-arm64.tar.gz
Downloading pi-env-1.10.0-build.202612211633-android-x64.tar.gz
Downloading pi-env-1.10.0-build.202612211633-darwin-arm64.tar.gz
Downloading pi-env-1.10.0-build.202612211633-darwin-x64.tar.gz
Downloading pi-env-1.10.0-build.202612211633-linux-arm64.tar.gz
Downloading pi-env-1.10.0-build.202612211633-linux-x64.tar.gz
Downloading pi-env-1.10.0-build.202612211633-windows-arm64.tar.gz
Downloading pi-env-1.10.0-build.202612211633-windows-x64.tar.gz
Unpacking node-v26.15.1-esbuild-0.28.2-linux-x64-atomic-5d56a4356945d72d0279f4c3
Unpacking pi-env 1.10.0-build.202612211633 for android-arm64
Unpacking pi-env 1.10.0-build.202612211633 for android-x64
Unpacking pi-env 1.10.0-build.202612211633 for darwin-arm64
Unpacking pi-env 1.10.0-build.202612211633 for darwin-x64
Unpacking pi-env 1.10.0-build.202612211633 for linux-arm64
Unpacking pi-env 1.10.0-build.202612211633 for linux-x64
Unpacking pi-env 1.10.0-build.202612211633 for windows-arm64
Unpacking pi-env 1.10.0-build.202612211633 for windows-x64
Unpacking Pi Roam 202612211633
Pi Roam 202612211633 is installed in /home/sandbox/.local/share/pi/install.
Upgrade it later with: curl -fsSL https://pi.dev/roam/install.sh | sh

Start Pi Roam with: pi-roam
pi-roam: installed — see https://github.com/mifunedev/agro/blob/main/docs/harnesses/pi-roam.md for authentication
```

Command:
```bash
command -v pi-roam
```
Exit code: `0`
```text
/home/sandbox/.local/bin/pi-roam
```

Command:
```bash
agro harness status pi-roam --json
```
Exit code: `0`
```json
{
  "id": "pi-roam",
  "title": "Pi Roam",
  "binary": "pi-roam",
  "kind": "installable",
  "installed": true,
  "location": "sandbox",
  "docs": "https://github.com/mifunedev/agro/blob/main/docs/harnesses/pi-roam.md"
}
```

---

## 4. Runtime Lifecycle (`pi-roam`, `ss -tlnp`, `pi-roam status`, `pi-roam stop`)

Check port `8799` is free before starting:
```bash
ss -tlnp | grep ':8799'
```
Output: *(empty)*
Exit code: `1`

Start Pi Roam:
```bash
pi-roam
```
Exit code: `0`
```text
starting: taking staged data
starting: building and reading the plugins
starting: loading the plugins
starting: listening
Pi Roam on /home/sandbox/.local/share/pi/pis/default, port 8799. Open http://127.0.0.1:8799/_pi-roam/sign-in/owner/#<redacted>
```

Verify listening socket:
```bash
ss -tlnp
```
Exit code: `0`
```text
State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
LISTEN 0      0          127.0.0.1:8799      0.0.0.0:*    users:(("node-MainThread",pid=3606,fd=30))
```

Check Pi Roam status:
```bash
pi-roam status
```
Exit code: `0`
```text
running
  data directory  /home/sandbox/.local/share/pi/pis/default
  port            8799
  pid             3606
  supervisor      3595
  workers         none
  version         1.10.0
  started         2026-12-21T19:45:17.079Z
```

Stop Pi Roam:
```bash
pi-roam stop
```
Exit code: `0`
```text
stopped
```

Confirm port `8799` is no longer listening:
```bash
ss -tlnp | grep ':8799'
```
Output: *(empty)*
Exit code: `1`

```bash
ss -tlnp
```
Exit code: `0`
```text
State Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
```

---

## 5. State Directories & Uninstall via Task-Branch CLI

Inspect state directories before uninstall:
```bash
ls -la /home/sandbox/.local/share/pi/pis
```
Exit code: `0`
```text
total 16
drwx------ 4 sandbox sandbox 4096 Dec 21 19:45 .
drwxr-xr-x 4 sandbox sandbox 4096 Dec 21 19:45 ..
drwx------ 2 sandbox sandbox 4096 Dec 21 19:45 .default.secrets-key-b7003cb629d348a5bc4466bf9cd27eb88d95255784e919700749c201c232c74e
drwx------ 6 sandbox sandbox 4096 Dec 21 19:45 default
```

`/home/sandbox/.config/pi/server` was not created by `pi-roam`, so it was created with a marker file to verify preservation:
```bash
mkdir -p /home/sandbox/.config/pi/server
touch /home/sandbox/.config/pi/server/marker.txt
ls -la /home/sandbox/.config/pi/server
```
Exit code: `0`
```text
total 8
drwxr-xr-x 2 sandbox sandbox 4096 Dec 21 19:45 .
drwxr-xr-x 3 sandbox sandbox 4096 Dec 21 19:45 ..
-rw-r--r-- 1 sandbox sandbox    0 Dec 21 19:45 marker.txt
```

Uninstall via task-branch CLI:
```bash
agro harness uninstall pi-roam
```
Exit code: `0`
```text
removing Pi Roam from /home/sandbox/.local…
pi-roam: removed from /home/sandbox/.local
```

Post-uninstall verification (in a fresh shell so bash's command hash table is empty):
```bash
command -v pi-roam
```
Output: *(empty)*
Exit code: `1`

```bash
test ! -e /home/sandbox/.local/bin/pi-roam && echo "BIN_REMOVED:yes"
test ! -e /home/sandbox/.local/share/pi/install && echo "INSTALL_REMOVED:yes"
test -d /home/sandbox/.local/share/pi/pis/default && echo "PIS_PRESERVED:yes"
test -f /home/sandbox/.config/pi/server/marker.txt && echo "CONFIG_SERVER_PRESERVED:yes"
```
Exit code: `0`
```text
BIN_REMOVED:yes
INSTALL_REMOVED:yes
PIS_PRESERVED:yes
CONFIG_SERVER_PRESERVED:yes
```

```bash
agro harness status pi-roam --json
```
Exit code: `0`
```json
{
  "id": "pi-roam",
  "title": "Pi Roam",
  "binary": "pi-roam",
  "kind": "installable",
  "installed": false,
  "location": "sandbox",
  "docs": "https://github.com/mifunedev/agro/blob/main/docs/harnesses/pi-roam.md"
}
```

---

## 6. Host Cleanup & Workspace Verification

Commands (host):
```bash
docker rm -f pi-roam-review
docker rmi node@sha256:43b9ba1142b8dcf33fa8f922ca1be85714adc444e0586c7cf7726daaeabc1bea
docker ps -a
docker images
df -h /
git status --porcelain
```
Exit code: `0`

Output:
```text
pi-roam-review
Untagged: node@sha256:43b9ba1142b8dcf33fa8f922ca1be85714adc444e0586c7cf7726daaeabc1bea
Deleted: sha256:43b9ba1142b8dcf33fa8f922ca1be85714adc444e0586c7cf7726daaeabc1bea

CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES

IMAGE   ID             DISK USAGE   CONTENT SIZE   EXTRA

Filesystem      Size  Used Avail Use% Mounted on
/dev/vda         25G   18G  6.1G  74% /
```

`git status --porcelain` (before adding this evidence file): *(empty — zero modified tracked files)*.

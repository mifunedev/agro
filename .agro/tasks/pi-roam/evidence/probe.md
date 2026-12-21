# US-001 Probe Evidence: Pi Roam in a Fresh Debian Trixie Sandbox Container

Date: 2026-12-21
Container base image: `node:24.22.1-trixie-slim@sha256:43b9ba1142b8dcf33fa8f922ca1be85714adc444e0586c7cf7726daaeabc1bea` (exact AGRO `.devcontainer/Dockerfile` base)
OS / Arch: `Debian GNU/Linux 13 (trixie)` (`linux-x64`, `Linux 6.12.115 x86_64`)
User: `uid=1000(sandbox) gid=1000(sandbox)` with `PATH="/home/sandbox/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"` and no API keys, tokens, or `.env` files.

## Summary of Measured Facts

| Property | Measured Value |
|---|---|
| Upstream build probed | Pi Roam `202612211633` (CLI version `1.10.0`, bundled Node `v26.15.1`, `pi-env` `1.10.0-build.202612211633`) |
| Binary path (`command -v pi-roam`) | `/home/sandbox/.local/bin/pi-roam` -> `/home/sandbox/.local/share/pi/install/current/bin/pi-roam` -> `/home/sandbox/.local/share/pi/install/pi-roam/202612211633/bin/pi-roam` |
| `pi-roam --version` | stdout: `1.10.0`, stderr: empty, exit `0` |
| CI version regex (`sandbox-compatibility.yml`) | **PASS** — `grep -Eq '(^|[^[:alnum:]])v?[0-9]+([.][0-9]+)+([^[:alnum:]]|$)'` exits `0` (no workflow change required in US-002) |
| Default bind address & port | `127.0.0.1:8799` for the default Pi (`default`); other named Pis take a free port on `127.0.0.1` at first start and keep it (`--port <n>` overrides) |
| Daemon vs. foreground | **Self-daemonizes by default**: `pi-roam` (and `pi-roam start`) forks a background supervisor (`dist/supervisor.js`) + server (`dist/pi-roam.js server`), prints the port and owner sign-in URL, and exits `0`. `pi-roam server` runs in the foreground. |
| Lifecycle commands | Start (bg): `pi-roam` / `pi-roam start`; Start (fg): `pi-roam server`; Status: `pi-roam status` (exit `0` running / `1` stopped); List: `pi-roam list`; Paths: `pi-roam paths`; Restart: `pi-roam restart`; Stop: `pi-roam stop` |
| Skill discovery (`.agents/skills/` vs `.pi/skills/`) | **Reads BOTH**: project `<folder>/.pi/skills` + `<dir>/.agents/skills` walked up to the `.git` root; user `~/.config/pi/skills` + `~/.agents/skills` (verified in `plugins/prompt/skills-found.ts:93-106`) |
| Radius enrollment with `--no-enroll` | **Skipped**: installer prints `Machine agent   not installed`; no `/home/sandbox/.config/pi` created |
| Disk usage (`/home/sandbox/.local/share/pi/install`) | `520M` total (`309M` `pi-roam`, `161M` `node`, `51M` `pi-env`) |
| Custom `{{prefix}}` / `XDG_DATA_HOME` behavior | `install.sh` honors `XDG_DATA_HOME` (line 515: `$XDG_DATA_HOME/pi/install`), but hardcodes `bin_dir="$HOME/.local/bin"` (line 1094). When `{{prefix}}` differs from `$HOME/.local`, US-002 `installArgv` must link `{{prefix}}/bin/pi-roam` -> `{{prefix}}/share/pi/install/current/bin/pi-roam`. |
| Uninstall preservation | `--uninstall --yes` exits `0`, removes `/home/sandbox/.local/bin/pi-roam` (`command -v pi-roam` exits `1`) and `/home/sandbox/.local/share/pi/install`, and preserves `/home/sandbox/.local/share/pi/pis` and `/home/sandbox/.config/pi/server`. |

---

## 1. Environment Setup (Credential-Free Debian Trixie Container)

Command (host):
```bash
docker run -d --name pi-roam-probe \
  node:24.22.1-trixie-slim@sha256:43b9ba1142b8dcf33fa8f922ca1be85714adc444e0586c7cf7726daaeabc1bea sleep 3600
docker exec pi-roam-probe bash -c '
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends curl ca-certificates iproute2 procps lsof >/dev/null
  rm -rf /var/lib/apt/lists/*
  userdel -r node 2>/dev/null || true
  useradd -m -u 1000 -s /bin/bash sandbox
  install -d -o sandbox -g sandbox /home/sandbox/.local/bin /home/sandbox/.local/share
  chown -R sandbox:sandbox /home/sandbox/.local
'
```
Exit code: `0`

```text
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox)
Linux 44a5226b776c 6.12.115 #1 SMP Tue Nov  3 05:28:18 UTC 2026 x86_64 GNU/Linux
PRETTY_NAME="Debian GNU/Linux 13 (trixie)"
NAME="Debian GNU/Linux"
VERSION_ID="13"
VERSION="13 (trixie)"
```

Environment inside container as `sandbox` (`env | sort`):
```text
HOME=/home/sandbox
HOSTNAME=44a5226b776c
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

## 2. Non-Interactive Install (`--yes --no-enroll`)

Command:
```bash
curl -fsSL https://pi.dev/roam/install.sh | XDG_DATA_HOME="/home/sandbox/.local/share" sh -s -- --yes --no-enroll
```
Exit code: `0`

Output:
```text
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
```

Confirmation of skipped Radius enrollment:
- Installer reported `Machine agent   not installed` and did not invoke `pi-env` enrollment or contact `radius.pi.dev`.
- Post-install directory check: `/home/sandbox/.config/pi` did not exist.

---

## 3. Binary Path, Symlink, and `install.sh` Prefix Behavior

Commands:
```bash
command -v pi-roam
ls -la /home/sandbox/.local/bin/pi-roam
readlink -f /home/sandbox/.local/bin/pi-roam
```
Output (all exit `0`):
```text
/home/sandbox/.local/bin/pi-roam
lrwxrwxrwx 1 sandbox sandbox 57 Dec 21 19:35 /home/sandbox/.local/bin/pi-roam -> /home/sandbox/.local/share/pi/install/current/bin/pi-roam
/home/sandbox/.local/share/pi/install/pi-roam/202612211633/bin/pi-roam
```

Inspection of `https://pi.dev/roam/install.sh` (`grep -nE "XDG_DATA_HOME|XDG_CONFIG_HOME|bin_dir"`):
```text
514:    case "${XDG_DATA_HOME:-}" in
515:      /*) printf '%s/pi/install' "$XDG_DATA_HOME" ;;
527:    case "${XDG_DATA_HOME:-}" in
528:      /*) printf '%s/pi/pis' "$XDG_DATA_HOME" ;;
538:    case "${XDG_CONFIG_HOME:-}" in
539:      /*) printf '%s/pi/server' "$XDG_CONFIG_HOME" ;;
1094:  bin_dir="$HOME/.local/bin"
1177:  link_over "$bin_dir/pi-roam" "$(own_link_target pi-roam)"
```
Finding: `install.sh` respects `XDG_DATA_HOME` for the install tree (`$XDG_DATA_HOME/pi/install`), but always writes the launcher symlink to `$HOME/.local/bin/pi-roam`. When AGRO resolves a custom `{{prefix}}` different from `$HOME/.local` (e.g., `agro harness install pi-roam --host --path <dir>`), `installArgv` must ensure `{{prefix}}/bin/pi-roam` points to `{{prefix}}/share/pi/install/current/bin/pi-roam`.

---

## 4. Version Output and CI Regex Check

Commands:
```bash
pi-roam --version >/tmp/ver.out 2>/tmp/ver.err
echo "VERSION_EXIT:$?"
cat /tmp/ver.out
cat /tmp/ver.err
grep -Eq '(^|[^[:alnum:]])v?[0-9]+([.][0-9]+)+([^[:alnum:]]|$)' /tmp/ver.out
echo "REGEX_EXIT:$?"
```
Output:
```text
VERSION_EXIT:0
--- STDOUT ---
1.10.0
--- STDERR ---
(empty)
--- REGEX TEST ---
REGEX_EXIT:0
```

---

## 5. Help Output, Default Bind/Port, Daemon Behavior, and Lifecycle Commands

### `pi-roam --help` (exit `0`)
```text
Usage: pi-roam [command] [--pi <name> | --dir <path>] [--port <n>] [--wait <s>] [--json]
               [--from <folder> | --radius] [--device <id>]

A Pi (--pi <name>; without it the Pi named "default") keeps its files where this system puts each kind: its config
(pi.json, plugins/), its data, its log and its cache. On macOS its config is in ~/.config/pi/server/<name>, the rest
in ~/Library (Application Support/Pi/pis/<name>, Logs/Pi/pis/<name>, Caches/Pi/pis/<name>); on Linux its config in
pi/server/<name> of XDG_CONFIG_HOME, the rest in pi/pis/<name> of XDG_DATA_HOME, XDG_STATE_HOME and XDG_CACHE_HOME
(by default ~/.config, ~/.local/share, ~/.local/state, ~/.cache). Every Pi also loads the plugins of plugins/ in the
config's family folder (~/.config/pi on macOS, pi of XDG_CONFIG_HOME on Linux); of two with one name, its own.
pi-roam paths says where. --dir keeps all of a Pi in one directory, its plugins too.

Commands:
  (none)     Start the Pi's server in the background unless it runs; print its port and, with a sign-in plugin, an
             owner link (also: start)
  server     Run the Pi's server in the foreground
  status     Say whether the Pi's server runs: its port, pid, supervisor, data directory, version and start time
  stop       Stop the Pi's server; returns once it is gone
  restart    Stop, then start in the background
  apply      Build the plugins changed since the server started or last applied, and roll them out to it and its workers
  list       The Pis on this machine and their state
  paths      Where the Pi keeps its files: config, its plugin roots (its own first), data, state (its log), cache
  config [check] [--json]
  plugin new|check|off|on|list|install|remove|update|retry|check-updates|sources
  restore
  migrate [--dry-run]

Options:
  --pi <name>   The Pi of that name (lower case letters, digits, - and _); "default" is the default Pi
  --dir <path>  A Pi in any directory
  --port <n>    The port for this start (also restore's), on 127.0.0.1 (0: a free one). Without it a Pi listens on its own port:
                8799 for the default Pi, else a free one taken at its first start and kept
  --wait <s>    For stop and restart: how long the server gets to stop before it is killed (at least 1; default 10)
  --json        For paths, list, plugin check, plugin list, plugin check-updates and plugin sources: print JSON
  --version     Print Pi Roam's version
  --help        Print this help
```

### Start, Socket/Process Inspection, Status, List, Paths, Restart, and Stop

Note: On an initial start attempt before `chown -R sandbox:sandbox /home/sandbox/.local`, `pi-roam` exited `1` with `EACCES: permission denied, mkdir '/home/sandbox/.local/state'`, confirming `pi-roam` creates `~/.local/state/pi/pis/default` on first start. After fixing `/home/sandbox/.local` ownership to `sandbox:sandbox` (matching a real AGRO sandbox):

```bash
timeout 30 pi-roam
```
Exit code: `0` (returned immediately after spawning background supervisor + server)
```text
starting: opening the store
starting: building and reading the plugins
starting: loading the plugins
starting: listening
Pi Roam on /home/sandbox/.local/share/pi/pis/default, port 8799. Open http://127.0.0.1:8799/_pi-roam/sign-in/owner/#<redacted-ephemeral-token>
```

```bash
ss -tlnp
```
Exit code: `0`
```text
State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
LISTEN 0      0          127.0.0.1:8799      0.0.0.0:*    users:(("node-MainThread",pid=3695,fd=30))
```

```bash
lsof -iTCP -sTCP:LISTEN -nP
```
Exit code: `0`
```text
COMMAND    PID    USER FD   TYPE   DEVICE SIZE/OFF NODE NAME
node-Main 3695 sandbox 30u  IPv4 90617888      0t0  TCP 127.0.0.1:8799 (LISTEN)
```

```bash
ps -ef | grep -E "pi-roam|node" | grep -v grep
```
Exit code: `0`
```text
sandbox     3684       1  1 19:35 ?        00:00:00 .../node .../dist/supervisor.js /home/sandbox/.local/share/pi/pis/default /home/sandbox/.local/state/pi/pis/default .../dist/pi-roam.js server
sandbox     3695    3684 75 19:35 ?        00:00:01 .../node .../dist/pi-roam.js server
sandbox     3707    3695 59 19:35 ?        00:00:01 .../bin/esbuild --service=0.28.2 --ping
```

```bash
pi-roam status
```
Exit code: `0`
```text
running
  data directory  /home/sandbox/.local/share/pi/pis/default
  port            8799
  pid             3695
  supervisor      3684
  workers         none
  version         1.10.0
  started         2026-12-21T19:35:35.329Z
```

```bash
pi-roam list
```
Exit code: `0`
```text
default  running  8799  /home/sandbox/.local/share/pi/pis/default
```

```bash
pi-roam paths
```
Exit code: `0`
```text
config   /home/sandbox/.config/pi/server/default
plugins  /home/sandbox/.config/pi/server/default/plugins
plugins  /home/sandbox/.config/pi/plugins
data     /home/sandbox/.local/share/pi/pis/default
state    /home/sandbox/.local/state/pi/pis/default
cache    /home/sandbox/.cache/pi/pis/default
log      /home/sandbox/.local/state/pi/pis/default/logs/server.log
sources  /home/sandbox/.local/share/pi/pis/default/plugin-sources
copies   /home/sandbox/.local/share/pi/pis/default/plugin-copies
```

```bash
pi-roam restart
```
Exit code: `0`
```text
stopped
starting: building and reading the plugins
starting: loading the plugins
Pi Roam on /home/sandbox/.local/share/pi/pis/default, port 8799. Open http://127.0.0.1:8799/_pi-roam/sign-in/owner/#<redacted-ephemeral-token>
```

```bash
pi-roam stop
```
Exit code: `0`
```text
stopped
```

```bash
pi-roam status
```
Exit code: `1`
```text
not running
  data directory  /home/sandbox/.local/share/pi/pis/default
```

```bash
ss -tlnp
```
Exit code: `0`
```text
State Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
```
(No listening sockets remain after `pi-roam stop`.)

---

## 6. Skill Discovery (`.agents/skills/` vs `.pi/skills/`)

Command:
```bash
sed -n '85,115p' /home/sandbox/.local/share/pi/install/current/node_modules/@earendil-works/pi-roam/plugins/prompt/skills-found.ts
```
Exit code: `0`

Output:
```ts
/**
 * A skills folder: its full path, its switch, and which loose `.md` files count in it: pi's own folders count those
 * right in it (`top`), the `.agents` convention's those below its top (`below`).
 */
type Root = { readonly path: string; readonly source: SkillSource; readonly loose: "top" | "below" };

/** The skills folders at `at`, in pi's order (see the file's head). */
async function rootsOf({ env, home, folder }: Where, context: Context): Promise<readonly Root[]> {
	const join = async (parts: string[]) => answered(await env.joinPath(parts, context));
	const userAgents = await join([home, ".agents", "skills"]);
	const walked = await Promise.all(
		(await upToGitRoot(env, folder, context)).map((above) => join([above, ".agents", "skills"])),
	);
	return [
		{ path: await join([folder, ".pi", "skills"]), source: "project", loose: "top" },
		...walked
			.filter((path) => path !== userAgents)
			.map((path) => ({ path, source: "project", loose: "below" }) as const),
		{ path: await join([home, ".config", "pi", "skills"]), source: "user", loose: "top" },
		{ path: userAgents, source: "user", loose: "below" },
	];
}
```
Finding: Pi Roam discovers skills from **both** `.pi/skills/` and `.agents/skills/`:
- Project scope: `<working-folder>/.pi/skills` and `.agents/skills` from `<working-folder>` up to the nearest `.git` root (matching AGRO's `.agents/skills/` canonical symlink layout).
- User scope: `~/.config/pi/skills` and `~/.agents/skills`.

---

## 7. Disk Usage

Commands:
```bash
du -sh /home/sandbox/.local/share/pi/install
du -sh /home/sandbox/.local/share/pi/install/*
```
Exit code: `0`

Output:
```text
520M	/home/sandbox/.local/share/pi/install
0	/home/sandbox/.local/share/pi/install/current
161M	/home/sandbox/.local/share/pi/install/node
51M	/home/sandbox/.local/share/pi/install/pi-env
309M	/home/sandbox/.local/share/pi/install/pi-roam
```

---

## 8. Uninstall and State Preservation

State before uninstall:
- `/home/sandbox/.local/share/pi/pis` existed (created by `pi-roam` on first start, containing `default/`).
- `/home/sandbox/.config/pi/server` did not yet exist (created manually with a marker file to test uninstall preservation).

Commands:
```bash
touch /home/sandbox/.local/share/pi/pis/probe-marker.txt
mkdir -p /home/sandbox/.config/pi/server
touch /home/sandbox/.config/pi/server/probe-marker.txt
curl -fsSL https://pi.dev/roam/install.sh | XDG_DATA_HOME="/home/sandbox/.local/share" sh -s -- --uninstall --yes
```
Exit code: `0`

Output:
```text
System          linux-x64 - Debian GNU/Linux 13 (trixie) on x64
Pi Roam         build 202612211633, not running
Machine agent   not installed
Latest build    202612211633 - Node v26.15.1 - pi-env 1.10.0-build.202612211633

Pi Roam was uninstalled from /home/sandbox/.local/share/pi/install.
Your Pis' data is kept in ~/.local/share/pi/pis
and their settings in ~/.config/pi/server.
```

Post-uninstall verification commands:
```bash
command -v pi-roam; echo "CMDV_AFTER_UNINSTALL_EXIT:$?"
test ! -e /home/sandbox/.local/bin/pi-roam && echo "BIN_REMOVED:yes"
test ! -e /home/sandbox/.local/share/pi/install && echo "INSTALL_DIR_REMOVED:yes"
test -f /home/sandbox/.local/share/pi/pis/probe-marker.txt && echo "PIS_PRESERVED:yes"
test -f /home/sandbox/.config/pi/server/probe-marker.txt && echo "CONFIG_SERVER_PRESERVED:yes"
```
Output:
```text
CMDV_AFTER_UNINSTALL_EXIT:1
BIN_REMOVED:yes
INSTALL_DIR_REMOVED:yes
PIS_PRESERVED:yes
CONFIG_SERVER_PRESERVED:yes
```

---

## 9. Cleanup

Command (host):
```bash
docker rm -f pi-roam-probe
df -h /
```
Exit code: `0` (`pi-roam-probe` removed; `/` at `5.8G` free with `node:24.22.1-trixie-slim` cached for US-004).

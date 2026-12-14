# Phase 2 probe: the baselayer as every tier (P2-US-001)

Story P2-US-001 of task tier-model (issue #1757). Date: 2026-12-13.
Execution location: the sandbox, against the host Docker daemon through the socket.
Every resource that the probe created has the prefix `p2tm-001` or the name
`agro-sbx-p2tm-001`. The probe never touched `agro-sbx-local`, its volume
`agro-sbx-local_workspace`, or any resource in
`.agro/tasks/tier-model/evidence/pre-docker.txt`.

Each command below is the exact argv (shell-quoted with `printf %q`), its
combined stdout and stderr, and its exit code (`# exit N`).

## Findings

| # | Criterion | Result |
|---|---|---|
| 1 | Image digest | `ghcr.io/mifunedev/mifunetu@sha256:da289481cee553204ebaa408cc30685b3c999670914d68db0a4f4e0995aabd4a` (image ID `sha256:6baace4f8a15…`, tag `0.50.0`). Brain image: `ghcr.io/mifunedev/agro@sha256:f0de8d825d19bb4259bbcdc31e6eac0f6e7810004a8f0854eda4dfb7d2f5ffc1`. |
| 2 | `--init`, after the shell exits | PID 1 is `/sbin/docker-init -- sleep infinity`. Herdr is not installed in `mifunetu:0.50.0` (`command -v herdr` prints nothing), so `pgrep -a herdr` exits 1 with no output. After the login shell exited, `tmux ls` exits 0 and lists `p2tm-001-probe`. The tmux server (PID 30) has PPID 1. |
| 3 | sudo and groups | `/etc/sudoers.d/sandbox` (mode `0440`, `root:root`) contains `sandbox ALL=(ALL) ALL`: sudo with a password. The password of `sandbox` is locked (`passwd -S` prints `L`), so `sudo -n true` exits 1 (`a password is required`). `id sandbox` prints `uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),1001(docker)`. |
| 4 | Offline `agro --version` | With `--network none` (only `lo`), `/home/sandbox/.agro/cli/current/node_modules/.bin/agro --version` prints `0.50.0` and exits 0. A login `zsh` resolves `agro` to `/home/sandbox/.local/bin/agro` and also exits 0. No line `/etc/agro/sandbox is missing` appeared. |
| 5 | Brain home copy under `mifunetu` | The copy of a seeded `agro:0.50.0` brain home mounts cleanly: `id` prints uid 1000 with group `docker`, each entry is owned by `sandbox:sandbox`, the home is writable, and `python3` from `~/.local` resolves. **`agro --version` exits 127 (`command not found: agro`).** The brain image ships the CLI at `/usr/local/bin/agro` (resolves to `/opt/agro/dist/agro.js`). The brain home has no `~/.agro/cli` and no `~/.local/bin/agro`. The ADR #1756 Decision 11 assumption "the old home volume works under `mifunetu` without a change" holds for ownership and shells, and fails for the CLI: the migration must install the CLI into the home (Phase 1 `installSteps`) before `agro` resolves. Also, `~/harness` in a seeded brain home is a copy from `/opt/agro-seed` without `.git`. |
| 6 | Commands, exits, cleanup | Each command below records its exit code. The cleanup table lists each removal. The final `docker ps -a` and `docker volume ls` filters for `p2tm` print nothing. |

## Preliminary tool check (before the log)

```console
$ docker run --rm --network none ghcr.io/mifunedev/mifunetu:0.50.0 bash -c 'for b in zsh tmux herdr sudo node npm pgrep agro; do printf "%s: %s\n" $b "$(command -v $b)"; done; cat /etc/mifunetu-contract'
zsh: /usr/bin/zsh
tmux: /usr/bin/tmux
herdr: 
sudo: /usr/bin/sudo
node: /usr/local/bin/node
npm: /usr/local/bin/npm
pgrep: /usr/bin/pgrep
agro: 
1
# exit 0
```

## Log

Section map: "Pre-checks" are the zero-cost read-only checks before the first
create. "C1" is criterion 1. "C2/C3 init container" holds criterion 2 (the login
shell that starts tmux and exits, then `pgrep -a herdr` and `tmux ls` from new
execs) and criterion 3 (the sudoers file, `sudo -n`, `id sandbox`). Each later
section names its criterion. The default exec user of `mifunetu` is `sandbox`,
so the first read of `/etc/sudoers.d/sandbox` was denied; the probe read it
again with `--user 0`.

### Pre-checks

```console
$ docker ps -a --filter name=p2tm-001 --format \{\{.Names\}\}

# exit 0
```

```console
$ docker volume ls --filter name=p2tm-001 --format \{\{.Name\}\}

# exit 0
```


### C1 image digest

```console
$ docker image inspect --format \{\{json\ .RepoDigests\}\} ghcr.io/mifunedev/mifunetu:0.50.0
["ghcr.io/mifunedev/mifunetu@sha256:da289481cee553204ebaa408cc30685b3c999670914d68db0a4f4e0995aabd4a"]
# exit 0
```

```console
$ docker image inspect --format \{\{.Id\}\} ghcr.io/mifunedev/mifunetu:0.50.0
sha256:6baace4f8a15d9f7d9fd95a6796562733fdc6b84288dbb9773eb5e11463370a6
# exit 0
```

```console
$ docker image inspect --format \{\{json\ .RepoDigests\}\} ghcr.io/mifunedev/agro:0.50.0
["ghcr.io/mifunedev/agro@sha256:f0de8d825d19bb4259bbcdc31e6eac0f6e7810004a8f0854eda4dfb7d2f5ffc1"]
# exit 0
```


### C2/C3 init container

```console
$ docker run -d --init --name p2tm-001-init ghcr.io/mifunedev/mifunetu:0.50.0 sleep infinity
3e148242357df277ae50c558a8924ca95daa35ca62316a063778dda5dd9264db
# exit 0
```

```console
$ docker exec p2tm-001-init cat /proc/1/cmdline
/sbin/docker-init -- sleep infinity 
# exit 0
```

```console
$ docker exec p2tm-001-init ps -o pid,user,args -p 1
    PID USER     COMMAND
      1 sandbox  /sbin/docker-init -- sleep infinity
# exit 0
```

```console
$ docker exec --user sandbox p2tm-001-init zsh -lc id\;\ command\ -v\ tmux\;\ command\ -v\ herdr\ \|\|\ echo\ \"herdr:\ not\ installed\"\;\ tmux\ new-session\ -d\ -s\ p2tm-001-probe\ \"sleep\ infinity\"\;\ echo\ \"tmux\ new-session\ exit\ \$\?\"\;\ tmux\ ls\;\ exit\ 0
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),1001(docker)
/usr/bin/tmux
herdr: not installed
tmux new-session exit 0
p2tm-001-probe: 1 windows (created Sun Dec 13 23:11:14 2026)
# exit 0
```

```console
$ docker exec --user sandbox p2tm-001-init pgrep -a herdr

# exit 1
```

```console
$ docker exec --user sandbox p2tm-001-init tmux ls
p2tm-001-probe: 1 windows (created Sun Dec 13 23:11:14 2026)
# exit 0
```

```console
$ docker exec --user sandbox p2tm-001-init pgrep -a tmux
30 tmux new-session -d -s p2tm-001-probe sleep infinity
# exit 0
```

```console
$ docker exec p2tm-001-init ps -eo pid,ppid,user,args
    PID    PPID USER     COMMAND
      1       0 sandbox  /sbin/docker-init -- sleep infinity
      7       1 sandbox  sleep infinity
     30       1 sandbox  tmux new-session -d -s p2tm-001-probe sleep infinity
     31      30 sandbox  sleep infinity
     51       0 sandbox  ps -eo pid,ppid,user,args
# exit 0
```

```console
$ docker exec p2tm-001-init ls -l /etc/sudoers.d/sandbox
-r--r----- 1 root root 22 Dec 13 21:32 /etc/sudoers.d/sandbox
# exit 0
```

```console
$ docker exec p2tm-001-init cat /etc/sudoers.d/sandbox
cat: /etc/sudoers.d/sandbox: Permission denied
# exit 1
```

```console
$ docker exec --user sandbox p2tm-001-init sudo -n true
sudo: a password is required
# exit 1
```

```console
$ docker exec p2tm-001-init id sandbox
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),1001(docker)
# exit 0
```

```console
$ docker exec p2tm-001-init getent group docker
docker:x:1001:sandbox
# exit 0
```

```console
$ docker exec p2tm-001-init cat /etc/mifunetu-contract
1
# exit 0
```

```console
$ docker exec --user 0 p2tm-001-init cat /etc/sudoers.d/sandbox
sandbox ALL=(ALL) ALL
# exit 0
```

```console
$ docker exec --user 0 p2tm-001-init sudo -l -U sandbox
Matching Defaults entries for sandbox on 3e148242357d:
    env_reset, mail_badpass, secure_path=/usr/local/sbin\:/usr/local/bin\:/usr/sbin\:/usr/bin\:/sbin\:/bin, use_pty

User sandbox may run the following commands on 3e148242357d:
    (ALL) ALL
# exit 0
```

```console
$ docker exec --user 0 p2tm-001-init passwd -S sandbox
sandbox L 2026-12-14 0 99999 7 -1
# exit 0
```


### C4 offline agro --version

```console
$ docker volume ls --filter name=p2tm-001-home --format \{\{.Name\}\}

# exit 0
```

```console
$ docker volume create p2tm-001-home
p2tm-001-home
# exit 0
```

```console
$ docker run --rm -v p2tm-001-home:/home/sandbox ghcr.io/mifunedev/mifunetu:0.50.0 bash -lc set\ -e\;\ mkdir\ -p\ /home/sandbox/.agro/cli/0.50.0\;\ npm\ i\ --prefix\ /home/sandbox/.agro/cli/0.50.0\ --save-exact\ @mifune/agro@0.50.0\ 2\>\&1\ \|\ tail\ -n\ 5\;\ ln\ -sfn\ 0.50.0\ /home/sandbox/.agro/cli/current\;\ mkdir\ -p\ /home/sandbox/.local/bin\;\ ln\ -sfn\ ../../.agro/cli/current/node_modules/.bin/agro\ /home/sandbox/.local/bin/agro\;\ ls\ -l\ /home/sandbox/.agro/cli\ /home/sandbox/.local/bin/agro\ /home/sandbox/.agro/cli/current/node_modules/.bin/agro
npm notice
npm notice New major version of npm available! 11.19.1 -> 12.2.3
npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3
npm notice To update run: npm install -g npm@12.2.3
npm notice
lrwxrwxrwx 1 sandbox sandbox   28 Dec 13 23:11 /home/sandbox/.agro/cli/current/node_modules/.bin/agro -> ../@mifune/agro/dist/agro.js
lrwxrwxrwx 1 sandbox sandbox   46 Dec 13 23:11 /home/sandbox/.local/bin/agro -> ../../.agro/cli/current/node_modules/.bin/agro

/home/sandbox/.agro/cli:
total 4
drwxr-xr-x 3 sandbox sandbox 4096 Dec 13 23:11 0.50.0
lrwxrwxrwx 1 sandbox sandbox    6 Dec 13 23:11 current -> 0.50.0
# exit 0
```

```console
$ docker run --rm --network none -v p2tm-001-home:/home/sandbox ghcr.io/mifunedev/mifunetu:0.50.0 /home/sandbox/.agro/cli/current/node_modules/.bin/agro --version
0.50.0
# exit 0
```

```console
$ docker run --rm --network none -v p2tm-001-home:/home/sandbox ghcr.io/mifunedev/mifunetu:0.50.0 zsh -lc command\ -v\ agro\;\ agro\ --version
/home/sandbox/.local/bin/agro
0.50.0
# exit 0
```

```console
$ docker run --rm --network none -v p2tm-001-home:/home/sandbox ghcr.io/mifunedev/mifunetu:0.50.0 ip -o link
1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00
# exit 0
```


### C5 brain home copy

```console
$ docker ps -a --filter name=agro-sbx-p2tm-001 --format \{\{.Names\}\}

# exit 0
```

```console
$ docker volume ls --filter name=agro-sbx-p2tm-001 --format \{\{.Name\}\}

# exit 0
```

```console
$ docker run -d --init --name agro-sbx-p2tm-001 -v agro-sbx-p2tm-001_workspace:/home/sandbox -e SANDBOX_NAME=agro-sbx-p2tm-001 -e TZ=America/Los_Angeles --entrypoint /usr/local/bin/sandbox-main.sh ghcr.io/mifunedev/agro:0.50.0
0f34fce9f5b4110eecd1529d4a32b6e65c7c08ac82137a0536d6e6517a72c4a4
# exit 0
```

A poll loop (`docker exec agro-sbx-p2tm-001 test -f /run/agro/bootstrap.ready`, every 5 s) found the readiness file at poll 2.

```console
$ docker exec agro-sbx-p2tm-001 ls -l /run/agro/bootstrap.ready
-rw-r--r-- 1 root root 0 Dec 13 22:11 /run/agro/bootstrap.ready
# exit 0
```

```console
$ docker logs --tail 50 agro-sbx-p2tm-001
[entrypoint] no checkout bind at /home/sandbox/harness — seeding from /opt/agro-seed
[entrypoint] seeded control plane into /home/sandbox/harness from /opt/agro-seed
passwd: password changed.
[entrypoint] WARNING: SANDBOX_PASSWORD is not set; the sandbox password is locked. Run: agro secret set SANDBOX_PASSWORD
[entrypoint] repairing sandbox home mount ownership as 1000:1000
Providers OK: .agents/.claude skills -> .agro/skills (vendored pack present)
[provision-python] ensuring managed Python 3.13 in /home/sandbox/.local/share/uv/python
warning: The `--default` option is experimental and may change without warning. Pass `--preview-features python-install-default` to disable this warning
Python 3.13 is already installed
[provision-python] installing kernel packages: ipykernel
Using Python 3.13.18 environment at: /home/sandbox/.local/share/agro/kernel
Checked 1 package in 34ms
[provision-python] OK  python=/home/sandbox/.local/share/uv/python/cpython-3.13-linux-x86_64-gnu/bin/python3.13
[provision-python] OK  kernel=/home/sandbox/.local/share/agro/kernel/bin/python (ipykernel present)
[entrypoint] langfuse: not configured (langfuse.enabled is not true in agro.json) — nothing written
[entrypoint] attach banner wired into .bashrc
[entrypoint] Slack not configured (or pi missing) — skipping client-slack-pi
[entrypoint] tailscaled start launched; log: /tmp/agro-tailscaled-boot.log

  ┌─────────────────────────────────────────────────┐
  │  First boot detected.                           │
  │  Optional Slack bridge setup:                   │
  │    see docs/integrations/slack.md           │
  │  First command after attaching:                 │
  │    agro tool install herdr   # then run herdr     │
  └─────────────────────────────────────────────────┘
# exit 0
```

```console
$ docker exec agro-sbx-p2tm-001 ls -la /home/sandbox
total 76
drwxr-xr-x 11 sandbox sandbox 4096 Dec 13 22:11 .
drwxr-xr-x  1 root    root    4096 Dec 13 20:33 ..
-rw-r--r--  1 sandbox sandbox  220 Jul 12 09:58 .bash_logout
-rw-r--r--  1 sandbox sandbox 3791 Dec 13 22:11 .bashrc
drwxr-xr-x  4 sandbox sandbox 4096 Dec 13 22:11 .cache
drwxr-xr-x  2 sandbox sandbox 4096 Dec 13 20:32 .config
drwxr-xr-x  3 sandbox sandbox 4096 Dec 13 20:32 .gemini
-rw-rw-r--  1 sandbox sandbox   42 Dec 13 20:32 .gitconfig
drwxr-xr-x  2 sandbox sandbox 4096 Dec 13 20:32 .herdr
drwxr-xr-x  5 sandbox sandbox 4096 Dec 13 22:11 .local
drwxr-xr-x 13 sandbox sandbox 4096 Dec 13 20:32 .oh-my-zsh
-rw-r--r--  1 sandbox sandbox 1154 Dec 13 20:32 .profile
drwx------  2 sandbox sandbox 4096 Dec 13 20:32 .ssh
-rw-r--r--  1 sandbox sandbox 1081 Dec 13 20:32 .tmux.conf
-rw-r--r--  1 sandbox sandbox  347 Dec 13 20:32 .zprofile
-rw-r--r--  1 sandbox sandbox  113 Dec 13 20:32 .zshenv
-rw-r--r--  1 sandbox sandbox 1155 Dec 13 20:32 .zshrc
drwxr-xr-x 13 sandbox sandbox 4096 Dec 13 20:32 harness
drwxr-xr-x  2 sandbox sandbox 4096 Dec 13 20:32 install
# exit 0
```

```console
$ docker exec --user sandbox agro-sbx-p2tm-001 zsh -lc command\ -v\ agro\;\ readlink\ -f\ \"\$\(command\ -v\ agro\)\"\;\ agro\ --version
/usr/local/bin/agro
/opt/agro/dist/agro.js
0.50.0
# exit 0
```

```console
$ docker exec agro-sbx-p2tm-001 id sandbox
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),1001(docker)
# exit 0
```

```console
$ docker stop agro-sbx-p2tm-001
agro-sbx-p2tm-001
# exit 0
```

```console
$ docker volume ls --filter name=p2tm-001-copy --format \{\{.Name\}\}

# exit 0
```

```console
$ docker volume create p2tm-001-copy
p2tm-001-copy
# exit 0
```

```console
$ docker run --rm --user 0 --network none -v agro-sbx-p2tm-001_workspace:/from:ro -v p2tm-001-copy:/to ghcr.io/mifunedev/mifunetu:0.50.0 bash -c cp\ -a\ /from/.\ /to/\ \&\&\ du\ -sh\ /from\ /to
247M	/from
247M	/to
# exit 0
```

```console
$ docker run --rm --user sandbox --network none -v p2tm-001-copy:/home/sandbox ghcr.io/mifunedev/mifunetu:0.50.0 id
uid=1000(sandbox) gid=1000(sandbox) groups=1000(sandbox),1001(docker)
# exit 0
```

```console
$ docker run --rm --user sandbox --network none -v p2tm-001-copy:/home/sandbox ghcr.io/mifunedev/mifunetu:0.50.0 ls -la /home/sandbox
total 76
drwxr-xr-x 11 sandbox sandbox 4096 Dec 13 23:11 .
drwxr-xr-x  1 root    root    4096 Dec 13 21:32 ..
-rw-r--r--  1 sandbox sandbox  220 Jul 12 10:58 .bash_logout
-rw-r--r--  1 sandbox sandbox 3791 Dec 13 23:11 .bashrc
drwxr-xr-x  4 sandbox sandbox 4096 Dec 13 23:11 .cache
drwxr-xr-x  2 sandbox sandbox 4096 Dec 13 21:32 .config
drwxr-xr-x  3 sandbox sandbox 4096 Dec 13 21:32 .gemini
-rw-rw-r--  1 sandbox sandbox   42 Dec 13 21:32 .gitconfig
drwxr-xr-x  2 sandbox sandbox 4096 Dec 13 21:32 .herdr
drwxr-xr-x  5 sandbox sandbox 4096 Dec 13 23:11 .local
drwxr-xr-x 13 sandbox sandbox 4096 Dec 13 21:32 .oh-my-zsh
-rw-r--r--  1 sandbox sandbox 1154 Dec 13 21:32 .profile
drwx------  2 sandbox sandbox 4096 Dec 13 21:32 .ssh
-rw-r--r--  1 sandbox sandbox 1081 Dec 13 21:32 .tmux.conf
-rw-r--r--  1 sandbox sandbox  347 Dec 13 21:32 .zprofile
-rw-r--r--  1 sandbox sandbox  113 Dec 13 21:32 .zshenv
-rw-r--r--  1 sandbox sandbox 1155 Dec 13 21:32 .zshrc
drwxr-xr-x 13 sandbox sandbox 4096 Dec 13 21:32 harness
drwxr-xr-x  2 sandbox sandbox 4096 Dec 13 21:32 install
# exit 0
```

```console
$ docker run --rm --user sandbox --network none -v p2tm-001-copy:/home/sandbox ghcr.io/mifunedev/mifunetu:0.50.0 zsh -lc echo\ \"PATH=\$PATH\"\;\ command\ -v\ agro\;\ echo\ \"command\ -v\ exit\ \$\?\"\;\ agro\ --version
PATH=/home/sandbox/.local/bin:/home/sandbox/.local/share/pnpm:/home/sandbox/.local/bin:/home/sandbox/.local/share/pnpm:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
command -v exit 1
zsh:1: command not found: agro
# exit 127
```

```console
$ docker run --rm --user sandbox --network none -v p2tm-001-copy:/home/sandbox ghcr.io/mifunedev/mifunetu:0.50.0 bash -lc command\ -v\ agro\;\ agro\ --version
bash: line 1: agro: command not found
# exit 127
```

```console
$ docker run --rm --user sandbox --network none -v p2tm-001-copy:/home/sandbox ghcr.io/mifunedev/mifunetu:0.50.0 bash -c ls\ -la\ /home/sandbox/.local/bin\;\ ls\ /home/sandbox/.agro\ 2\>\&1\;\ ls\ /usr/local/bin/agro\ 2\>\&1
total 20
drwxr-xr-x 2 sandbox sandbox 4096 Dec 13 21:32 .
drwxr-xr-x 5 sandbox sandbox 4096 Dec 13 23:11 ..
lrwxrwxrwx 1 sandbox sandbox   81 Dec 13 21:32 python -> /home/sandbox/.local/share/uv/python/cpython-3.13-linux-x86_64-gnu/bin/python3.13
lrwxrwxrwx 1 sandbox sandbox   81 Dec 13 21:32 python3 -> /home/sandbox/.local/share/uv/python/cpython-3.13-linux-x86_64-gnu/bin/python3.13
lrwxrwxrwx 1 sandbox sandbox   81 Dec 13 21:32 python3.13 -> /home/sandbox/.local/share/uv/python/cpython-3.13-linux-x86_64-gnu/bin/python3.13
ls: cannot access '/home/sandbox/.agro': No such file or directory
ls: cannot access '/usr/local/bin/agro': No such file or directory
# exit 2
```

```console
$ docker run --rm --user sandbox --network none -v p2tm-001-copy:/home/sandbox ghcr.io/mifunedev/mifunetu:0.50.0 zsh -lc python3\ --version\;\ command\ -v\ python3\;\ tmux\ -V\;\ git\ -C\ /home/sandbox/harness\ rev-parse\ --is-inside-work-tree\ 2\>\&1\ \|\ head\ -1\;\ touch\ /home/sandbox/.p2tm-write-test\ \&\&\ echo\ write-ok
Python 3.13.18
/home/sandbox/.local/bin/python3
tmux 3.5a
fatal: not a git repository (or any parent up to mount point /home)
write-ok
# exit 0
```


### Cleanup

```console
$ docker rm -f p2tm-001-init
p2tm-001-init
# exit 0
```

```console
$ docker rm -f agro-sbx-p2tm-001
agro-sbx-p2tm-001
# exit 0
```

```console
$ docker volume rm p2tm-001-home
p2tm-001-home
# exit 0
```

```console
$ docker volume rm p2tm-001-copy
p2tm-001-copy
# exit 0
```

```console
$ docker volume rm agro-sbx-p2tm-001_workspace
agro-sbx-p2tm-001_workspace
# exit 0
```

```console
$ docker ps -a --filter name=p2tm --format \{\{.Names\}\}

# exit 0
```

```console
$ docker volume ls --filter name=p2tm --format \{\{.Name\}\}

# exit 0
```

```console
$ docker ps -a --filter name=p2tm-001 --format \{\{.Names\}\}

# exit 0
```

```console
$ docker volume ls --filter name=p2tm-001 --format \{\{.Name\}\}

# exit 0
```


## Cleanup table

| Resource | Kind | Created by | Removal command | Exit |
|---|---|---|---|---|
| `p2tm-001-init` | container | `docker run -d --init --name p2tm-001-init …` | `docker rm -f p2tm-001-init` | 0 |
| `agro-sbx-p2tm-001` | container (test brain) | `docker run -d --init --name agro-sbx-p2tm-001 …` | `docker stop agro-sbx-p2tm-001` (exit 0), then `docker rm -f agro-sbx-p2tm-001` | 0 |
| `p2tm-001-home` | volume | `docker volume create p2tm-001-home` | `docker volume rm p2tm-001-home` | 0 |
| `p2tm-001-copy` | volume | `docker volume create p2tm-001-copy` | `docker volume rm p2tm-001-copy` | 0 |
| `agro-sbx-p2tm-001_workspace` | volume (test brain home) | `docker run -v agro-sbx-p2tm-001_workspace:/home/sandbox …` | `docker volume rm agro-sbx-p2tm-001_workspace` | 0 |
| each `docker run --rm` container | container | `--rm` | Docker removes it at exit | n/a |

The probe created no image tag and no network. The final
`docker ps -a --filter name=p2tm` and `docker volume ls --filter name=p2tm`
in the Cleanup section print nothing (exit 0).

# Banner-wording manual review transcript (US-003)

Captured on 2026-12-18 from branch `feat/1798-banner-wording` at commit
`9c5a58b456e4e1fedbca17304222822e1f84e116`.

## How the commands ran

Location: the sandbox, local, in the worktree
`/home/sandbox/harness/.worktrees/task/banner-wording`.

Entry point: each banner ran as the real script
`.devcontainer/mifunetu/tier-banner.sh` of this branch, sourced by `/bin/sh -ic`
with a literal path. Each command set `MIFUNETU_ROOT`, `HOME`, `PATH`, and the
`SANDBOX_*` values inline on the command line.

Each node case has a new temp root, a new temp `HOME`, and a new temp `bin`
under one temp dir that `mktemp -d` created:
`/tmp/claude-1000/s/469865625148/scratchpad/banner-review.GbwtA3`. Below,
`$T` stands for that path. The commands ran with the full literal path.

The `bin` dir of each case is the only `PATH` entry. It holds empty executable
files named `node` and, where the case needs it, `agro`. The script tests these
names only with `command -v`.

Each `sh -ic` run wrote `/bin/sh: 0: can't access tty; job control turned off`
to stderr, because the run had no terminal. The banner goes to stdout. The exit
code is the shell status `$?`.

No command created, changed, or deleted a container, volume, or node. The real
`/var/run/docker.sock` was not used. The brain case and the image case use a
plain file at `<root>/var/run/docker.sock`, because the script tests only `-e`.

## 1. Temp layout

```bash
mktemp -d /tmp/claude-1000/s/469865625148/scratchpad/banner-review.XXXXXX
```

Exit code: 0. Stdout:
`/tmp/claude-1000/s/469865625148/scratchpad/banner-review.GbwtA3`.

`mkdir -p`, `touch`, and `chmod 0755 $T/*/bin/*` built the layout. The dirs
`$T/hand/home/.agro/workspaces/harness/.git`,
`$T/brain/home/.agro/workspaces/harness/.git`, and
`$T/image/home/.agro/workspaces/harness/.git` are the workspace markers. The
files that `find $T -type f` listed, relative to `$T`:

```text
base-agro/bin/agro
base-agro/bin/node
base-noagro/bin/node
brain/bin/agro
brain/bin/node
brain/home/.local/share/agro/harnesses/claude.installed
brain/root/var/run/docker.sock
hand/bin/agro
hand/bin/node
hand/home/.local/share/agro/harnesses/claude.installed
hand/root/etc/ssh/sshd_config.d/agro.conf
image/bin/agro
image/bin/node
image/home/.local/share/agro/harnesses/claude.installed
image/root/etc/agro/sandbox
image/root/var/run/docker.sock
```

## 2. Base without `agro`

```bash
MIFUNETU_ROOT=$T/base-noagro/root HOME=$T/base-noagro/home SANDBOX_NAME=box SANDBOX_VOLUME=box PATH=$T/base-noagro/bin /bin/sh -ic '. /home/sandbox/harness/.worktrees/task/banner-wording/.devcontainer/mifunetu/tier-banner.sh'
```

Exit code: 0. Stdout:

```text
name: box
profile: base
volume: box → /home/sandbox (persists across recreate)
next: npm i -g @mifune/agro
```

## 3. Base with `agro`

```bash
MIFUNETU_ROOT=$T/base-agro/root HOME=$T/base-agro/home SANDBOX_NAME=box SANDBOX_VOLUME=box PATH=$T/base-agro/bin /bin/sh -ic '. /home/sandbox/harness/.worktrees/task/banner-wording/.devcontainer/mifunetu/tier-banner.sh'
```

Exit code: 0. Stdout:

```text
name: box
profile: base
volume: box → /home/sandbox (persists across recreate)
next: agro node create --provider docker --name <name> (on the brain)
```

## 4. Hand with a workspace and a harness

```bash
MIFUNETU_ROOT=$T/hand/root HOME=$T/hand/home SANDBOX_NAME=alpha SANDBOX_VOLUME=agro-hand-alpha SANDBOX_NETWORK=agro-hands PATH=$T/hand/bin /bin/sh -ic '. /home/sandbox/harness/.worktrees/task/banner-wording/.devcontainer/mifunetu/tier-banner.sh'
```

Exit code: 0. Stdout:

```text
name: alpha
profile: hand
volume: agro-hand-alpha → /home/sandbox (persists across recreate)
next: agro node recreate alpha --docker-socket (on the host)
```

## 5. Brain with a workspace, a harness, and the socket file

```bash
MIFUNETU_ROOT=$T/brain/root HOME=$T/brain/home SANDBOX_NAME=main SANDBOX_VOLUME=main PATH=$T/brain/bin /bin/sh -ic '. /home/sandbox/harness/.worktrees/task/banner-wording/.devcontainer/mifunetu/tier-banner.sh'
```

Exit code: 0. Stdout:

```text
name: main
profile: brain
volume: main → /home/sandbox (persists across recreate)
next: agro node create --provider docker --name <hand>
```

## 6. Node with `/etc/agro/sandbox`

The layout is the brain layout plus `root/etc/agro/sandbox`.

```bash
MIFUNETU_ROOT=$T/image/root HOME=$T/image/home SANDBOX_NAME=main SANDBOX_VOLUME=main PATH=$T/image/bin /bin/sh -ic '. /home/sandbox/harness/.worktrees/task/banner-wording/.devcontainer/mifunetu/tier-banner.sh' | wc -c
```

Exit code of `sh`: 0. Stdout of `wc -c`: `0`. The banner printed nothing.

## 7. Cleanup

```bash
rm -rf /tmp/claude-1000/s/469865625148/scratchpad/banner-review.GbwtA3
ls -d /tmp/claude-1000/s/469865625148/scratchpad/banner-review.GbwtA3
```

`rm` exit code: 0. `ls` exit code: 2. Stderr of `ls`:

```text
ls: cannot access '/tmp/claude-1000/s/469865625148/scratchpad/banner-review.GbwtA3': No such file or directory
```

The temp dir is gone.

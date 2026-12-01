# Manual review evidence: tailscale-autostart (US-006)

- Location: sandbox (no systemd: `/run/systemd/system` does not exist), so `tailscaled.sh` uses the tmux path.
- Working directory: `/home/sandbox/harness/.worktrees/feat/1692-us-006`
- Tested revision: `1082711e8d038f4db16426f1778246b5db1b2ee0`
- `agro` entry: the worktree build, `node .agro/cli/dist/agro.js`, built with `npm ci && node build.mjs` in `.agro/cli`. The installed `/usr/local/bin/agro` was not used, because it does not contain this branch.
- Tailscale 1.102.3 was already installed in `~/.local/bin`. The install step downloaded nothing.
- Date: 2026-11-30

## A. Daemon down

```
$ tailscale status
failed to connect to local tailscaled; it doesn't appear to be running (sudo systemctl start tailscaled ?)
[exit 1]
$ pgrep -a tailscaled
[exit 1]
$ tmux has-session -t agent-tailscaled
no server running on /tmp/tmux-1000/default
[exit 1]
```

## B. First install starts the daemon

```
$ node .agro/cli/dist/agro.js tool install tailscale
tailscale: already installed (tailscale)
[exit 0]
$ tailscale version --daemon
Client: 1.102.3
  tailscale commit: 9329c3677031109ff6d0b80abee0cddc8f35ff6f
  long version: 1.102.3-t9329c3677-ga522f65e9
  other commit: a522f65e92d54b594fe72e842afc9572bd9cf0b8
  go version: go1.26.6 (tailscale/go 7275f792d4)
Daemon: 1.102.3-t9329c3677-ga522f65e9
[exit 0]
$ tmux has-session -t agent-tailscaled
[exit 0]
$ pgrep -a tailscaled
392814 /home/sandbox/.local/bin/tailscaled --tun=userspace-networking --statedir=/home/sandbox/.tailscale
[exit 0]
$ pgrep -c tailscaled
1
```

## C. Second install starts no second daemon

```
$ node .agro/cli/dist/agro.js tool install tailscale
tailscale: already installed (tailscale)
[exit 0]
$ pgrep -a tailscaled
392814 /home/sandbox/.local/bin/tailscaled --tun=userspace-networking --statedir=/home/sandbox/.tailscale
$ pgrep -c tailscaled
1
$ tmux ls
agent-tailscaled: 1 windows (created Mon Nov 30 21:54:32 2026)
$ tailscale status
Logged out.
Log in at: https://login.tailscale.com/a/<redacted>
[exit 1]
```

The PID stays `392814` and the count stays `1`. The daemon answers and the node stays logged out.

## Scope

- No `tailscale up`, `tailscale login`, `tailscale logout`, or `tailscale serve` was run.
- t3-mobile not used: no `agro tool setup t3-mobile` was run.
- The `agent-tailscaled` tmux session (tailscaled PID `392814`) stays running for the operator.

## D. Container restart (pending the operator)

Pending: the operator restarts the container on the host, then confirms whether `tailscale version --daemon` answers after the restart. This transcript does not cover that step.

## Final-code recheck (advisor)

The advisor ran this check on `56117819`, after both review rounds, with the worktree build `node .agro/cli/dist/agro.js` (`pnpm build` exit 0). The daemon from section B was still up.

```
$ node .agro/cli/dist/agro.js tool install tailscale
tailscale: already installed (tailscale)
[exit 0]
$ pgrep -a tailscaled
392814 /home/sandbox/.local/bin/tailscaled --tun=userspace-networking --statedir=/home/sandbox/.tailscale
$ tmux has-session -t agent-tailscaled
[exit 0]
$ timeout 5 tailscale version --daemon | tail -1
Daemon: 1.102.3-t9329c3677-ga522f65e9
[exit 0]
```

The run started no second daemon. The PID stayed 392814.

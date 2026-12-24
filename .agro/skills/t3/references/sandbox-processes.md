# In-Sandbox Process Lifecycle

## Source of Truth

Every long-running process inside a sandbox — dev servers, tunnels, AI
agents, background workers, heartbeats — MUST run inside a named tmux
session. This is the single mechanism for inspection, attach/detach,
restart, and log capture across all internal apps.

The one boundary: **container init owns the bootstrap.**
Compose init is PID 1 in the sandbox and runs `sandbox-main.sh`, which runs
`entrypoint.sh` once. The bootstrap is not a tmux session and must not be
wrapped in one. Everything above the container-init layer stays under the tmux
rule.

`tmux` is preinstalled in the sandbox image; a default `.tmux.conf` is
baked in (see commit `b30cef9`).

### Agent task workflows are not a tmux exception

This rule covers **headless infrastructure** — messaging
gateways, supervisors and watchdogs, tunnels, the T3 Code server. It does not reach an agent
task workflow. The agent that the operator started owns the task in Herdr, so the task has no
tmux session to name, log, attach to, or kill.

## Session Naming

Format: `<category>-<identifier>` (kebab-case inside each segment).

| Category | Example | Purpose |
|----------|---------|---------|
| `app-` | `app-docs`, `app-api` | User dev servers |
| `cloudflared-` | `cloudflared-3000` | Cloudflare tunnels for shared previews |
| `agent-` | `agent-watcher`, `agent-batch`, `agent-t3code`, `agent-tailscaled` | Headless / long-running agent processes, including the T3 Code server (`t3 serve`) and the userspace `tailscaled` that `agro tool setup t3-mobile enable` starts in front of it. Interactive CLIs (`claude`, `codex`, `opencode`) are normally foreground in a terminal or VS Code, not detached in tmux. |
| `client-` | `client-slack-pi` (opt-in `--headless` only), `client-slack-hermes`, `client-discord` | External-surface clients that bridge an in-sandbox agent to a third-party UI |

Reserved prefix: `system-`. Do not use for user apps.

## Grouping Related Apps Into One Session

When several processes belong to the same project (e.g. frontend + API +
worker for a single app), put them in **one session** as stacked panes
rather than three sibling sessions. This keeps related logs visible at a
glance, lets you attach once to see the whole stack, and makes
`tmux ls` reflect logical groups, not process count.

Layout convention: **horizontal separators, panes stacked top-to-bottom**
(each app's log occupies a full-width row). The pane below the one above
is created with `tmux split-window` (default orientation) or `-v`.

```bash
# Launch the "docs-site" group: one session, three stacked panes.
tmux new-session  -d  -s app-docs-site 'pnpm --filter web dev        2>&1 | tee /tmp/app-docs-site.web.log'
tmux split-window -t app-docs-site     'pnpm --filter api dev        2>&1 | tee /tmp/app-docs-site.api.log'
tmux split-window -t app-docs-site     'pnpm --filter worker start   2>&1 | tee /tmp/app-docs-site.worker.log'
tmux select-layout -t app-docs-site even-vertical    # equal row heights
```

Per-pane log files follow `/tmp/<session>.<pane-label>.log` so each
process has its own file without losing the grouping.

When in doubt (not clearly "related"), err on the side of **separate
sessions** — it's always safe to split later; merging independent
sessions into one is not.

## Why

- Named sessions let any listener be traced back to the command that owns
  it: `tmux ls` shows what's running, `tmux attach -t <name>` shows the
  live output.
- Terminal-bound processes survive disconnects; reattach with
  `tmux attach -t <name>`.
- Restart is deterministic: `tmux kill-session -t <name>` then relaunch
  with the same command.
- No need for `nohup`, `systemd-user`, or ad-hoc backgrounding inside the
  sandbox — tmux is the single convention for everything above container init.

## Gateway client sessions (`client-slack-*`) — why tmux for `--headless`, not a service

`agro gateway pi` runs Pi in the caller's current Herdr terminal by default
(not autostarted on boot). The opt-in headless fallback
(`agro gateway pi --headless`, session `client-slack-pi`) and existing
`client-slack-hermes` sessions are the load-bearing case for the tmux rule, and
the reason they are **not** a separate Docker Compose service or an
in-container `supervisord`/`systemd` unit:

- **Interactive pty is required.** `pi` runs interactively on the pane's real TTY
  so its UI extensions render in the TUI (off a TTY it floods stdout with
  `extension_ui_request` JSON and exits at idle). Pi-side `/msg-bridge` commands
  are typed **into** that pane, while Slack trust/channel admin is handled by DM
  text messages to the bot; challenge-code auth is **read off** the pane
  (`tmux attach -r` / `capture-pane`). A detached service/supervisor process has
  no attachable, driveable pane — the exact affordance tmux provides.
- **The supervisor heals *live-but-bad* state, which `restart:` cannot see.**
  `.devcontainer/client-slack-supervise.sh` restarts on the `ctx is stale`
  signature (a process that keeps running while silently not serving), clears the
  single-instance lock, and co-loads the retry-recovery extension. Docker/systemd
  restart only reacts to process **exit**, so a service would still carry this
  bash supervisor and gain nothing.

The supervisor also stamps non-secret health state under
`~/.pi/gateway/<backend>.{state,heartbeat,stale}` (and `slack.owner.lock`
tracks the active foreground or headless owner), which `agro gateway status`
reads to report active mode and **healthy / recovering / disconnected** rather
than mere session existence.
The `hermes` backend runs under the same supervisor in a **generic** crash-restart
mode (no pi-specific stale-ctx logic), giving it the same restart floor. See the
decision analysis for the full trade-off; do not re-litigate tmux-vs-service
without new constraints (e.g. a backend that needs inbound networking).

## Starting a Session

Inside the sandbox:

```bash
tmux new-session -d -s app-web 'pnpm dev 2>&1 | tee /tmp/app-web.log'
```

The `tee` to `/tmp/<session>.log` is the convention — one log file per
session keeps later inspection straightforward.

From the host, drive tmux inside the container with `docker exec`. On a
sandbox from before the image user `mifune`, use `-u sandbox`:

```bash
docker exec -it -u mifune agro \
  tmux new-session -d -s app-docs 'pnpm ... 2>&1 | tee /tmp/app-docs.log'
```

## Herdr variables

A Herdr pane sets `HERDR_*` variables, for example `HERDR_PANE_ID` and
`HERDR_SOCKET_PATH`. A `tmux new-session` command copies the environment of the
launching shell and the global environment of the tmux server. A headless
process that an agent starts from a Herdr pane gets the `HERDR_*` variables.
Each terminal that the process opens gets the variables too. In that terminal,
`herdr` exits with the message `nested herdr is disabled by default`.

When you start a headless tmux session from a Herdr pane, remove every
`HERDR_*` variable inside the session command. Do not use a fixed list of names.
The tmux server can hold the variables in its global environment. A cleanup in
the launching shell does not remove the variables from the tmux server. `.agro/skills/t3/scripts/t3-code.sh`
shows the pattern:

```bash
tmux new-session -d -s agent-t3code \
  'for herdr_var in $(env | sed -n "s/^\(HERDR_[A-Za-z0-9_]*\)=.*/\1/p"); do unset "$herdr_var"; done; npx --yes t3@latest serve 2>&1 | tee /tmp/agent-t3code.log'
```

## Anti-patterns

- **Foregrounded inside another session** — starting a dev server in the
  foreground of an `agent-*` pane makes logs shared, restart awkward.
- **`nohup cmd &`** — orphans the process, lost on container restart,
  invisible to `tmux ls`.
- **Running as root** — breaks `/proc/<pid>/fd/*` resolution for the
  node user, hiding which process owns which socket.
- **Unnamed sessions** (`tmux` with no `-s`) — shows as `0`, `1`, `2` in
  `tmux ls`; impossible to map back to an app.

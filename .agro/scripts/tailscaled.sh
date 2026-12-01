#!/usr/bin/env bash
set -euo pipefail

UNIT_NAME="agro-tailscaled.service"
UNIT_PATH="${TAILSCALED_UNIT_PATH:-/etc/systemd/system/$UNIT_NAME}"
SESSION="agent-tailscaled"
SYSTEMD_RUN_DIR="${SYSTEMD_RUN_DIR:-/run/systemd/system}"
WAIT_ATTEMPTS="${TAILSCALED_WAIT_ATTEMPTS:-40}"
LIVENESS_TIMEOUT="${TAILSCALED_LIVENESS_TIMEOUT:-5}"
RESTART_DELAY="${TAILSCALED_RESTART_DELAY:-2}"
RESTART_LOOP='delay=$1; shift; while :; do "$@"; echo "tailscaled exited $?; restarting in ${delay}s"; sleep "$delay"; done'
STATE_DIR="$HOME/.tailscale"
export PATH="${NPM_USER_PREFIX:-$HOME/.local}/bin:$PATH"

daemon_answers() {
  if command -v timeout >/dev/null 2>&1; then
    timeout "$LIVENESS_TIMEOUT" tailscale version --daemon >/dev/null 2>&1
  elif command -v gtimeout >/dev/null 2>&1; then
    gtimeout "$LIVENESS_TIMEOUT" tailscale version --daemon >/dev/null 2>&1
  else
    tailscale version --daemon >/dev/null 2>&1
  fi
}

unit_text() {
  cat <<EOF
[Unit]
Description=AGRO userspace Tailscale daemon
After=network-online.target
Wants=network-online.target
Conflicts=tailscaled.service
ConditionPathExists=$1

[Service]
Type=simple
User=$(id -un)
Group=$(id -gn)
WorkingDirectory=$HOME
Environment=HOME=$HOME
RuntimeDirectory=tailscale
RuntimeDirectoryMode=0755
ExecStartPre=/usr/bin/install -d -m 0700 $STATE_DIR
ExecStart=$1 --tun=userspace-networking --statedir=$STATE_DIR
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF
}

start_systemd() {
  local unit
  unit="$(unit_text "$1")"
  if [ "$(cat "$UNIT_PATH" 2>/dev/null || true)" != "$unit" ]; then
    temp="$(mktemp)"
    trap 'rm -f "$temp"' EXIT
    printf '%s\n' "$unit" >"$temp"
    sudo -n install -m 0644 "$temp" "$UNIT_PATH"
    sudo -n systemctl daemon-reload
  fi
  sudo -n systemctl enable --now "$UNIT_NAME"
}

start_tmux() {
  install -d -m 0700 "$STATE_DIR"
  if ! tmux has-session -t "=$SESSION" 2>/dev/null; then
    tmux new-session -d -s "$SESSION" bash -c "$RESTART_LOOP" tailscaled "$RESTART_DELAY" \
      "$1" --tun=userspace-networking "--statedir=$STATE_DIR" ||
      tmux has-session -t "=$SESSION" 2>/dev/null
  fi
}

if daemon_answers; then
  exit 0
fi

if ! tailscaled="$(command -v tailscaled)"; then
  echo "tailscaled: not installed; skipping daemon start"
  exit 0
fi

if [ -d "$SYSTEMD_RUN_DIR" ] && sudo -n true 2>/dev/null; then
  start_systemd "$tailscaled"
  debug="journalctl -u $UNIT_NAME"
else
  start_tmux "$tailscaled"
  debug="tmux capture-pane -pt $SESSION"
fi

for ((attempt = 0; attempt < WAIT_ATTEMPTS; attempt++)); do
  if daemon_answers; then
    exit 0
  fi
  sleep 0.5
done

echo "tailscaled did not answer within $WAIT_ATTEMPTS attempts; inspect: $debug" >&2
exit 1

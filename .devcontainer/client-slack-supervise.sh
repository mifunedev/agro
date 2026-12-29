#!/usr/bin/env bash
set -u

BACKEND="${GATEWAY_BACKEND:-pi}"
SUPERVISE_CMD="${SUPERVISE_CMD:-}"
NODE_HOME="$( { getent passwd 1000 || getent passwd | awk -F: '$6 == "/home/" $1 { print; exit }'; } | cut -d: -f6)"
HARNESS="${HARNESS:-${AGRO_PROJECT_ROOT:-$NODE_HOME/harness}}"
BRIDGE_ENTRY="${BRIDGE_ENTRY:-$HARNESS/.pi/bridge/node_modules/pi-messenger-bridge/dist/index.js}"
RECOVERY_ENTRY="${RECOVERY_ENTRY:-$HARNESS/.pi/bridge-recovery/index.ts}"
SLACK_PROMPT_FILE="${SLACK_PROMPT_FILE:-$HARNESS/.pi/slack-prompt.md}"
LOG="${LOG:-/tmp/client-slack-$BACKEND.log}"
STDERR_LOG="$LOG.stderr"
LOCK="$HOME/.pi/msg-bridge.lock"

STATE_DIR="${GATEWAY_STATE_DIR:-$HOME/.pi/gateway}"
STATE="$STATE_DIR/$BACKEND.state"
HEARTBEAT_FILE="$STATE_DIR/$BACKEND.heartbeat"
STALE_FILE="$STATE_DIR/$BACKEND.stale"
HEARTBEAT_INTERVAL="${GATEWAY_HEARTBEAT_INTERVAL:-20}"
LOG_MAX_BYTES="${GATEWAY_LOG_MAX_BYTES:-5242880}"
mkdir -p "$STATE_DIR" 2>/dev/null || true
rm -f "$STALE_FILE" 2>/dev/null || true

PI_PID=""
HB=""
WD=""

if [ "$BACKEND" = pi ]; then
  SLACK_LOCK_SCRIPT="$HARNESS/.agro/scripts/slack-lock.sh"
  if [ ! -f "$SLACK_LOCK_SCRIPT" ]; then
    SLACK_LOCK_SCRIPT="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/../.agro/scripts/slack-lock.sh"
  fi
  # shellcheck source-path=SCRIPTDIR
  # shellcheck source=../.agro/scripts/slack-lock.sh
  . "$SLACK_LOCK_SCRIPT"

  cleanup_supervisor() {
    if [ -n "${PI_PID:-}" ]; then kill "$PI_PID" 2>/dev/null || true; fi
    if [ -n "${HB:-}" ]; then kill "$HB" 2>/dev/null || true; pkill -P "$HB" 2>/dev/null || true; fi
    if [ -n "${WD:-}" ]; then kill "$WD" 2>/dev/null || true; fi
    slack_lock_release "$$"
  }

  if ! slack_lock_acquire headless "$$" "${SLACK_OWNER_ID:-client-slack-pi}"; then
    exit 1
  fi
  trap 'cleanup_supervisor' EXIT
  trap 'cleanup_supervisor; exit 130' INT
  trap 'cleanup_supervisor; exit 143' TERM
  trap 'cleanup_supervisor; exit 129' HUP
  rm -f "$LOCK" 2>/dev/null || true
fi

if [ "$BACKEND" = pi ] && [ -n "${PI_SLACK_BOT_TOKEN:-}" ]; then TOKEN_STATE=present
elif [ "$BACKEND" = pi ]; then TOKEN_STATE=absent
else TOKEN_STATE="n/a"; fi

STARTED_ISO="$(date -u +%FT%TZ)"
LAUNCHES=0

write_state() {
  local tmp
  tmp=$(mktemp "$STATE_DIR/.state.XXXXXX" 2>/dev/null) || return 0
  {
    printf 'backend=%s\n'      "$BACKEND"
    printf 'session=%s\n'      "client-slack-$BACKEND"
    printf 'bridge_token=%s\n' "$TOKEN_STATE"
    printf 'started=%s\n'      "$STARTED_ISO"
    printf 'last_launch=%s\n'  "$(date -u +%FT%TZ)"
    printf 'launches=%s\n'     "$LAUNCHES"
  } >"$tmp" 2>/dev/null && mv -f "$tmp" "$STATE" 2>/dev/null || rm -f "$tmp" 2>/dev/null || true
}

write_heartbeat() {
  local tmp
  tmp=$(mktemp "$STATE_DIR/.hb.XXXXXX" 2>/dev/null) || return 0
  date -u +%s >"$tmp" 2>/dev/null && mv -f "$tmp" "$HEARTBEAT_FILE" 2>/dev/null || rm -f "$tmp" 2>/dev/null || true
}

cap_log() {
  [ -f "$LOG" ] || return 0
  local sz; sz=$(stat -c %s "$LOG" 2>/dev/null || echo 0)
  case "$sz" in ''|*[!0-9]*) return 0 ;; esac
  [ "$sz" -gt "$LOG_MAX_BYTES" ] || return 0
  local keep=$((LOG_MAX_BYTES / 2)) tmp
  tmp=$(mktemp "$STATE_DIR/.log.XXXXXX" 2>/dev/null) || return 0
  tail -c "$keep" "$LOG" >"$tmp" 2>/dev/null && cat "$tmp" >"$LOG" 2>/dev/null
  rm -f "$tmp" 2>/dev/null || true
}

cap_stderr_log() {
  [ "$(stat -c %s "$STDERR_LOG" 2>/dev/null || echo 0)" -le "$LOG_MAX_BYTES" ] || : >"$STDERR_LOG"
}

while true; do
  LAUNCHES=$((LAUNCHES + 1))
  [ "$BACKEND" = pi ] && { rm -f "$LOCK" 2>/dev/null || true; }
  echo "[bridge-supervisor] launching $BACKEND bridge ($(date -u +%FT%TZ))" >>"$LOG"
  write_state

  ( while true; do write_heartbeat; cap_log; cap_stderr_log; sleep "$HEARTBEAT_INTERVAL"; done ) </dev/null >/dev/null 2>&1 &
  HB=$!

  stale_exit=0
  if [ "$BACKEND" = pi ]; then
    pi_args=(--extension "$BRIDGE_ENTRY" --extension "$RECOVERY_ENTRY" --append-system-prompt "$SLACK_PROMPT_FILE" --approve)
    if [ -n "${PI_SESSION:-}" ]; then
      pi_args+=(--session "$PI_SESSION")
    elif [ "${PI_CONTINUE:-0}" = "1" ]; then
      pi_args+=(--continue)
    fi

    : >"$STDERR_LOG"
    pi "${pi_args[@]}" 2>>"$STDERR_LOG" <&0 &
    PI_PID=$!

    ( grep -m1 'This extension ctx is stale after session' < <(tail --pid="$PI_PID" -n +1 -F "$STDERR_LOG" 2>/dev/null \
        | tee -a "$LOG") >/dev/null 2>&1 \
        && { echo "[bridge-supervisor] stale-ctx detected — restarting pi ($(date -u +%FT%TZ))" >>"$LOG"; \
             date -u +%s >"$STALE_FILE" 2>/dev/null; \
             kill "$PI_PID"; exit 0; } ) </dev/null >/dev/null 2>&1 &
    WD=$!

    wait "$PI_PID"
    rc=$?
    PI_PID=""
    wait "$WD" && stale_exit=1
    WD=""
  else
    if [ -z "$SUPERVISE_CMD" ]; then
      echo "[bridge-supervisor] no SUPERVISE_CMD for backend '$BACKEND' — exiting" >>"$LOG"
      break
    fi
    bash -c "$SUPERVISE_CMD" 2>>"$LOG"
    rc=$?
  fi

  kill "$HB" 2>/dev/null || true
  pkill -P "$HB" 2>/dev/null || true

  if [ "$rc" -eq 0 ] && [ "$stale_exit" -eq 0 ]; then
    echo "[bridge-supervisor] $BACKEND exited cleanly (rc=0) — stopping ($(date -u +%FT%TZ))" >>"$LOG"
    rm -f "$HEARTBEAT_FILE" 2>/dev/null || true
    break
  fi
  echo "[bridge-supervisor] $BACKEND exited rc=$rc — restarting in 3s ($(date -u +%FT%TZ))" >>"$LOG"
  sleep 3
done

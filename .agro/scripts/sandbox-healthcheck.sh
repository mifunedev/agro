#!/usr/bin/env bash

set -u

NODE_ACCOUNT="$(getent passwd 1000 || getent passwd | awk -F: '$6 == "/home/" $1 { print; exit }')"
NODE_USER="${NODE_ACCOUNT%%:*}"
NODE_HOME="$(printf '%s\n' "$NODE_ACCOUNT" | cut -d: -f6)"
HARNESS="${HARNESS:-${AGRO_PROJECT_ROOT:-$NODE_HOME/harness}}"
# shellcheck source=paths.sh
. "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/paths.sh"
TMUX_BIN="${TMUX_BIN:-tmux}"
SYSTEMCTL_BIN="${SYSTEMCTL_BIN:-systemctl}"
HERMES_BIN="${HERMES_BIN:-hermes}"
PI_BIN="${PI_BIN:-pi}"

failures=()

record_failure() {
  failures+=("$1")
}

command_exists() {
  command -v "$1" >/dev/null 2>&1
}

run_tmux() {
  if [ "$(id -u)" = "0" ] && command_exists gosu && [ -n "$NODE_USER" ] && id "$NODE_USER" >/dev/null 2>&1; then
    gosu "$NODE_USER" "$TMUX_BIN" "$@"
  else
    "$TMUX_BIN" "$@"
  fi
}

has_session() {
  run_tmux has-session -t "=$1" >/dev/null 2>&1
}

require_session() {
  local session="$1"
  if ! has_session "$session"; then
    record_failure "missing required tmux session: $session"
  fi
}

require_unit() {
  local unit="$1"
  if ! "$SYSTEMCTL_BIN" is-active --quiet "$unit"; then
    record_failure "systemd unit not active: $unit"
  fi
}

oh_config_truthy() {
  local filter="$1" config="$HARNESS/agro.json"
  [ -f "$config" ] || return 1
  command_exists jq || return 1
  case "$(jq -r "$filter // false" "$config" 2>/dev/null | tr '[:upper:]' '[:lower:]')" in
    1|true|yes|on) return 0 ;;
    *) return 1 ;;
  esac
}

compose_env_value() {
  local key="$1"
  local env_file
  env_file="$(agro_env_file "$HARNESS")"
  [ -f "$env_file" ] || return 0
  grep -E "^${key}=" "$env_file" 2>/dev/null | tail -1 | cut -d= -f2-
}

has_value() {
  local value="${1:-}"
  [ -n "$value" ] && [ "$value" != "''" ] && [ "$value" != '""' ]
}

pid1_comm() {
  local comm=""
  { read -r comm < "${AGRO_PID1_COMM_FILE:-/proc/1/comm}"; } 2>/dev/null || true
  printf '%s' "$comm"
}

require_ready_file() {
  local ready_file="${AGRO_READY_FILE:-/run/agro/bootstrap.ready}"
  if [ ! -f "$ready_file" ]; then
    record_failure "bootstrap not ready: $ready_file"
  fi
}

if [ "$(pid1_comm)" = "systemd" ]; then
  if ! command_exists "$SYSTEMCTL_BIN"; then
    record_failure "systemctl binary not found: $SYSTEMCTL_BIN"
  else
    require_unit agro-bootstrap.service
  fi
else
  require_ready_file
fi

if ! command_exists "$TMUX_BIN"; then
  record_failure "tmux binary not found: $TMUX_BIN"
else
  if oh_config_truthy '.hermesDashboard.enabled' && command_exists "$HERMES_BIN"; then
    require_session app-hermes-dashboard
  fi
fi

if [ "${#failures[@]}" -gt 0 ]; then
  printf 'sandbox healthcheck failed:\n' >&2
  printf -- '- %s\n' "${failures[@]}" >&2
  exit 1
fi

printf 'sandbox healthcheck ok\n'

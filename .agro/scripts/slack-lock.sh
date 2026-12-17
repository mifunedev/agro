#!/usr/bin/env bash

slack_lock_path() {
  printf '%s/slack.owner.lock' "${GATEWAY_STATE_DIR:-$HOME/.pi/gateway}"
}

slack_owner_resolve() {
  local mode="${1:-foreground}"
  if [ "$mode" = "headless" ]; then
    printf '%s' "${SLACK_OWNER_ID:-client-slack-pi}"
    return 0
  fi
  if [ -n "${HERDR_TAB:-}" ]; then
    printf 'herdr:%s' "$HERDR_TAB"
    return 0
  fi
  if [ -n "${HERDR_PANE:-}" ]; then
    printf 'herdr:%s' "$HERDR_PANE"
    return 0
  fi
  if [ -n "${HERDR_WORKSPACE:-}" ]; then
    printf 'herdr:%s' "$HERDR_WORKSPACE"
    return 0
  fi
  if [ -n "${HERDR_TAB_ID:-}" ]; then
    printf 'herdr:%s' "$HERDR_TAB_ID"
    return 0
  fi
  if [ -n "${HERDR_PANE_ID:-}" ]; then
    printf 'herdr:%s' "$HERDR_PANE_ID"
    return 0
  fi
  if [ -n "${HERDR_WORKSPACE_ID:-}" ]; then
    printf 'herdr:%s' "$HERDR_WORKSPACE_ID"
    return 0
  fi
  local cur_tty=""
  cur_tty=$(tty 2>/dev/null || true)
  if [ -n "$cur_tty" ] && [ "$cur_tty" != "not a tty" ]; then
    printf '%s' "$cur_tty"
    return 0
  fi
  if [ -n "${TMUX_PANE:-}" ]; then
    printf 'tmux:%s' "$TMUX_PANE"
    return 0
  fi
  printf 'unknown'
}

_slack_lock_kv() {
  [ -f "$1" ] || return 1
  local line
  line=$(grep -E "^$2=" "$1" 2>/dev/null | tail -1) || return 1
  [ -n "$line" ] || return 1
  printf '%s' "${line#*=}"
}

slack_lock_read_raw() {
  local lock_dir meta
  lock_dir="$(slack_lock_path)"
  meta="$lock_dir/meta"
  SLACK_OWNER_MODE=""
  SLACK_OWNER_PID=""
  SLACK_OWNER_OWNER=""
  SLACK_OWNER_STARTED_AT=""
  [ -f "$meta" ] || return 1
  SLACK_OWNER_MODE=$(_slack_lock_kv "$meta" mode) || return 1
  SLACK_OWNER_PID=$(_slack_lock_kv "$meta" pid) || return 1
  SLACK_OWNER_OWNER=$(_slack_lock_kv "$meta" owner) || SLACK_OWNER_OWNER=""
  SLACK_OWNER_STARTED_AT=$(_slack_lock_kv "$meta" started_at) || SLACK_OWNER_STARTED_AT=""
  return 0
}

slack_lock_read() {
  slack_lock_read_raw || return 1
  case "$SLACK_OWNER_PID" in ''|*[!0-9]*) return 1 ;; esac
  kill -0 "$SLACK_OWNER_PID" 2>/dev/null || return 1
  return 0
}

slack_lock_print_active() {
  printf '[gateway] Slack is already running (mode=%s pid=%s owner=%s started_at=%s)\n' \
    "${SLACK_OWNER_MODE:-unknown}" \
    "${SLACK_OWNER_PID:-unknown}" \
    "${SLACK_OWNER_OWNER:-unknown}" \
    "${SLACK_OWNER_STARTED_AT:-unknown}" >&2
}

_slack_lock_write_meta() {
  local lock_dir="$1" mode="$2" pid="$3" owner="$4" started_at="$5"
  local tmp="$lock_dir/.meta.$$"
  if {
    printf 'mode=%s\n' "$mode"
    printf 'pid=%s\n' "$pid"
    printf 'owner=%s\n' "$owner"
    printf 'started_at=%s\n' "$started_at"
  } >"$tmp" && mv -f "$tmp" "$lock_dir/meta"; then
    return 0
  fi
  rm -rf "$lock_dir" 2>/dev/null || true
  return 1
}

slack_lock_acquire() {
  local mode="${1:-foreground}"
  local pid="${2:-$$}"
  local owner="${3:-}"
  local started_at lock_dir reclaim_dir attempt wait_i stale_dir

  if [ -z "$owner" ]; then
    owner="$(slack_owner_resolve "$mode")"
  fi
  started_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  lock_dir="$(slack_lock_path)"
  reclaim_dir="${lock_dir}.reclaim"
  mkdir -p "$(dirname "$lock_dir")" || return 1

  attempt=0
  while [ "$attempt" -lt 20 ]; do
    attempt=$((attempt + 1))
    if mkdir "$lock_dir" 2>/dev/null; then
      _slack_lock_write_meta "$lock_dir" "$mode" "$pid" "$owner" "$started_at"
      return $?
    fi

    wait_i=0
    while [ -d "$lock_dir" ] && [ ! -f "$lock_dir/meta" ] && [ "$wait_i" -lt 10 ]; do
      sleep 0.02
      wait_i=$((wait_i + 1))
    done

    if slack_lock_read; then
      slack_lock_print_active
      return 1
    fi

    if [ ! -d "$lock_dir" ]; then
      continue
    fi

    if mkdir "$reclaim_dir" 2>/dev/null; then
      if slack_lock_read; then
        rmdir "$reclaim_dir" 2>/dev/null || true
        slack_lock_print_active
        return 1
      fi
      if [ -d "$lock_dir" ]; then
        stale_dir="${lock_dir}.stale.$$.${RANDOM:-0}"
        if mv "$lock_dir" "$stale_dir" 2>/dev/null; then
          rm -rf "$stale_dir" 2>/dev/null || true
        fi
      fi
      if mkdir "$lock_dir" 2>/dev/null; then
        _slack_lock_write_meta "$lock_dir" "$mode" "$pid" "$owner" "$started_at"
        local write_rc=$?
        rmdir "$reclaim_dir" 2>/dev/null || true
        return "$write_rc"
      fi
      rmdir "$reclaim_dir" 2>/dev/null || true
    else
      sleep 0.03
    fi
  done

  if slack_lock_read; then
    slack_lock_print_active
  fi
  return 1
}

slack_lock_release() {
  local expected_pid="${1:-$$}" lock_dir meta recorded_pid stale_dir
  lock_dir="$(slack_lock_path)"
  meta="$lock_dir/meta"
  [ -d "$lock_dir" ] || return 0
  recorded_pid=$(_slack_lock_kv "$meta" pid 2>/dev/null || true)
  if [ "$recorded_pid" = "$expected_pid" ]; then
    stale_dir="${lock_dir}.rel.$$.${RANDOM:-0}"
    if mv "$lock_dir" "$stale_dir" 2>/dev/null; then
      rm -rf "$stale_dir" 2>/dev/null || true
    fi
  fi
  return 0
}

slack_lock_release_headless() {
  local lock_dir stale_dir
  lock_dir="$(slack_lock_path)"
  [ -d "$lock_dir" ] || return 0
  if slack_lock_read_raw; then
    if [ "$SLACK_OWNER_MODE" = "headless" ] || ! kill -0 "$SLACK_OWNER_PID" 2>/dev/null; then
      stale_dir="${lock_dir}.stop.$$.${RANDOM:-0}"
      if mv "$lock_dir" "$stale_dir" 2>/dev/null; then
        rm -rf "$stale_dir" 2>/dev/null || true
      fi
    fi
  else
    stale_dir="${lock_dir}.stop.$$.${RANDOM:-0}"
    if mv "$lock_dir" "$stale_dir" 2>/dev/null; then
      rm -rf "$stale_dir" 2>/dev/null || true
    fi
  fi
  return 0
}

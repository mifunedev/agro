#!/usr/bin/env bash
# shellcheck source-path=SCRIPTDIR
#   hermes    client-slack-hermes  `hermes gateway run` — Hermes' native messaging
#   openclaw  client-openclaw      `openclaw gateway run --bind loopback` — OpenClaw's gateway
set -u

NODE_HOME="$( { getent passwd 1000 || getent passwd | awk -F: '$6 == "/home/" $1 { print; exit }'; } | cut -d: -f6)"
HARNESS="${HARNESS:-${AGRO_PROJECT_ROOT:-$NODE_HOME/harness}}"
SCRIPT_DIR="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"
# shellcheck source=paths.sh
. "$SCRIPT_DIR/paths.sh"
# shellcheck source=hermes-workspace.sh
. "$SCRIPT_DIR/hermes-workspace.sh"
# shellcheck source=openclaw-workspace.sh
. "$SCRIPT_DIR/openclaw-workspace.sh"
# shellcheck source=slack-lock.sh
. "$SCRIPT_DIR/slack-lock.sh"
SLACK_ENV="$(agro_env_file "$HARNESS")"
FORK_PIN="github:ryaneggz/pi-messenger-bridge#468f02c8fc4a53779bb5dc737b3ecd63e7e24c21"

usage() {
  echo "Usage:"
  echo "  gateway pi [--headless] [--session <id|path>|--resume [id|path]|--continue]  start the Pi Slack agent (--headless for tmux)"
  echo "  gateway pi --headless [--attach|--restart|--stop]  manage headless Pi session"
  echo "  gateway <hermes|openclaw> [--attach]      start/manage client session"
  echo "  gateway <hermes|openclaw> --restart       restart the session"
  echo "  gateway <hermes|openclaw> --stop          stop the session"
  echo "  gateway slack [--headless]                deprecated alias for 'gateway pi'"
  echo "  gateway msg-bridge [--headless]           deprecated alias for 'gateway pi'"
  echo "  gateway status                            show all sessions"
}

session_name() {
  case "$1" in
    openclaw) printf 'client-openclaw' ;;
    *)        printf 'client-slack-%s' "$1" ;;
  esac
}

session_live() { tmux ls -F '#{session_name}' 2>/dev/null | grep -Fxq "$1"; }

ANSI_STRIP="sed -u 's/\\x1b\\[[0-9;?]*[A-Za-z]//g; s/\\r//g'"

STATE_DIR="${GATEWAY_STATE_DIR:-$HOME/.pi/gateway}"
STALE_AFTER="${GATEWAY_STALE_AFTER:-60}"

_state_kv() {
  [ -f "$1" ] || return 1
  local line; line=$(grep -E "^$2=" "$1" 2>/dev/null | tail -1) || return 1
  [ -n "$line" ] || return 1
  printf '%s' "${line#*=}"
}

_state_age() {
  [ -f "$1" ] || return 1
  local t; t=$(cat "$1" 2>/dev/null) || return 1
  case "$t" in ''|*[!0-9]*) return 1 ;; esac
  printf '%s' "$(( $(date -u +%s) - t ))"
}

backend_health() {
  local b="$1"
  local state="$STATE_DIR/$b.state" hb="$STATE_DIR/$b.heartbeat" stale="$STATE_DIR/$b.stale"
  local token launches hbage staleage extra=""
  launches=$(_state_kv "$state" launches) || launches=""
  if [ -n "$launches" ] && [ "$launches" -gt 1 ] 2>/dev/null; then extra=" · $((launches - 1)) restart(s)"; fi
  if staleage=$(_state_age "$stale"); then extra="$extra · recovered ${staleage}s ago"; fi
  token=$(_state_kv "$state" bridge_token) || token=""
  if [ "$token" = absent ]; then printf 'running · disconnected (no PI_SLACK token)%s' "$extra"; return 0; fi
  if hbage=$(_state_age "$hb") && [ "$hbage" -le "$STALE_AFTER" ] 2>/dev/null; then
    printf 'healthy%s' "$extra"
  else
    printf 'recovering%s' "$extra"
  fi
}

show_status() {
  local b s health
  if slack_lock_read; then
    if [ "$SLACK_OWNER_MODE" = "headless" ]; then
      echo "  ✓ pi  running (mode=$SLACK_OWNER_MODE pid=$SLACK_OWNER_PID owner=$SLACK_OWNER_OWNER started_at=$SLACK_OWNER_STARTED_AT)   (tmux attach -t client-slack-pi)"
    else
      echo "  ✓ pi  running (mode=$SLACK_OWNER_MODE pid=$SLACK_OWNER_PID owner=$SLACK_OWNER_OWNER started_at=$SLACK_OWNER_STARTED_AT)"
    fi
  else
    echo "  · client-slack-pi  stopped   (gateway pi)"
  fi
  for b in hermes openclaw; do
    s=$(session_name "$b")
    if session_live "$s"; then
      if [ -f "$STATE_DIR/$b.state" ]; then
        health=$(backend_health "$b")
        case "$health" in
          healthy*)     echo "  ✓ $s  $health   (tmux attach -t $s)" ;;
          *disconnect*) echo "  ⚠ $s  $health   (tmux attach -t $s)" ;;
          *)            echo "  ⟳ $s  $health   (tmux attach -t $s)" ;;
        esac
      else
        echo "  ✓ $s  running   (tmux attach -t $s)"
      fi
    else
      echo "  · $s  stopped   (gateway $b)"
    fi
  done
}

_read_env_key() {
  local file="$1" key="$2" line val
  [ -f "$file" ] || return 1
  line=$(grep -E "^[[:space:]]*(export[[:space:]]+)?${key}=" "$file" 2>/dev/null | tail -1) || return 1
  [ -n "$line" ] || return 1
  val="${line#*=}"
  val="${val%$'\r'}"
  case "$val" in
    \"*\") val="${val#\"}"; val="${val%\"}" ;;
    \'*\') val="${val#\'}"; val="${val%\'}" ;;
  esac
  printf '%s' "$val"
}

resolve_slack_tokens() {
  local val
  SLACK_ENV="$(agro_env_file "$HARNESS")"
  if [ -z "${PI_SLACK_APP_TOKEN:-}" ]; then
    val=$(_read_env_key "$SLACK_ENV" PI_SLACK_APP_TOKEN) || val=""
    [ -n "$val" ] && export PI_SLACK_APP_TOKEN="$val"
  fi
  if [ -z "${PI_SLACK_BOT_TOKEN:-}" ]; then
    val=$(_read_env_key "$SLACK_ENV" PI_SLACK_BOT_TOKEN) || val=""
    [ -n "$val" ] && export PI_SLACK_BOT_TOKEN="$val"
  fi
}

fg_pi_pid=""

_fg_on_exit() {
  if [ -n "${fg_pi_pid:-}" ] && kill -0 "$fg_pi_pid" 2>/dev/null; then
    kill -TERM "$fg_pi_pid" 2>/dev/null || true
    wait "$fg_pi_pid" 2>/dev/null || true
  fi
  slack_lock_release "$$"
}

_fg_on_signal() {
  local rc="$1"
  trap - EXIT INT TERM HUP
  if [ -n "${fg_pi_pid:-}" ] && kill -0 "$fg_pi_pid" 2>/dev/null; then
    kill -TERM "$fg_pi_pid" 2>/dev/null || true
    wait "$fg_pi_pid" 2>/dev/null || true
  fi
  slack_lock_release "$$"
  exit "$rc"
}

start_pi() {
  local session="client-slack-pi" log="/tmp/client-slack-pi.log"
  local bridge_dir="$HARNESS/.pi/bridge"
  local bridge_entry="$bridge_dir/node_modules/pi-messenger-bridge/dist/index.js"
  local bridge_pin_file="$bridge_dir/.agro-pin"
  local recovery_entry="$HARNESS/.pi/bridge-recovery/index.ts"
  local slack_prompt_file="$HARNESS/.pi/slack-prompt.md"

  if slack_lock_read; then
    slack_lock_print_active
    return 1
  fi

  command -v pi >/dev/null 2>&1 \
    || { echo "[gateway] 'pi' not found on PATH — run inside the sandbox" >&2; return 1; }

  resolve_slack_tokens
  local missing_keys=()
  [ -z "${PI_SLACK_APP_TOKEN:-}" ] && missing_keys+=(PI_SLACK_APP_TOKEN)
  [ -z "${PI_SLACK_BOT_TOKEN:-}" ] && missing_keys+=(PI_SLACK_BOT_TOKEN)

  if [ "${#missing_keys[@]}" -gt 0 ]; then
    if [ "${headless:-0}" -eq 0 ] && [ -t 0 ] && [ -t 1 ]; then
      local wizard_script="$HARNESS/.agro/scripts/slack-wizard.mjs"
      [ -f "$wizard_script" ] || wizard_script="$SCRIPT_DIR/slack-wizard.mjs"
      node -- "$wizard_script" --env-file "$SLACK_ENV" || return 1
      resolve_slack_tokens
      if [ -z "${PI_SLACK_APP_TOKEN:-}" ] || [ -z "${PI_SLACK_BOT_TOKEN:-}" ]; then
        slack_canceled=1
        return 0
      fi
    else
      local key
      echo "[gateway] missing required Slack token(s): ${missing_keys[*]}" >&2
      for key in "${missing_keys[@]}"; do
        echo "[gateway] remedy: agro secret set $key" >&2
      done
      return 1
    fi
  fi

  local preflight_script="$HARNESS/.agro/scripts/slack-preflight.mjs"
  [ -f "$preflight_script" ] || preflight_script="$SCRIPT_DIR/slack-preflight.mjs"
  node "$preflight_script" || return 1

  if [ "${headless:-0}" -eq 0 ]; then
    if ! slack_lock_acquire foreground "$$"; then
      return 1
    fi
    fg_pi_pid=""
    trap '_fg_on_exit' EXIT
    trap '_fg_on_signal 130' INT
    trap '_fg_on_signal 143' TERM
    trap '_fg_on_signal 129' HUP
  fi

  local installed_pin=""
  mkdir -p "$bridge_dir"
  [ -f "$bridge_pin_file" ] && installed_pin="$(cat "$bridge_pin_file" 2>/dev/null || true)"
  if [ ! -f "$bridge_entry" ] || [ "$installed_pin" != "$FORK_PIN" ]; then
    echo "[gateway] installing pi-messenger-bridge ($FORK_PIN) …"
    if ! npm install --prefix "$bridge_dir" --no-fund --no-audit "$FORK_PIN"; then
      echo "[gateway] npm install failed" >&2
      [ "${headless:-0}" -eq 0 ] && slack_lock_release "$$"
      return 1
    fi
    printf '%s\n' "$FORK_PIN" >"$bridge_pin_file"
  fi

  if ! bash "$HARNESS/.devcontainer/seed-msg-bridge.sh" "$HARNESS/.pi/msg-bridge.json"; then
    [ "${headless:-0}" -eq 0 ] && slack_lock_release "$$"
    return 1
  fi

  if [ "${headless:-0}" -eq 0 ]; then
    rm -f "$HOME/.pi/msg-bridge.lock" 2>/dev/null || true
    local pi_args=(--extension "$bridge_entry" --extension "$recovery_entry" --append-system-prompt "$slack_prompt_file" --approve)
    if [ -n "${pi_session:-}" ]; then
      pi_args+=(--session "$pi_session")
    elif [ "${pi_resume_picker:-0}" -eq 1 ]; then
      pi_args+=(--resume)
    elif [ "${pi_continue:-0}" -eq 1 ]; then
      pi_args+=(--continue)
    fi
    pi "${pi_args[@]}" <&0 &
    fg_pi_pid=$!
    local pi_rc=0
    wait "$fg_pi_pid" || pi_rc=$?
    fg_pi_pid=""
    slack_lock_release "$$"
    if [ "$pi_rc" -ne 0 ]; then
      echo "[gateway] pi exited with status $pi_rc" >&2
    fi
    return "$pi_rc"
  fi

  if slack_lock_read; then
    slack_lock_print_active
    return 1
  fi

  local envf; envf=$(mktemp /tmp/client-slack-pi-env.XXXXXX) || return 1
  chmod 600 "$envf"
  {
    printf 'export HARNESS=%q\n'        "$HARNESS"
    printf 'export BRIDGE_ENTRY=%q\n'   "$bridge_entry"
    printf 'export RECOVERY_ENTRY=%q\n' "$recovery_entry"
    printf 'export SLACK_PROMPT_FILE=%q\n' "$slack_prompt_file"
    printf 'export LOG=%q\n'            "$log"
    [ -n "${GATEWAY_STATE_DIR:-}" ] && printf 'export GATEWAY_STATE_DIR=%q\n' "$GATEWAY_STATE_DIR"
    [ -n "${PI_SLACK_APP_TOKEN:-}" ] && printf 'export PI_SLACK_APP_TOKEN=%q\n' "$PI_SLACK_APP_TOKEN"
    [ -n "${PI_SLACK_BOT_TOKEN:-}" ] && printf 'export PI_SLACK_BOT_TOKEN=%q\n' "$PI_SLACK_BOT_TOKEN"
    printf 'unset PI_SESSION PI_CONTINUE\n'
    [ -n "${pi_session:-}" ] && printf 'export PI_SESSION=%q\n' "$pi_session"
    [ "${pi_continue:-0}" -eq 1 ] && printf 'export PI_CONTINUE=1\n'
  } >>"$envf"

  if tmux new-session -d -s "$session" \
       "bash -c '. \"$envf\"; rm -f \"$envf\"; exec bash \"$HARNESS/.devcontainer/client-slack-supervise.sh\"'"; then
    tmux pipe-pane -o -t "$session" "$ANSI_STRIP >> $log" 2>/dev/null || true
  else
    rm -f "$envf"
    echo "[gateway] failed to start $session" >&2
    return 1
  fi
}

hermes_env_key_supplied() {
  local key="$1" env_file="$2"
  [ -n "${!key:-}" ] || { [ -f "$env_file" ] && grep -Eq "^[[:space:]]*(export[[:space:]]+)?${key}[[:space:]]*=[[:space:]]*(\"[^\"]+\"|'[^']+'|[^[:space:]\"'#])" "$env_file"; }
}

check_hermes_teams_keys() {
  local env_file="$1/.env" legacy canonical status=0
  for legacy in CLIENT_ID CLIENT_SECRET TENANT_ID; do
    canonical="TEAMS_$legacy"
    if hermes_env_key_supplied "$legacy" "$env_file" && ! hermes_env_key_supplied "$canonical" "$env_file"; then
      echo "[gateway] legacy Teams key $legacy requires $canonical." >&2
      status=1
    fi
  done
  if [ "$status" -ne 0 ]; then
    echo "[gateway] configure the required TEAMS_* keys in the selected home's .env or environment, then retry." >&2
    echo "[gateway] gateway startup does not copy credential values or rewrite .env." >&2
  fi
  return "$status"
}

ensure_hermes_gateway_cwd() {
  hermes_workspace_configure "$HARNESS" "$1" "$2" "$3"
}

print_hermes_setup() {
  local hermes_home="${HERMES_GATEWAY_HOME:-$HARNESS/.hermes}"
  local gateway_cwd="${HERMES_GATEWAY_CWD:-$HARNESS}"
  local q_home q_cwd
  printf -v q_home '%q' "$hermes_home"
  printf -v q_cwd '%q' "$gateway_cwd"
  printf 'Hermes gateway setup is managed natively by Hermes.\n'
  printf '  HERMES_HOME=%s\n' "$hermes_home"
  printf '  HERMES_GATEWAY_CWD=%s\n' "$gateway_cwd"
  printf '\nRun:\n'
  printf '  HERMES_HOME=%s HERMES_GATEWAY_CWD=%s hermes gateway setup\n' "$q_home" "$q_cwd"
}

start_hermes() {
  local session="client-slack-hermes" log="/tmp/client-slack-hermes.log"
  local hermes_home="${HERMES_GATEWAY_HOME:-$HARNESS/.hermes}"
  local gateway_cwd="${HERMES_GATEWAY_CWD:-$HARNESS}"
  local inherited_home="${HERMES_HOME:-}"
  [ -n "${HERMES_GATEWAY_HOME:-}" ] && inherited_home="$hermes_home"
  hermes_workspace_check "$HARNESS" "$hermes_home" "$inherited_home" || return 1
  check_hermes_teams_keys "$hermes_home" || return 1
  local hermes_bin="/usr/local/bin/hermes"
  if [ ! -x "$hermes_bin" ]; then
    hermes_bin=$(command -v hermes 2>/dev/null) \
      || { echo "[gateway] 'hermes' not found on PATH" >&2; return 1; }
  fi
  ensure_hermes_gateway_cwd "$hermes_home" "$gateway_cwd" "$hermes_bin" || return 1

  local run_cmd
  printf -v run_cmd 'cd %q && export HERMES_HOME=%q HERMES_GATEWAY_CWD=%q && exec %q gateway run' \
    "$gateway_cwd" "$hermes_home" "$gateway_cwd" "$hermes_bin"

  local envf; envf=$(mktemp "${TMPDIR:-/tmp}/client-slack-hermes-env.XXXXXX") || return 1
  chmod 600 "$envf"
  {
    printf 'export HARNESS=%q\n'         "$HARNESS"
    printf 'export LOG=%q\n'             "$log"
    printf 'export GATEWAY_BACKEND=%q\n' "hermes"
    printf 'export SUPERVISE_CMD=%q\n'   "$run_cmd"
  } >>"$envf"

  local supervisor_cmd
  # shellcheck disable=SC2016
  printf -v supervisor_cmd '. %q; rm -f %q; exec bash "$HARNESS/.devcontainer/client-slack-supervise.sh"' "$envf" "$envf"
  printf -v supervisor_cmd 'bash -c %q' "$supervisor_cmd"
  if tmux new-session -d -s "$session" "$supervisor_cmd"; then
    tmux pipe-pane -o -t "$session" "$ANSI_STRIP >> $log" 2>/dev/null || true
  else
    rm -f "$envf"
    echo "[gateway] failed to start $session" >&2
    return 1
  fi
}

print_openclaw_setup() {
  local state_dir="$HARNESS/.openclaw"
  local q_state_dir
  printf -v q_state_dir '%q' "$state_dir"
  printf 'OpenClaw setup is managed natively by OpenClaw.\n'
  printf '  OPENCLAW_STATE_DIR=%s\n' "$state_dir"
  printf '\nRun:\n'
  printf '  OPENCLAW_STATE_DIR=%s openclaw configure\n' "$q_state_dir"
}

start_openclaw() {
  local session="client-openclaw" log="/tmp/client-openclaw.log"
  local state_dir="$HARNESS/.openclaw"
  openclaw_workspace_check "$HARNESS" "$state_dir" "${OPENCLAW_STATE_DIR:-}" || return 1
  local openclaw_bin
  openclaw_bin=$(command -v openclaw 2>/dev/null) || openclaw_bin="$HOME/.local/bin/openclaw"
  [ -x "$openclaw_bin" ] \
    || { echo "[gateway] 'openclaw' not found on PATH — run: agro harness install openclaw" >&2; return 1; }

  local run_cmd
  printf -v run_cmd 'cd %q && export OPENCLAW_STATE_DIR=%q && exec %q gateway run --bind loopback' \
    "$HARNESS" "$state_dir" "$openclaw_bin"

  local envf; envf=$(mktemp "${TMPDIR:-/tmp}/client-openclaw-env.XXXXXX") || return 1
  chmod 600 "$envf"
  {
    printf 'export HARNESS=%q\n'         "$HARNESS"
    printf 'export LOG=%q\n'             "$log"
    printf 'export GATEWAY_BACKEND=%q\n' "openclaw"
    printf 'export SUPERVISE_CMD=%q\n'   "$run_cmd"
  } >>"$envf"

  local supervisor_cmd
  # shellcheck disable=SC2016
  printf -v supervisor_cmd '. %q; rm -f %q; exec bash "$HARNESS/.devcontainer/client-slack-supervise.sh"' "$envf" "$envf"
  printf -v supervisor_cmd 'bash -c %q' "$supervisor_cmd"
  if tmux new-session -d -s "$session" "$supervisor_cmd"; then
    tmux pipe-pane -o -t "$session" "$ANSI_STRIP >> $log" 2>/dev/null || true
  else
    rm -f "$envf"
    echo "[gateway] failed to start $session" >&2
    return 1
  fi
}

cmd="${1:-}"
is_slack=0
case "$cmd" in
  status|--status) show_status; exit 0 ;;
  -h|--help)       usage; exit 0 ;;
  pi)              is_slack=1 ;;
  slack|msg-bridge|msgbridge)
    echo "[gateway] warning: 'agro gateway $cmd' is deprecated; use 'agro gateway pi' instead (kept until the next major release)." >&2
    is_slack=1
    ;;
  hermes|openclaw) ;;
  "")              usage >&2; exit 2 ;;
  *)               echo "[gateway] unknown client/command: $cmd" >&2; usage >&2; exit 2 ;;
esac
backend="$cmd"; shift
[ "$is_slack" -eq 1 ] && backend="pi"

action="start"; attach=0; headless=0
pi_session=""; pi_resume_picker=0; pi_continue=0; session_flag_count=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --headless) headless=1; shift ;;
    --attach)   attach=1; shift ;;
    --restart)  action="restart"; shift ;;
    --stop)     action="stop"; shift ;;
    --session)
      if [ "$#" -lt 2 ] || [ -z "$2" ] || [[ "$2" == -* ]]; then
        echo "[gateway] --session requires a session ID or file path." >&2
        exit 2
      fi
      if [ "$session_flag_count" -gt 0 ]; then
        echo "[gateway] --session, --resume/-r, and --continue/-c are mutually exclusive and may only be specified once." >&2
        exit 2
      fi
      pi_session="$2"
      session_flag_count=$((session_flag_count + 1))
      shift 2
      ;;
    --session=*)
      session_val="${1#--session=}"
      if [ -z "$session_val" ] || [[ "$session_val" == -* ]]; then
        echo "[gateway] --session requires a non-empty session ID or file path." >&2
        exit 2
      fi
      if [ "$session_flag_count" -gt 0 ]; then
        echo "[gateway] --session, --resume/-r, and --continue/-c are mutually exclusive and may only be specified once." >&2
        exit 2
      fi
      pi_session="$session_val"
      session_flag_count=$((session_flag_count + 1))
      shift
      ;;
    --resume=*)
      session_val="${1#--resume=}"
      if [ -z "$session_val" ] || [[ "$session_val" == -* ]]; then
        echo "[gateway] --resume= requires a non-empty session ID or file path." >&2
        exit 2
      fi
      if [ "$session_flag_count" -gt 0 ]; then
        echo "[gateway] --session, --resume/-r, and --continue/-c are mutually exclusive and may only be specified once." >&2
        exit 2
      fi
      pi_session="$session_val"
      session_flag_count=$((session_flag_count + 1))
      shift
      ;;
    --resume|-r)
      if [ "$session_flag_count" -gt 0 ]; then
        echo "[gateway] --session, --resume/-r, and --continue/-c are mutually exclusive and may only be specified once." >&2
        exit 2
      fi
      if [ "$#" -ge 2 ] && [ -n "$2" ] && [[ "$2" != -* ]]; then
        pi_session="$2"
        session_flag_count=$((session_flag_count + 1))
        shift 2
      else
        pi_resume_picker=1
        session_flag_count=$((session_flag_count + 1))
        shift
      fi
      ;;
    --continue|-c)
      if [ "$session_flag_count" -gt 0 ]; then
        echo "[gateway] --session, --resume/-r, and --continue/-c are mutually exclusive and may only be specified once." >&2
        exit 2
      fi
      pi_continue=1
      session_flag_count=$((session_flag_count + 1))
      shift
      ;;
    *) echo "[gateway] unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [ "$is_slack" -eq 0 ] && [ "$session_flag_count" -gt 0 ]; then
  echo "[gateway] --session, --resume/-r, and --continue/-c are only supported for 'agro gateway pi'." >&2
  exit 2
fi

if [ "$is_slack" -eq 1 ] && [ "$session_flag_count" -gt 0 ]; then
  if [ "$action" = "stop" ]; then
    echo "[gateway] --session, --resume/-r, and --continue/-c cannot be combined with --stop." >&2
    exit 2
  fi
  if [ "$attach" -eq 1 ] && [ "$action" != "restart" ]; then
    echo "[gateway] --session, --resume/-r, and --continue/-c cannot be combined with --attach without --restart." >&2
    exit 2
  fi
  if [ "$pi_resume_picker" -eq 1 ] && [ "$headless" -eq 1 ]; then
    echo "[gateway] --resume without a session ID requires an interactive terminal; in --headless mode use --resume <id|path>, --session <id|path>, or --continue." >&2
    exit 2
  fi
fi

if [ "$is_slack" -eq 1 ] && { [ "$attach" -eq 1 ] || [ "$action" = "restart" ] || [ "$action" = "stop" ]; }; then
  if [ "$headless" -eq 0 ]; then
    echo "[gateway] --attach, --restart, and --stop require --headless for 'agro gateway pi'." >&2
    echo "[gateway] pass --headless for tmux sessions, or manage foreground sessions in their Herdr tab." >&2
    exit 2
  fi
  if slack_lock_read && [ "$SLACK_OWNER_MODE" = "foreground" ]; then
    echo "[gateway] active Slack session is running in foreground mode (pid=$SLACK_OWNER_PID owner=$SLACK_OWNER_OWNER)." >&2
    echo "[gateway] --attach, --restart, and --stop only manage headless tmux sessions; manage the foreground session in its Herdr tab." >&2
    exit 1
  fi
fi

if [ "$action" = "start" ] && [ "$attach" -eq 0 ]; then
  case "$backend" in
    hermes)   print_hermes_setup; exit 0 ;;
    openclaw) print_openclaw_setup; exit 0 ;;
  esac
fi

session=$(session_name "$backend")

case "$action" in
  stop)
    if session_live "$session"; then
      tmux kill-session -t "$session" 2>/dev/null
      echo "[gateway] stopped $session"
    else
      echo "[gateway] $session not running"
    fi
    if [ "$is_slack" -eq 1 ]; then
      slack_lock_release_headless
    fi
    exit 0 ;;
  restart)
    if session_live "$session"; then tmux kill-session -t "$session" 2>/dev/null; echo "[gateway] killed $session"; fi
    if [ "$is_slack" -eq 1 ]; then
      slack_lock_release_headless
    fi ;;
esac

slack_canceled=0
if [ "$is_slack" -eq 1 ] && [ "$headless" -eq 0 ]; then
  start_pi || exit $?
  exit 0
fi

if [ "$is_slack" -eq 1 ] && [ "$attach" -eq 0 ] && slack_lock_read; then
  slack_lock_print_active
  exit 1
fi
if session_live "$session"; then
  echo "[gateway] $session already running"
else
  echo "[gateway] starting $session …"
  case "$backend" in
    pi)       start_pi       || exit 1 ;;
    hermes)   start_hermes   || exit 1 ;;
    openclaw) start_openclaw || exit 1 ;;
  esac
  [ "$slack_canceled" -eq 1 ] && exit 0
  echo "[gateway] $session started"
fi

if [ "$attach" -eq 1 ]; then
  exec tmux attach -t "$session"
fi
echo "[gateway] attach with:  tmux attach -t $session"

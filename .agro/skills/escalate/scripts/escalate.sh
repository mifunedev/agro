#!/usr/bin/env bash
set -euo pipefail

HARNESS="${AGRO_PROJECT_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)}"
PATHS_SH="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/../../../scripts/paths.sh"
if [ -f "$PATHS_SH" ]; then
  # shellcheck source=../../../scripts/paths.sh disable=SC1091
  . "$PATHS_SH"
  ENV_FILE="$(agro_env_file "$HARNESS")"
else
  ENV_FILE="$HARNESS/.devcontainer/.env"
fi
STATE_DIR="${ESCALATE_STATE_DIR:-$HOME/.agro/escalate}"
LOG_FILE="${ESCALATE_LOG:-$HARNESS/.agro/logs/escalations.jsonl}"
QUIET_HOURS="${ESCALATE_QUIET_HOURS:-12}"
TIMEOUT="${ESCALATE_TIMEOUT:-10}"
RESPONSE_MAX_CHARS="${ESCALATE_RESPONSE_MAX_CHARS:-280}"

usage() {
  cat <<'USAGE'
escalate.sh — deliver one operator-addressed escalation.

Usage:
  escalate.sh --summary <text> --needs <text> [options]
  escalate.sh --clear-key <slug>

Required:
  --summary <text>       What happened, in one or two sentences.
  --needs <text>         The decision only the operator can make.

Options:
  --tried <text>         What the session already attempted.
  --response <text>      Focused excerpt of the last output, truncated to
                         ESCALATE_RESPONSE_MAX_CHARS (default 280).
  --host <host>          Override the host name in <user>@<host>.
  --harness <name>       Override the harness name (agy, claude, codex, pi).
  --session <id-or-path> Session ID or path for the derived resume command.
  --resume <cmd>         Copy-pasteable command to resume the session.
  --link <url>           An issue, PR, or log URL.
  --key <slug>           Dedupe key; the same key is quiet for ESCALATE_QUIET_HOURS.
  --clear-key <slug>     Remove the quiet-window marker for <slug> and exit.
  --severity <level>     Severity level: warn (default), critical, or info.
  --force                Ignore the quiet window for this key.
  --channel <id>         Accepted for compatibility; ignored for webhook delivery.
  --supervisor <target>  Herdr target of the supervisor session; default is
                         AGRO_SUPERVISOR_PANE. Delivered before webhook.
  --dry-run              Print the resolved destinations and the rendered text.
  --help                 Print this text.

Destinations are attempted in order: supervisor, then webhook. When
AGRO_ESCALATE_TEAMS_WEBHOOK_URL is set, Teams takes priority over
AGRO_ESCALATE_SLACK_WEBHOOK_URL. A destination that fails is a no-op, never
an error. The exit code is 0 and stdout carries a destinations object. Read .ok:
it is true when at least one destination delivered.
USAGE
}

summary='' needs='' tried='' link='' key='' clear_key='' clear_key_set=0 severity='warn' supervisor='' host_arg='' harness_arg='' session_arg='' response_text='' resume='' dry_run=0 force=0
while [ $# -gt 0 ]; do
  case $1 in
    --summary)    summary=${2:-};       shift 2 ;;
    --needs)      needs=${2:-};         shift 2 ;;
    --tried)      tried=${2:-};         shift 2 ;;
    --response)   response_text=${2:-}; shift 2 ;;
    --host)       host_arg=${2:-};      shift 2 ;;
    --harness)    harness_arg=${2:-};   shift 2 ;;
    --session)    session_arg=${2:-};   shift 2 ;;
    --resume)     resume=${2:-};        shift 2 ;;
    --link)       link=${2:-};          shift 2 ;;
    --key)        key=${2:-};           shift 2 ;;
    --clear-key)
      clear_key_set=1
      if [ $# -lt 2 ]; then
        echo 'escalate: --clear-key requires a non-empty key' >&2
        exit 64
      fi
      clear_key=$2
      shift 2
      ;;
    --severity)
      if [ $# -lt 2 ]; then
        echo 'escalate: --severity requires a value (warn, critical, or info)' >&2
        exit 64
      fi
      severity=$2
      shift 2
      ;;
    --channel)    shift 2 ;;
    --supervisor) supervisor=${2:-};    shift 2 ;;
    --dry-run)    dry_run=1; shift ;;
    --force)      force=1;   shift ;;
    --help|-h)    usage; exit 0 ;;
    *) echo "escalate: unknown argument: $1" >&2; exit 64 ;;
  esac
done

marker_path() {
  printf '%s/%s' "$STATE_DIR" "$(printf '%s' "$1" | tr -c 'A-Za-z0-9._-' '_')"
}

if [ "$clear_key_set" -eq 1 ]; then
  [ -n "$clear_key" ] || { echo 'escalate: --clear-key requires a non-empty key' >&2; exit 64; }
  marker=$(marker_path "$clear_key")
  if [ -f "$marker" ]; then
    rm -f "$marker"
    jq -c -n --arg key "$clear_key" '{ok:true,cleared:true,key:$key}'
  else
    jq -c -n --arg key "$clear_key" '{ok:true,cleared:false,key:$key}'
  fi
  exit 0
fi

case "$severity" in
  warn)     slack_severity_icon=':warning:'; teams_severity_icon='⚠️' ;;
  critical) slack_severity_icon=':rotating_light:'; teams_severity_icon='🚨' ;;
  info)     slack_severity_icon=':information_source:'; teams_severity_icon='ℹ️' ;;
  *)        printf 'escalate: invalid --severity: %s (expected warn, critical, or info)\n' "$severity" >&2; exit 64 ;;
esac

[ -n "$summary" ] || { echo 'escalate: --summary is required' >&2; exit 64; }
[ -n "$needs" ]   || { echo 'escalate: --needs is required — an escalation names the decision only a human can make' >&2; exit 64; }

[ -n "$supervisor" ] || supervisor="${AGRO_SUPERVISOR_PANE:-}"

record() {
  mkdir -p "$(dirname "$LOG_FILE")" 2>/dev/null || return 0
  printf '%s\n' "$1" >>"$LOG_FILE" 2>/dev/null || true
}

resolve_env_var() {
  local name=$1 val=''
  val="${!name:-}"
  if [ -z "$val" ] && [ -f "$ENV_FILE" ]; then
    val=$(grep -E "^${name}=" "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2- || true)
    if [[ "$val" == \"*\" && ${#val} -ge 2 ]]; then
      val="${val#\"}"
      val="${val%\"}"
    elif [[ "$val" == \'*\' && ${#val} -ge 2 ]]; then
      val="${val#\'}"
      val="${val%\'}"
    fi
  fi
  printf '%s' "$val"
}

teams_webhook_url=$(resolve_env_var AGRO_ESCALATE_TEAMS_WEBHOOK_URL)
slack_webhook_url=$(resolve_env_var AGRO_ESCALATE_SLACK_WEBHOOK_URL)
webhook_reason=''
if [ -n "$teams_webhook_url" ]; then
  webhook_provider='teams'
  webhook_url="$teams_webhook_url"
else
  webhook_provider='slack'
  webhook_url="$slack_webhook_url"
  if [ -z "$webhook_url" ]; then
    webhook_reason="no AGRO_ESCALATE_TEAMS_WEBHOOK_URL or AGRO_ESCALATE_SLACK_WEBHOOK_URL in the environment or $ENV_FILE"
  fi
fi

user="${USER:-$(whoami 2>/dev/null || echo unknown)}"
if [ -n "$host_arg" ]; then
  host="$host_arg"
elif [ -n "${AGRO_HOST:-}" ]; then
  host="$AGRO_HOST"
elif [ -n "${SANDBOX_NAME:-}" ]; then
  host="$SANDBOX_NAME"
else
  host=$(hostname 2>/dev/null || echo unknown)
fi
branch=$(git -C "$HARNESS" rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)

herdr_query() {
  if command -v timeout >/dev/null 2>&1; then
    timeout "$TIMEOUT" herdr "$@" 2>/dev/null || true
  else
    herdr "$@" 2>/dev/null || true
  fi
}

format_herdr_segment() {
  local kind=$1 label=$2 id=$3
  if [ -n "$label" ] && [ -n "$id" ] && [ "$label" != "$id" ]; then
    printf '%s %s (%s)' "$kind" "$label" "$id"
  elif [ -n "$id" ]; then
    printf '%s %s' "$kind" "$id"
  elif [ -n "$label" ]; then
    printf '%s %s' "$kind" "$label"
  fi
}

pane_id='' tab_id='' pane_agent='' pane_session='' herdr_location=''
if command -v herdr >/dev/null 2>&1; then
  pane_json=$(herdr_query pane current)
  if [ -n "$pane_json" ]; then
    pane_id=$(printf '%s' "$pane_json" | jq -r '.result.pane.pane_id // empty' 2>/dev/null || true)
    tab_id=$(printf '%s' "$pane_json" | jq -r '.result.pane.tab_id // empty' 2>/dev/null || true)
    pane_agent=$(printf '%s' "$pane_json" | jq -r '.result.pane.agent // empty' 2>/dev/null || true)
    pane_session=$(printf '%s' "$pane_json" | jq -r '.result.pane.agent_session_id // .result.pane.agent_session_path // empty' 2>/dev/null || true)
    if [ -n "$pane_id" ]; then
      workspace_id=$(printf '%s' "$pane_json" | jq -r '.result.pane.workspace_id // empty' 2>/dev/null || true)
      pane_label=$(printf '%s' "$pane_json" | jq -r '.result.pane.label // empty' 2>/dev/null || true)
      workspace_label=''
      if [ -n "$workspace_id" ]; then
        ws_json=$(herdr_query workspace list)
        if [ -n "$ws_json" ]; then
          workspace_label=$(printf '%s' "$ws_json" | jq -r --arg ws "$workspace_id" '(.result.workspaces // [])[] | select(.workspace_id == $ws) | (.label // .name // empty)' 2>/dev/null | head -n 1 || true)
        fi
      fi
      tab_label=''
      if [ -n "$tab_id" ]; then
        tab_json=$(herdr_query tab get "$tab_id")
        if [ -n "$tab_json" ]; then
          tab_label=$(printf '%s' "$tab_json" | jq -r '.result.tab.label // .result.tab.name // empty' 2>/dev/null || true)
        fi
      fi
      [ -n "$tab_label" ] || tab_label="$pane_label"
      agent_name=''
      agent_json=$(herdr_query agent get "$pane_id")
      if [ -n "$agent_json" ]; then
        agent_name=$(printf '%s' "$agent_json" | jq -r '.result.agent.name // .result.agent.agent // empty' 2>/dev/null || true)
      fi
      [ -n "$agent_name" ] || agent_name="$pane_agent"
      herdr_parts=()
      [ -n "$workspace_id" ] && herdr_parts+=("$(format_herdr_segment workspace "$workspace_label" "$workspace_id")")
      if [ -n "$tab_id" ] || [ -n "$tab_label" ]; then
        herdr_parts+=("$(format_herdr_segment tab "$tab_label" "$tab_id")")
      fi
      herdr_parts+=("$(format_herdr_segment pane "$agent_name" "$pane_id")")
      herdr_location=$(printf '%s · ' "${herdr_parts[@]}")
      herdr_location="${herdr_location% · }"
    fi
  fi
fi

formatted_response=''
if [ -n "$response_text" ]; then
  formatted_response=$(printf '%s' "$response_text" | tr '\r\n\t' '   ' | sed -E 's/ +/ /g; s/^ //; s/ $//')
  if [ "${#formatted_response}" -gt "$RESPONSE_MAX_CHARS" ]; then
    formatted_response="${formatted_response:0:$RESPONSE_MAX_CHARS}..."
  fi
fi

if [ -n "$harness_arg" ]; then
  harness="$harness_arg"
elif [ -n "${AGRO_HARNESS:-}" ]; then
  harness="$AGRO_HARNESS"
else
  harness="$pane_agent"
fi
harness=$(printf '%s' "$harness" | tr '[:upper:]' '[:lower:]')

if [ -n "$session_arg" ]; then
  session="$session_arg"
elif [ -n "${AGRO_SESSION_ID:-}" ]; then
  session="$AGRO_SESSION_ID"
elif [ -n "${CLAUDE_SESSION_ID:-}" ]; then
  session="$CLAUDE_SESSION_ID"
else
  session="$pane_session"
fi

if [ -z "$resume" ]; then
  case "$harness" in
    agy)
      if [ -n "$session" ]; then resume="agy --resume $session"; else resume="agy --resume"; fi
      ;;
    claude)
      if [ -n "$session" ]; then resume="claude --resume $session"; else resume="claude --resume"; fi
      ;;
    codex)
      if [ -n "$session" ]; then resume="codex resume $session"; else resume="codex resume --last"; fi
      ;;
    pi)
      if [ -n "$session" ]; then resume="pi --session $session"; else resume="pi --resume"; fi
      ;;
  esac
fi

timestamp=$(date -u +%FT%TZ)
if [ "$webhook_provider" = 'teams' ]; then
  teams_header=$(printf '%s **Escalation** (%s@%s · %s) | %s' "$teams_severity_icon" "$user" "$host" "$branch" "$timestamp")
  text=$(printf '%s\n%s\n\n- **Needs:** %s' "$teams_header" "$summary" "$needs")
  [ -n "$tried" ] && text=$(printf '%s\n- **Tried:** %s' "$text" "$tried")
  [ -n "$formatted_response" ] && text=$(printf '%s\n- **Response:** %s' "$text" "$formatted_response")
  [ -n "$herdr_location" ] && text=$(printf '%s\n- **Where:** %s' "$text" "$herdr_location")
  # shellcheck disable=SC2016
  [ -n "$resume" ] && text=$(printf '%s\n- **Resume:** `%s`' "$text" "$resume")
  [ -n "$link" ] && text=$(printf '%s\n%s' "$text" "$link")
else
  text=$(printf '%s *Escalation* (%s@%s · %s) | %s\n%s\n\n• *Needs:* %s' "$slack_severity_icon" "$user" "$host" "$branch" "$timestamp" "$summary" "$needs")
  [ -n "$tried" ] && text=$(printf '%s\n• *Tried:* %s' "$text" "$tried")
  [ -n "$formatted_response" ] && text=$(printf '%s\n• *Response:* %s' "$text" "$formatted_response")
  [ -n "$herdr_location" ] && text=$(printf '%s\n• *Where:* %s' "$text" "$herdr_location")
  # shellcheck disable=SC2016
  [ -n "$resume" ] && text=$(printf '%s\n• *Resume:* `%s`' "$text" "$resume")
  [ -n "$link" ] && text=$(printf '%s\n%s' "$text" "$link")
fi

if [ "$dry_run" -eq 1 ]; then
  webhook_configured=false
  [ -n "$webhook_url" ] && webhook_configured=true
  jq -n \
    --arg supervisor "$supervisor" \
    --arg webhookProvider "$webhook_provider" \
    --argjson webhookConfigured "$webhook_configured" \
    --arg severity "$severity" \
    --arg text "$text" \
    '{dryRun:true,supervisor:$supervisor,webhookProvider:$webhookProvider,webhookConfigured:$webhookConfigured,severity:$severity,text:$text}'
  exit 0
fi

if [ -n "$key" ] && [ "$force" -eq 0 ]; then
  marker=$(marker_path "$key")
  if [ -f "$marker" ]; then
    last=$(cat "$marker" 2>/dev/null || echo 0)
    age=$(( $(date -u +%s) - last ))
    if [ "$age" -lt $(( QUIET_HOURS * 3600 )) ]; then
      printf 'escalate: suppressed — key %s already escalated %sh ago (quiet window %sh); use --force to override\n' \
        "$key" "$(( age / 3600 ))" "$QUIET_HOURS" >&2
      exit 75
    fi
  fi
fi

run_herdr() {
  if command -v timeout >/dev/null 2>&1; then
    timeout "$TIMEOUT" herdr "$@" >/dev/null 2>&1
  else
    herdr "$@" >/dev/null 2>&1
  fi
}

supervisor_ok=false
supervisor_reason=''
if [ -n "$supervisor" ]; then
  if ! command -v herdr >/dev/null 2>&1; then
    supervisor_reason='herdr is not installed'
  elif ! run_herdr agent send "$supervisor" "$text"; then
    supervisor_reason="herdr agent send failed for target $supervisor; the pane, the agent, or the Herdr server is unavailable"
  elif ! run_herdr pane send-keys "$supervisor" Enter; then
    supervisor_reason="herdr pane send-keys failed for target $supervisor; the text was written but not submitted"
  else
    supervisor_ok=true
    supervisor_reason="delivered to $supervisor"
  fi
fi

webhook_ok=false
if [ -z "$webhook_reason" ]; then
  if [ "$webhook_provider" = 'teams' ]; then
    # shellcheck disable=SC2016
    payload=$(jq -n \
      --arg header "$teams_header" \
      --arg summary "$summary" \
      --arg needs "$needs" \
      --arg tried "$tried" \
      --arg response "$formatted_response" \
      --arg where "$herdr_location" \
      --arg resume "$resume" \
      --arg link "$link" \
      '{
        type: "message",
        attachments: [
          {
            contentType: "application/vnd.microsoft.card.adaptive",
            contentUrl: null,
            content: {
              "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
              type: "AdaptiveCard",
              version: "1.4",
              body: (
                [
                  {type: "TextBlock", text: $header, wrap: true},
                  {type: "TextBlock", text: $summary, wrap: true},
                  {type: "TextBlock", text: ("**Needs:** " + $needs), wrap: true}
                ]
                + (if $tried != "" then [{type: "TextBlock", text: ("**Tried:** " + $tried), wrap: true}] else [] end)
                + (if $response != "" then [{type: "TextBlock", text: ("**Response:** " + $response), wrap: true}] else [] end)
                + (if $where != "" then [{type: "TextBlock", text: ("**Where:** " + $where), wrap: true}] else [] end)
                + (if $resume != "" then [{type: "TextBlock", text: ("**Resume:** `" + $resume + "`"), wrap: true}] else [] end)
                + (if $link != "" then [{type: "TextBlock", text: $link, wrap: true}] else [] end)
              )
            }
          }
        ]
      }')
    provider_label='Teams'
  else
    payload=$(jq -n --arg text "$text" '{text:$text}')
    provider_label='Slack'
  fi
  if response=$(printf '%s' "$payload" | curl -sS --max-time "$TIMEOUT" \
    --config <(printf 'url = "%s"\n' "$webhook_url") \
    -X POST \
    -H 'Content-Type: application/json; charset=utf-8' \
    --data @- \
    -w '\n%{http_code}' 2>/dev/null); then
    http_code="${response##*$'\n'}"
    if [[ "$http_code" =~ ^2[0-9][0-9]$ ]]; then
      webhook_ok=true
      webhook_reason='delivered'
    else
      webhook_reason="${provider_label} webhook returned HTTP ${http_code:-unknown}"
    fi
  else
    webhook_reason="transport failure calling ${provider_label} webhook"
  fi
fi

destinations=$(jq -n \
  --argjson supervisorAttempted "$([ -n "$supervisor" ] && echo true || echo false)" \
  --arg supervisorTarget "$supervisor" \
  --argjson supervisorOk "$supervisor_ok" --arg supervisorReason "$supervisor_reason" \
  --arg webhookProvider "$webhook_provider" \
  --argjson webhookOk "$webhook_ok" --arg webhookReason "$webhook_reason" \
  'if $supervisorAttempted
   then {supervisor:{ok:$supervisorOk,reason:$supervisorReason,target:$supervisorTarget}}
   else {} end
   + {($webhookProvider):{ok:$webhookOk,reason:$webhookReason}}')

ok=false
{ [ "$supervisor_ok" = true ] || [ "$webhook_ok" = true ]; } && ok=true

if [ "$ok" = true ] && [ -n "$key" ]; then
  mkdir -p "$STATE_DIR"
  date -u +%s >"$(marker_path "$key")"
fi

first_reason="$webhook_reason"
[ -n "$supervisor" ] && [ "$supervisor_ok" != true ] && first_reason="$supervisor_reason"

record "$(jq -c -n --arg at "$(date -u +%FT%TZ)" --argjson ok "$ok" --argjson destinations "$destinations" \
  --arg supervisor "$supervisor" --arg severity "$severity" \
  --arg summary "$summary" --arg needs "$needs" --arg tried "$tried" --arg link "$link" --arg key "$key" \
  '{at:$at,ok:$ok,skipped:($ok|not),destinations:$destinations,
    supervisor:$supervisor,severity:$severity,summary:$summary,needs:$needs,tried:$tried,link:$link,key:$key}')"

if [ "$ok" != true ]; then
  printf 'escalate: no-op — %s; the operator was NOT reached\n' "$first_reason" >&2
fi

jq -c -n --argjson ok "$ok" --argjson destinations "$destinations" \
  --arg reason "$first_reason" \
  'if $ok then {ok:true,destinations:$destinations}
   else {ok:false,skipped:true,reason:$reason,destinations:$destinations} end'

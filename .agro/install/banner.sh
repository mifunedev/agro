#!/usr/bin/env bash

case $- in *i*) ;; *) return 0 ;; esac

[ -n "$AGRO_BANNER_SHOWN" ] && return 0
export AGRO_BANNER_SHOWN=1


_agro_has_binary() {
  if [ -n "${ZSH_VERSION:-}" ]; then
    _agro_binary_path=$(whence -p "$1" 2>/dev/null)
  else
    _agro_binary_path=$(type -P "$1" 2>/dev/null)
  fi
  case "$_agro_binary_path" in
    /*) [ -x "$_agro_binary_path" ] ;;
    *) return 1 ;;
  esac
}

cli_bin="${AGRO_BIN:-agro}"
sandbox_name="${SANDBOX_NAME:-$(hostname)}"
timezone="${TZ:-$(date +%Z 2>/dev/null)}"
project_dir="${HOME}/harness"

overlays=""
config_json="${HOME}/harness/.agro/config.json"
[ -f "$config_json" ] || config_json="${HOME}/harness/config.json"
if _agro_has_binary jq; then
  overlays=$(jq -r \
    '.composeOverrides[]? | sub("^\\.devcontainer/docker-compose\\."; "") | sub("\\.yml$"; "")' \
    "$config_json" 2>/dev/null \
    | paste -sd, -)
fi
[ -z "$overlays" ] && overlays="(none)"


case "${AGRO_BANNER_STATUS_STYLE:-auto}" in
  emoji)
    status_ok="✅"
    status_x="❌"
    status_empty="⬜"
    ;;
  legacy)
    status_ok="[✓]"
    status_x="[✗]"
    status_empty="[ ]"
    ;;
  *)
    if printf '%s' "${LC_ALL:-${LC_CTYPE:-${LANG:-}}}" | grep -qiE 'utf-?8'; then
      status_ok="✅"
      status_x="❌"
      status_empty="⬜"
    else
      status_ok="[✓]"
      status_x="[✗]"
      status_empty="[ ]"
    fi
    ;;
esac

gh_status="$status_x"
gh_detail="not authenticated — run: gh auth login"
if _agro_has_binary gh && [ -z "${GH_TOKEN:-}${GITHUB_TOKEN:-}" ] \
  && grep -qE '^[[:space:]]*oauth_token: agro-broker-placeholder[[:space:]]*$' \
    "${GH_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/gh}/hosts.yml" 2>/dev/null; then
  gh_status="$status_ok"
  gh_detail="connected through Console"
elif _agro_has_binary gh && gh auth status -h github.com >/dev/null 2>&1; then
  gh_user=$(gh api user --jq .login 2>/dev/null)
  if [ -n "$gh_user" ]; then
    gh_status="$status_ok"
    gh_detail="authenticated as ${gh_user}"
  else
    gh_status="$status_ok"
    gh_detail="authenticated"
  fi
fi

claude_status="$status_x"
claude_detail="not installed — run: ${cli_bin} harness install claude"
if _agro_has_binary claude; then
  claude_detail="not authenticated — run: claude"
  if [ -s "${HOME}/.claude/.credentials.json" ]; then
    claude_status="$status_ok"
    claude_detail="authenticated"
  fi
fi

codex_status="$status_x"
codex_detail="not installed — run: ${cli_bin} harness install codex"
if _agro_has_binary codex; then
  codex_detail="not authenticated — run: codex"
  if [ -s "${HOME}/.codex/auth.json" ]; then
    codex_status="$status_ok"
    codex_detail="authenticated"
  fi
fi

pi_status="$status_x"
pi_detail="not installed — run: ${cli_bin} harness install pi"
if _agro_has_binary pi; then
  pi_detail="not authenticated — run: pi"
  if [ -s "${HOME}/.pi/agent/auth.json" ]; then
    pi_status="$status_ok"
    pi_detail="authenticated"
  fi
fi

opencode_status="$status_x"
opencode_detail="not installed — run: ${cli_bin} harness install opencode"
if _agro_has_binary opencode; then
  if [ -s "${HOME}/.local/share/opencode/auth.json" ]; then
    opencode_status="$status_ok"
    opencode_detail="authenticated"
  else
    opencode_status="$status_ok"
    opencode_detail="installed — run: opencode auth login"
  fi
fi

grok_status="$status_x"
grok_detail="not installed — run: ${cli_bin} harness install grok"
if _agro_has_binary grok; then
  if [ -s "${HOME}/.grok/auth.json" ]; then
    grok_status="$status_ok"
    grok_detail="authenticated"
  elif [ -n "${XAI_API_KEY:-}" ]; then
    grok_status="$status_ok"
    grok_detail="configured via XAI_API_KEY"
  else
    grok_status="$status_ok"
    grok_detail="installed — run: grok login --device-auth (or grok login)"
  fi
fi

antigravity_status="$status_x"
antigravity_detail="not installed — run: ${cli_bin} harness install antigravity"
if _agro_has_binary agy; then
  antigravity_status="$status_ok"
  antigravity_detail="installed — run: agy"
fi

hermes_status="$status_x"
hermes_detail="not installed — run: ${cli_bin} harness install hermes"
if _agro_has_binary hermes; then
  if [ -s "${HERMES_HOME:-${AGRO_PROJECT_ROOT:-$HOME/harness}/.hermes}/auth.json" ]; then
    hermes_status="$status_ok"
    hermes_detail="authenticated"
  else
    hermes_status="$status_ok"
    hermes_detail="installed — run: hermes setup"
  fi
fi

dashboard_status=""
dashboard_detail=""
if _agro_has_binary hermes; then
  dashboard_enabled=""
  dashboard_port=9119
  if _agro_has_binary jq && [ -f "$project_dir/agro.json" ]; then
    dashboard_enabled="$(jq -r '.hermesDashboard.enabled // false' "$project_dir/agro.json" 2>/dev/null)"
    dashboard_port="$(jq -r '.hermesDashboard.port // 9119' "$project_dir/agro.json" 2>/dev/null)"
  fi
  if echo "${dashboard_enabled:-}" | grep -qiE '^(true|1|yes|on)$'; then
    if tmux has-session -t app-hermes-dashboard 2>/dev/null; then
      dashboard_status="$status_ok"
      dashboard_detail="dashboard — http://127.0.0.1:${dashboard_port}"
    else
      dashboard_status="$status_x"
      dashboard_detail="dashboard — enabled but not running (see /tmp/app-hermes-dashboard.log)"
    fi
  else
    dashboard_status="$status_empty"
    dashboard_detail="dashboard — disabled (${cli_bin} config set hermesDashboard.enabled true)"
  fi
fi

# agro CLI — verify the bind-mounted package built and symlinked
agro_status="$status_x"
agro_detail="not installed — check entrypoint logs"
if _agro_has_binary agro; then
  agro_version=$(agro --version 2>/dev/null | head -1)
  agro_status="$status_ok"
  agro_detail="${agro_version:-installed}"
fi


printf '\n'
printf '━━━ agro: %s ━━━\n' "$sandbox_name"
printf '  Project:   %s\n' "$project_dir"
printf '  Timezone:  %s\n' "$timezone"
printf '  Overlays:  %s\n' "$overlays"
printf '\n'
printf '  Onboarding:\n'
printf '    %-6s %-11s %s\n' "$gh_status"         "gh"          "$gh_detail"
printf '    %-6s %-11s %s\n' "$claude_status"     "claude"      "$claude_detail"
printf '    %-6s %-11s %s\n' "$codex_status"      "codex"       "$codex_detail"
printf '    %-6s %-11s %s\n' "$opencode_status"   "opencode"    "$opencode_detail"
printf '    %-6s %-11s %s\n' "$grok_status"       "grok"        "$grok_detail"
printf '    %-6s %-11s %s\n' "$pi_status"         "pi"          "$pi_detail"
printf '    %-6s %-11s %s\n' "$hermes_status"     "hermes"      "$hermes_detail"
printf '    %-6s %-11s %s\n' "$antigravity_status" "agy"        "$antigravity_detail"
[ -n "$dashboard_status" ] && printf '    %-6s %-11s %s\n' "$dashboard_status" "dashboard" "$dashboard_detail"
printf '    %-6s %-11s %s\n' "$agro_status"        "agro"        "$agro_detail"
printf '\n'
shortcuts=""
for _agro_binary in claude codex pi opencode grok agy hermes herdr cloudflared tailscale agent-browser; do
  _agro_has_binary "$_agro_binary" || continue
  if [ -z "$shortcuts" ]; then shortcuts="$_agro_binary"; else shortcuts="$shortcuts · $_agro_binary"; fi
done
_agro_pid1_comm=""
{ read -r _agro_pid1_comm < "${AGRO_PID1_COMM_FILE:-/proc/1/comm}"; } 2>/dev/null || true
if [ "$_agro_pid1_comm" = "systemd" ]; then
  bootstrap_recovery="systemctl status agro-bootstrap.service"
else
  bootstrap_recovery="docker logs <name> (on the host)"
fi
if [ -n "$shortcuts" ]; then
  printf '  Recovery commands: %s · %s\n' "$shortcuts" "$bootstrap_recovery"
else
  printf '  Recovery commands: %s\n' "$bootstrap_recovery"
  printf '  No harness or tool is installed. Add one with `%s harness install <id>` or `%s tool install <id>`.\n' "$cli_bin" "$cli_bin"
fi
printf '\n'
if _agro_has_binary herdr; then
  printf '  Next: run `herdr` to open your persistent AGRO workspace.\n'
else
  printf '  Next: run `%s tool install herdr`, then `herdr`, to open your persistent AGRO workspace.\n' "$cli_bin"
fi
printf '  Complete setup, authentication, agents, tests, and servers inside Herdr.\n'
printf '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'
printf '\n'

unset -f _agro_has_binary
unset _agro_binary_path _agro_binary _agro_pid1_comm

if [ -d "/home/orchestrator" ] && [ "$(whoami)" = "sandbox" ]; then
  printf '\n'
  printf '  [!] Container reverted orchestrator → sandbox. /home/orchestrator still present.\n'
  printf '      Recommended (preserves auth):\n'
  printf '        sudo chown -R 1000:1000 %s\n' "$HOME"
  printf '      Reset: docker compose down -v && docker compose up --build\n'
  printf '\n'
fi

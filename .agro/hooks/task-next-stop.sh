#!/usr/bin/env bash
set -uo pipefail

max_blocks=3

fields=$(jq -r '.hook_event_name // "", .session_id // "", .cwd // "", .tool_input.command // ""' 2>/dev/null) || exit 0
{
  IFS= read -r event
  IFS= read -r session
  IFS= read -r dir
  command=$(cat)
} <<<"$fields"
[ -n "$session" ] || exit 0

if [ "$event" = PostToolUse ]; then
  command="${command#"${command%%[![:space:]]*}"}"
  command="${command%"${command##*[![:space:]]}"}"
  script='([[:alnum:]_./~-]*/)?\.agro/skills/delegate/scripts/next\.sh'
  task='--task [a-z0-9][a-z0-9-]*'
  claim="^(bash +)?$script( +--claim( +$task)?| +$task +--claim)$"
  [[ "$command" =~ $claim ]] || exit 0
fi

[ -n "$dir" ] || dir=$PWD
cd "$dir" 2>/dev/null || exit 0

git_path() {
  git rev-parse --path-format=absolute --git-path "$1" 2>/dev/null
}

owner_file=$(git_path agro-next-owner) || exit 0
counter_file=$(git_path agro-next-stop) || exit 0
owner=""
[ -f "$owner_file" ] && IFS= read -r owner <"$owner_file" 2>/dev/null

if [ "$event" = PostToolUse ]; then
  [ "$owner" = "$session" ] && exit 0
  printf '%s\n' "$session" >"$owner_file" 2>/dev/null || exit 0
  rm -f "$counter_file" 2>/dev/null
  exit 0
fi

[ "$owner" = "$session" ] || exit 0

root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
next="$root/.agro/skills/delegate/scripts/next.sh"
[ -f "$next" ] || exit 0
output=$(bash "$next" 2>/dev/null </dev/null) || exit 0
state=$(head -n 1 <<<"$output")

case "$state" in
  "story "* | review | close | push | ci | ci-red | ready) ;;
  none | done)
    rm -f "$owner_file" "$counter_file" 2>/dev/null
    exit 0
    ;;
  *) exit 0 ;;
esac

head_sha=$(git rev-parse --verify --quiet HEAD 2>/dev/null) || head_sha=""

count=1
if [ -f "$counter_file" ]; then
  { IFS= read -r last_state; IFS= read -r last_head; IFS= read -r last_count; } <"$counter_file" 2>/dev/null
  if [ "${last_state:-}" = "$state" ] && [ "${last_head:-}" = "$head_sha" ] && [[ "${last_count:-}" =~ ^[0-9]+$ ]]; then
    count=$((last_count + 1))
  fi
fi
printf '%s\n%s\n%s\n' "$state" "$head_sha" "$count" >"$counter_file" 2>/dev/null || exit 0

task_label() {
  local branch file
  branch=$(git branch --show-current 2>/dev/null)
  for file in "$root"/.agro/tasks/*/prd.json; do
    [ -f "$file" ] || continue
    if [ -n "$branch" ] && [ "$(jq -r '.branchName // empty' "$file" 2>/dev/null)" = "$branch" ]; then
      file=${file%/prd.json}
      printf '%s' "${file##*/}"
      return
    fi
  done
  printf '%s' "${branch:-detached}"
}

if [ "$count" -gt "$max_blocks" ]; then
  if [ "$count" -eq $((max_blocks + 1)) ]; then
    label=$(task_label)
    escalate="${AGRO_ESCALATE_SCRIPT:-$root/.agro/skills/escalate/scripts/escalate.sh}"
    bash "$escalate" \
      --summary "$label lifecycle hook released a stop after $max_blocks blocks with no progress at state $state" \
      --needs "Decide how to unblock $state" \
      --key "$label-${state// /-}" </dev/null >/dev/null 2>&1 || true
  fi
  exit 0
fi

jq -nc --arg reason "$output
Run bash .agro/skills/delegate/scripts/next.sh again after the action." \
  '{decision: "block", reason: $reason}' 2>/dev/null || exit 0

#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "usage: next.sh [--claim] [--task <slug>]" >&2
  exit 2
}

task_slug=""
while [ $# -gt 0 ]; do
  case "$1" in
    --task)
      if [ $# -lt 2 ] || [ -z "$2" ]; then usage; fi
      task_slug="$2"
      shift 2
      ;;
    --claim) shift ;;
    *) usage ;;
  esac
done

emit() {
  local state="$1" action
  case "$state" in
    none | done) action="Stop." ;;
    blocked*" waits on external "*) action="Stop. The advisor sets passes on the external story when its owner completes it." ;;
    blocked*) action="Stop. The operator clears blocked in prd.json." ;;
    story*) action="Dispatch, verify, and accept ${state#story } per /delegate." ;;
    close) action="Write a non-empty ## Lessons section in prd.md per /git § Ready for review." ;;
    push) action="Run git push." ;;
    ci) action="Run /ci-status and wait for the result." ;;
    ci-red) action="Reopen the story that owns the failing path per /delegate § Acceptance." ;;
    review) action="Run the code review per /delegate § Review, then write reviewed in prd.json." ;;
    ready) action="Run gh pr ready $pr." ;;
  esac
  printf '%s\n%s\n' "$state" "$action"
  exit 0
}

gh_blocked() {
  local reason
  reason="$(printf '%s\n' "$1" | sed '/^[[:space:]]*$/d' | head -n 1 | cut -c 1-120)"
  emit "blocked gh unavailable: ${reason:-gh exited non-zero}"
}

root="$(git rev-parse --show-toplevel)"
cd "$root"

if [ -n "$task_slug" ]; then
  [ -e ".agro/tasks/$task_slug/prd.json" ] || emit none
  matches=("$task_slug")
else
  branch="$(git branch --show-current)"
  [ -n "$branch" ] || emit none
  matches=()
  for file in .agro/tasks/*/prd.json; do
    [ -e "$file" ] || continue
    slug="${file#.agro/tasks/}"
    slug="${slug%/prd.json}"
    [ "$slug" = archive ] && continue
    if name="$(jq -er '.branchName' "$file" 2>/dev/null)"; then
      [ "$name" = "$branch" ] && matches+=("$slug")
    elif grep -qF "\"$branch\"" "$file" 2>/dev/null; then
      matches+=("$slug")
    fi
  done
fi

[ "${#matches[@]}" -eq 0 ] && emit none
[ "${#matches[@]}" -gt 1 ] && emit "blocked multiple tasks: ${matches[*]}"

slug="${matches[0]}"
task_dir=".agro/tasks/$slug"
prd_file="$task_dir/prd.json"

prd="$(jq -ce 'if type == "object" and (.userStories | type) == "array" then . else error end' "$prd_file" 2>/dev/null)" ||
  emit "blocked unreadable $prd_file"

field() {
  jq -r "$1" <<<"$prd"
}

blocked="$(field 'if (.blocked | type) == "string" then .blocked else "" end')"
[ -n "$blocked" ] && emit "blocked $blocked"

if [ "$(field '[.userStories[] | select(.passes != true and .external != true)] | length')" -gt 0 ]; then
  capped="$(field '[.userStories[] | select(.passes != true and .external != true and ((.rounds // 0) | type) == "number" and (.rounds // 0) > 2)] | sort_by(.priority) | .[0].id // ""')"
  [ -n "$capped" ] && emit "blocked $capped exceeded 2 repair rounds"
  ready_story="$(field '
    [.userStories[] | select(.passes == true) | .id] as $done
    | [.userStories[]
        | select(.passes != true and .external != true)
        | select(all((.dependsOn // [])[]; . as $d | $done | index($d)))]
    | sort_by(.priority) | .[0].id // ""')"
  [ -n "$ready_story" ] && emit "story $ready_story"
  external_wait="$(field '
    [.userStories[] | select(.passes != true and .external == true) | .id] as $waiting
    | [.userStories[]
        | select(.passes != true and .external != true)
        | {id, priority, on: [(.dependsOn // [])[] | select(. as $d | $waiting | index($d))]}
        | select(.on | length > 0)]
    | sort_by(.priority) | .[0] // empty | "\(.id) waits on external \(.on | join(" "))"')"
  [ -n "$external_wait" ] && emit "blocked $external_wait"
  emit "blocked no ready story"
fi

pr="$(field '.pr // "" | tostring')"
[ -n "$pr" ] || emit "blocked prd.json has no pr"

err_file=""
pr_draft=""

green_ci_on_head() {
  local head_sha upstream_sha pr_state_query pr_state pr_head bucket_list buckets
  head_sha="$(git rev-parse HEAD)"
  upstream_sha="$(git rev-parse --verify --quiet '@{upstream}' 2>/dev/null)" || emit push
  [ "$head_sha" = "$upstream_sha" ] || emit push

  command -v gh >/dev/null 2>&1 || emit "blocked gh unavailable: gh not found"

  err_file="$(mktemp)"
  trap 'rm -f "$err_file"' EXIT

  pr_state_query='
    def start_order:
      (.startedAt // "") | if . == "" or startswith("0001-") then "9" else . end;
    def bucket:
      if .__typename == "StatusContext" then
        if .state == "SUCCESS" then "pass"
        elif .state == "PENDING" or .state == "EXPECTED" then "pending"
        else "fail" end
      elif .status != "COMPLETED" then "pending"
      elif .conclusion == "SUCCESS" or .conclusion == "NEUTRAL" then "pass"
      elif .conclusion == "SKIPPED" then "skipping"
      elif .conclusion == "CANCELLED" then "cancel"
      else "fail" end;
    ((.statusCheckRollup // [])
      | group_by([.workflowName // "", .name // .context // ""])
      | map(max_by(start_order) | bucket)
      | join(" ")) as $buckets
    | "\(.headRefOid) \(.isDraft | tojson) \($buckets)"'

  pr_state="$(gh pr view "$pr" --json headRefOid,isDraft,statusCheckRollup -q "$pr_state_query" 2>"$err_file")" ||
    gh_blocked "$(cat "$err_file")"
  read -r pr_head pr_draft bucket_list <<<"$pr_state" || true
  [ "${pr_head:-}" = "$head_sha" ] || emit ci

  buckets="$(tr ' ' '\n' <<<"${bucket_list:-}")"
  grep -qxE 'fail|cancel' <<<"$buckets" && emit ci-red
  grep -qx 'pending' <<<"$buckets" && emit ci
  [ -z "$buckets" ] && emit ci
  return 0
}

review_is_current() {
  local reviewed reviewed_commit
  reviewed="$(field 'if (.reviewed | type) == "string" then .reviewed else "" end')"
  [[ "$reviewed" =~ ^[0-9a-f]{7,40}$ ]] || return 1
  reviewed_commit="$(git rev-parse --verify --quiet --end-of-options "$reviewed^{commit}" 2>/dev/null)" || return 1
  [ -z "$(git rev-list --first-parent --no-merges "$reviewed_commit"..HEAD -- . ':!.agro/tasks')" ]
}

if [ "$(field '.review == true')" = true ] && ! review_is_current; then
  green_ci_on_head
  emit review
fi

awk '/^## /{s=($0=="## Lessons");n=0;next} s&&NF{n++} END{exit !(s&&n)}' "$task_dir/prd.md" 2>/dev/null || emit close

green_ci_on_head

case "$pr_draft" in
  true) emit ready ;;
  false) emit "done" ;;
  *) emit "blocked gh unavailable: unexpected isDraft output" ;;
esac

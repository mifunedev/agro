#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "usage: resolve-repo.sh [--owner <login>]" >&2
  exit 2
}

fail() {
  echo "resolve-repo.sh: $*" >&2
  exit 1
}

owner=""
while [ $# -gt 0 ]; do
  case "$1" in
    --owner)
      if [ $# -lt 2 ] || [ -z "$2" ]; then usage; fi
      owner="$2"
      shift 2
      ;;
    *) usage ;;
  esac
done

if [ -z "$owner" ]; then
  owner="$(gh api user --jq .login 2>/dev/null)" || owner=""
  if [ -z "$owner" ]; then
    owner="$(gh repo view --json owner --jq .owner.login 2>/dev/null)" || owner=""
    [ -n "$owner" ] || fail "gh api user and gh repo view gave no login; pass --owner <login>"
    echo "resolve-repo.sh: the owner $owner comes from the current repository; --owner <login> overrides it" >&2
  fi
fi

commit_state() {
  local repo="$1" output
  if output="$(gh api "repos/$repo/commits?per_page=1" 2>&1 >/dev/null)"; then
    echo taken
    return
  fi
  case "$output" in
    *"HTTP 409"*) echo empty ;;
    *) fail "gh api repos/$repo/commits failed: $output" ;;
  esac
}

repo_state() {
  local repo="$1" output
  if ! output="$(gh api "repos/$repo" 2>&1 >/dev/null)"; then
    case "$output" in
      *"HTTP 404"*) echo missing; return ;;
      *) fail "gh api repos/$repo failed: $output" ;;
    esac
  fi
  if ! output="$(gh api "repos/$repo/contents/.agro/tasks" --jq type 2>&1)"; then
    case "$output" in
      *"HTTP 404"*) commit_state "$repo"; return ;;
      *) fail "gh api repos/$repo/contents/.agro/tasks failed: $output" ;;
    esac
  fi
  [ "$output" = "array" ] || fail "$repo has .agro/tasks of type '$output', not a directory"
  echo spec
}

for name in pages specs; do
  repo="$owner/$name"
  state="$(repo_state "$repo")"
  case "$state" in
    spec | empty) echo "use $repo"; exit 0 ;;
    missing) echo "create $repo"; exit 0 ;;
  esac
done

echo "resolve-repo.sh: $owner/pages and $owner/specs both exist without .agro/tasks/; choose a spec repository by hand" >&2
exit 3

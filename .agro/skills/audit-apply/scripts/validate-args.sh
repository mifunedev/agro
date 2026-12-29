#!/usr/bin/env bash
set -euo pipefail
usage() {
  cat >&2 <<'USAGE'
/audit-apply pr <N> [--repo O/N] [--base B] --proof [--dry-run]
/audit-apply prs [--repo O/N] [--label L] [--author A | --mine] [--base B] [--stale-days N]
                 --apply proof|labels|close [--close-stale-days N] [--dry-run]
/audit-apply harness --external <url|path> --apply issue [--confirm | --dry-run]
USAGE
  exit 64
}
[[ $# -gt 0 ]] || usage
target=$1; shift
args=("$@")
repo_re='^[^/[:space:]]+/[^/[:space:]]+$'; number_re='^[1-9][0-9]*$'; uint_re='^[0-9]+$'
value(){ (($1 + 1 < ${#args[@]})) && [[ -n ${args[$1+1]} && ${args[$1+1]} != --* ]]; }
case $target in
  pr)
    { ((${#args[@]} >= 1)) && [[ ${args[0]} =~ $number_re ]]; } || usage
    proof=false; i=1
    while ((i < ${#args[@]})); do
      case ${args[$i]} in
        --repo) { value "$i" && [[ ${args[$i+1]} =~ $repo_re ]]; } || usage; ((i+=2));;
        --base) value "$i" || usage; ((i+=2));;
        --proof) proof=true; ((i+=1));;
        --dry-run) ((i+=1));;
        *) usage;;
      esac
    done
    [[ $proof == true ]] || usage
    ;;
  prs)
    have_author=false; mine=false; apply=false; close=false; close_days=false; i=0
    while ((i < ${#args[@]})); do
      case ${args[$i]} in
        --repo) { value "$i" && [[ ${args[$i+1]} =~ $repo_re ]]; } || usage; ((i+=2));;
        --label|--base) value "$i" || usage; ((i+=2));;
        --author) value "$i" || usage; have_author=true; ((i+=2));;
        --mine) mine=true; ((i+=1));;
        --stale-days) { value "$i" && [[ ${args[$i+1]} =~ $uint_re ]]; } || usage; ((i+=2));;
        --close-stale-days) { value "$i" && [[ ${args[$i+1]} =~ $uint_re ]]; } || usage; close_days=true; ((i+=2));;
        --apply) { value "$i" && [[ ${args[$i+1]} =~ ^(proof|labels|close)$ ]]; } || usage; apply=true; [[ ${args[$i+1]} != close ]] || close=true; ((i+=2));;
        --dry-run) ((i+=1));;
        *) usage;;
      esac
    done
    [[ $apply == true && $close == "$close_days" ]] || usage
    [[ $have_author == false || $mine == false ]] || usage
    ;;
  harness)
    external=false; apply=false; confirm=false; dry_run=false; i=0
    while ((i < ${#args[@]})); do
      case ${args[$i]} in
        --external) value "$i" || usage; external=true; ((i+=2));;
        --apply) { value "$i" && [[ ${args[$i+1]} == issue ]]; } || usage; apply=true; ((i+=2));;
        --confirm) confirm=true; ((i+=1));;
        --dry-run) dry_run=true; ((i+=1));;
        *) usage;;
      esac
    done
    [[ $external == true && $apply == true ]] || usage
    [[ $confirm == false || $dry_run == false ]] || usage
    ;;
  *) usage;;
esac

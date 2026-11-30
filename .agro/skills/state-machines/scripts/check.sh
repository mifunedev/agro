#!/usr/bin/env bash
set -euo pipefail

PIN="0.4.2"

usage() {
  cat >&2 <<'EOF'
Usage: check.sh --version
       check.sh [everystate arguments...]

Runs the pinned native everystate binary under a time and memory cap, adds -json
for checks, prints the JSON result, and exits with everystate's status.
Status 124 is the time cap, 134 or 137 the memory cap: both are NO-VERDICT.

Environment:
  EVERYSTATE_BIN        native binary to use (must report everystate 0.4.2)
  EVERYSTATE_CACHE      install directory for the pinned package
  EVERYSTATE_TIMEOUT    seconds before the run is stopped (default 300)
  EVERYSTATE_MEM_MB     address-space cap in MB (default 4096; below ~2560 the
                        binary cannot start)
  RUN                   run directory; when set, one record per check is
                        appended to ${RUN}/checks.jsonl
EOF
}

platform_dir() {
  local os arch
  case "$(uname -s)" in
    Linux) os=linux ;;
    Darwin) os=darwin ;;
    *) return 1 ;;
  esac
  case "$(uname -m)" in
    x86_64 | amd64) arch=x64 ;;
    aarch64 | arm64) arch=arm64 ;;
    *) return 1 ;;
  esac
  printf '%s-%s' "${os}" "${arch}"
}

resolve_binary() {
  if [[ -n "${EVERYSTATE_BIN:-}" ]]; then
    printf '%s' "${EVERYSTATE_BIN}"
    return
  fi
  local platform cache bin
  if ! platform="$(platform_dir)"; then
    echo "check.sh: no native everystate binary for $(uname -s)-$(uname -m); the WebAssembly fallback is refused" >&2
    exit 1
  fi
  cache="${EVERYSTATE_CACHE:-${XDG_CACHE_HOME:-${HOME}/.cache}/agro/everystate/${PIN}}"
  bin="${cache}/node_modules/everystate/native/${platform}/everystate"
  if [[ ! -x "${bin}" ]]; then
    mkdir -p "${cache}"
    npm install --prefix "${cache}" --no-audit --no-fund --silent "everystate@${PIN}" >&2
    [[ -f "${bin}" ]] && chmod +x "${bin}"
  fi
  if [[ ! -x "${bin}" ]]; then
    echo "check.sh: everystate@${PIN} has no native binary at ${bin}; the WebAssembly fallback is refused" >&2
    exit 1
  fi
  printf '%s' "${bin}"
}

verify_version() {
  local bin="$1" reported
  reported="$("${bin}" -version 2>&1 || true)"
  if [[ "${reported}" == *WebAssembly* ]]; then
    echo "check.sh: ${bin} runs the WebAssembly fallback; refused" >&2
    exit 1
  fi
  if [[ "${reported}" != "everystate ${PIN}" ]]; then
    echo "check.sh: ${bin} reports '${reported}', expected 'everystate ${PIN}'" >&2
    exit 1
  fi
}

now_ms() {
  local ns
  ns="$(date +%s%N)"
  if [[ "${ns}" == *N ]]; then
    printf '%s000' "$(date +%s)"
  else
    printf '%s' "$((ns / 1000000))"
  fi
}

run_capped() {
  local seconds="$1" mem_mb="$2"
  shift 2
  local cmd=("$@")
  if command -v prlimit >/dev/null 2>&1; then
    cmd=(prlimit "--as=$((mem_mb * 1024 * 1024))" -- "${cmd[@]}")
  fi
  if command -v timeout >/dev/null 2>&1; then
    cmd=(timeout "${seconds}" "${cmd[@]}")
  else
    echo "check.sh: timeout(1) not found; running without a time cap" >&2
  fi
  "${cmd[@]}"
}

main() {
  if [[ $# -eq 0 || "$1" == "-h" || "$1" == "--help" ]]; then
    usage
    [[ $# -eq 0 ]] && exit 1
    exit 0
  fi

  local bin
  bin="$(resolve_binary)"
  verify_version "${bin}"

  if [[ "$1" == "--version" ]]; then
    printf 'everystate %s %s\n' "${PIN}" "${bin}"
    exit 0
  fi

  local args=("$@") wants_json=1 arg
  [[ "${args[0]}" == "pcal" ]] && wants_json=0
  for arg in "${args[@]}"; do
    [[ "${arg}" == "-json" ]] && wants_json=0
  done
  [[ "${wants_json}" -eq 1 ]] && args+=("-json")

  local started finished status=0 output
  started="$(now_ms)"
  output="$(run_capped "${EVERYSTATE_TIMEOUT:-300}" "${EVERYSTATE_MEM_MB:-4096}" "${bin}" "${args[@]}")" || status=$?
  finished="$(now_ms)"
  [[ -n "${output}" ]] && printf '%s\n' "${output}"

  if [[ -n "${RUN:-}" ]]; then
    mkdir -p "${RUN}"
    local result="null"
    if [[ -n "${output}" ]] && printf '%s' "${output}" | tail -n 1 | jq -e . >/dev/null 2>&1; then
      result="$(printf '%s' "${output}" | tail -n 1)"
    fi
    local args_json
    args_json="$(printf '%s\n' "${args[@]}" | jq -R . | jq -cs .)"
    jq -cn \
      --arg version "${PIN}" \
      --argjson args "${args_json}" \
      --argjson exit "${status}" \
      --argjson wallMs "$((finished - started))" \
      --argjson result "${result}" \
      '{version: $version, args: $args, exit: $exit, wallMs: $wallMs, result: $result}' >>"${RUN}/checks.jsonl"
  fi
  exit "${status}"
}

main "$@"

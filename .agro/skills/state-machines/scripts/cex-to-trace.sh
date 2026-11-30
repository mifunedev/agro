#!/usr/bin/env bash
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEMP_PATH=""

usage() {
  cat >&2 <<'EOF'
Usage: cex-to-trace.sh [RESULT.json]   convert a counterexample to conform JSONL
       cex-to-trace.sh --self-test     prove the round trip on the Charge example

Reads one everystate -json result (file or stdin) that has a trace, and prints
one JSON line per step for everystate conform: the initial state without an
action, then {action, state} per step. TLA+ text values become JSON values:
integers, booleans, strings, model values, and flat functions, records,
sequences, and sets of those. A variable whose value is nested or ambiguous is
left out of every line and named on stderr; conform treats it as unconstrained.

The trace is synthetic: use it to script a repro, never as independent evidence.
EOF
}

convert() {
  local input="$1" dropped
  local program='
    def scalar:
      if test("^-?[0-9]+$") then tonumber
      elif . == "TRUE" then true
      elif . == "FALSE" then false
      elif test("^\"[^\"]*\"$") then .[1:-1]
      elif test("^[A-Za-z_][A-Za-z0-9_]*$") then .
      else error("nested") end;
    def items(sep): split(sep) | map(gsub("^\\s+|\\s+$"; ""));
    def value:
      if startswith("(") and endswith(")") and contains(" :> ") then
        .[1:-1] | items(" @@ ")
        | map(capture("^(?<k>[^ ]+) :> (?<v>.+)$") | {key: (.k | scalar | tostring), value: (.v | scalar)})
        | from_entries
      elif startswith("<<") and endswith(">>") then
        .[2:-2] | if . == "" then [] else items(",") | map(scalar) end
      elif startswith("{") and endswith("}") then
        .[1:-1] | if . == "" then [] else items(",") | map(scalar) end
      elif startswith("[") and endswith("]") and contains("|->") then
        .[1:-1] | items(",")
        | map(capture("^(?<k>[A-Za-z_][A-Za-z0-9_]*) \\|-> (?<v>.+)$") | {key: .k, value: (.v | scalar)})
        | from_entries
      else scalar end;
    def converted: with_entries(.value |= (try value catch "\u0000drop"));
    def dropped_vars: [.trace[] | .state | converted | to_entries[] | select(.value == "\u0000drop") | .key] | unique;
  '
  if ! jq -e '.trace | type == "array" and length > 0' "${input}" >/dev/null; then
    echo "cex-to-trace.sh: the result has no trace" >&2
    exit 1
  fi
  dropped="$(jq -r "${program}"' dropped_vars | join(" ")' "${input}")"
  if [[ -n "${dropped}" ]]; then
    echo "cex-to-trace.sh: left out (nested or ambiguous values): ${dropped}" >&2
  fi
  jq -c --arg dropped "${dropped}" "${program}"'
    ($dropped | split(" ") | map(select(. != ""))) as $skip
    | .trace | to_entries[]
    | (.value.state | converted | with_entries(select(.key as $k | $skip | index($k) | not))) as $state
    | if .key == 0 then {state: $state} else {action: .value.action, state: $state} end
  ' "${input}"
}

expect_exit() {
  local want="$1" label="$2"
  shift 2
  local got=0
  "$@" >/dev/null 2>&1 || got=$?
  if [[ "${got}" -ne "${want}" ]]; then
    echo "self-test FAIL: ${label}: exit ${got}, expected ${want}" >&2
    return 1
  fi
  echo "self-test ok: ${label}: exit ${got}"
}

self_test() {
  local example="${SKILL_DIR}/assets/example" check="${SKILL_DIR}/scripts/check.sh" tmp
  TEMP_PATH="$(mktemp -d)"
  trap 'rm -rf "${TEMP_PATH}"' EXIT
  tmp="${TEMP_PATH}"
  local status=0
  (cd "${example}" && RUN="" "${check}" -config ChargeBroken.cfg Charge.tla >"${tmp}/cex.json") || status=$?
  if [[ "${status}" -ne 12 ]]; then
    echo "self-test FAIL: ChargeBroken.cfg model check: exit ${status}, expected 12" >&2
    exit 1
  fi
  convert "${tmp}/cex.json" >"${tmp}/cex.jsonl"
  cd "${example}"
  expect_exit 20 "round-trip trace vs Charge.cfg" env RUN="" "${check}" conform -trace "${tmp}/cex.jsonl" Charge.tla
  expect_exit 12 "round-trip trace vs ChargeBroken.cfg" env RUN="" "${check}" conform -trace "${tmp}/cex.jsonl" -config ChargeBroken.cfg Charge.tla
}

main() {
  case "${1:-}" in
    -h | --help) usage ;;
    --self-test) self_test ;;
    "")
      TEMP_PATH="$(mktemp)"
      trap 'rm -f "${TEMP_PATH}"' EXIT
      cat >"${TEMP_PATH}"
      convert "${TEMP_PATH}"
      ;;
    *) convert "$1" ;;
  esac
}

main "$@"

#!/usr/bin/env bash
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CASES="${SKILL_DIR}/assets/evals/cases.json"
CHECK="${SKILL_DIR}/scripts/check.sh"
PIN="0.4.2"

usage() {
  cat >&2 <<'EOF'
Usage: eval.sh [--verbose]

Runs the tool-tier regression cases in assets/evals/cases.json plus the
cex-to-trace.sh round-trip self-test. Asserts that the resolved everystate binary
is the pinned version. Prints one number on stdout: the count of passing cases.
Exits 0 only when every case passes.
EOF
}

verbose=0
case "${1:-}" in
  -h | --help) usage; exit 0 ;;
  --verbose) verbose=1 ;;
  "") ;;
  *) usage; exit 2 ;;
esac

log() {
  if [[ "${verbose}" -eq 1 ]]; then
    echo "$@" >&2
  fi
}

reported="$(env RUN="" "${CHECK}" --version)"
if [[ "${reported}" != "everystate ${PIN} "* ]]; then
  echo "eval.sh: binary version mismatch: ${reported}" >&2
  exit 1
fi
log "binary: ${reported}"

total="$(jq length "${CASES}")"
passed=0
failed=0

for index in $(seq 0 $((total - 1))); do
  case_json="$(jq -c ".[${index}]" "${CASES}")"
  id="$(jq -r .id <<<"${case_json}")"
  dir="${SKILL_DIR}/assets/$(jq -r .dir <<<"${case_json}")"
  args=()
  while IFS= read -r arg; do
    args+=("${arg}")
  done < <(jq -r '.args[]' <<<"${case_json}")
  status=0
  output="$(cd "${dir}" && env RUN="" "${CHECK}" "${args[@]}" 2>/dev/null)" || status=$?
  result="$(printf '%s' "${output}" | tail -n 1)"
  if jq -e --argjson exit "${status}" --argjson expect "$(jq -c .expect <<<"${case_json}")" -n \
    --argjson result "${result:-null}" '
      ($expect.exit == $exit)
      and ([$expect | to_entries[] | select(.key != "exit") | .key as $k | $result[$k] == .value] | all)
    ' >/dev/null 2>&1; then
    passed=$((passed + 1))
    log "ok   ${id}"
  else
    failed=$((failed + 1))
    echo "FAIL ${id}: exit ${status}, result ${result:-<none>}" >&2
  fi
done

if "${SKILL_DIR}/scripts/cex-to-trace.sh" --self-test >/dev/null 2>&1; then
  passed=$((passed + 1))
  log "ok   cex-roundtrip"
else
  failed=$((failed + 1))
  echo "FAIL cex-roundtrip: run scripts/cex-to-trace.sh --self-test" >&2
fi

echo "${passed}"
log "${passed}/$((total + 1)) cases pass"
[[ "${failed}" -eq 0 ]]

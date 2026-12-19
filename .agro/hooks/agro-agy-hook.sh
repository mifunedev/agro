#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:-}"
if [ -z "$TARGET" ]; then
  printf '{"decision":"allow"}\n'
  exit 0
fi

RESOLVED_HOOK=""
case "$TARGET" in
  */*)
    if [ -f "$TARGET" ] && [ -x "$TARGET" ]; then
      RESOLVED_HOOK="$TARGET"
    fi
    ;;
  *)
    SCRIPT_DIR="$(dirname "${BASH_SOURCE[0]}")"
    GIT_TOP="$(git rev-parse --show-toplevel 2>/dev/null || true)"
    for candidate in \
      "$SCRIPT_DIR/$TARGET" \
      "${AGRO_PROJECT_ROOT:-/home/sandbox/harness}/.agro/hooks/$TARGET" \
      ${GIT_TOP:+"$GIT_TOP/.agro/hooks/$TARGET"}; do
      if [ -f "$candidate" ] && [ -x "$candidate" ]; then
        RESOLVED_HOOK="$candidate"
        break
      fi
    done
    ;;
esac

if [ -z "$RESOLVED_HOOK" ]; then
  printf '{"decision":"allow"}\n'
  exit 0
fi

INPUT="$(cat)"
TRANSLATED="$(jq -c '
  def each_string: if type == "array" then .[] else . end | strings;
  if type == "object" then
    (.toolCall // {}) as $tc
    | ($tc.args // {}) as $args
    | ($args.Path // $args.AbsolutePath // $args.TargetFile // $args.file_path // $args.path // $args.DirectoryPath // $args.SearchPath // $args.SearchDirectory // "") as $fp
    | {
        tool_name: ($tc.name // ""),
        tool_input: {
          command: ($args.CommandLine // $args.command // ""),
          file_path: $fp,
          path: $fp,
          glob: [
            ($args.Includes | each_string | select(startswith("!") | not)),
            ($args.Pattern | each_string),
            ($args.Extensions | each_string | "*." + ltrimstr("."))
          ]
        }
      }
  else
    {tool_name: "", tool_input: {command: "", file_path: "", path: ""}}
  end
' <<<"$INPUT" 2>/dev/null || true)"

if [ -z "$TRANSLATED" ]; then
  TRANSLATED='{"tool_name":"","tool_input":{"command":"","file_path":"","path":""}}'
fi

STDERR_FILE="$(mktemp)"
cleanup() {
  rm -f "$STDERR_FILE"
}
trap cleanup EXIT

set +e
STDOUT_OUT="$(printf '%s' "$TRANSLATED" | bash "$RESOLVED_HOOK" 2>"$STDERR_FILE")"
RC=$?
set -e
STDERR_OUT="$(cat "$STDERR_FILE")"

if [ "$RC" -ne 0 ]; then
  jq -nc --arg err "$STDERR_OUT" --arg out "$STDOUT_OUT" '
    ($err | gsub("^\\s+|\\s+$"; "")) as $e
    | ($out | gsub("^\\s+|\\s+$"; "")) as $o
    | {
        decision: "deny",
        reason: (if $e != "" then $e elif $o != "" then $o else "Blocked by AGRO security hook" end)
      }
  '
  exit 0
fi

MAPPED="$(jq -c '
  if type == "object" and .hookSpecificOutput.permissionDecision == "deny" then
    {decision: "deny", reason: ((.hookSpecificOutput.permissionDecisionReason // "") | if . == "" then "Blocked by AGRO security hook" else . end)}
  elif type == "object" and .hookSpecificOutput.permissionDecision == "ask" then
    {decision: "ask", reason: ((.hookSpecificOutput.permissionDecisionReason // "") | if . == "" then "Requires confirmation by AGRO security hook" else . end)}
  else
    empty
  end
' <<<"$STDOUT_OUT" 2>/dev/null || true)"

if [ -n "$MAPPED" ]; then
  printf '%s\n' "$MAPPED"
  exit 0
fi

if [ -n "$STDERR_OUT" ]; then
  printf '%s\n' "$STDERR_OUT" >&2
fi

printf '{"decision":"allow"}\n'

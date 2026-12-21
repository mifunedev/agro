#!/usr/bin/env bash
set -u

seed="${1:-}"
dest="$HOME/.pi/msg-bridge.json"

umask 077

if [ -f "$dest" ]; then
  command -v jq >/dev/null 2>&1 \
    || { echo "[seed-msg-bridge] 'jq' is required to validate and merge $dest" >&2; exit 1; }
  if ! jq -e 'type == "object"' "$dest" >/dev/null 2>&1; then
    echo "[seed-msg-bridge] malformed JSON in $dest; refusing to overwrite" >&2
    exit 1
  fi
  [ -n "$seed" ] && [ -f "$seed" ] || exit 0
  merged="$(mktemp "$HOME/.pi/.msg-bridge.json.XXXXXX")" || exit 1
  if jq -s '
        (.[0]) as $seed | (.[1]) as $run
        | ($seed * $run)
        | .auth.trustedUsers =
            (if (($run.auth.trustedUsers // []) | length) > 0
             then $run.auth.trustedUsers
             else ($seed.auth.trustedUsers // []) end)
        | (if (($run.auth.channels // {}) | length) > 0
           then .auth.channels = $run.auth.channels
           else . end)
      ' "$seed" "$dest" >"$merged" 2>/dev/null && [ -s "$merged" ]; then
    chmod 600 "$merged" && mv "$merged" "$dest" || { rm -f "$merged"; exit 1; }
  else
    rm -f "$merged"
    echo "[seed-msg-bridge] failed to merge seed into $dest" >&2
    exit 1
  fi
  exit 0
fi

[ -n "$seed" ] && [ -f "$seed" ] || exit 0

mkdir -p "$HOME/.pi" || exit 1
chmod 700 "$HOME/.pi" || exit 1
tmp="$(mktemp "$HOME/.pi/.msg-bridge.json.XXXXXX")" || exit 1
if cp "$seed" "$tmp" && chmod 600 "$tmp" && mv "$tmp" "$dest"; then
  exit 0
fi
rm -f "$tmp"
exit 1

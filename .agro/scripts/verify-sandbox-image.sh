#!/usr/bin/env bash

set -euo pipefail

EXPECTED_CODENAME=trixie
EXPECTED_DOCKER_SUITE=trixie
EXPECTED_USER=mifune
EXPECTED_HOME=/home/mifune
LEGACY_HOME=/home/sandbox
EXPECTED_UID=1000
EXPECTED_GID=1000
EXPECTED_NODE_MAJOR=24
MINIMUM_NODE=24.22.1
EXPECTED_PNPM=10.33.0
MINIMUM_NPM=11.16.0

usage() {
  echo "usage: ${0##*/} <image-ref>" >&2
  exit 2
}

IMAGE=${1:-}
[ -n "$IMAGE" ] || usage

failures=()
fail() { failures+=("$1"); echo "FAIL: $1" >&2; }
ok() { echo "ok: $1"; }

run() {
  docker run --rm --entrypoint /bin/bash "$IMAGE" -lc "$1"
}

arch=$(docker image inspect -f '{{.Architecture}}' "$IMAGE")
echo "verifying $IMAGE (architecture: $arch)"

case "$arch" in
  amd64|arm64) ;;
  *) echo "FAIL: unsupported image architecture: $arch" >&2; exit 1 ;;
esac

codename=$(run '. /etc/os-release && printf "%s" "${VERSION_CODENAME:-}"')
if [ "$codename" = "$EXPECTED_CODENAME" ]; then
  ok "base distribution is Debian $EXPECTED_CODENAME"
else
  fail "base distribution codename is '$codename', expected '$EXPECTED_CODENAME'"
fi

docker_suite=$(run 'cat /etc/apt/sources.list.d/docker.list')
if grep -qF "linux/debian $EXPECTED_DOCKER_SUITE stable" <<<"$docker_suite"; then
  ok "Docker apt suite is $EXPECTED_DOCKER_SUITE"
else
  fail "Docker apt suite is not $EXPECTED_DOCKER_SUITE: $docker_suite"
fi

ids=$(run "id -u $EXPECTED_USER; id -g $EXPECTED_USER; getent passwd $EXPECTED_UID | cut -d: -f1,6; readlink $LEGACY_HOME" || true)
built_uid=$(sed -n 1p <<<"$ids")
built_gid=$(sed -n 2p <<<"$ids")
uid_entry=$(sed -n 3p <<<"$ids")
legacy_link=$(sed -n 4p <<<"$ids")
if [ "$built_uid" = "$EXPECTED_UID" ] && [ "$built_gid" = "$EXPECTED_GID" ]; then
  ok "built-in user $EXPECTED_USER is $EXPECTED_UID:$EXPECTED_GID"
else
  fail "built-in user $EXPECTED_USER is $built_uid:$built_gid, expected $EXPECTED_UID:$EXPECTED_GID"
fi
if [ "$uid_entry" = "$EXPECTED_USER:$EXPECTED_HOME" ]; then
  ok "uid $EXPECTED_UID is $EXPECTED_USER with home $EXPECTED_HOME"
else
  fail "uid $EXPECTED_UID is '$uid_entry', expected '$EXPECTED_USER:$EXPECTED_HOME'"
fi
if [ "$legacy_link" = "$EXPECTED_HOME" ]; then
  ok "$LEGACY_HOME links to $EXPECTED_HOME"
else
  fail "$LEGACY_HOME links to '$legacy_link', expected $EXPECTED_HOME"
fi

node_version=$(run 'node --version')
if [[ "$node_version" == v"$EXPECTED_NODE_MAJOR".* ]]; then
  ok "node is major $EXPECTED_NODE_MAJOR ($node_version)"
else
  fail "node major is not $EXPECTED_NODE_MAJOR: $node_version"
fi

node_semver=${node_version#v}
if [[ "$node_semver" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] &&
   [ "$(printf '%s\n%s\n' "$MINIMUM_NODE" "$node_semver" | sort -V | head -1)" = "$MINIMUM_NODE" ]; then
  ok "node is $node_version, at least v$MINIMUM_NODE"
else
  fail "node is $node_version, expected at least v$MINIMUM_NODE"
fi

pnpm_version=$(run 'pnpm --version')
if [ "$pnpm_version" = "$EXPECTED_PNPM" ]; then
  ok "pnpm is exactly $EXPECTED_PNPM"
else
  fail "pnpm is $pnpm_version, expected exactly $EXPECTED_PNPM"
fi

npm_version=$(run 'npm --version')
if [[ "$npm_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] &&
   [ "$(printf '%s\n%s\n' "$MINIMUM_NPM" "$npm_version" | sort -V | head -1)" = "$MINIMUM_NPM" ]; then
  ok "npm is $npm_version, at least $MINIMUM_NPM"
else
  fail "npm is $npm_version, expected at least $MINIMUM_NPM"
fi

agro_version=$(run 'agro --version' 2>/dev/null || true)
if [ -n "$agro_version" ]; then
  ok "agro reports CLI version $agro_version"
else
  fail "agro --version reported nothing"
fi

if run 'command -v oh' >/dev/null 2>&1; then
  fail "the retired 'oh' entry point is present in the image"
fi

first_real_line() {
  grep -vE "^WARNING: The requested image's platform" | grep -m1 -E '[^[:space:]]' || true
}

has_numeric_dotted_version() {
  grep -Eq '(^|[^[:alnum:]])v?[0-9]+([.][0-9]+)+([^[:alnum:]]|$)'
}

for tool in "gh --version" "docker --version" "docker compose version" \
            "uv --version" "hadolint --version"; do
  if out=$(run "$tool" 2>&1); then
    line=$(first_real_line <<<"$out")
    if has_numeric_dotted_version <<<"$line"; then
      ok "$tool -> $line"
    else
      fail "$tool exited cleanly but its version line has no numeric dotted version: $line"
    fi
  else
    fail "$tool produced no version output: $(first_real_line <<<"$out")"
  fi
done

if out=$(run 'shellcheck --version' 2>&1); then
  line=$(grep -m1 -E '^version:' <<<"$out" || true)
  if has_numeric_dotted_version <<<"$line"; then
    ok "shellcheck --version -> $line"
  else
    fail "shellcheck --version exited cleanly but reported no numeric dotted version line: $(first_real_line <<<"$out")"
  fi
else
  fail "shellcheck --version produced no version output: $(first_real_line <<<"$out")"
fi

if python_out=$(docker run --rm --network none --entrypoint /bin/bash "$IMAGE" -c '
  set -euo pipefail
  cp -a /opt/home-seed/. /home/mifune/
  exec gosu mifune env -i HOME=/home/mifune USER=mifune UV_OFFLINE=1 \
    PATH=/home/mifune/.local/bin:/usr/local/bin:/usr/bin:/bin \
    bash --noprofile --norc -c '\''
      set -euo pipefail
      bash /opt/agro-seed/.agro/scripts/provision-python.sh --verify
      python -c "import sys; assert sys.version_info[:2] == (3, 13)"
      python3 -c "import sys; assert sys.version_info[:2] == (3, 13)"
      /home/mifune/.local/share/agro/kernel/bin/python -c "import sys, ipykernel; assert sys.version_info[:2] == (3, 13)"
    '\''
' 2>&1); then
  ok "seeded sandbox defaults and kernel use Python 3.13 (ipykernel present)"
else
  fail "seeded sandbox Python verification failed: $python_out"
fi

check_nothing_baked() {
  local noun="$1" cmd="$2" filter="$3" json ids baked

  if ! json=$(run "cd /opt/agro-seed && AGRO_EXECUTION_TARGET=local agro $cmd list --json" 2>/tmp/verify-sandbox-defaults.err); then
    fail "could not read the $noun catalog from the image: $(head -3 /tmp/verify-sandbox-defaults.err 2>/dev/null)"
    return
  fi

  ids=$(jq -r "$filter | .id" <<<"$json")
  if [ -z "$ids" ]; then
    fail "the image's $noun catalog matched no entry for '$filter' — the unbaked-image check would pass vacuously"
    return
  fi

  baked=$(jq -r "$filter | select(.installed == true) | \"\(.id) (\(.binary))\"" <<<"$json")
  if [ -n "$baked" ]; then
    fail "the image ships baked ${noun}s: $(tr '\n' ' ' <<<"$baked")— these must be installed into $EXPECTED_HOME/.local by the CLI, not baked"
  else
    ok "no $noun is baked into the image ($(tr '\n' ' ' <<<"$ids"))"
  fi
}

if command -v jq >/dev/null 2>&1; then
  check_nothing_baked harness harness '.[]'
  check_nothing_baked "installable tool" tool '.[] | select(.kind == "installable")'
else
  fail "jq is required to read the image's harness and tool catalogs"
fi

if command -v jq >/dev/null 2>&1; then
  if baked_json=$(run "cd /opt/agro-seed && AGRO_EXECUTION_TARGET=local agro tool list --json" 2>/dev/null); then
    absent=$(jq -r '.[] | select(.kind == "baked-in" and .installed != true) | .id' <<<"$baked_json")
    present=$(jq -r '.[] | select(.kind == "baked-in") | .id' <<<"$baked_json")
    if [ -z "$present" ]; then
      fail "the image's tool catalog declares no kind:\"baked-in\" tool — nothing anchors the image-level half"
    elif [ -n "$absent" ]; then
      fail "baked-in tools are missing from the image: $(tr '\n' ' ' <<<"$absent")"
    else
      ok "every baked-in tool is present ($(tr '\n' ' ' <<<"$present"))"
    fi
  fi
fi

if ((${#failures[@]})); then
  printf '\nverify-sandbox-image: %d check(s) failed\n' "${#failures[@]}" >&2
  printf '  - %s\n' "${failures[@]}" >&2
  exit 1
fi

echo "verify-sandbox-image: all checks passed for $IMAGE"

#!/usr/bin/env bash
# Candidate CLI-first pack and install smoke.
#
# Argument contract:
#   cli-first-install-smoke.sh [options]
#     --phase <pack|bootstrap>
#     --workdir <dir>            Isolated work directory (default: mktemp).
#     --bundle <path>            Candidate agro.js (default: .agro/cli/dist/agro.js).
#     --bootstrap-without-node   Require node to be absent, then run install.sh fnm provisioning.
#     --cleanup-only             Remove only resources recorded in --workdir/manifest.
#     --keep                     Keep recorded resources after success.
#
# Cleanup never deletes unrecorded paths, $HOME, or the operator checkout.
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
REPO_ROOT=$(cd "$SCRIPT_DIR/../.." && pwd)
INSTALLER="$REPO_ROOT/.agro/scripts/install.sh"

PHASE=""
WORKDIR=""
BUNDLE=""
BOOTSTRAP_WITHOUT_NODE=0
CLEANUP_ONLY=0
KEEP=0

usage() {
  cat <<'EOF'
cli-first-install-smoke.sh — candidate pack and install smoke

Usage:
  cli-first-install-smoke.sh --phase <pack|bootstrap> [options]

Options:
  --phase <pack|bootstrap>
  --workdir <dir>            Isolated work directory (default: mktemp)
  --bundle <path>            Candidate agro.js (default: <repo>/.agro/cli/dist/agro.js)
  --bootstrap-without-node   Require node absent; exercise install.sh fnm/Node provisioning
  --cleanup-only             Remove only resources recorded in the workdir manifest
  --keep                     Keep recorded resources after success
  -h, --help                 Print this contract

Phases:
  pack        npm pack @mifune/agro, install the tarball into an isolated prefix, run agro
  bootstrap   run install.sh against the real built agro.js in an isolated HOME

Cleanup is scoped to the fixture manifest. Unscoped cleanup is refused.
EOF
}

die() { echo "cli-first-install-smoke: $*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --phase) PHASE="${2:-}"; shift 2 ;;
    --workdir) WORKDIR="${2:-}"; shift 2 ;;
    --bundle) BUNDLE="${2:-}"; shift 2 ;;
    --bootstrap-without-node) BOOTSTRAP_WITHOUT_NODE=1; shift ;;
    --cleanup-only) CLEANUP_ONLY=1; shift ;;
    --keep) KEEP=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

if [ "$CLEANUP_ONLY" != 1 ]; then
  case "$PHASE" in
    pack|bootstrap) ;;
    *) die "invalid --phase '$PHASE' (pack|bootstrap)" ;;
  esac
fi

BUNDLE="${BUNDLE:-$REPO_ROOT/.agro/cli/dist/agro.js}"
MANIFEST=""

if [ "$CLEANUP_ONLY" != 1 ]; then
  if [ -z "$WORKDIR" ]; then
    WORKDIR=$(mktemp -d "${TMPDIR:-/tmp}/cli-first-XXXXXX")
  fi
  mkdir -p "$WORKDIR"
  MANIFEST="$WORKDIR/manifest"
  touch "$MANIFEST"
fi

record() {
  printf '%s\t%s\n' "$1" "$2" >> "$MANIFEST"
}

cleanup_recorded() {
  if [ "${CLI_FIRST_CLEANUP_SCOPE:-}" = "unscoped" ]; then
    die "refusing unscoped cleanup"
  fi
  if [ ! -f "$MANIFEST" ]; then
    die "refusing unscoped cleanup: no fixture manifest"
  fi
  local kind value
  while IFS=$'\t' read -r kind value; do
    [ -n "$kind" ] || continue
    case "$kind" in
      dir|prefix|home)
        case "$value" in
          "$WORKDIR"|"$WORKDIR"/*) rm -rf "$value" ;;
          *) die "refusing cleanup of path outside workdir: $value" ;;
        esac
        ;;
      *)
        die "refusing unknown manifest kind '$kind'"
        ;;
    esac
  done < "$MANIFEST"
}

if [ "$CLEANUP_ONLY" = 1 ]; then
  if [ -z "$WORKDIR" ] || [ ! -f "$WORKDIR/manifest" ]; then
    die "refusing unscoped cleanup: no fixture manifest"
  fi
  MANIFEST="$WORKDIR/manifest"
  cleanup_recorded
  exit 0
fi

if [ "$KEEP" != 1 ]; then
  trap 'cleanup_recorded' EXIT
fi

phase_pack() {
  echo "=== pack ==="
  local cli_dir="$REPO_ROOT/.agro/cli"
  [ -f "$cli_dir/package.json" ] || die "missing $cli_dir/package.json"
  npm --prefix "$cli_dir" ci --ignore-scripts
  npm --prefix "$cli_dir" run build
  [ -f "$BUNDLE" ] || die "missing candidate bundle $BUNDLE"
  local prefix="$WORKDIR/prefix"
  mkdir -p "$prefix"
  record prefix "$prefix"
  local packed tarball
  packed=$(
    cd "$cli_dir" || exit 1
    npm pack --pack-destination "$WORKDIR" --silent
  )
  tarball="$WORKDIR/${packed##*/}"
  [ -f "$tarball" ] || die "npm pack did not write $tarball"
  case "${packed##*/}" in
    agro-*.tgz)
      die "npm pack produced the root agro package ($tarball) — pack must run in .agro/cli"
      ;;
  esac
  case "${packed##*/}" in
    mifune-agro-*.tgz) ;;
    *) die "npm pack must produce mifune-agro-*.tgz, got ${packed##*/}" ;;
  esac
  echo "tarball=$tarball"
  echo "bundle=$BUNDLE"
  npm install -g --prefix "$prefix" "$tarball"
  local agro="$prefix/bin/agro"
  [ -x "$agro" ] || die "packed agro missing at $agro"
  local version
  version=$("$agro" --version)
  echo "packed_agro=$agro"
  echo "packed_version=$version"
  echo "packed_identity=$("$agro" --help | head -1)"
}

phase_bootstrap() {
  echo "=== bootstrap ==="
  [ -f "$BUNDLE" ] || die "missing candidate bundle $BUNDLE"
  if [ "$BOOTSTRAP_WITHOUT_NODE" = 1 ]; then
    if command -v node >/dev/null 2>&1; then
      die "bootstrap-without-node requires node to be absent (found $(command -v node))"
    fi
    echo "node_before=ABSENT"
  else
    if command -v node >/dev/null 2>&1; then
      echo "node_before=$(command -v node) version=$(node --version)"
    else
      echo "node_before=ABSENT"
    fi
  fi
  local home="$WORKDIR/bootstrap-home"
  mkdir -p "$home"
  record home "$home"
  local bin_dir="$home/.local/bin"
  mkdir -p "$bin_dir"
  if [ ! -f "$home/.profile" ]; then
    : > "$home/.profile"
  fi
  local release="$WORKDIR/release"
  mkdir -p "$release"
  cp "$BUNDLE" "$release/agro.js"
  (cd "$release" && sha256sum agro.js > agro.js.sha256)
  local url="file://$release/agro.js"
  HOME="$home" AGRO_BIN_DIR="$bin_dir" AGRO_JS_URL="$url" AGRO_ASSUME_YES=1 \
    bash "$INSTALLER" --yes
  [ -x "$bin_dir/agro" ] || die "install.sh did not install $bin_dir/agro"
  verify_installed_bundle "$home" "$bin_dir/agro"
  local login_out
  login_out=$(HOME="$home" bash -lc '
    [ -f "$HOME/.profile" ] && . "$HOME/.profile"
    export FNM_DIR="${FNM_DIR:-$HOME/.local/share/fnm}"
    if [ -x "$FNM_DIR/fnm" ]; then
      export PATH="$FNM_DIR:$PATH"
      eval "$(fnm env --shell bash)"
    fi
    command -v agro >/dev/null 2>&1 || { echo "agro not on PATH in new login shell" >&2; exit 127; }
    echo "bootstrap_version=$(agro --version)"
    if command -v node >/dev/null 2>&1; then
      echo "node_after=$(command -v node) version=$(node --version)"
    else
      echo "node_after=ABSENT"
    fi
  ')
  echo "bootstrap_agro=$bin_dir/agro"
  printf '%s\n' "$login_out"
}

verify_installed_bundle() {
  local home="$1" installed="$2"
  local node_link="$home/.local/share/agro/node"
  if [ "$(head -n1 "$installed")" != "#!$node_link" ]; then
    cmp -s "$BUNDLE" "$installed" || die "installed agro is not the candidate bundle"
    return 0
  fi
  [ -L "$node_link" ] || die "pinned Node $node_link is not a symlink"
  [ -x "$node_link" ] || die "pinned Node $node_link does not resolve to an executable node"
  cmp -s <(tail -n +2 "$BUNDLE") <(tail -n +2 "$installed") \
    || die "installed agro is not the candidate bundle after the pinned shebang"
  env -i HOME="$home" PATH=/usr/bin:/bin "$installed" --version >/dev/null \
    || die "pinned agro failed: env -i HOME=$home PATH=/usr/bin:/bin $installed --version"
  echo "pinned_node=$node_link -> $(readlink "$node_link")"
}

case "$PHASE" in
  pack) phase_pack ;;
  bootstrap) phase_bootstrap ;;
esac

echo "cli-first-install-smoke: phase $PHASE complete"
exit 0

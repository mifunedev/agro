#!/usr/bin/env bash
set -euo pipefail

trap 'printf "\n\033[0;31mERROR:\033[0m install.sh aborted (exit %s) at line %s: %s\n" "$?" "$LINENO" "$BASH_COMMAND" >&2' ERR

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'
banner() { printf "\n${CYAN}==> %s${NC}\n" "$*"; }
ok()     { printf "${GREEN} ✓  %s${NC}\n" "$*"; }
warn()   { printf "${YELLOW}WARN: %s${NC}\n" "$*" >&2; }
die()    { printf "${RED}ERROR: %s${NC}\n" "$*" >&2; exit 1; }
cleanup() { [ -n "${TMP:-}" ] && rm -rf "$TMP" 2>/dev/null || true; }

agro_env() {
  local agro_key="AGRO_$1" agro_value
  agro_value="${!agro_key:-}"
  if [ -n "$agro_value" ]; then
    printf 'agro\t%s\n' "$agro_value"
    return 0
  fi
  printf 'none\t%s\n' "$2"
}

AGRO_GITHUB_REPO="$(agro_env GITHUB_REPO "" | cut -f2-)"
AGRO_GITHUB_REPO="${AGRO_GITHUB_REPO:-mifunedev/agro}"
if [[ ! "$AGRO_GITHUB_REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
  die "AGRO_GITHUB_REPO must be <owner>/<repo>: got '$AGRO_GITHUB_REPO'"
fi
RELEASE_BASE="https://github.com/$AGRO_GITHUB_REPO/releases/latest/download"

if [ "${1:-}" = "--resolve" ]; then
  [ $# -eq 3 ] || die "--resolve takes exactly <SUFFIX> <default>"
  agro_env "$2" "$3"
  exit 0
fi

prompt_yn() {
  local __msg="$1"; local __default="${2:-y}"
  if [ "${ASSUME_YES:-false}" = true ]; then return 0; fi
  if [ "${ASSUME_NO:-false}" = true ]; then return 1; fi
  local __bracket
  if [ "$__default" = "y" ] || [ "$__default" = "Y" ]; then __bracket="[Y/n]"; else __bracket="[y/N]"; fi
  if [ -r /dev/tty ]; then
    local __reply
    printf "  %s %s: " "$__msg" "$__bracket"
    read -r __reply </dev/tty || __reply=""
    __reply="${__reply:-$__default}"
    case "$__reply" in [Yy]*) return 0 ;; *) return 1 ;; esac
  else
    warn "No TTY available — using default for: $__msg"
    case "$__default" in [Yy]*) return 0 ;; *) return 1 ;; esac
  fi
}

print_help() {
  cat <<HELPEOF
AGRO — install the standalone 'agro' CLI

Usage:
  curl -fsSL https://mifune.dev/install.sh | bash
  curl -fsSL -o install.sh https://mifune.dev/install.sh
  # Review install.sh in your editor or pager, then:
  bash install.sh

Installs the prebuilt single-file 'agro' artifact to ~/.local/bin/agro. Nothing
is cloned or built on this host. The artifact must match the SHA-256 checksum
published next to it at <artifact URL>.sha256; on a mismatch nothing is installed.
Then: agro hands create --provider docker --docker-socket (on the host)

Prerequisites:
  curl
  sha256sum or shasum (to verify each download before it runs)
  Node.js >= 22   (to RUN 'agro'; if missing, this script offers to install fnm + Node 24)
  unzip           (to install fnm; added with apt-get as root or with passwordless sudo)

Flags:
  -y, --yes            Accept prompts (e.g. auto-install fnm + Node 24).
  -n, --no             Decline prompts.
  -h, --help           Show this help and exit.

Env vars:
  AGRO_BIN_DIR         Where to install 'agro' (default: ~/.local/bin)
  AGRO_JS_URL          Prebuilt artifact URL; its checksum is read from <URL>.sha256
                       (default: $RELEASE_BASE/agro.js)
  AGRO_GITHUB_REPO     <owner>/<repo> whose latest GitHub release hosts the artifacts
                       (default: mifunedev/agro)
  AGRO_FNM_VERSION     fnm release tag for the Node install (default: v1.39.0)
  AGRO_FNM_INSTALL_SHA256
                       SHA-256 of the fnm installer script; required when
                       AGRO_FNM_VERSION is not the default
  FNM_DIR              Where fnm and its Node versions live (default: ~/.local/share/fnm)
  AGRO_ASSUME_YES      Non-empty accepts prompts (same as --yes)

Alternative:
  npm install -g @mifune/agro

Examples:
  curl -fsSL https://mifune.dev/install.sh | bash -s -- --yes
  AGRO_BIN_DIR=/usr/local/bin bash install.sh
HELPEOF
}

ASSUME_YES="${ASSUME_YES:-}"
if [ -z "$ASSUME_YES" ] && [ -n "$(agro_env ASSUME_YES "" | cut -f2-)" ]; then ASSUME_YES=true; fi
ASSUME_YES="${ASSUME_YES:-false}"
ASSUME_NO="${ASSUME_NO:-false}"
while [ $# -gt 0 ]; do
  case "$1" in
    -y|--yes) ASSUME_YES=true ;;
    -n|--no)  ASSUME_NO=true ;;
    -h|--help) print_help; exit 0 ;;
    --yes=*|--no=*) die "Flags do not take =value (got '$1'). Use '--yes'." ;;
    *) warn "Unknown argument: $1 (ignoring)" ;;
  esac
  shift
done
[ "$ASSUME_YES" = true ] && [ "$ASSUME_NO" = true ] && die "--yes and --no are mutually exclusive."

AGRO_BIN_DIR="$(agro_env BIN_DIR "$HOME/.local/bin" | cut -f2-)"
AGRO_JS_URL="$(agro_env JS_URL "$RELEASE_BASE/agro.js" | cut -f2-)"
DEFAULT_FNM_VERSION="v1.39.0"
DEFAULT_FNM_INSTALL_SHA256="a732195fcf0e69199a21043b9e987a0240d4b12488850c6b13abf2b3b517b522"
AGRO_FNM_VERSION="$(agro_env FNM_VERSION "$DEFAULT_FNM_VERSION" | cut -f2-)"
AGRO_FNM_INSTALL_SHA256="$(agro_env FNM_INSTALL_SHA256 "" | cut -f2-)"
if [ -z "$AGRO_FNM_INSTALL_SHA256" ] && [ "$AGRO_FNM_VERSION" = "$DEFAULT_FNM_VERSION" ]; then
  AGRO_FNM_INSTALL_SHA256="$DEFAULT_FNM_INSTALL_SHA256"
fi
FNM_DIR="${FNM_DIR:-$HOME/.local/share/fnm}"
export FNM_DIR="${FNM_DIR%/}"

node_major() { node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }

has_sha256_tool() { command -v sha256sum >/dev/null 2>&1 || command -v shasum >/dev/null 2>&1; }

sha256_of() {
  local sum
  if command -v sha256sum >/dev/null 2>&1; then
    sum="$(sha256sum "$1")"
  elif command -v shasum >/dev/null 2>&1; then
    sum="$(shasum -a 256 "$1")"
  else
    return 1
  fi
  printf '%s\n' "${sum%% *}"
}

verify_sha256() {
  local file="$1" expected="$2" what="$3" actual
  [[ "$expected" =~ ^[0-9a-f]{64}$ ]] || die "No valid SHA-256 checksum for $what. Nothing was installed."
  actual="$(sha256_of "$file")" || die "sha256sum or shasum is required to verify $what. Nothing was installed."
  [ "$actual" = "$expected" ] || die "SHA-256 mismatch for $what: expected $expected, got $actual. Nothing was installed."
}

ensure_unzip() {
  command -v unzip >/dev/null 2>&1 && return 0
  local as_root=""
  [ "$(id -u)" = 0 ] || as_root="sudo -n"
  if command -v apt-get >/dev/null 2>&1 \
    && { [ -z "$as_root" ] || sudo -n true 2>/dev/null; } \
    && prompt_yn "Install unzip with apt-get now?" y; then
    banner "Installing unzip"
    { $as_root apt-get update && $as_root apt-get install -y --no-install-recommends unzip; } || warn "apt-get could not install unzip"
  fi
  command -v unzip >/dev/null 2>&1 || die "unzip is required to install fnm. Install unzip and re-run."
}

append_fnm_setup() {
  local export_line="export PATH=\"$FNM_DIR:\$PATH\""
  grep -qsF "$export_line" "$1" && return 0
  printf '\n# Added by AGRO install.sh\n%s\neval "$(fnm env --shell bash)"\n' "$export_line" >> "$1"
  ok "Added fnm setup to $1 (for new shells)"
}

add_fnm_setup() {
  local prof wrote=0
  for prof in "$HOME/.zshrc" "$HOME/.bashrc"; do
    [ -f "$prof" ] || continue
    append_fnm_setup "$prof"
    wrote=1
  done
  [ "$wrote" = 1 ] || append_fnm_setup "$HOME/.profile"
}

install_node_via_fnm() {
  banner "Installing fnm + Node 24"
  if [ ! -x "$FNM_DIR/fnm" ]; then
    ensure_unzip
    local installer="$TMP/fnm-install.sh"
    [ -n "$AGRO_FNM_INSTALL_SHA256" ] \
      || die "No SHA-256 checksum for the fnm $AGRO_FNM_VERSION installer. Set AGRO_FNM_INSTALL_SHA256 and re-run. Nothing was installed."
    curl -fsSL "https://raw.githubusercontent.com/Schniz/fnm/${AGRO_FNM_VERSION}/.ci/install.sh" -o "$installer" \
      || die "Could not download the fnm $AGRO_FNM_VERSION installer."
    verify_sha256 "$installer" "$AGRO_FNM_INSTALL_SHA256" "the fnm $AGRO_FNM_VERSION installer"
    bash "$installer" --install-dir "$FNM_DIR" --skip-shell --force-no-brew --release "$AGRO_FNM_VERSION" \
      || die "Could not install fnm $AGRO_FNM_VERSION into $FNM_DIR."
  fi
  export PATH="$FNM_DIR:$PATH"
  eval "$(fnm env --shell bash)"
  fnm install 24
  fnm use 24
  fnm default 24
  add_fnm_setup
}

ensure_node() {
  banner "Checking Node.js"
  if command -v node >/dev/null 2>&1 && [ "$(node_major)" -ge 22 ] 2>/dev/null; then
    ok "Node.js $(node --version) — OK"; return 0
  fi
  if command -v node >/dev/null 2>&1; then
    warn "Node.js $(node --version) is too old (need >= 22)"
  else
    warn "Node.js not found (need >= 22 to run 'agro')"
  fi
  if prompt_yn "Install fnm + Node 24 now?" y; then
    install_node_via_fnm
  else
    die "Node.js >= 22 is required to run 'agro'. Install it from https://nodejs.org and re-run."
  fi
  command -v node >/dev/null 2>&1 && [ "$(node_major)" -ge 22 ] 2>/dev/null \
    || die "Node.js >= 22 still not available after install."
  ok "Node.js $(node --version) — OK"
}

real_path() { node -p 'require("fs").realpathSync(process.argv[1])' "$1" 2>/dev/null; }

pin_managed_node() {
  local node_path nvm_dir pin_target fnm_dir node_link
  nvm_dir="${NVM_DIR:-$HOME/.nvm}"
  nvm_dir="${nvm_dir%/}"
  node_path="$(command -v node)"
  case "$node_path" in
    "$nvm_dir"/*) pin_target="$node_path" ;;
    *)
      pin_target="$(real_path "$node_path")" || return 0
      fnm_dir="$(real_path "$FNM_DIR")" || return 0
      case "$pin_target" in
        "$fnm_dir"/*) ;;
        *) return 0 ;;
      esac
      ;;
  esac
  node_link="$HOME/.local/share/agro/node"
  mkdir -p "$(dirname "$node_link")"
  ln -sfn "$pin_target" "$node_link"
  { printf '#!%s\n' "$node_link"; tail -n +2 "$TMP/agro.js"; } > "$TMP/agro.pinned"
  mv "$TMP/agro.pinned" "$TMP/agro.js"
  ok "Pinned the 'agro' shebang to $node_link -> $pin_target"
  case "$AGRO_BIN_DIR" in
    "$HOME"/*) ;;
    *) warn "$AGRO_BIN_DIR is outside $HOME: the 'agro' CLI there runs with the Node of the installing user through $node_link" ;;
  esac
}

printf "\n${CYAN}╔══════════════════════════════════════╗${NC}\n"
printf "${CYAN}║       AGRO — install 'agro' CLI      ║${NC}\n"
printf "${CYAN}╚══════════════════════════════════════╝${NC}\n\n"

command -v curl >/dev/null 2>&1 || die "curl is required to download the 'agro' artifact. Install curl and re-run, or use: npm install -g @mifune/agro"
has_sha256_tool || die "sha256sum or shasum is required to verify the 'agro' artifact. Install one and re-run, or use: npm install -g @mifune/agro"

TMP="$(mktemp -d)"
trap 'cleanup' EXIT

ensure_node

banner "Fetching the 'agro' CLI"
fetch_failed="Could not download a valid 'agro' artifact from $AGRO_JS_URL. Retry later, set AGRO_JS_URL to a reachable release asset, or install with: npm install -g @mifune/agro"
curl -fsSL "$AGRO_JS_URL" -o "$TMP/agro.js" 2>/dev/null || die "$fetch_failed"
curl -fsSL "$AGRO_JS_URL.sha256" -o "$TMP/agro.js.sha256" 2>/dev/null \
  || die "Could not download the SHA-256 checksum $AGRO_JS_URL.sha256. Refusing to install an unverified 'agro'. Nothing was installed."
expected_sha256=""
read -r expected_sha256 _ < "$TMP/agro.js.sha256" || true
verify_sha256 "$TMP/agro.js" "$expected_sha256" "$AGRO_JS_URL"
head -n1 "$TMP/agro.js" | grep -q '^#!' || die "$fetch_failed"
ok "Downloaded prebuilt 'agro' from $AGRO_JS_URL (SHA-256 verified)"

banner "Installing 'agro' to $AGRO_BIN_DIR/agro"
mkdir -p "$AGRO_BIN_DIR"
pin_managed_node
install -m 0755 "$TMP/agro.js" "$AGRO_BIN_DIR/agro"
ok "Installed $AGRO_BIN_DIR/agro"

EXPORT_LINE="export PATH=\"$AGRO_BIN_DIR:\$PATH\""
case ":$PATH:" in
  *":$AGRO_BIN_DIR:"*) PATH_OK=1 ;;
  *) PATH_OK=0 ;;
esac
if [ "$PATH_OK" = "0" ]; then
  for prof in "$HOME/.zprofile" "$HOME/.profile" "$HOME/.bashrc"; do
    if [ -f "$prof" ] && ! grep -qsF "$AGRO_BIN_DIR" "$prof"; then
      printf '\n# Added by AGRO install.sh\n%s\n' "$EXPORT_LINE" >> "$prof"
      ok "Added $AGRO_BIN_DIR to PATH in $prof (for new shells)"
      break
    fi
  done
fi

banner "Done"
ok "agro $("$AGRO_BIN_DIR/agro" --version 2>/dev/null || echo '(run: agro --version)')"
cat <<DONEEOF

Next steps:
  agro hands create --provider docker --docker-socket   # create and start a brain on the host (needs Docker)
  agro shell <name>                                     # open a shell in it
  agro tool install herdr                               # then run: herdr
  agro update                                           # upgrade this installed CLI later

'agro' is a single file at $AGRO_BIN_DIR/agro — nothing was cloned or built.
DONEEOF

if [ "$PATH_OK" = "0" ]; then
  printf "\n${YELLOW}╔══════════════════════════════════════════════════════════════╗${NC}\n"
  printf "${YELLOW}║  ACTION REQUIRED — activate 'agro' in your CURRENT shell      ║${NC}\n"
  printf "${YELLOW}╚══════════════════════════════════════════════════════════════╝${NC}\n"
  printf "  '%s' is on PATH for NEW shells. For THIS shell, run:\n\n" "$AGRO_BIN_DIR"
  printf "    ${GREEN}%s${NC}\n\n" "$EXPORT_LINE"
  printf "  …or just open a new terminal.\n"
fi

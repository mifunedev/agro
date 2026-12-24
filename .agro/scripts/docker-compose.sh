#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
REPO_DIR=$(cd "$SCRIPT_DIR/../.." && pwd)
PRINT_ARGV=0
EXTRA_ENV_FILE=""

usage() {
  cat >&2 <<'EOF'
Usage: scripts/docker-compose.sh [--repo-dir DIR] [--extra-env-file FILE]
                                 [--print-argv] <docker-compose-args...>

Builds the harness docker compose argv from the repository dotenv and the
composeOverrides[] list in agro.json, then executes `docker compose ...` with the
provided args.
--extra-env-file adds a lower-precedence --env-file ahead of the dotenv; `agro`
renders the non-secret settings of agro.json into that file.
--print-argv prints one argv entry per line instead of executing; useful for
safe diagnostics and tests. It also prints AGRO_NODE_HOME=<path> on stderr.
When AGRO_NODE_HOME is unset in the environment and the env files, the script
exports it as /home/<user> from the label agro.node.user of the sandbox image
(AGRO_SANDBOX_IMAGE, else sandbox-<SANDBOX_NAME>). An image without the label
gives /home/sandbox. An image that is not present locally gives /home/mifune.
For up, pull, create, and run without --print-argv, an image other than the
local build tag sandbox-<SANDBOX_NAME> follows the compose pull policy
(AGRO_PULL_POLICY, else the pull_policy default of docker-compose.yml) before
the label is read: always pulls first, missing pulls only an absent image, and
never does not pull. An image that stays absent gives /home/mifune and a note
on stderr. When the local build tag is built (build or --build) or absent, the
user comes from ARG AGRO_NODE_USER in ${AGRO_REPO_DIR:-..}/.devcontainer/Dockerfile;
a Dockerfile without it gives /home/sandbox, and a missing one gives
/home/mifune and a note on stderr.
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --repo-dir)
      [ "$#" -ge 2 ] || { usage; exit 2; }
      REPO_DIR=$(cd "$2" && pwd)
      shift 2
      ;;
    --extra-env-file)
      [ "$#" -ge 2 ] || { usage; exit 2; }
      EXTRA_ENV_FILE="$2"
      shift 2
      ;;
    --print-argv)
      PRINT_ARGV=1
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    --)
      shift
      break
      ;;
    *)
      break
      ;;
  esac
done

[ "$#" -gt 0 ] || { usage; exit 2; }

SUBCOMMAND=""
SUBCOMMAND_ARGS=()
compose_subcommand() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      -f|--file|-p|--project-name|--profile|--project-directory|--env-file|--ansi|--progress|--parallel)
        shift
        [ "$#" -gt 0 ] && shift
        ;;
      -*) shift ;;
      *)
        SUBCOMMAND="$1"
        shift
        SUBCOMMAND_ARGS=("$@")
        return 0
        ;;
    esac
  done
}
compose_subcommand "$@"

PATHS_SH="$SCRIPT_DIR/paths.sh"
if [ ! -f "$PATHS_SH" ]; then
  printf 'error: %s is missing — the vendored .agro/scripts payload is incomplete; run `agro vendor`\n' "$PATHS_SH" >&2
  exit 2
fi
# shellcheck source=paths.sh
. "$PATHS_SH"

MIGRATOR="$SCRIPT_DIR/migrate-harness-yaml.sh"
if [ -f "$REPO_DIR/harness.yaml" ] && [ -f "$MIGRATOR" ]; then
  sh "$MIGRATOR" "$REPO_DIR" >&2 || true
fi

ENV_FILE="$(agro_env_file "$REPO_DIR")"

compose_path() {
  case "$1" in
    /*) printf '%s\n' "$1" ;;
    *) printf '%s\n' "$REPO_DIR/$1" ;;
  esac
}

truthy() {
  case "$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')" in
    1|true|yes|on) return 0 ;;
    *) return 1 ;;
  esac
}

read_env_file_value() {
  [ -f "$2" ] || return 0
  awk -F= -v key="$1" '
    $0 ~ "^[[:space:]]*#" { next }
    $1 == key {
      val = substr($0, index($0, "=") + 1)
      sub(/[[:space:]]#.*$/, "", val)
      sub(/^[[:space:]]+/, "", val)
      sub(/[[:space:]]+$/, "", val)
      gsub(/^"|"$/, "", val)
      gsub(/^'"'"'|'"'"'$/, "", val)
      print val
      exit
    }
  ' "$2"
}

read_env_value() {
  local value=""
  if [ -n "$EXTRA_ENV_FILE" ]; then
    value=$(read_env_file_value "$1" "$EXTRA_ENV_FILE")
    if [ -n "$value" ]; then
      printf '%s\n' "$value"
      return 0
    fi
  fi
  read_env_file_value "$1" "$ENV_FILE"
}

if [ -n "$EXTRA_ENV_FILE" ] && [ ! -f "$EXTRA_ENV_FILE" ]; then
  printf 'error: --extra-env-file %s does not exist\n' "$EXTRA_ENV_FILE" >&2
  exit 2
fi

CONFIG_JSON="$(agro_config_file "$REPO_DIR")" || exit 2

if [ -z "$EXTRA_ENV_FILE" ] && [ -f "$CONFIG_JSON" ]; then
  printf 'note: non-secret config comes from %s via `agro`; this direct run uses only %s and the compose-file defaults\n' \
    "${CONFIG_JSON#"$REPO_DIR"/}" "${ENV_FILE#"$REPO_DIR"/}" >&2
fi

args=()

if [ -n "$EXTRA_ENV_FILE" ]; then
  args+=(--env-file "$EXTRA_ENV_FILE")
fi

if [ -f "$ENV_FILE" ]; then
  args+=(--env-file "$ENV_FILE")
fi

args+=(-f "$(compose_path ".devcontainer/docker-compose.yml")")

egress_value=${AGRO_EGRESS:-$(read_env_value AGRO_EGRESS)}
if [ "$(printf '%s' "$egress_value" | tr '[:upper:]' '[:lower:]')" = "allowlist" ]; then
  args+=(-f "$(compose_path ".devcontainer/docker-compose.egress.yml")")
fi

docker_socket_value=${DOCKER_SOCKET:-$(read_env_value DOCKER_SOCKET)}
if truthy "$docker_socket_value"; then
  args+=(-f "$(compose_path ".devcontainer/docker-compose.docker-sock.yml")")
fi

ssh_value=${SANDBOX_SSH:-$(read_env_value SANDBOX_SSH)}
if truthy "$ssh_value"; then
  args+=(-f "$(compose_path ".devcontainer/docker-compose.ssh.yml")")

  if [ "$PRINT_ARGV" -eq 0 ] && [ "$SUBCOMMAND" = "up" ] \
     && [ "$(printf '%s' "${SANDBOX_SSH_PORT_CHECK:-on}" | tr '[:upper:]' '[:lower:]')" != "off" ]; then
    ssh_port=${SANDBOX_SSH_PORT:-$(read_env_value SANDBOX_SSH_PORT)}
    [ -n "$ssh_port" ] || ssh_port=2222
    port_check="$SCRIPT_DIR/check-host-port.sh"
    if [ -x "$port_check" ] || [ -f "$port_check" ]; then
      sandbox_name=${SANDBOX_NAME:-$(read_env_value SANDBOX_NAME)}
      sandbox_name="$(agro_sandbox_name "$sandbox_name")"
      own_port=0
      if command -v docker >/dev/null 2>&1; then
        docker ps --format '{{.Names}}\t{{.Ports}}' 2>/dev/null \
          | awk -F'\t' -v name="$sandbox_name" -v port="$ssh_port" '
              $1 == name && index($2, ":" port "->") { hit = 1 }
              END { exit(hit ? 0 : 1) }' && own_port=1
      fi
      if [ "$own_port" -eq 0 ]; then
        if ! result=$(bash "$port_check" "$ssh_port" 2>/dev/null); then
          printf 'error: SANDBOX_SSH_PORT=%s %s\n' "$ssh_port" "$result" >&2
          printf '       Set a free SANDBOX_SSH_PORT in .devcontainer/.env, or\n' >&2
          printf '       re-run with SANDBOX_SSH_PORT_CHECK=off to bypass this check.\n' >&2
          exit 1
        fi
      fi
    fi
  fi
fi

[ -f "$CONFIG_JSON" ] || CONFIG_JSON="$REPO_DIR/.agro/config.json"
[ -f "$CONFIG_JSON" ] || CONFIG_JSON="$REPO_DIR/config.json"
if command -v jq >/dev/null 2>&1 && [ -f "$CONFIG_JSON" ]; then
  while IFS= read -r override; do
    [ -n "$override" ] && args+=(-f "$(compose_path "$override")")
  done < <(jq -r '.composeOverrides[]?' "$CONFIG_JSON")
fi

image_label_user() {
  docker image inspect --format '{{ index .Config.Labels "agro.node.user" }}' "$1" 2>/dev/null
}

compose_pull_policy() {
  local policy=${AGRO_PULL_POLICY:-$(read_env_value AGRO_PULL_POLICY)}
  if [ -z "$policy" ]; then
    policy=$(sed -n '/^[[:space:]]*pull_policy:[[:space:]]*\${AGRO_PULL_POLICY:-\([A-Za-z_]*\)}.*/{s//\1/p;q;}' \
      "$(compose_path ".devcontainer/docker-compose.yml")" 2>/dev/null)
  fi
  printf '%s\n' "${policy:-missing}"
}

compose_image_default() {
  local name="$1" image
  image=$(sed -n '/^[[:space:]]*image:[[:space:]]*\${AGRO_SANDBOX_IMAGE:-\(.*\)}[[:space:]]*$/{s//\1/p;q;}' \
    "$(compose_path ".devcontainer/docker-compose.yml")" 2>/dev/null)
  image=${image//'${SANDBOX_NAME:-agro}'/$name}
  printf '%s\n' "${image:-sandbox-$name}"
}

label_home() {
  case "$1" in
    ""|"<no value>") printf '/home/sandbox\n' ;;
    *) printf '/home/%s\n' "$1" ;;
  esac
}

image_node_home() {
  local image="$1" pull="$2" user
  command -v docker >/dev/null 2>&1 || { printf '/home/mifune\n'; return 0; }
  if [ "$pull" = always ] && docker pull --quiet "$image" >/dev/null 2>&1; then
    pull=none
  fi
  if user=$(image_label_user "$image"); then
    label_home "$user"
    return 0
  fi
  if [ "$pull" = missing ] && docker pull --quiet "$image" >/dev/null 2>&1 && user=$(image_label_user "$image"); then
    label_home "$user"
    return 0
  fi
  case "$pull" in
    never) printf 'note: %s is not present locally and AGRO_PULL_POLICY=never; using AGRO_NODE_HOME=/home/mifune\n' "$image" >&2 ;;
    always|missing) printf 'note: could not pull %s to read its agro.node.user label; using AGRO_NODE_HOME=/home/mifune\n' "$image" >&2 ;;
  esac
  printf '/home/mifune\n'
}

starts_container() {
  case "$SUBCOMMAND" in
    up|pull|create|run) return 0 ;;
  esac
  return 1
}

builds_image() {
  local arg
  [ "$SUBCOMMAND" = build ] && return 0
  for arg in ${SUBCOMMAND_ARGS[@]+"${SUBCOMMAND_ARGS[@]}"}; do
    [ "$arg" = --build ] && return 0
  done
  return 1
}

build_dockerfile() {
  local context=${AGRO_REPO_DIR:-$(read_env_value AGRO_REPO_DIR)}
  case "${context:-..}" in
    ..) context="$REPO_DIR" ;;
    /*) ;;
    *) context="$REPO_DIR/.devcontainer/$context" ;;
  esac
  printf '%s/.devcontainer/Dockerfile\n' "$context"
}

dockerfile_node_home() {
  local dockerfile user
  dockerfile=$(build_dockerfile)
  if [ ! -f "$dockerfile" ]; then
    printf 'note: %s is missing; using AGRO_NODE_HOME=/home/mifune\n' "$dockerfile" >&2
    printf '/home/mifune\n'
    return 0
  fi
  user=$(sed -n '/^[[:space:]]*ARG[[:space:]][[:space:]]*AGRO_NODE_USER=\([A-Za-z0-9_.-][A-Za-z0-9_.-]*\).*/{s//\1/p;q;}' "$dockerfile")
  printf '/home/%s\n' "${user:-sandbox}"
}

node_home=${AGRO_NODE_HOME:-$(read_env_value AGRO_NODE_HOME)}
if [ -z "$node_home" ]; then
  resolved_name="$(agro_sandbox_name "${SANDBOX_NAME:-$(read_env_value SANDBOX_NAME)}")"
  build_tag="sandbox-$resolved_name"
  sandbox_image=${AGRO_SANDBOX_IMAGE:-$(read_env_value AGRO_SANDBOX_IMAGE)}
  sandbox_image=${sandbox_image:-$(compose_image_default "$resolved_name")}
  pull=none
  if [ "$PRINT_ARGV" -eq 0 ] && [ "$sandbox_image" != "$build_tag" ] && starts_container; then
    case "$(compose_pull_policy)" in
      always) pull=always ;;
      never) pull=never ;;
      *) pull=missing ;;
    esac
  fi
  if [ "$sandbox_image" = "$build_tag" ] && builds_image; then
    node_home=$(dockerfile_node_home)
  elif [ "$sandbox_image" = "$build_tag" ] && command -v docker >/dev/null 2>&1 && ! image_label_user "$sandbox_image" >/dev/null; then
    node_home=$(dockerfile_node_home)
  else
    node_home=$(image_node_home "$sandbox_image" "$pull")
  fi
  export AGRO_NODE_HOME="$node_home"
fi

if [ "$PRINT_ARGV" -eq 1 ]; then
  printf 'AGRO_NODE_HOME=%s\n' "$node_home" >&2
  printf '%s\n' docker compose ${args[@]+"${args[@]}"} "$@"
  exit 0
fi

exec docker compose ${args[@]+"${args[@]}"} "$@"

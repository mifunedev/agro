#!/usr/bin/env bash
#
# Proves a pre-existing `.agro`-layout workspace volume survives an upgrade
# boot to a freshly built image: the entrypoint must not re-seed over it, and
# the operator's state must come through byte-identical.
#
# The seed source is the current published image. This script never boots that
# image; it extracts its real /opt/agro-seed payload with a short-lived helper
# container, lays it into a fresh workspace volume as $PROJECT_ROOT/.agro
# (genuine published content, not hand-fabricated), stamps the .image-seeded
# marker a completed boot would have written, and writes synthetic
# hosts.yml/canary fixtures. It then boots ONLY the freshly built image
# against that volume and asserts the upgrade.
#
# Before the boot, a second helper container from the seed image installs the
# npm harnesses into the volume's /home/sandbox/.local with the catalog argv,
# so the seed image's Node builds them. After the boot, each harness binary
# must answer --version as the sandbox user on the new image's Node. The smoke
# logs one HARNESS <id> exit=<n> line per harness and fails if any exit is
# nonzero. `agro harness install <id>` repairs a failed harness.
#
# Scope: this proves the freshly built image correctly upgrades a genuine
# pre-existing workspace volume. The legacy `.oh` layout is retired
# (https://github.com/mifunedev/agro/issues/1061) and is no longer exercised here.

set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
REPO_ROOT=$(cd "$SCRIPT_DIR/../.." && pwd)
COMPOSE_FILE=${UPGRADE_SMOKE_COMPOSE_FILE:-$REPO_ROOT/.devcontainer/docker-compose.image-only.yml}
SERVICE=${UPGRADE_SMOKE_SERVICE:-sandbox}
PROJECT=${UPGRADE_SMOKE_PROJECT:-agro-upgrade-$$}
SEED_IMAGE=${SEED_IMAGE:-ghcr.io/mifunedev/agro:latest}
NEW_IMAGE=${NEW_IMAGE:-}
KEEP=${KEEP:-0}
TIMEOUT=${UPGRADE_SMOKE_TIMEOUT_SECONDS:-600}
INTERVAL=${UPGRADE_SMOKE_INTERVAL_SECONDS:-5}
PROJECT_ROOT=${AGRO_PROJECT_ROOT:-/home/sandbox/harness}
READY_FILE=/run/agro/bootstrap.ready
VOLUME="${PROJECT}_workspace"
WORKDIR=$(mktemp -d "${TMPDIR:-/tmp}/sandbox-upgrade-smoke.XXXXXX")
NPM_HARNESSES=(
  "claude:claude:@anthropic-ai/claude-code"
  "codex:codex:@openai/codex"
  "pi:pi:--ignore-scripts @earendil-works/pi-coding-agent"
  "opencode:opencode:opencode-ai"
)

LEGACY_HOME=/home/sandbox
SEED_USER=""
NODE_USER=""
NODE_HOME=""
IMAGE=""
BUILT_IMAGE=""
RESULT="FAIL"
FAILURE="the smoke exited before reaching the verdict"

log() {
  printf '%s upgrade-smoke: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"
}

compose() {
  env -u GH_TOKEN \
    SANDBOX_NAME="$PROJECT" \
    AGRO_SANDBOX_IMAGE="$IMAGE" \
    AGRO_PULL_POLICY=missing \
    AGRO_HOME_MOUNT=workspace \
    AGRO_NODE_HOME="$NODE_HOME" \
    docker compose --project-name "$PROJECT" --env-file "$WORKDIR/empty.env" -f "$COMPOSE_FILE" "$@"
}

image_node_user() {
  local user
  user=$(docker image inspect --format '{{ index .Config.Labels "agro.node.user" }}' "$1" 2>/dev/null) || user=""
  case "$user" in
    ""|"<no value>") user=sandbox ;;
  esac
  printf '%s\n' "$user"
}

container_id() {
  compose ps -q "$SERVICE" 2>/dev/null || true
}

diagnostics() {
  local cid
  cid=$(container_id)
  echo "--- docker compose ps"
  compose ps || true
  if [ -n "$cid" ]; then
    echo "--- container state ($cid)"
    docker inspect --format '{{.State.Status}} exit={{.State.ExitCode}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" || true
    echo "--- bootstrap readiness ($cid)"
    docker exec "$cid" ls -l "$READY_FILE" 2>&1 || true
    echo "--- container logs tail ($cid)"
    docker logs --tail 200 "$cid" 2>&1 || true
  fi
}

fail() {
  FAILURE="$*"
  log "FAIL: $FAILURE"
  diagnostics
  exit 1
}

teardown() {
  local code=$?
  trap - EXIT
  if [ "$KEEP" = "1" ]; then
    log "KEEP=1: leaving compose project $PROJECT and image ${BUILT_IMAGE:-$IMAGE} in place"
  else
    log "tearing down compose project $PROJECT (down -v)"
    compose down -v --remove-orphans >/dev/null 2>&1 || true
    if [ -n "$BUILT_IMAGE" ]; then
      docker rmi -f "$BUILT_IMAGE" >/dev/null 2>&1 || true
    fi
  fi
  rm -rf "$WORKDIR"
  if [ "$RESULT" = "PASS" ]; then
    log "PASS: a workspace volume seeded from $SEED_IMAGE's .agro layout survived the upgrade to ${NEW_IMAGE:-$BUILT_IMAGE}"
    exit 0
  fi
  log "FAIL: $FAILURE"
  exit "${code:-1}"
}

READY_CID=""

wait_ready() {
  local label="$1" end cid state boot_log
  end=$(( $(date +%s) + TIMEOUT ))
  log "waiting up to ${TIMEOUT}s for $label: bootstrap readiness file $READY_FILE"
  while [ "$(date +%s)" -le "$end" ]; do
    cid=$(container_id)
    if [ -n "$cid" ]; then
      state=$(docker inspect --format '{{.State.Status}}' "$cid" 2>/dev/null || echo unknown)
      if [ "$state" != "running" ]; then
        fail "$label: container $cid is $state, not running"
      fi
      if docker exec "$cid" test -f "$READY_FILE" 2>/dev/null; then
        log "$label ready: container $cid, bootstrap wrote $READY_FILE"
        READY_CID="$cid"
        return 0
      fi
      boot_log=$(docker logs "$cid" 2>&1 || true)
      if grep -q "\[sandbox-main\] WARNING: entrypoint.sh exited" <<<"$boot_log"; then
        fail "$label: the bootstrap entrypoint failed"
      fi
    fi
    sleep "$INTERVAL"
  done
  fail "$label: timed out after ${TIMEOUT}s waiting for $READY_FILE"
}

sandbox_sh() {
  docker exec -i -u "$NODE_USER" "$1" bash -s
}

snapshot() {
  local cid="$1"
  sandbox_sh "$cid" <<'EOF'
set -u
home=$HOME
harness=$home/harness
printf 'hosts_sha=%s\n' "$( [ -f "$home/.config/gh/hosts.yml" ] && sha256sum "$home/.config/gh/hosts.yml" | cut -d' ' -f1 || echo absent)"
printf 'canary_sha=%s\n' "$( [ -f "$harness/UPGRADE-CANARY.txt" ] && sha256sum "$harness/UPGRADE-CANARY.txt" | cut -d' ' -f1 || echo absent)"
printf 'legacy_dir=%s\n' "$( [ -e "$harness/.oh" ] && echo present || echo absent)"
printf 'agro_dir=%s\n' "$( [ -d "$harness/.agro" ] && echo present || echo absent)"
printf 'agro_marker=%s\n' "$( [ -f "$harness/.agro/.image-seeded" ] && echo present || echo absent)"
printf 'agro_scripts_sha=%s\n' "$( [ -d "$harness/.agro/scripts" ] && (cd "$harness/.agro/scripts" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1) || echo absent)"
printf 'agro_entries=%s\n' "$( [ -d "$harness/.agro" ] && (cd "$harness/.agro" && ls -A1 | LC_ALL=C sort | tr '\n' ',') || echo absent)"
printf 'legacy_path_sha=%s\n' "$( [ -f /home/sandbox/harness/UPGRADE-CANARY.txt ] && sha256sum /home/sandbox/harness/UPGRADE-CANARY.txt | cut -d' ' -f1 || echo absent)"
printf 'legacy_link_sha=%s\n' "$( [ -f "$home/.upgrade-canary-legacy-link" ] && sha256sum "$home/.upgrade-canary-legacy-link" | cut -d' ' -f1 || echo absent)"
printf 'legacy_home=%s\n' "$(readlink -f /home/sandbox)"
printf 'home=%s\n' "$(readlink -f "$home")"
EOF
}

volume_snapshot() {
  local vol="$1"
  docker run --rm -i --entrypoint bash -v "$vol:/home/sandbox" "$SEED_IMAGE" -s <<'EOF'
set -u
home=/home/sandbox
harness=$home/harness
printf 'hosts_sha=%s\n' "$( [ -f "$home/.config/gh/hosts.yml" ] && sha256sum "$home/.config/gh/hosts.yml" | cut -d' ' -f1 || echo absent)"
printf 'canary_sha=%s\n' "$( [ -f "$harness/UPGRADE-CANARY.txt" ] && sha256sum "$harness/UPGRADE-CANARY.txt" | cut -d' ' -f1 || echo absent)"
printf 'legacy_dir=%s\n' "$( [ -e "$harness/.oh" ] && echo present || echo absent)"
printf 'agro_dir=%s\n' "$( [ -d "$harness/.agro" ] && echo present || echo absent)"
printf 'agro_marker=%s\n' "$( [ -f "$harness/.agro/.image-seeded" ] && echo present || echo absent)"
printf 'agro_scripts_sha=%s\n' "$( [ -d "$harness/.agro/scripts" ] && (cd "$harness/.agro/scripts" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1) || echo absent)"
printf 'agro_entries=%s\n' "$( [ -d "$harness/.agro" ] && (cd "$harness/.agro" && ls -A1 | LC_ALL=C sort | tr '\n' ',') || echo absent)"
printf 'legacy_path_sha=%s\n' "$( [ -f /home/sandbox/harness/UPGRADE-CANARY.txt ] && sha256sum /home/sandbox/harness/UPGRADE-CANARY.txt | cut -d' ' -f1 || echo absent)"
printf 'legacy_link_sha=%s\n' "$( [ -f "$home/.upgrade-canary-legacy-link" ] && sha256sum "$home/.upgrade-canary-legacy-link" | cut -d' ' -f1 || echo absent)"
EOF
}

seed_workspace_fixture() {
  local vol="$1"
  docker run --rm -i --entrypoint bash -v "$vol:/home/sandbox" "$SEED_IMAGE" -s <<EOF
set -eu
mkdir -p /home/sandbox/harness
cp -a /opt/agro-seed/. /home/sandbox/harness/
: > /home/sandbox/harness/.agro/.image-seeded
mkdir -p /home/sandbox/.config/gh
cat > /home/sandbox/.config/gh/hosts.yml <<'HOSTS'
github.com:
    user: synthetic-canary
    oauth_token: gho_SYNTHETIC_CANARY
    git_protocol: https
    users:
        synthetic-canary:
            oauth_token: gho_SYNTHETIC_CANARY
HOSTS
chmod 0600 /home/sandbox/.config/gh/hosts.yml
printf 'sandbox-upgrade-smoke canary\nproject=%s\nseed_image=%s\nwritten=%s\n' "$PROJECT" "$SEED_IMAGE" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > /home/sandbox/harness/UPGRADE-CANARY.txt
ln -s /home/sandbox/harness/UPGRADE-CANARY.txt /home/sandbox/.upgrade-canary-legacy-link
chown -R 1000:1000 /home/sandbox
EOF
}

install_npm_harnesses() {
  local vol="$1" spec id binary args
  for spec in "${NPM_HARNESSES[@]}"; do
    IFS=: read -r id binary args <<<"$spec"
    log "installing $id with $SEED_IMAGE's node $(docker run --rm --entrypoint node "$SEED_IMAGE" --version): npm --prefix /home/sandbox/.local install -g $args"
    docker run --rm -u "$SEED_USER" -e HOME=/home/sandbox --entrypoint bash -v "$vol:/home/sandbox" "$SEED_IMAGE" -c "npm --prefix /home/sandbox/.local install -g $args >/dev/null && $binary --version" \
      | sed 's/^/    /' \
      || fail "precondition: $id did not install and run on $SEED_IMAGE"
  done
}

value_of() {
  printf '%s\n' "$1" | sed -n "s/^$2=//p"
}

log_shape() {
  local cid="$1" label="$2"
  log "$label: ls -la $PROJECT_ROOT/.agro | head"
  sandbox_sh "$cid" <<'EOF' | sed 's/^/    /'
ls -la "$HOME/harness/.agro" 2>&1 | head
EOF
}

trap teardown EXIT
: > "$WORKDIR/empty.env"

log "compose project $PROJECT, compose file ${COMPOSE_FILE#"$REPO_ROOT"/}, workspace volume $VOLUME"
log "step 1/7: pull $SEED_IMAGE (extraction source only — its entrypoint is never run; see the header comment for why)"
if ! docker image inspect --format '{{.Id}}' "$SEED_IMAGE" >/dev/null 2>&1; then
  log "pulling $SEED_IMAGE"
  docker pull "$SEED_IMAGE"
fi
SEED_USER=$(image_node_user "$SEED_IMAGE")
log "seed image user: $SEED_USER; the seeded volume uses the legacy home $LEGACY_HOME"

log "step 2/7: seed workspace volume $VOLUME from $SEED_IMAGE's real /opt/agro-seed, plus synthetic canary state"
seed_workspace_fixture "$VOLUME"
docker run --rm --entrypoint bash -v "$VOLUME:/home/sandbox" "$SEED_IMAGE" -c 'ls -la "$HOME/harness/.agro" 2>&1 | head' | sed 's/^/    /'

log "step 3/7: assert the seeded volume's preconditions, before any boot"
before=$(volume_snapshot "$VOLUME")
log "pre-boot volume snapshot:"
printf '%s\n' "$before" | sed 's/^/    /'

[ "$(value_of "$before" hosts_sha)" != "absent" ] || fail "precondition: hosts.yml was not written into the seeded volume"
[ "$(value_of "$before" canary_sha)" != "absent" ] || fail "precondition: UPGRADE-CANARY.txt was not written into the seeded volume"
[ "$(value_of "$before" agro_dir)" = "present" ] || fail "precondition: the seeded volume does not have $PROJECT_ROOT/.agro"
[ "$(value_of "$before" legacy_dir)" = "absent" ] || fail "precondition: the seeded volume has a retired $PROJECT_ROOT/.oh"
[ "$(value_of "$before" agro_marker)" = "present" ] || fail "precondition: $PROJECT_ROOT/.agro/.image-seeded was not stamped into the seeded volume"
[ "$(value_of "$before" legacy_link_sha)" = "$(value_of "$before" canary_sha)" ] || fail "precondition: the absolute $LEGACY_HOME link in the seeded volume does not resolve to UPGRADE-CANARY.txt"

log "step 4/7: install the npm harnesses into $VOLUME with $SEED_IMAGE's node"
install_npm_harnesses "$VOLUME"

if [ -n "$NEW_IMAGE" ]; then
  log "step 5/7: using NEW_IMAGE=$NEW_IMAGE (no build)"
  IMAGE="$NEW_IMAGE"
else
  BUILT_IMAGE="agro-upgrade-smoke:$$"
  log "step 5/7: docker build -f .devcontainer/Dockerfile -t $BUILT_IMAGE $REPO_ROOT"
  docker build --file "$REPO_ROOT/.devcontainer/Dockerfile" --tag "$BUILT_IMAGE" "$REPO_ROOT"
  IMAGE="$BUILT_IMAGE"
fi
NODE_USER=$(image_node_user "$IMAGE")
NODE_HOME="/home/$NODE_USER"

log "step 6/7: boot $IMAGE as $NODE_USER against the seeded volume $VOLUME at $NODE_HOME — the only boot this smoke performs"
compose up -d --no-build "$SERVICE"
wait_ready "upgraded boot"
new_cid="$READY_CID"
mounted_volume=$(docker inspect --format "{{ range .Mounts }}{{ if eq .Destination \"$NODE_HOME\" }}{{ .Name }}{{ end }}{{ end }}" "$new_cid")
[ "$mounted_volume" = "$VOLUME" ] || fail "the upgraded container mounted volume '$mounted_volume' at $NODE_HOME, not the seeded volume '$VOLUME'"

log "step 7/7: assert state survived"
after=$(snapshot "$new_cid")
log "upgraded snapshot:"
printf '%s\n' "$after" | sed 's/^/    /'
log_shape "$new_cid" "upgraded"

bootstrap_log=$(docker logs "$new_cid" 2>&1 || true)

[ "$(value_of "$after" hosts_sha)" = "$(value_of "$before" hosts_sha)" ] \
  || fail "\$HOME/.config/gh/hosts.yml changed across the upgrade (before $(value_of "$before" hosts_sha), after $(value_of "$after" hosts_sha))"
[ "$(value_of "$after" canary_sha)" = "$(value_of "$before" canary_sha)" ] \
  || fail "$PROJECT_ROOT/UPGRADE-CANARY.txt changed across the upgrade (before $(value_of "$before" canary_sha), after $(value_of "$after" canary_sha))"
[ "$(value_of "$after" agro_dir)" = "present" ] || fail "$PROJECT_ROOT/.agro is gone after the upgrade"
[ "$(value_of "$after" legacy_dir)" = "absent" ] || fail "a retired $PROJECT_ROOT/.oh was created by the upgrade"
[ "$(value_of "$after" agro_marker)" = "$(value_of "$before" agro_marker)" ] \
  || fail "$PROJECT_ROOT/.agro/.image-seeded changed (before $(value_of "$before" agro_marker), after $(value_of "$after" agro_marker))"
[ "$(value_of "$after" agro_scripts_sha)" = "$(value_of "$before" agro_scripts_sha)" ] \
  || fail "$PROJECT_ROOT/.agro/scripts content changed across the upgrade"
[ "$(value_of "$after" legacy_home)" = "$(value_of "$after" home)" ] \
  || fail "$LEGACY_HOME resolves to $(value_of "$after" legacy_home), not the home $(value_of "$after" home) of $NODE_USER"
[ "$(value_of "$after" legacy_path_sha)" = "$(value_of "$before" canary_sha)" ] \
  || fail "$LEGACY_HOME/harness/UPGRADE-CANARY.txt does not resolve through $LEGACY_HOME on $IMAGE (sha $(value_of "$after" legacy_path_sha))"
[ "$(value_of "$after" legacy_link_sha)" = "$(value_of "$before" canary_sha)" ] \
  || fail "the absolute $LEGACY_HOME link in the volume does not resolve on $IMAGE (sha $(value_of "$after" legacy_link_sha))"
log "legacy $LEGACY_HOME paths in the volume resolve to $(value_of "$after" legacy_home) on $IMAGE"
before_entries=$(value_of "$before" agro_entries)
after_entries=$(value_of "$after" agro_entries)
IFS=',' read -r -a entries <<<"$before_entries"
for entry in "${entries[@]}"; do
  [ -n "$entry" ] || continue
  case ",$after_entries," in
    *",$entry,"*) ;;
    *) fail "$PROJECT_ROOT/.agro/$entry disappeared across the upgrade" ;;
  esac
done
if printf '%s\n' "$bootstrap_log" | grep -q "not seeding"; then
  fail "the upgraded entrypoint logged a not-seeding conflict warning"
fi
if printf '%s\n' "$bootstrap_log" | grep -q "resolve the conflict"; then
  fail "the upgraded entrypoint logged a control-plane conflict"
fi
if printf '%s\n' "$bootstrap_log" | grep -q "seeded control plane into"; then
  fail "the upgraded entrypoint re-seeded the workspace over the existing .agro/ control plane"
fi
docker exec "$new_cid" test -f "$READY_FILE" || fail "the bootstrap readiness file $READY_FILE is missing after the upgrade"
log "compose health after upgrade: $(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' "$new_cid" 2>/dev/null || echo inspect-failed)"

log "npm harnesses after upgrade on $IMAGE's node $(docker exec -u "$NODE_USER" "$new_cid" node --version)"
failed_harnesses=""
for spec in "${NPM_HARNESSES[@]}"; do
  IFS=: read -r id binary _ <<<"$spec"
  if output=$(docker exec -u "$NODE_USER" "$new_cid" "$binary" --version 2>&1); then
    code=0
  else
    code=$?
  fi
  log "HARNESS $id exit=$code $(printf '%s' "$output" | head -n 1)"
  [ "$code" -eq 0 ] || failed_harnesses="$failed_harnesses $id(exit=$code)"
done
[ -z "$failed_harnesses" ] \
  || fail "npm harnesses failed after the upgrade:${failed_harnesses}; repair each with agro harness install <id>"

log "all assertions held"
RESULT="PASS"

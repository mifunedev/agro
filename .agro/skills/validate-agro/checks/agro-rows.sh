#!/usr/bin/env bash
set -uo pipefail
export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"
fails=0
result() { echo "RESULT $1 $2 ${3:-}"; [ "$2" = FAIL ] && fails=$((fails+1)); return 0; }
SUDO=""; [ "$(id -u)" = 0 ] || SUDO=sudo
SBX=oh-hermes-mx
CTR="agro-hand-$SBX"
if [ -d /opt/agro-seed ] && [ "$(ps -p 1 -o comm=)" = systemd ] && systemctl cat agro-bootstrap >/dev/null 2>&1; then MODE=image; else MODE=host; fi
NODE_USER=""; NODE_HOME=""; HC=""
resolve_node_user() {
  local harness
  if [ $MODE = image ]; then
    NODE_USER=$(getent passwd 1000 | cut -d: -f1); NODE_HOME=$(getent passwd 1000 | cut -d: -f6)
    harness="$NODE_HOME/harness"
  else
    NODE_USER=$(docker inspect --format '{{ index .Config.Labels "agro.node.user" }}' "$CTR" 2>/dev/null)
    case "$NODE_USER" in ""|"<no value>") NODE_USER=sandbox ;; esac
    NODE_HOME="/home/$NODE_USER"
    harness="$NODE_HOME/.agro/workspaces/harness"
  fi
  HC="env HARNESS=$harness AGRO_PROJECT_ROOT=$harness bash $harness/.agro/scripts/sandbox-healthcheck.sh"
}
in_sbx() { if [ $MODE = image ]; then su - "$NODE_USER" -c "$*"; else docker exec -u "$NODE_USER" "$CTR" bash -lc "$*"; fi; }
[ $MODE = host ] || resolve_node_user
echo "== mode=$MODE user=$(id -un) kernel=$(uname -r) cgroupfs=$(stat -fc %T /sys/fs/cgroup)"

echo "== R13"
if [ -n "${T_CREATE_REQ:-}" ] && [ -n "${T_FIRST_SHELL:-}" ]; then
  result R13-time-to-shell PASS "$(awk "BEGIN{printf \"%.1fs\", ${T_FIRST_SHELL}-${T_CREATE_REQ}}")"
else result R13-time-to-shell SKIPPED "no driver timestamps"; fi

echo "== R04"
if grep -qw memory /sys/fs/cgroup/cgroup.subtree_control && grep -qw io /sys/fs/cgroup/cgroup.subtree_control; then
  result R04-cgroup-delegation PASS "already delegated: $(cat /sys/fs/cgroup/cgroup.subtree_control)"
elif [ $MODE = host ]; then
  result R04-cgroup-delegation SKIPPED "host mode: the Compose init sandbox needs no delegation; subtree_control=$(cat /sys/fs/cgroup/cgroup.subtree_control)"
elif echo "+memory +io" | $SUDO tee /sys/fs/cgroup/cgroup.subtree_control >/dev/null 2>/tmp/r04; then
  result R04-cgroup-delegation PASS "enabled: $(cat /sys/fs/cgroup/cgroup.subtree_control)"
else result R04-cgroup-delegation FAIL "memory/io: $(tr -d '\n' </tmp/r04)"; fi

if [ $MODE = host ]; then
  echo "== R02"
  curl -fsSL "${INSTALL_URL:-https://github.com/mifunedev/agro/releases/latest/download/install.sh}" -o /tmp/install.sh && bash /tmp/install.sh --yes >/tmp/install.log 2>&1; hash -r
  if agro --version >/dev/null 2>&1; then result R02b-noninteractive-cli PASS "agro runs in a non-interactive shell"
  else result R02b-noninteractive-cli FAIL "$(agro --version 2>&1 | head -1); node from a version manager loads only in interactive shells"; fi
  export FNM_DIR="${FNM_DIR:-$HOME/.local/share/fnm}"; [ -x "$FNM_DIR/fnm" ] && { export PATH="$FNM_DIR:$PATH"; eval "$(fnm env --shell bash)"; } >/dev/null 2>&1
  agro workspace create ${AGRO_REF:+--ref "$AGRO_REF"} >/tmp/ws.log 2>&1
  WS="$HOME/.agro/workspaces/harness"
  [ -d "$WS/.git" ] && result R02-workspace PASS "agro $(agro --version 2>/dev/null) ref=$(git -C "$WS" rev-parse --abbrev-ref HEAD)@$(git -C "$WS" rev-parse --short HEAD)" || result R02-workspace FAIL "$(tail -3 /tmp/install.log /tmp/ws.log | tr '\n' ' ')"

  echo "== R03"
  if command -v docker >/dev/null && $SUDO docker info >/dev/null 2>&1; then
    result R03-docker-engine-host SKIPPED "docker already running in base image"
  else
    agro tool install docker-engine --host >/tmp/r03.log 2>&1 || agro tool install docker-engine --host --workspace harness >>/tmp/r03.log 2>&1
    rc=$?; [ $rc = 0 ] && result R03-docker-engine-host PASS || result R03-docker-engine-host FAIL "exit=$rc $(tail -3 /tmp/r03.log | tr '\n' ' ')"
  fi

  echo "== R01"
  if ! $SUDO docker info >/dev/null 2>&1; then
    $SUDO systemctl start docker 2>/dev/null || { $SUDO setsid nohup dockerd >/tmp/dockerd.log 2>&1 </dev/null & }
    for _ in $(seq 30); do $SUDO docker info >/dev/null 2>&1 && break; sleep 2; done
  fi
  $SUDO chmod 666 /var/run/docker.sock 2>/dev/null
  docker info >/dev/null 2>&1 && docker compose version >/dev/null 2>&1 && result R01-docker PASS "$(docker info --format 'server={{.ServerVersion}} cgroup={{.CgroupVersion}} driver={{.CgroupDriver}}')" || result R01-docker FAIL "docker or compose unavailable"

  echo "== R05"
  t0=$(date +%s); agro node create --provider docker --name "$SBX" --profile brain >/tmp/r05.log 2>&1; rc=$?
  st=$(docker inspect --format '{{.State.Status}}' "$CTR" 2>/dev/null || echo missing)
  resolve_node_user
  bws="$NODE_HOME/.agro/workspaces/harness"; ref_ok=0; ref_detail=""; want=""
  if [ $rc = 0 ] && [ "$st" = running ]; then
    if [ -n "${AGRO_REF:-}" ]; then
      ref_q=$(printf '%q' "$AGRO_REF")
      want=$(in_sbx "git -C $bws fetch --quiet origin $ref_q && git -C $bws checkout --quiet --detach FETCH_HEAD && git -C $bws rev-parse 'FETCH_HEAD^{commit}'" 2>>/tmp/r05.log)
    fi
    head=$(in_sbx "git -C $bws rev-parse HEAD" 2>>/tmp/r05.log)
    if [[ "$head" =~ ^[0-9a-f]{40,64}$ ]] && { [ -z "${AGRO_REF:-}" ] || [ "$head" = "$want" ]; }; then
      ref_ok=1
      if [ -n "${AGRO_REF:-}" ]; then ref_detail=" ref=$AGRO_REF@${head:0:7}"
      else ref_detail=" ref=$(in_sbx "git -C $bws rev-parse --abbrev-ref HEAD" 2>>/tmp/r05.log)@${head:0:7}"; fi
    else echo "AGRO_REF=${AGRO_REF:-unset} fetched=${want:-none} head=${head:-none}" >>/tmp/r05.log; fi
  fi
  if [ $ref_ok = 1 ]; then
    result R05-sandbox-boot PASS "$(( $(date +%s)-t0 ))s$ref_detail"
  else
    docker logs --tail 15 "$CTR" 2>&1 | tail -15; result R05-sandbox-boot FAIL "exit=$rc state=$st after $(( $(date +%s)-t0 ))s $(tail -2 /tmp/r05.log | tr '\n' ' ')"
  fi
else
  echo "== R02 R03 R01"
  result R02-workspace SKIPPED "image mode: workspace seeded from /opt/agro-seed"
  result R03-docker-engine-host SKIPPED "image mode: no host layer"
  command -v docker >/dev/null && result R01-docker SKIPPED "image mode: docker CLI present, daemon $(systemctl is-active docker 2>/dev/null)" || result R01-docker SKIPPED "image mode: no docker"
  echo "== R05"
  for _ in $(seq 1 60); do [ "$(systemctl is-active agro-bootstrap)" = active ] && break; systemctl is-failed -q agro-bootstrap && break; sleep 5; done
  in_sbx "$HC" >/dev/null 2>&1 && result R05-sandbox-boot PASS "bootstrap active, healthcheck ok, uptime $(cut -d. -f1 /proc/uptime)s" || result R05-sandbox-boot FAIL "bootstrap=$(systemctl is-active agro-bootstrap)"
fi

echo "== R06"
if [ $MODE = image ]; then
  pid1=$(ps -p 1 -o comm= 2>&1); boot=$( { systemctl show -p Result --value agro-bootstrap; systemctl is-active agro-bootstrap; } 2>&1 | tr '\n' ' ')
  [ "$pid1" = systemd ] && [[ "$boot" == "success active"* ]] && result R06-systemd PASS "failed units: $(systemctl --failed --no-legend --plain | cut -d" " -f1 | tr "\n" " ")" || result R06-systemd FAIL "pid1=$pid1 boot=$boot"
else
  pid1=$(docker exec "$CTR" ps -p 1 -o comm= 2>&1)
  docker exec "$CTR" $HC >/tmp/r06.log 2>&1 && hc=ok || hc="fail: $(tail -2 /tmp/r06.log | tr '\n' ' ')"
  [ "$pid1" = docker-init ] && [ "$hc" = ok ] && result R06-systemd PASS "pid1=docker-init healthcheck=ok" || result R06-systemd FAIL "pid1=$pid1 healthcheck=$hc"
fi

echo "== R07"
if [ $MODE = image ]; then result R07-container-restart SKIPPED "image mode: no container"
else
  t0=$(date +%s); docker restart "$CTR" >/dev/null 2>&1; hc=down
  for _ in $(seq 1 60); do docker exec "$CTR" $HC >/tmp/r07.log 2>&1 && { hc=ok; break; }; hc="fail: $(tail -1 /tmp/r07.log)"; sleep 3; done
  [ "$hc" = ok ] && result R07-container-restart PASS "$(( $(date +%s)-t0 ))s" || result R07-container-restart FAIL "healthcheck=$hc"
fi

echo "== R12"
in_sbx 'git ls-remote https://github.com/mifunedev/agro.git HEAD' >/tmp/r12.log 2>&1 && result R12-egress-tls PASS "$(cut -c1-12 /tmp/r12.log)" || result R12-egress-tls FAIL "$(tail -2 /tmp/r12.log | tr '\n' ' ')"

if [ $MODE = host ]; then
  echo "== R15"
  agro node pause "$SBX" >/tmp/r15s.log 2>&1
  (cd "$HOME/.agro/workspaces/harness" && env -u HERMES_HOME agro harness install hermes --host) >/tmp/r15.log 2>&1; rc=$?
  [ $rc = 0 ] && grep -qF 'Hermes OK: .hermes/skills/agro -> .agro/skills' /tmp/r15.log && result R15-hermes-host-install PASS || result R15-hermes-host-install FAIL "exit=$rc $(tail -2 /tmp/r15.log | tr '\n' ' ')"
  agro node resume "$SBX" >>/tmp/r15s.log 2>&1
  st=$(docker inspect --format '{{.State.Status}}' "$CTR" 2>/dev/null || echo missing)
  [ "$st" = running ] || { echo "-- r15 resume: state=$st"; tail -5 /tmp/r15s.log; }
fi

echo "== R14"
if [ $MODE = host ]; then
  result R14-hermes-install SKIPPED "hermes-install-smoke refuses a Docker-socket brain"
else
  in_sbx "cd $NODE_HOME/harness && agro harness install hermes" >/tmp/r14i.log 2>&1; irc=$?
  if [ $irc != 0 ]; then
    in_sbx "cd $NODE_HOME/harness && AGRO_EXECUTION_TARGET=local agro harness install hermes" >/tmp/r14i.log 2>&1 && irc="1, then 0 with AGRO_EXECUTION_TARGET=local"
  fi
  in_sbx "cd /tmp && AGRO_HERMES_SMOKE=1 SANDBOX_NAME=$SBX AGRO_PROJECT_ROOT=$NODE_HOME/harness bash $NODE_HOME/harness/.agro/scripts/hermes-install-smoke.sh" >/tmp/r14.log 2>&1; rc=$?
  [ $rc = 0 ] || { echo "-- r14 install log"; tail -12 /tmp/r14i.log; }
  [ $rc = 0 ] && result R14-hermes-install PASS "install=$irc" || result R14-hermes-install FAIL "install=$irc smoke=$rc $(tail -2 /tmp/r14.log | tr '\n' ' ')"
fi

echo "== R11 server"
(cd /tmp && setsid nohup python3 -m http.server 8000 >/dev/null 2>&1 </dev/null &)
[ "$(id -u)" = 0 ] && (cd /tmp && setsid nohup python3 -m http.server 80 >/dev/null 2>&1 </dev/null &)
echo "SUMMARY fails=$fails"

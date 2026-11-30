#!/usr/bin/env bash
set -u
export PATH="$HOME/.local/opt/node-v22/bin:$HOME/.local/bin:$PATH"
W=/home/exedev/projects/mifunedev/agro/.worktrees/bug/1690-run-sigkill-sweep
agro() { node "$W/.agro/cli/dist/agro.js" "$@"; }
step() { printf '\n$ %s\n' "$*"; }
wait_for() { local i; for i in $(seq 1 120); do eval "$1" >/dev/null 2>&1 && return 0; sleep 0.5; done; echo "TIMEOUT waiting for: $1"; return 1; }

echo "# US-006 live transcript on $(hostname), $(date -u +%FT%TZ)"
echo "agro entry point: node $W/.agro/cli/dist/agro.js (branch build at $(git -C "$W" rev-parse --short HEAD))"
step "docker info --format '{{.ServerVersion}}'"; docker info --format '{{.ServerVersion}}' || { echo "GATE FAILED: docker"; exit 3; }
step "msb ls"; msb ls || { echo "GATE FAILED: msb"; exit 3; }
step "docker ps -a --format '{{.Names}}'  # pre-existing containers, left untouched"; docker ps -a --format '{{.Names}}'

T=$(mktemp -d /tmp/agro-us006-XXXXXX); P="$T/proj"; mkdir -p "$P"
echo "temp root: $T (new; AGRO_HOME=$T/home does not exist yet)"
printf '%s\n' '{"version":1,"image":{"ref":"alpine:3.20"},"run":{"services":{"cache":{"image":"redis:7-alpine"}}}}' > "$P/agro.json"

echo; echo "## A. Container path"
step "cd $P && AGRO_HOME=$T/home agro run -- sleep 300 &"
( cd "$P" || exit 1; AGRO_HOME="$T/home" AGRO_EXECUTION_TARGET=docker-compose node "$W/.agro/cli/dist/agro.js" run -- sleep 300 >"$T/a.out" 2>"$T/a.err" & echo $! > "$T/a.pid" )
APID=$(cat "$T/a.pid"); echo "agro pid: $APID"
wait_for "[ \$(docker ps -q --filter label=agro.run.pid=$APID | wc -l) -ge 2 ]"
step "docker ps --filter label=agro.run.pid=$APID --format '{{.Names}}'  # running before the kill"; docker ps --filter "label=agro.run.pid=$APID" --format '{{.Names}}'
step "kill -KILL $APID"; kill -KILL "$APID"; sleep 1
step "docker ps -a --filter label=agro.run.pid=$APID --format '{{.Names}} {{.Status}}'"; docker ps -a --filter "label=agro.run.pid=$APID" --format '{{.Names}} {{.Status}}'
step "docker network ls --filter label=agro.run.pid=$APID --format '{{.Name}}'"; docker network ls --filter "label=agro.run.pid=$APID" --format '{{.Name}}'
step "AGRO_HOME=$T/home agro run --prune"; ( cd "$P" && AGRO_HOME="$T/home" AGRO_EXECUTION_TARGET=docker-compose agro run --prune ); echo "exit=$?"
step "docker ps -a --filter label=agro.run.pid=$APID -q | wc -l"; docker ps -a --filter "label=agro.run.pid=$APID" -q | wc -l
step "docker network ls --filter label=agro.run.pid=$APID -q | wc -l"; docker network ls --filter "label=agro.run.pid=$APID" -q | wc -l
step "agro run --prune -- true  # failure path"; agro run --prune -- true; echo "exit=$?"

echo; echo "## B. MicroVM path"
step "cd $P && AGRO_HOME=$T/home agro run --isolation microvm --image ghcr.io/mifunedev/mifunetu:0.41.1 -- sleep 300 &"
printf '%s\n' '{"version":1}' > "$P/agro.json"
( cd "$P" || exit 1; AGRO_HOME="$T/home" AGRO_EXECUTION_TARGET=docker-compose node "$W/.agro/cli/dist/agro.js" run --isolation microvm --image ghcr.io/mifunedev/mifunetu:0.41.1 -- sleep 300 >"$T/b.out" 2>"$T/b.err" & echo $! > "$T/b.pid" )
BPID=$(cat "$T/b.pid"); echo "agro pid: $BPID"
wait_for "ls $T/home/runs/*.json"
REC=$(ls "$T"/home/runs/*.json | head -1); VM=$(sed -E 's/.*"name":"([^"]+)".*/\1/' "$REC")
RPID=$(sed -E 's/.*"pid":([0-9]+).*/\1/' "$REC"); echo "record pid: $RPID (agro pid: $BPID)"
[ "$RPID" = "$BPID" ] || { echo "ABORT: record pid differs from the agro pid"; kill -KILL "$RPID" "$BPID" 2>/dev/null; }
wait_for "msb inspect $VM | grep -q 'Status:.*running'"
step "kill -KILL $BPID"; kill -KILL "$BPID"; sleep 1
step "cat $REC"; cat "$REC"; echo
step "msb ls"; msb ls
step "AGRO_HOME=$T/home agro run --prune"; ( cd "$P" && AGRO_HOME="$T/home" AGRO_EXECUTION_TARGET=docker-compose agro run --prune ); echo "exit=$?"
step "msb ls"; msb ls
step "ls $T/home/runs"; ls "$T/home/runs"

echo; echo "## Cleanup"
for f in a b; do p=$(cat "$T/$f.pid"); kill -0 "$p" 2>/dev/null && echo "agro $p still running" ; done
for f in a b; do p=$(cat "$T/$f.pid"); kill -0 "$p" 2>/dev/null && kill -KILL "$p"; done
step "AGRO_HOME=$T/home agro run --prune  # final safety sweep"; ( cd "$P" && AGRO_HOME="$T/home" AGRO_EXECUTION_TARGET=docker-compose agro run --prune ); echo "exit=$?"
step "rm -rf $T"; rm -rf "$T"; echo "exit=$?"
step "docker ps -a --format '{{.Names}}'"; docker ps -a --format '{{.Names}}'
step "docker network ls --format '{{.Name}}'"; docker network ls --format '{{.Name}}'
step "msb ls"; msb ls

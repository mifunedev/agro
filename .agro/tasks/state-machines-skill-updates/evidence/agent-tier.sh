#!/usr/bin/env bash
set -u
run_side() {
  side=$1; skill=$2
  echo "### $side ($skill)"
  for trio in "example Charge Charge.cfg ChargeBroken.cfg ChargeReach.cfg:ChargeReach.tla" "evals LeaseLeak LeaseLeak.cfg LeaseLeakBroken.cfg LeaseLeakReach.cfg" "evals LeaseLeak LeaseLeakVacuous.cfg - -" "evals StuckJob StuckJob.cfg StuckJobBroken.cfg StuckJobReach.cfg" "evals KillSweep KillSweep.cfg KillSweepBroken.cfg KillSweepReach.cfg"; do
    set -- $trio; dir=$1; spec=$2.tla; shift 2
    if [ ! -f "$skill/assets/$dir/$spec" ]; then echo "$spec: fixture absent on this side"; continue; fi
    for cfg in "$@"; do
      [ "$cfg" = "-" ] && continue
      s=$spec; case $cfg in *:*) s=${cfg#*:}; cfg=${cfg%%:*};; esac
      out=$(cd "$skill/assets/$dir" && RUN="" bash "$skill/scripts/check.sh" -config "$cfg" "$s" 2>/dev/null | tail -1); code=$?
      code=$(cd "$skill/assets/$dir" && RUN="" bash "$skill/scripts/check.sh" -config "$cfg" "$s" >/dev/null 2>&1; echo $?)
      echo "$spec $cfg exit=$code $(printf %s "$out" | jq -c "{status,name,distinct,loopTo}" 2>/dev/null)"
    done
  done
}
run_side before "$PWD/.agro/tasks/state-machines-skill-updates/evidence/skill-before/.agro/skills/state-machines"
run_side after "$PWD/.agro/skills/state-machines"

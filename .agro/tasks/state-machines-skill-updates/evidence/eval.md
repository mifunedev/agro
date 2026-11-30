# Eval evidence: state-machines skill updates (#1688)

## Tool tier (`scripts/eval.sh`)

| Run | Head | Stdout | Exit | File |
|---|---|---|---|---|
| Before | `13f6068c` (skill as on `39a8caf8`) | `14` | 0 | `eval-before.txt` |
| After | `fad15872` | `17` | 0 | `eval-after.txt` |

New cases: `kill-sweep-ok`, `kill-sweep-broken`, `kill-sweep-reach`.
The hand has no native Node, so both runs used `agro run -- bash .agro/skills/state-machines/scripts/eval.sh --verbose`.

## Agent tier (manual, `SKILL.md` Write-back step 2)

Procedure used: the skill names no agent-tier harness, so the advisor ran step 4 of the skill by hand on every seeded fixture.
The run used the skill as on `39a8caf8` (exported with `git archive` to `evidence/skill-before/`) and the skill on the branch head.
For each fixture, the advisor ran the main, mutation, and witness cfgs with the `scripts/check.sh` of each side.
The advisor then applied the pass gates and the labels of the `SKILL.md` of that side.

Commands:

```bash
agro run -- bash .agro/tasks/state-machines-skill-updates/evidence/agent-tier.sh
```

Raw output: `agent-tier.txt`.

| Fixture | Seeded bug (mutation cfg) | Before | After |
|---|---|---|---|
| Charge (at-most-once) | `ChargeBroken.cfg` | Detected: exit 12 `ChargedAtMostOnce` | Detected: exit 12 `ChargedAtMostOnce` |
| LeaseLeak (eventually-released) | `LeaseLeakBroken.cfg` | Detected: exit 13 `loopTo:-1` | Detected: exit 13 `loopTo:-1` |
| LeaseLeak vacuous cfg | `LeaseLeakVacuous.cfg` (exit 0, distinct 0) | Rejected by the gate distinct > 0 | Rejected by the gate distinct > 0 |
| StuckJob (eventually-terminal) | `StuckJobBroken.cfg` | Detected: exit 13 `loopTo:-1` | Detected: exit 13 `loopTo:-1` |
| KillSweep (cleanup-survives-termination) | `KillSweepBroken.cfg` | Fixture absent | Detected: exit 13 `loopTo:-1` |

Bugs detected: 3 of 3 before, 4 of 4 after.
False positives: 0 before and 0 after. Each main cfg exits 0 with distinct > 0, and each witness cfg exits 12.
The vacuous pass was not accepted on either side.

Limit: no seeded fixture has a main cfg that fails, so the new environment-off control rule has no seeded case.
The source run `harness-20261130T005341Z` exercised that rule (`RunCleanupNoSignal.cfg`).

# Invariant patterns

Reusable promises that implicit state machines must keep. Use a pattern to
phrase the promise in step 1 and to write the property in step 3. Change this
file only through a reviewed PR (see "Write-back" in `SKILL.md`).

## Contents

1. Entry format and status
2. at-most-once
3. single-owner
4. eventually-released
5. no-orphan
6. eventually-terminal
7. terminal-is-absorbing
8. monotonic-status
9. cleanup-survives-termination

## 1. Entry format and status

```yaml
id: <kebab-case>
promise: <one sentence in plain words>
kind: safety | liveness | action
tla: <the property>
needs: <fairness, cfg settings>
code_smells: [<signals in the code>]
see_fail: <the mutation and its expected exit>
evidence: [<run id and finding id, L3 and human ruling>]
status: seed | active
```

`seed` entries come from the upstream example and the bundled fixtures; they
have tool-tier evidence only. An entry becomes `active` when a run adds a
finding id with L3 evidence and a human ruling. A new entry needs that
evidence from the start, generalized, with no product code, secrets, or
production log content.

## 2. at-most-once

```yaml
id: at-most-once
promise: A side effect (a charge, an email, a provisioned resource) happens at most once per request.
kind: safety
tla: "ChargedAtMostOnce == charges <= 1"
needs: "model the retry and the lost reply; an idempotency key is a constant or a variable"
code_smells: ["retry on timeout without an idempotency key", "dedup read and side effect in separate transactions"]
see_fail: "Idempotent = FALSE -> exit 12 (assets/example/ChargeBroken.cfg)"
evidence: ["fixture: assets/evals cases charge-broken, conform-double"]
status: seed
```

## 3. single-owner

```yaml
id: single-owner
promise: Two workers never hold the same lease, lock, or job at once.
kind: safety
tla: "Promise == Cardinality({w \\in Workers : state[w] = \"running\"}) <= 1"
needs: "one action per query when the check and the take are separate statements"
code_smells: ["select then update without for update or a conditional where", "lease expiry shorter than the work"]
see_fail: "turn the exclusion guard off -> exit 12 (the modeling skeleton with Exclusive = FALSE)"
evidence: ["fixture: the modeling skeleton cfg trio"]
status: seed
```

## 4. eventually-released

```yaml
id: eventually-released
promise: Every acquired paid resource (container, VM, lease) is eventually released or reaped.
kind: liveness
tla: "EventuallyStopped == container = \"running\" ~> container = \"stopped\""
needs: "WF on release and on the reaper; CHECK_DEADLOCK FALSE"
code_smells: ["crash or error path that skips cleanup", "alarm or sweep that ignores one state", "create before persist"]
see_fail: "ReaperOn = FALSE -> exit 13 with loopTo:-1 (assets/evals/LeaseLeakBroken.cfg)"
evidence: ["fixture: assets/evals cases lease-leak-ok, lease-leak-broken"]
status: seed
```

## 5. no-orphan

```yaml
id: no-orphan
promise: Every live external resource has a record that owns it, and every live record points at a resource.
kind: safety
tla: "ContainerOwned == container = \"running\" => lease # \"none\""
needs: "model the record and the resource as separate variables and the create and delete steps separately"
code_smells: ["resource created before the row commits", "row deleted before the resource", "cleanup by row status only"]
see_fail: "release the row without stopping the resource -> exit 12"
evidence: ["fixture: assets/evals/LeaseLeak.tla ContainerOwned"]
status: seed
```

## 6. eventually-terminal

```yaml
id: eventually-terminal
promise: A requested lifecycle step (destroy, provision, refund) eventually reaches a terminal state, even when a worker dies.
kind: liveness
tla: "EventuallyDestroyed == node = \"destroying\" ~> node = \"destroyed\""
needs: "a bounded crash counter; WF on claim, finish, and reclaim"
code_smells: ["reclaim policy that skips some job types", "status set before the job is enqueued", "heartbeat without a sweep"]
see_fail: "ReclaimOn = FALSE -> exit 13 (assets/evals/StuckJobBroken.cfg)"
evidence: ["fixture: assets/evals cases stuck-job-ok, stuck-job-broken"]
status: seed
```

## 7. terminal-is-absorbing

```yaml
id: terminal-is-absorbing
promise: Once a record is terminal (destroyed, refunded, cancelled), no step moves it out.
kind: action
tla: "Absorbing == [][status = \"destroyed\" => status' = \"destroyed\"]_vars"
needs: "a PROPERTY in the cfg; violations exit 13, not 12"
code_smells: ["a declared table where a 'terminal' state has outgoing edges", "late webhook or retry that rewrites status"]
see_fail: "add a step out of the terminal state -> exit 13 (action-property)"
evidence: []
status: seed
```

## 8. monotonic-status

```yaml
id: monotonic-status
promise: A status only moves forward along its lifecycle, never back.
kind: action
tla: "Monotonic == [][Rank[status'] >= Rank[status]]_vars"
needs: "Rank as a function from status strings to integers; a PROPERTY in the cfg"
code_smells: ["out-of-order webhooks", "a retry that rewrites an earlier status", "two writers with different ideas of order"]
see_fail: "deliver an older event after a newer one -> exit 13 (action-property)"
evidence: []
status: seed
```

## 9. cleanup-survives-termination

```yaml
id: cleanup-survives-termination
promise: A resource that a process creates is released however the process ends: a normal exit, a catchable signal, or a kill that no handler can catch.
kind: liveness
tla: "EventuallyReleased == \\A i \\in Runs : res[i] = \"held\" ~> res[i] = \"none\""
needs: "a catchable Signal action and an uncatchable Kill action, modeled separately; a Sweep action with WF that stands for the next start or a prune command and acts only for a dead owner; CHECK_DEADLOCK FALSE"
code_smells: ["the only release is in-process: finally, defer, atexit, or a signal handler", "a finally around a blocking spawnSync", "no label or on-disk record that outlives the process and names the owner"]
see_fail: "Sweep = FALSE -> exit 13 with loopTo:-1 (assets/evals/KillSweepBroken.cfg)"
evidence: ["run harness-20261130T005341Z F1, the catchable-signal path: L3, an e2e test that fails on the base and passes on the fix; human ruling: the operator merged the fix on 2026-11-30", "the uncatchable-kill path and the sweep: model and fixture evidence only (the run's LiveSweep cfg; assets/evals cases kill-sweep-ok, kill-sweep-broken, kill-sweep-reach)"]
status: active
```

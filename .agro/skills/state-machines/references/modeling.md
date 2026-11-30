# Modeling and running everystate 0.4.2

Every command and exit code here was run against the everystate 0.4.2 native
binary. Re-check this file when the pin changes.

## Contents

1. Commands
2. Exit codes and JSON
3. Spec skeleton
4. The cfg trio
5. Pass gates
6. False-positive checklist (model too permissive)
7. False-pass checklist (model too constrained)
8. Simulation, PlusCal, and limits
9. Not supported in 0.4.2

## 1. Commands

`scripts/check.sh` takes everystate arguments, adds `-json`, and applies the
time and memory caps. Run from the directory that holds the spec.

```bash
"${SKILL_DIR}/scripts/check.sh" -config Thing.cfg Thing.tla                        # exhaustive
"${SKILL_DIR}/scripts/check.sh" -config ThingBroken.cfg Thing.tla                  # mutation: must exit 12 or 13
"${SKILL_DIR}/scripts/check.sh" -config ThingReach.cfg Thing.tla                   # witness: must exit 12
"${SKILL_DIR}/scripts/check.sh" -workers auto -config Thing.cfg Thing.tla          # same counts, more cores
"${SKILL_DIR}/scripts/check.sh" -simulate num=20000 -depth 50 -seed 1 Thing.tla    # only when exhaustive times out
"${SKILL_DIR}/scripts/check.sh" conform -trace run.jsonl -config Thing.cfg Thing.tla
"${SKILL_DIR}/scripts/check.sh" pcal -nocfg Thing.tla                              # translate PlusCal, keep your cfgs
"${SKILL_DIR}/scripts/check.sh" --version
```

Caps: `EVERYSTATE_TIMEOUT` (seconds, default 300) and `EVERYSTATE_MEM_MB`
(address space, default 4096). Below about 2560 MB the binary cannot start its
threads and aborts with exit 134, so the memory cap is a coarse guard; small
bounds and the time cap are the real protection.

## 2. Exit codes and JSON

Branch on the exit code first, then read the one JSON object on stdout.

| Exit | `status` | Meaning and action |
|---|---|---|
| 0 | `ok` | Passed. A PASS only after the pass gates |
| 1 | (none) | Unrecognized option. TLC options that are not implemented (`-continue`, `-difftrace`, `-dfid`, `-recover`, `-view`, `-inv`, …) only warn |
| 10 | `assumption` | An `ASSUME` is false: constants are wrong |
| 11 | `deadlock` | No successor. A real stall, or a legitimate end that needs `CHECK_DEADLOCK FALSE` |
| 12 | `invariant`, `invariant-init` | Safety violation. Retell the trace |
| 13 | `liveness` (with `loopTo`), `action-property` | `loopTo:-1`: the behaviour stops for good. If no action is enabled in the last state, that is a real stall; otherwise fairness is missing. Action properties (`[][A]_v`) exit 13, not 12 |
| 75 | `incomplete` | A variable is missing from `UNCHANGED`. A modeling bug |
| 124 | (timeout) | The time cap from `timeout`. Shrink the bounds |
| 134, 137 | (none) | The memory cap or the kernel stopped the run |
| 150 | `setup-error`, `kind` `parse` or `semantic` | The spec does not parse, or uses an unknown operator (labels included) |
| 151 | `setup-error`, `kind:config` | Bad cfg, undefined name, unassigned constant, or missing cfg |
| 255 | `error` | Evaluation error such as a type mismatch; the trace is included |

`conform`: 0 conforms, 20 mismatch (`line`, `nearest`, `enabled`, `hints`), 12
the recorded run breaks an invariant, 21 malformed trace or unknown action or
variable, 22 limit reached without a verdict.

JSON facts:

- Counts: `generated`, `distinct`, `queue`, `depth`. Simulation reports
  `distinct:-1` and `queue:-1`.
- Values in `trace` are TLA+ text, not typed JSON: `"0"`, `"FALSE"`,
  `"\"none\""`, `"(w1 :> \"idle\" @@ w2 :> \"idle\")"`. Store them as
  strings. `scripts/cex-to-trace.sh` converts them for `conform`.
- There is no timing field. `check.sh` records `wallMs`.

## 3. Spec skeleton

```tla
---- MODULE Thing ----
EXTENDS Naturals, FiniteSets
CONSTANTS Workers, MaxRetries, Exclusive
VARIABLES state, attempts
vars == <<state, attempts>>

Init == state = [w \in Workers |-> "idle"] /\ attempts = 0

\* Start(w): src/thing.ts:startJob, one atomic step in the code
Start(w) == /\ state[w] = "idle" /\ attempts < MaxRetries
            /\ Exclusive => \A v \in Workers : state[v] # "running"
            /\ state' = [state EXCEPT ![w] = "running"] /\ attempts' = attempts + 1

\* Fail(w): the timeout or crash path
Fail(w) == /\ state[w] = "running"
           /\ state' = [state EXCEPT ![w] = "idle"] /\ UNCHANGED attempts

Next == \E w \in Workers : Start(w) \/ Fail(w)
Spec == Init /\ [][Next]_vars /\ \A w \in Workers : WF_vars(Fail(w))

TypeOK == state \in [Workers -> {"idle", "running", "done"}] /\ attempts \in 0..MaxRetries
Promise == Cardinality({w \in Workers : state[w] = "running"}) <= 1
NeverRunning == \A w \in Workers : state[w] # "running"
Eventually == <>(\A w \in Workers : state[w] # "running")
====
```

One variable per piece of state that the promise depends on. One action per
step that can interleave. A read followed by a write is two actions unless a
transaction or lock makes it one. Include the failures: lost messages,
timeouts, crashes, retries. WF for steps that stay enabled; SF only for steps
that are enabled on and off.

## 4. The cfg trio

| File | Contents | Expected |
|---|---|---|
| `Thing.cfg` | `SPECIFICATION Spec`, `Workers = {w1, w2}`, `MaxRetries = 2`, `Exclusive = TRUE`, `INVARIANTS TypeOK Promise`, `PROPERTY Eventually` | 0, or a finding |
| `ThingBroken.cfg` | The mutation: the same with `Exclusive = FALSE` (the guard off), or a reordered step | 12 or 13 |
| `ThingReach.cfg` | `Exclusive = TRUE`, `INVARIANT NeverRunning` (never reaches the target state) | 12; a 0 means the model is vacuous |

When the spec must stay untouched (for example a vendored one), put the
witness in a module that `EXTENDS` it, as `assets/example/ChargeReach.tla`
does. Put `SYMMETRY` only in a safety-only cfg without `PROPERTY`; everystate
does not warn when liveness runs under symmetry.

## 5. Pass gates

Each of these returned `{"status":"ok"}` and exit 0 while checking nothing:
an `Init` that no state satisfies (`distinct:0`), a `CONSTRAINT` that the initial
state violates (`distinct:0`, see `assets/evals/LeaseLeakVacuous.cfg`), and a
liveness check under `SYMMETRY`. So every PASS needs:

1. `distinct > 0`;
2. the witness cfg exits 12;
3. the mutation cfg exits 12 or 13;
4. a rerun with one constant raised by 1, reported with its counts.

Report depth; do not gate on it.

When the main cfg exits 12 or 13 and the violation needs an environment
action, no PASS exists to gate. Add an environment-off control cfg: a copy of the main cfg with the environment
failure turned off. Apply the four gates to the control cfg. Set the witness
cfg and the mutation cfg to the control constants. The finding needs no gate.
If the control cfg fails the same property, the violation does not need that
environment failure. If the control cfg fails another property, fix the model.

Example from the signal-safe run: the main cfg let a signal end the process
(`Interruptible=TRUE`) and exited 12. The control cfg set
`Interruptible=FALSE` and exited 0 with distinct 21. The witness and the
mutation, both with `Interruptible=FALSE`, exited 12. The control at N=3
exited 0 with distinct 36.

## 6. False-positive checklist (model too permissive)

- Is every action atomic in the code? A check-then-act across two queries is
  two actions; inside one transaction or under a lock it is one.
- Are the failure actions limited to what can really happen? (Upstream's
  `LoseReply` never loses the last reply the client can still get.)
- Does a liveness failure end with `loopTo:-1` while an action is still
  enabled? Then fairness is missing (MODEL-ARTIFACT, reason fairness).
- Does the trace reach a value the code's types forbid? Tighten `TypeOK` and
  `Init`.
- Does the trace need a bound the real system exceeds or never reaches?
  (MODEL-ARTIFACT, reason bound.)
- Does the model leave out a guard the code has? (MODEL-ARTIFACT, reason
  guard.)

## 7. False-pass checklist (model too constrained)

- Is `distinct` 0, or small with a shallow depth?
- Does the witness still pass, or the mutation fail to fail?
- Does a `CONSTRAINT` or a guard exclude the bad path?
- Is a bound below the depth of the bug? Raise one constant by 1.
- Is there `SYMMETRY` in a cfg with `PROPERTY`?
- Is a simulation "pass" reported without `num`, `seed`, and depth?
- Was a property weakened, or a failure action removed, to get the pass? That
  is never allowed.

## 8. Simulation, PlusCal, and limits

- `-simulate num=N -depth D -seed S` is reproducible: the same seed gives the
  same output. Without `num=`, the JSON run stops after 1000 traces. A pass
  covers only the generated behaviours, and a counterexample is not the
  shortest one.
- `-workers N` or `-workers auto` gives the same counts as one worker. Liveness,
  simulation, and `conform` run on one thread even when the banner says more.
- `pcal` writes `.tla`, `.old`, and a `.cfg`. Use `pcal -nocfg` to keep your
  own cfgs, and re-run the translation after every edit of the algorithm.
- Everything is in memory. A few million distinct states is the practical
  limit. An unbounded spec never finishes and prints nothing under `-json`:
  the time cap ends it with 124.

## 9. Not supported in 0.4.2

- Labels and subexpression selectors (`Op!lab(x)`): `setup-error`,
  `kind:semantic`, exit 150. Unreleased upstream work adds them; re-check on a
  pin bump.
- Disk-backed state storage, Java module overrides, TLAPS proof checking
  (proofs are parsed and skipped).
- The WebAssembly build: about 2× slower and JSON-only. `check.sh` refuses it.

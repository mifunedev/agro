# Counterexamples: from a trace to an honest finding

## Contents

1. Retell the trace
2. Evidence ladder
3. Labels
4. Check the code against the model with `conform`
5. Counterexample round trip
6. Human stop points
7. Finding template
8. Report header

## 1. Retell the trace

For each step of the `trace` in the checker's JSON:

1. Name the code function and its `file:line` from the vocabulary map.
2. Name the guard in the code that allows the step, or note that none exists.
3. Name the atomicity: transaction, row lock, advisory lock, or none.
4. Write the step as one sentence in the code's words.

Then decide whether the code can take every step. Check against the code
before you change the model or call it a bug. A step that the code cannot take
makes a MODEL-ARTIFACT; fix the model and run again.

## 2. Evidence ladder

| Level | Evidence |
|---|---|
| L0 | The checker reports a violation |
| L1 | Every trace step maps to a `file:line` and the guard that allows it |
| L2 | A reachability argument: atomicity, how realistic each environment step is (loss, crash, timeout), and the bounds |
| L3 | A runnable repro: a failing test written from the trace and run in a disposable checkout, or `conform` exit 20 or 12 at the mapped step on an independent recorded run |

Every counterexample starts at L0. Only L3 with a human ruling becomes
CONFIRMED-BUG.

## 3. Labels

Give each finding exactly one label.

| Label | Meaning | Required evidence |
|---|---|---|
| CONFIRMED-BUG | The code can do the bad thing | L3 and a human ruling at H3 |
| PLAUSIBLE-BUG | Every step maps to code and is argued reachable | L2. With L3 and no ruling: "L3 attached, awaiting H3" |
| MODEL-ARTIFACT (reason) | The model allows what the code cannot do | The code that rules it out. Reason: `env` (impossible loss or crash), `guard` (missing precondition), `bound` (depends on a bound, or a real trace exceeds a constant), `fairness` (needs the absence of fairness the system provides), `atomicity` (the model split an atomic step) |
| LOG-ARTIFACT | A `conform` mismatch caused by logging | The logging fact: missing step, duplicate, order tie, dedup. Only for `conform` |
| INTENT-UNCLEAR | Code and model disagree and the intended behaviour is unknown | Only at H3; goes to the human |
| NO-VERDICT | No result | Exit 1, 75, 124, 134, 137, 150, 151, 255, 21, or 22, with the command and output |
| PASS-BOUNDED | Nothing found | The bounds, the counts, the witness and mutation exits, the bound+1 rerun |

A guard bypass in the writer pass is not a bug by itself: many unguarded
writes carry a `where status = …` predicate. A bypass becomes a finding only
through the ladder.

## 4. Check the code against the model with `conform`

A pass says the model keeps the promise. It does not say that the code
behaves like the model; an agent that wrote both can make them agree while
both are wrong about production. `conform` closes part of that gap.

**Trace sources, in order of preference:**

1. Pre-existing independent records: event tables, status-history tables,
   structured logs. Label them "independent but weak". Name the caveats: rows
   written in one transaction share a timestamp, random ids give no order,
   dedup hides retries, and status writes without an event force `-hidden`.
2. A recorded run from a test that `observe()` instruments. The
   instrumentation is a proposed diff in `${RUN}/proposed/` and lands only
   through a separate operator-approved PR.
3. Neither: the report says "model-only", and labels stop at PLAUSIBLE-BUG
   unless a failing test gives L3.

**Rules:**

- See it fail first: a known-bad trace must exit 20 or 12 before any conform
  pass counts.
- Export traces per entity, in order, read-only. Keep production-derived
  traces in `${RUN}/traces/` only.
- Map exit codes: 0 conforms (a test of the recorded runs, not a proof), 20
  mismatch, 12 the recorded run breaks an invariant (the model is wrong, or it
  correctly encodes a code bug: decide against the code), 21 or 22
  NO-VERDICT.
- Unknown actions or variables exit 21 and list the spec's actions. Use that
  to keep the vocabulary map honest.
- `-hidden N` and `-stutter` are claims about the logger, not fixes. Record
  each one with the logging fact that justifies it. The tool suggests
  `-hidden 1` both for a missing step and for a duplicate, so read the log
  before you follow a hint.
- A real run past a model bound fails with exit 20 and a misleading `nearest`
  step. Check the bounds before you call a mismatch a bug.
- Log the variables the promise is about and name the action. The fewer
  variables logged, the more runs conform.

## 5. Counterexample round trip

`scripts/cex-to-trace.sh` turns a counterexample into `conform` JSON Lines:

```bash
"${SKILL_DIR}/scripts/check.sh" -config spec/ThingBroken.cfg spec/Thing.tla >"${RUN}/traces/cex.json"
"${SKILL_DIR}/scripts/cex-to-trace.sh" "${RUN}/traces/cex.json" >"${RUN}/traces/cex.jsonl"
"${SKILL_DIR}/scripts/check.sh" conform -trace "${RUN}/traces/cex.jsonl" -config spec/Thing.cfg spec/Thing.tla
```

The script keeps the initial state as an action-less observation and converts
TLA+ text to JSON: integers, booleans, strings, model values, and flat
functions, records, sequences, and sets. It leaves out a nested variable and
names it on stderr. `--self-test` proves the round trip on the Charge example:
exit 20 against `Charge.cfg`, exit 12 against `ChargeBroken.cfg`.

Use the converted trace as the script of a repro test: drive this
interleaving, record the run, and `conform` the recording against the
intended cfg. The bug reproduces when the recording fails at the same step.
The converted trace itself is synthetic and never counts as independent
evidence.

## 6. Human stop points

dok2001's experience: "It wasn't one shot. It gave me a good starting point
to guide it." The skill makes the guidance points explicit.

| Stop | Decides | Interactive | Unattended |
|---|---|---|---|
| H1 | The promise and the scope | Ask only what the code cannot answer | Record as UNREVIEWED, continue |
| H2 | The vocabulary map, atomicity, environment failures | Ask only what the code cannot answer | Record as UNREVIEWED, continue |
| H3 | The label of each non-trivial counterexample | The human rules | Stop; labels stay at PLAUSIBLE-BUG or below; use `/escalate` when a ruling is needed |

## 7. Finding template

```markdown
### F<n>: <promise broken, in the code's words>
- Label: <label> · Evidence level: L0|L1|L2|L3 · Confidence: high|med|low (why)
- Verdict: code-wrong | model-wrong | log-wrong | intent-unclear | no-verdict
- Spec and cfg: <path> at <commit> · Bounds: <CONST=…> · Fairness: <WF/SF list>
- Command and exit: `check.sh -config X.cfg Spec.tla` -> 12 (distinct=…, depth=…)
- Story, each step mapped to code:
  1. <Action>: <file:line>, guard <expr>, atomic: <tx|lock|none>
- Reachability argument: <why the code can take each step, or which step it cannot>
- Repro: <test path or recorded trace path>; conform: `<command>` -> <exit> at line <n>
- Flags: -hidden N / -stutter, justified by: <logger fact>
- Assumptions and omissions: <environment failures modeled or not, variables abstracted>
- H3 ruling: <who ruled and what> · Next action: <test, fix proposal, model edit>
```

## 8. Report header

```markdown
Scope and promise (H1: reviewed|UNREVIEWED) · Vocabulary map (H2: reviewed|UNREVIEWED): <path>
Checks: <cfgs, bounds, distinct, depth> · Pass gates: witness <exit>, mutation <exit>, bound+1 <counts>
Conform: <trace sources, independent yes|no, flags, exits> or model-only
Findings by label: CONFIRMED n · PLAUSIBLE n · MODEL-ARTIFACT n · LOG-ARTIFACT n · INTENT-UNCLEAR n · NO-VERDICT n · PASS-BOUNDED n
everystate: 0.4.2 · Not covered: <what a pass does not mean>
```

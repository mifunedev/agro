# Discovery: find the machines worth modeling

## Contents

1. Rule
2. The passes
3. Score and decide
4. Name things honestly
5. Skip rules
6. Calibration evidence

## 1. Rule

Start from persisted state, external resources, and the repository's own
incident history. Do not start from a text search for "state": on a real
repository a plain search returned 5,325 hits, while a storage-first pass returned
11 status columns and one declared transition table. Discovery ends with an
inventory of at most three candidates and one promise. Diagrams are not the
output.

## 2. The passes

Run them in order. Record each candidate in `${RUN}/inventory.md` from
`assets/inventory.md`.

1. **Schema pass.** Status, state, and phase columns and their constraints in
   migrations or the ORM schema.

   ```bash
   grep -rnE "status|state|phase" --include='*.sql' migrations/ db/ 2>/dev/null
   grep -rnE "CHECK *\(.*IN *\(" --include='*.sql' . 2>/dev/null
   ```

2. **Enum pass.** Shared enums and `as const` maps, `z.enum(...)`, unions
   named `*Status`, `*State`, or `*Phase` in model or shared packages. Drop UI
   state (`useState`, presentation and copy files) unless the task is UI.
3. **Non-SQL pass.** Actor and Durable Object storage (`this.state`,
   `storage.put`, alarms), in-memory maps that outlive a request, queue
   messages, and key-value records. Leaked containers live here.
4. **Declared-transitions pass.** Tables such as `TRANSITIONS`, functions such
   as `canTransition` or `assert*Transition`, and XState or statechart configs.
5. **Writer pass.** Every place that writes each state. Mark each write
   guarded (calls the transition assert), predicate-guarded
   (`where status = …`), or unguarded. Record the declared-versus-enforced
   diff; it is the strongest signal and it feeds the `Next` subset check.
6. **Concurrency pass.** `for update`, `skip locked`, advisory locks,
   heartbeats, timers, sweeps, cron, retries, backoff, `max_attempts`.
7. **Coupling pass.** The external resource each state claims: VM, container,
   payment object, DNS record. A "leaked forever" bug is a row in a terminal
   state while the resource still exists, or the reverse. Name the coupled
   machine (for example a node table, its job table, and the cloud instance).
   Mark these signal-path cleanup smells in Node code:
   - With no JS handler for the signal, or with a handler that calls
     `process.exit`, a `finally` around `spawnSync` does not run on `SIGINT`,
     `SIGTERM`, or `SIGHUP`. The process exits before the `finally` block
     starts. A `finally` around async code has the same leak.
   - A blocking `spawnSync` starves JS signal handlers. A handler runs only
     after the child exits.
8. **History pass.** `CHANGELOG`, `git log --grep`, and issues for stuck,
   stale, orphan, leak, double, twice, race, retry.

   ```bash
   git log --oneline -i -E --grep 'stuck|stale|orphan|leak|double|twice|race|retry' | head -50
   ```

## 3. Score and decide

Score each candidate on six checks, 0 or 1 each:

| Check | 1 when |
|---|---|
| Money or paid resource | It charges money or holds a VM, container, or other billed resource |
| Racing writers | More than one process can write it: worker, cron, request, webhook |
| Retries or timeouts | It has retries, reclaim, leases, or timeouts |
| Stallable state | A state can wait forever: no exit, no sweep, or a sweep that skips it |
| Incident history | The history pass found incidents for it |
| Guard bypass | The writer pass found unguarded writes |

Record the sum for calibration. The decision is MODEL, DEFER, or SKIP, not the
number. Then apply these rules:

- Keep at most three candidates. Model one by default.
- Incident history alone never ranks a candidate first. Patched machines would
  otherwise always win.
- When a stallable candidate without incident history exists, keep one in the
  inventory.
- Write one sentence for the promise and one for the user harm. Without a
  harm sentence, SKIP.

## 4. Name things honestly

- States are the literal stored strings (`destroy_requested`, not
  "Deleting"). Do not collapse many stored states into a tidy three.
- Transitions are named after the function that performs them, with
  `file:line`.
- Record where each state lives (`table.column`, storage key) and which
  process writes it.
- When a state exists only in a comment, a type, or the UI, say so.
- A declared table describes intent, not behaviour. Model the writers, then
  diff against the table. A model built from the table agrees with itself.
- Drift inside a declared table (a "terminal" state with outgoing edges, a
  dead end missing from the terminal list) is INTENT-UNCLEAR, not a bug.

## 5. Skip rules

Skip:

- UI-only or derived state;
- single-writer CRUD without retries or timers;
- delivery-status triples (`pending`, `submitted`, `failed`) that have no
  downstream effect;
- a payment machine that the code does not hold (only an external id, with the
  lifecycle in the provider): model the webhook handling instead, or skip;
- anything without a one-sentence harm.

## 6. Calibration evidence

Record the score and rank of every candidate in `run.json` (`inventory[]`).
When a finding is confirmed, its candidate's rank shows whether the rubric
ranks well. A pattern of confirmed bugs in DEFER or SKIP candidates is a
reason to change this file through a reviewed PR.

Calibration data points:

| Run | Confirmed finding | Candidate rank | Sum |
|---|---|---|---|
| `harness-20261130T005341Z` | F1 | 1 | 4 of 6 |

One data point is a recorded fact. One data point is not a reason to change the rubric.

# Inventory: <repo> at <commit>

Run: <run id> · Scope: <path or subsystem> · Date: <UTC>

Keep at most three candidates. Model one promise by default.

## Candidate <rank>: <name in the code's words>

- Storage: <table.column | storage key | in-memory>, constraint: <CHECK | enum | none> (<file:line>)
- States (literal): [<state>, …]
- Declared table: <file:line | none>
- Transitions: <from> -> <to> via <function> (<file:line>), guard: <assert | where-predicate | none>, writer: <process>
- Declared vs enforced diff: <transitions written but not declared, declared but never written, writes that bypass the guard>
- Coupled machines and resources: <job table, cloud instance, container, payment object>
- Concurrency and retries: <locks, heartbeats, timers, sweeps, retry policy>
- Stall and terminal states: <states with no exit or no sweep>
- History: <issue, CHANGELOG, or commit references | none>
- Checks (0/1): money or paid resource _ · racing writers _ · retries or timeouts _ · stallable state _ · incident history _ · guard bypass _ · sum _/6
- Promise (one sentence): <…>
- User harm (one sentence): <…>
- Decision: MODEL | DEFER (<reason>) | SKIP (<reason>)
- Open questions for the human: <only what the code cannot answer>

## Vocabulary map (modeled candidate)

H2 status: reviewed | UNREVIEWED

| Model name | Kind | Code | Atomic with |
|---|---|---|---|
| <Action> | action | <function> (<file:line>) | <transaction | lock | none> |
| <variable> | variable | <table.column | field | key> | n/a |

Environment failures modeled: <lost reply, crash, timeout, retry, …>
Environment failures left out, and why: <…>
`Next` versus the declared table: <subset | differences>

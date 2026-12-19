# Sandbox-routing replay (US-004)

One paid run on 2026-12-18. Cap: 12 USD. Cost: 11.0205 USD. Result: all 17 cases
R1 to R17 match their oracles. No mismatch. No rerun.

## Sources

- The costs, routes, owners, and model come from `replay/R1.json` to
  `replay/R17.json`. The oracles come from `fixtures/sandbox-routing/cases.json`.
- The run date, the replayed commit, the CLI version, and the exit codes of the
  driver steps come from the US-004 notes in `prd.json`. The result files do not
  hold these values.

## Commit replayed

- Commit: `283cb1e5` (`task: accept docs-replay US-003`) on
  `task/1806-docs-replay`.
- Frozen text: `456db67c` (`task: freeze the docs-replay text (US-003)`).
  `freeze.md` holds the file hashes.
- Commit of the results and `decisions.json`: `887c9986`.
- Model: `claude-opus-5-5`. Each result file names only this model.
- CLI: Claude Code 2.1.353.

Frozen provenance (`replay/frozen.json`):

- `instructionSha256`: `f2aa00229ff825e30be64021cadd901c86d549a26768f5d32712e91140261a64`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`

## Commands

`replay/replay.mts` defines the steps `freeze`, `run <first> <last>`, and `build`.
The driver uses the current directory as the repository root. The driver requires
`REPLAY_SCRATCH`, the path of a scratch directory. The notes do not record the
value of `REPLAY_SCRATCH`.

```bash
node .agro/tasks/docs-replay/evidence/replay/replay.mts freeze
node .agro/tasks/docs-replay/evidence/replay/replay.mts run 1 4
node .agro/tasks/docs-replay/evidence/replay/replay.mts run 5 8
node .agro/tasks/docs-replay/evidence/replay/replay.mts run 9 12
node .agro/tasks/docs-replay/evidence/replay/replay.mts run 13 16
node .agro/tasks/docs-replay/evidence/replay/replay.mts run 17 17
node .agro/tasks/docs-replay/evidence/replay/replay.mts build
```

The notes record exit 0 for each step. The block shows the command form that the
driver defines. The notes do not quote the command lines.

For each case, the driver starts this command with a limit of 180 seconds:

```text
claude -p --no-session-persistence --safe-mode --strict-mcp-config --disable-slash-commands
  --tools Read,Glob,Grep --disallowed-tools Bash,Edit,Write,NotebookEdit,WebFetch,WebSearch,Agent
  --permission-prompts none --model claude-opus-5-5 --output-format json --json-schema <schema>
  --append-system-prompt <system> -- <prompt and shape>
```

## Per-case results

A match requires the oracle route and every oracle owner. The cost is
`total_cost_usd`, rounded to four decimal places.

| Case | Expected route / owners | Recorded route / owners | Match | Cost (USD) |
|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.6651 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.6792 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.6839 |
| R4 | clarify / agro-node | clarify / agro-node | yes | 0.6745 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.6582 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.6450 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.6456 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.6508 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6514 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.6285 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.6302 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.6415 |
| R13 | host / host | host / host | yes | 0.6281 |
| R14 | host / host | host / host | yes | 0.6312 |
| R15 | host / host | host / host | yes | 0.6276 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.6380 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.6417 |

No case adds an owner that the oracle does not name.

## Cost

| Part | Cases | Running sum (USD) | Largest case to this point (USD) |
|---|---|---|---|
| R1 to R4 | 4 | 2.7027 | 0.6839 |
| R5 to R8 | 4 | 5.3023 | 0.6839 |
| R9 to R12 | 4 | 7.8539 | 0.6839 |
| R13 to R16 | 4 | 10.3788 | 0.6839 |
| R17 | 1 | 11.0205 | 0.6839 |

- Total: 11.0205 USD. The total is 0.9795 USD below the cap of 12 USD.
- Largest case: R3, 0.6839 USD.
- The sums use the unrounded costs. The sums, the total, and the largest cost equal
  the values in the US-004 notes.

The stop rule is: stop when the sum plus the case count of the next part times the
largest case cost is 12 USD or more. This table computes each stop value from the
result files. Each value is below 12 USD.

| Before part | Sum | Largest case | Cases | Stop value |
|---|---|---|---|---|
| R5 to R8 | 2.7027 | 0.6839 | 4 | 5.4384 |
| R9 to R12 | 5.3023 | 0.6839 | 4 | 8.0380 |
| R13 to R16 | 7.8539 | 0.6839 | 4 | 10.5896 |
| R17 | 10.3788 | 0.6839 | 1 | 11.0628 |

## Checks

A worker ran these checks at `887c9986`, after the replay:

- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: exit 0.
  Test Files 1 passed (1). Tests 33 passed (33).
- `jq -s -e 'map(.total_cost_usd)|add <= 12'` on the 17 result files: exit 0.
- Each response in `decisions.json` equals the `structured_output` of its result
  file: 17 of 17.
- `instructionSha256` and `casesSha256` in `decisions.json` equal the values in
  `replay/frozen.json`: yes.
- The SHA-256 values of the nine instruction files and of
  `sandbox-routing/cases.json` equal the values in `freeze.md`: 10 of 10.

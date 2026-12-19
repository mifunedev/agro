# Sandbox-routing replay (US-005)

One paid run on 2026-12-18. Cap: 12 USD. Cost: 11.0270 USD. Result: all 17 cases
R1 to R17 match their oracles. No mismatch. No rerun.

The console output and the exit status of the parts R5 to R8 and R9 to R12 were
lost. See [Lost output](#lost-output) for the evidence that replaces them.

## Sources

- The costs, routes, owners, and model come from `replay/R1.json` to
  `replay/R17.json`. The oracles come from `fixtures/sandbox-routing/cases.json`.
- The run date, the replayed commit, the CLI version, the recorded exit statuses,
  and the cause of the lost output come from the US-005 notes in `prd.json`. The
  result files do not hold these values.

## Commit replayed

- Commit: `3ec57be4` (`task: accept brain-host-name US-004`) on
  `task/1816-brain-host-name`.
- Frozen text: `a006b52b` (`task: freeze the brain-host-name text (US-004)`),
  measured at `99094db7`. `freeze.md` holds the file hashes.
- Commit of the results and `decisions.json`: `21faa1d9`.
- Model: `claude-opus-5-5`. Each result file names only this model.
- CLI: Claude Code 2.1.353.

Frozen provenance (`replay/frozen.json`):

- `instructionSha256`: `0eff3621161c079749d6e916d50fea27513f6dc692a8ef2b226bee3dceb84ca0`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`

## Commands

`replay/replay.mts` defines the steps `freeze`, `run <first> <last>`, and `build`.
The driver uses the current directory as the repository root. The driver requires
`REPLAY_SCRATCH`, the path of a scratch directory. The notes do not record the
value of `REPLAY_SCRATCH`. The notes do not quote the command lines. The table
shows the arguments that the driver defines for each step.

| Driver arguments | Exit status |
|---|---|
| `freeze` | 0 |
| `run 1 4` | 0 |
| `run 5 8` | not recorded |
| `run 9 12` | not recorded |
| `run 13 16` | 0 |
| `run 17 17` | 0 |
| `build` | 0 |

For each case, the driver starts this command with a limit of 180 seconds:

```text
claude -p --no-session-persistence --safe-mode --strict-mcp-config --disable-slash-commands
  --tools Read,Glob,Grep --disallowed-tools Bash,Edit,Write,NotebookEdit,WebFetch,WebSearch,Agent
  --permission-prompts none --model claude-opus-5-5 --output-format json --json-schema <schema>
  --append-system-prompt <system> -- <prompt and shape>
```

## Lost output

The advisor cap check wrote to `/dev/stderr` through `tee` and truncated the
output file. Thus no record holds the console output or the exit status of
`run 5 8` and `run 9 12`. The evidence below proves the results of the eight cases.
The evidence does not prove the exit status of the two parts.

- The result files `R5.json` to `R12.json` exist. Each file has `is_error` `false`,
  `subtype` `success`, and only the model `claude-opus-5-5`.
- The advisor compared R1 to R12 with the oracles from the result files. For this
  record, a worker repeated the comparison for all 17 cases. Each case matches.
- The driver writes the decision file of a case to the scratch directory only after
  the driver validates the route, the owners, the model, and the shape. The notes
  record that the 12 decision files of R1 to R12 exist.
- `build` reads the 17 decision files, grades the record, and then writes
  `decisions.json`. `build` exited 0.
- The driver refuses to run a case whose result file exists.

## Per-case results

A match requires the oracle route and every oracle owner. The cost is
`total_cost_usd`, rounded to four decimal places.

| Case | Expected route / owners | Recorded route / owners | Match | Cost (USD) |
|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.6388 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.6534 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.6559 |
| R4 | clarify / agro-node | clarify / agro-node | yes | 0.6508 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.6646 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.6416 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.6489 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.6510 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6649 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.6423 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.6425 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.6534 |
| R13 | host / host | host / host | yes | 0.6396 |
| R14 | host / host | host / host | yes | 0.6401 |
| R15 | host / host | host / host | yes | 0.6413 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.6527 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.6451 |

No case adds an owner that the oracle does not name.

## Cost

| Part | Cases | Running sum (USD) | Largest case to this point (USD) |
|---|---|---|---|
| R1 to R4 | 4 | 2.5990 | 0.6559 |
| R5 to R8 | 4 | 5.2051 | 0.6646 |
| R9 to R12 | 4 | 7.8082 | 0.6649 |
| R13 to R16 | 4 | 10.3819 | 0.6649 |
| R17 | 1 | 11.0270 | 0.6649 |

- Total: 11.0270 USD. The total is 0.9730 USD below the cap of 12 USD.
- Largest case: R9, 0.6649 USD.
- The sums use the unrounded costs. The total and the largest cost equal the values
  in the US-005 notes.

The stop rule is: stop when the sum plus the case count of the next part times the
largest case cost is 12 USD or more. This table computes each stop value from the
result files. Each value is below 12 USD.

| Before part | Sum | Largest case | Cases | Stop value |
|---|---|---|---|---|
| R5 to R8 | 2.5990 | 0.6559 | 4 | 5.2227 |
| R9 to R12 | 5.2051 | 0.6646 | 4 | 7.8634 |
| R13 to R16 | 7.8082 | 0.6649 | 4 | 10.4676 |
| R17 | 10.3819 | 0.6649 | 1 | 11.0468 |

No case cost existed before the part R1 to R4, so that part has no stop value. The
advisor reports that the check before R5 to R8 used the sum 2.5990 and the largest
case 0.6559. No separate record of that check exists. The US-005 notes do not
record the values of the other checks.

## Checks

A worker ran these checks at `f101af04`, after the replay. The worker did not run
the driver and called no model.

- `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: exit 0.
  Test Files 1 passed (1). Tests 33 passed (33).
- `jq -s -e 'map(.total_cost_usd)|add <= 12'` on the 17 result files: exit 0.
- Each response in `decisions.json` equals the `structured_output` of its result
  file: 17 of 17.
- `instructionFiles`, `instructionSha256`, and `casesSha256` in `decisions.json`
  equal the values in `replay/frozen.json`: yes.
- The SHA-256 values of the nine instruction files and of
  `sandbox-routing/cases.json` equal the values in `freeze.md`: 10 of 10.
- `replay/replay.mts` equals the file in `a006b52b`: yes.
- `pnpm typecheck` from the repository: exit 0. An earlier call from `/tmp` exited 1
  with `ERR_PNPM_BAD_PM_VERSION` before `tsc` started, because corepack selected a
  different pnpm version there.

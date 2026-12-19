# Sandbox-routing replay (US-006)

One paid run on 2026-12-19 (UTC). Cap: 12 USD. Cost: 11.3610 USD. Result: all 17
cases R1 to R17 match their oracles. No mismatch. No rerun.

## Sources

- The costs, routes, owners, and model come from `replay/R1.json` to
  `replay/R17.json`. The oracles come from `fixtures/sandbox-routing/cases.json`.
- The replayed commit, the CLI version, the exit statuses, and the guard block come
  from the US-006 notes in `prd.json`. The advisor ran the replay and wrote the
  notes. The result files do not hold these values.
- The run date comes from the modification times of the result files.

## Commit replayed

- Commit: `a39c7dda` (`task: accept US-005`) on `task/1818-pre-release-fixes`.
- Frozen text: measured at `93eec719`. `freeze.md` holds the file hashes.
- The commit that adds this file also adds the results and `decisions.json`.
- Model: `claude-opus-5-5`. Each result file names only this model.
- CLI: Claude Code 2.1.353.

Frozen provenance (`replay/frozen.json`):

- `instructionSha256`: `c594ed5b7000528ce43d973fd7aba9c41dfb88336392ad1df5f685eb9a1a0003`
- `casesSha256`: `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`

## Commands

`replay/replay.mts` defines the steps `freeze`, `run <first> <last>`, and `build`.
The driver uses the current directory as the repository root. The driver requires
`REPLAY_SCRATCH`, the path of a scratch directory. The advisor used a directory in
the session scratchpad. The `freeze` step ran with `npx tsx`, which fetched `tsx`
from npm. Each later step ran with `node`.

| Driver arguments | Exit status |
|---|---|
| `freeze` | 0 |
| `run 1 4` | 0 |
| `run 5 8` | 0 |
| `run 9 12` | 0 |
| `run 13 16` | 0 |
| `run 17 17` | 0 |
| `build` | 0 |

The guard blocked the first `run 17 17` command before the driver started (rule
`analysis.dynamic-shell-source`). The advisor used the remedy that the guard names,
a literal path. The blocked command called no model.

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
| R1 | host / host | host / host | yes | 0.6857 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.7024 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.7018 |
| R4 | clarify / agro-node | clarify / agro-node | yes | 0.6968 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.6796 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.6623 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.6656 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.6721 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6709 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.6493 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.6515 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.6588 |
| R13 | host / host | host / host | yes | 0.6517 |
| R14 | host / host | host / host | yes | 0.6481 |
| R15 | host / host | host / host | yes | 0.6498 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.6579 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.6568 |

No case adds an owner that the oracle does not name.

## Cost

| Part | Cases | Running sum (USD) | Largest case to this point (USD) |
|---|---|---|---|
| R1 to R4 | 4 | 2.7867 | 0.7024 |
| R5 to R8 | 4 | 5.4664 | 0.7024 |
| R9 to R12 | 4 | 8.0968 | 0.7024 |
| R13 to R16 | 4 | 10.7042 | 0.7024 |
| R17 | 1 | 11.3610 | 0.7024 |

- Total: 11.3610 USD (unrounded: 11.360969). The total is 0.6390 USD below the cap
  of 12 USD and equals the total in the US-006 notes.
- Largest case: R2, 0.7024 USD.
- The sums use the unrounded costs.

The notes record that the advisor checked the cost after each part. The notes do not
record the sum of each check. The running sums above come from the result files.

## Checks

A worker ran these checks at `a39c7dda` with the new `decisions.json`, after the
replay. The worker did not run the driver and called no model.

- `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: exit 0.
  Test Files 1 passed (1). Tests 33 passed (33).
- `jq -s -e 'map(.total_cost_usd)|add <= 12'` on the 17 result files: exit 0.
- Each result file has `is_error` `false` and `subtype` `success`: 17 of 17.
- Each response in `decisions.json` equals the `structured_output` of its result
  file: 17 of 17.
- `instructionFiles`, `instructionSha256`, and `casesSha256` in `decisions.json`
  equal the values in `replay/frozen.json`: yes.
- The SHA-256 values of the nine instruction files and of
  `sandbox-routing/cases.json` equal the values in `freeze.md`: 10 of 10.
- `replay/replay.mts` equals the file in `6c555c94`: yes.
- A pattern search and a read of the responses found no token, key, email address,
  IP address, or home path in the result files. Each file holds a session
  identifier and the expiry time of the CLI credential, but no credential.
- `pnpm typecheck`: exit 0.

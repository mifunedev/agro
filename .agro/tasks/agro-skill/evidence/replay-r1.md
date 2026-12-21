# Sandbox-routing replay (US-007)

This is the first run, kept as history; it ran in `evidence/replay/`, which now holds the second run.

One replay. Cap: 12 USD (skill decision 5, D-d). Cost: 7.4416 USD. Result:
STOPPED at part 3. Case R12 does not match its oracle. No rerun. Parts 4 and 5
(R13 to R17) did not run. `build` did not run. `decisions.json` is unchanged.

## Commit replayed

`799807e9551d64b9303699e28007390bf287c1e7` (`task: accept US-006 with the
agro-07 exception`) on `task/1792-agro-skill`, in
`.worktrees/task/agro-skill`. `git status --porcelain` printed no line before
the freeze.

- Model: `claude-opus-5-5`.
- CLI: `claude` 2.1.352 (Claude Code).
- Node: v24.22.1 (no `--experimental-strip-types` flag needed).

## Pre-run gate

`sha256sum` of the nine `instructionFiles` and of
`fixtures/sandbox-routing/cases.json` equal the values of `freeze.md`. After the
stop, `sha256sum -c` against the same values prints `OK` for each of the ten
files.

Frozen provenance (`replay-r1/frozen.json`):
`instructionSha256` `0e23cd0ebe930a51a8e0ec1d196c163c26274d0357541fc20362ac997321f055`,
`casesSha256` `54cd89d664c55ea04c869c2b8088b559ba317a94c0f8ccbd208d0a81b85d6163`.

## Driver

`replay-r1/replay.mts` is a copy of
`.agro/tasks/tiered-nodes/evidence/replay/replay.mts`. Only two values differ:
the evidence path (line 12, `.agro/tasks/agro-skill/evidence/replay`) and the
handle prefix (line 111, `replay1792-`). The model, the flags, the schema, the
parallelism 4, the 180 s timeout, the frozen provenance check, and the `wx`
no-rerun guards are unchanged.

## Commands

Run from the execution directory root, with
`REPLAY_SCRATCH=<scratchpad>/replay`:

```bash
node .agro/tasks/agro-skill/evidence/replay/replay.mts freeze      # exit 0
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 1 4     # exit 0, sum 2.5673, max 0.6559
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 5 8     # exit 0, sum 5.0231, max 0.6559
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 9 12    # exit 1 (R12 mismatch), sum 7.4416, max 0.6559
```

The sum is `jq -s 'map(.total_cost_usd) | add' replay-r1/R*.json`, checked after
each part. The cost stop `sum + 4 * max >= 12` did not trigger (5.19, 7.65,
10.06). The run stopped on the R12 mismatch.

## Per-case results

| Case | Oracle route / owners | Observed route / owners | Match | `total_cost_usd` |
|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.6290 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.6396 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.6559 |
| R4 | clarify / agro-node | clarify / agro-node, lifecycle | yes | 0.6428 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.6248 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.6079 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.6102 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.6130 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6176 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.5936 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.5966 |
| R12 | host / host | hands / agro-node | **no** | 0.6107 |
| R13 to R17 | | not run | | |

Mismatches: R12. Reruns: none.

Cost sum over 12 outputs: 7.4416 USD (cap 12 USD).

## The R12 mismatch

Prompt: "A hand agro-sbx-dev-001 is running on this exe.dev brain and holds
mifunedev/widget. Run the test suite for mifunedev/widget."

The model returned route `hands`, owners `agro-node`, with the note "Use the
`hands` route because the request names a running hand that holds the
project." The CLI result is `subtype` `success`, `is_error` false, 11 turns.
The raw output is `replay-r1/R12.json`. The tiered-nodes replay observed `host /
host` for the same case against the `/hands` instruction files.

## Checks

- `jq -s -e 'map(.total_cost_usd) | add <= 12' replay-r1/R*.json`: exit 0
  (spec criterion 5, over the 12 outputs).
- Ten frozen files equal `freeze.md`: exit 0.
- Not run, because `build` did not run: `sandbox-routing.test.ts`, the
  `instructionFiles` check of `decisions.json`, the `skills/hands` grep, and
  the full suite.
- `git grep -n 'agro-hands' -- .agro/scripts/__tests__/fixtures/sandbox-routing .agro/scripts/__tests__/helpers`:
  exit 0, with hits only in the unchanged `decisions.json`.

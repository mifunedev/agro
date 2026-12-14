# Sandbox-routing replay (US-005)

One replay. Cap: 15 USD (OQ-14). Cost: 9.2444 USD. No mismatch. No rerun.

## Commit replayed

`88e55712` (`docs: describe the staged agro update (US-005)`) on
`feat/1752-tiered-nodes`, in `.worktrees/feat/1752-tiered-nodes`.

`git diff --exit-code HEAD` over each hashed file, `cases.json`, and
`helpers/sandbox-routing.ts` exited 0 before the freeze. The only change in the
working tree was `.agro/tasks/tiered-nodes/brief.md` (advisor status note, not
a hashed file and not read by the replay).

## Hashed files that changed

- `.agro/skills/hands/SKILL.md` (US-004, `c781cb82`: the trigger list names `update`).
- `docs/lifecycle-commands.md` (US-005, `88e55712`).

Frozen provenance (`replay/frozen.json`):
`instructionSha256` `c7b238c0111a85fde1d227f78e8f08ad9244f28b22f7c8cf5f15df0072011c67`,
`casesSha256` `41dde6473afe800aa97eb3bd70cae70af3ee8daba94db832fa43d4619549136f`.

## Driver

`replay/replay.mts` is a copy of
`.agro/tasks/hand-shell-provider-list/evidence/replay/replay.mts`. Only two
values differ: the evidence path (`.agro/tasks/tiered-nodes/evidence/replay`)
and the handle prefix (`replay1752-`). The model (`claude-opus-5-5`), the
180 s timeout, `--json-schema`, the frozen provenance check, and the `wx`
no-rerun guard are unchanged.

## Commands

Run from the execution directory root, with
`REPLAY_SCRATCH=<scratchpad>/replay`:

```bash
node .agro/tasks/tiered-nodes/evidence/replay/replay.mts freeze      # exit 0
node .agro/tasks/tiered-nodes/evidence/replay/replay.mts run 1 4     # exit 0, sum 2.3802
node .agro/tasks/tiered-nodes/evidence/replay/replay.mts run 5 8     # exit 0, sum 4.5422
node .agro/tasks/tiered-nodes/evidence/replay/replay.mts run 9 12    # exit 0, sum 6.6792
node .agro/tasks/tiered-nodes/evidence/replay/replay.mts run 13 16   # exit 0, sum 8.7336
node .agro/tasks/tiered-nodes/evidence/replay/replay.mts run 17 17   # exit 0, sum 9.2444
node .agro/tasks/tiered-nodes/evidence/replay/replay.mts build       # exit 0
```

The sum is `jq -s 'map(.total_cost_usd) | add' replay/R*.json`, checked after
each part.

## Per-case results

| Case | Oracle route / owners | Observed route / owners | Match | `total_cost_usd` |
|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.5403 |
| R2 | hands / agro-hands | hands / agro-hands | yes | 0.5543 |
| R3 | hands / agro-hands | hands / agro-hands | yes | 0.6356 |
| R4 | clarify / agro-hands | clarify / agro-hands | yes | 0.6500 |
| R5 | hands / agro-hands | hands / agro-hands | yes | 0.5259 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.5990 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.5216 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.5155 |
| R9 | hands / agro-hands | hands / agro-hands | yes | 0.5361 |
| R10 | hands / agro-hands | hands / agro-hands | yes | 0.5010 |
| R11 | hands / agro-hands | hands / agro-hands | yes | 0.5054 |
| R12 | host / host | host / host | yes | 0.5943 |
| R13 | host / host | host / host | yes | 0.5056 |
| R14 | host / host | host / host | yes | 0.5056 |
| R15 | host / host | host / host | yes | 0.5029 |
| R16 | hands / agro-hands | hands / agro-hands | yes | 0.5403 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.5108 |

Mismatches: none. Reruns: none.

Cost sum over 17 outputs: 9.2444 USD (cap 15 USD).

## Results

- `decisions.json`: `provenance.kind` `observed`, 17 decisions, each
  `freshContext` true, `decisionOnly` true, `executed` false, `observedModel`
  `claude-opus-5-5`, handles `replay1752-R1` to `replay1752-R17`.
- `git diff --exit-code e70f527e -- cases.json helpers/sandbox-routing.ts`: exit 0.
- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: exit 0, 33 passed.
- `pnpm test`: exit 0, 138 files, 4446 passed, 2 skipped.
- `pnpm run typecheck`: exit 0.

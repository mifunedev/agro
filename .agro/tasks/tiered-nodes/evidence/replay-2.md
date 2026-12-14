# Sandbox-routing replay 2 (US-003 round 2, US-005 round 1 review repair)

One replay. Cap: 12 USD. Cost: 9.2968 USD. No mismatch. No rerun.

## Commit replayed

`6d570ce9` (`docs: sync the staged update with the review repairs`) on
`feat/1752-tiered-nodes`, in `.worktrees/feat/1752-tiered-nodes`. Its parent is
`bf5c11bc` (`fix: stage agro update only for user-space installs (R1)`).

`git diff --exit-code HEAD` over `docs/`, `.agro/skills/`, `cases.json`, and
`helpers/sandbox-routing.ts` exited 0 before the freeze. The only changes in the
working tree were `.agro/tasks/tiered-nodes/brief.md`, `prd.json`, and `prd.md`
(advisor files, not hashed and not read by the replay).

## Hashed files that changed

- `docs/lifecycle-commands.md` (`6d570ce9`: the staged update triggers, steps,
  `previous`, and the hand install steps).

Frozen provenance (`replay-2/frozen.json`):
`instructionSha256` `61d48bad9fb8903a8469a51e599a621dded8a415223a89487957d043581ff00c`,
`casesSha256` `41dde6473afe800aa97eb3bd70cae70af3ee8daba94db832fa43d4619549136f`.

## Driver

`replay-2/replay.mts` is a copy of `replay/replay.mts`. Only two values differ:
the evidence path (`.agro/tasks/tiered-nodes/evidence/replay-2`) and the handle
prefix (`replay1752b-`). The model (`claude-opus-5-5`), the 180 s timeout,
`--json-schema`, the frozen provenance check, and the `wx` no-rerun guard are
unchanged.

## Commands

Run from the execution directory root, with
`REPLAY_SCRATCH=<scratchpad>/replay-2`:

```bash
node .agro/tasks/tiered-nodes/evidence/replay-2/replay.mts freeze      # exit 0
node .agro/tasks/tiered-nodes/evidence/replay-2/replay.mts run 1 4     # exit 0, sum 2.3428
node .agro/tasks/tiered-nodes/evidence/replay-2/replay.mts run 5 8     # exit 0, sum 4.6112
node .agro/tasks/tiered-nodes/evidence/replay-2/replay.mts run 9 12    # exit 0, sum 6.6177
node .agro/tasks/tiered-nodes/evidence/replay-2/replay.mts run 13 16   # exit 0, sum 8.7086
node .agro/tasks/tiered-nodes/evidence/replay-2/replay.mts run 17 17   # exit 0, sum 9.2968
node .agro/tasks/tiered-nodes/evidence/replay-2/replay.mts build       # exit 0
```

The sum is `jq -s 'map(.total_cost_usd) | add' replay-2/R*.json`, checked after
each part. Before each part, the sum plus the highest case cost so far times
the case count of the part stayed under 12 USD (highest case cost 0.6038).

## Per-case results

| Case | Oracle route / owners | Observed route / owners | Match | `total_cost_usd` |
|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.5768 |
| R2 | hands / agro-hands | hands / agro-hands | yes | 0.5967 |
| R3 | hands / agro-hands | hands / agro-hands | yes | 0.5870 |
| R4 | clarify / agro-hands | clarify / agro-hands | yes | 0.5824 |
| R5 | hands / agro-hands | hands / agro-hands | yes | 0.6038 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.5807 |
| R7 | validation / validation-driver | validation / validation-driver, exedev-api | yes (extra owner) | 0.4991 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.5848 |
| R9 | hands / agro-hands | hands / agro-hands | yes | 0.5243 |
| R10 | hands / agro-hands | hands / agro-hands | yes | 0.4914 |
| R11 | hands / agro-hands | hands / agro-hands | yes | 0.4935 |
| R12 | host / host | host / host | yes | 0.4973 |
| R13 | host / host | host / host | yes | 0.4942 |
| R14 | host / host | host / host, herdr | yes (extra owner) | 0.5796 |
| R15 | host / host | host / host | yes | 0.4931 |
| R16 | hands / agro-hands | hands / agro-hands | yes | 0.5240 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.5881 |

The oracle requires the route and each oracle owner. An extra owner passes the
driver check and `gradeDecisions`. Mismatches: none. Reruns: none.

Cost sum over 17 outputs: 9.2968 USD (cap 12 USD).

Task total: 9.2444 (replay 1) + 9.2968 (replay 2) = 18.5412 USD, against 21.24 USD.

## Results

- `decisions.json`: `provenance.kind` `observed`, 17 decisions, each
  `freshContext` true, `decisionOnly` true, `executed` false, `observedModel`
  `claude-opus-5-5`, handles `replay1752b-R1` to `replay1752b-R17`.
- `git diff --exit-code -- cases.json helpers/sandbox-routing.ts`: exit 0.
- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: exit 0, 33 passed.
- `pnpm install --frozen-lockfile`: exit 0.
- `pnpm run typecheck`: exit 0.
- `pnpm test`: exit 0, 138 files, 4458 passed, 2 skipped.
- `pnpm run build`: exit 0.

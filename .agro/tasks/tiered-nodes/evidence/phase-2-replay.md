# Sandbox-routing replay, phase 2 (tier model, P2-US-006)

One replay. Cap: 12 USD. Cost: 10.1073 USD. No mismatch. No rerun.

## Commit replayed

`d4e5587e` (`fix: repair tier-model review findings on PR 1758`) on
`feat/1757-tier-model`, in `.worktrees/feat/1757-tier-model`.

`git status --short` was empty and `git diff --exit-code HEAD` over `docs/`,
`.agro/skills/`, `.agro/scripts/__tests__/fixtures/sandbox-routing/`, and
`helpers/sandbox-routing.ts` exited 0 before the freeze.

## Hashed files that changed

`git diff --name-only 6d570ce9..HEAD -- docs/ .agro/skills/`, intersected with
`instructionFiles` in `helpers/sandbox-routing.ts`:

- `.agro/skills/validate-agro/SKILL.md`
- `.agro/skills/validate-agro/references/rationale.md`
- `.agro/skills/validate-agro/references/validation.md`
- `docs/lifecycle-commands.md`

`cases.json` and `helpers/sandbox-routing.ts` did not change since `6d570ce9`.

Frozen provenance (`phase-2-replay/frozen.json`):
`instructionSha256` `a4df5662715ea168fbc7fbcdb16bbf14e171f5fb6ac3e7a72b9fd2065b0746af`,
`casesSha256` `41dde6473afe800aa97eb3bd70cae70af3ee8daba94db832fa43d4619549136f`
(unchanged from replay 2).

## Driver

`phase-2-replay/replay.mts` is a copy of `replay-2/replay.mts`. Only two values
differ: the evidence path and the handle prefix. The model (`claude-opus-5-5`),
the 180 s timeout, `--json-schema`, the frozen provenance check, and the `wx`
no-rerun guard are unchanged.

```diff
12c12
< const evidence = join(root, '.agro/tasks/tiered-nodes/evidence/replay-2');
---
> const evidence = join(root, '.agro/tasks/tiered-nodes/evidence/phase-2-replay');
111c111
<       return { caseId: id, observedModel, agentHandle: `replay1752b-${id}`, freshContext: true, decisionOnly: true, executed: false, response };
---
>       return { caseId: id, observedModel, agentHandle: `replay1757-${id}`, freshContext: true, decisionOnly: true, executed: false, response };
```

## Commands

Run from the execution directory root, with
`REPLAY_SCRATCH=<scratchpad>/phase-2-replay`:

```bash
node .agro/tasks/tiered-nodes/evidence/phase-2-replay/replay.mts freeze      # exit 0
node .agro/tasks/tiered-nodes/evidence/phase-2-replay/replay.mts run 1 4     # exit 0, sum 2.4851
node .agro/tasks/tiered-nodes/evidence/phase-2-replay/replay.mts run 5 8     # exit 0, sum 4.8572
node .agro/tasks/tiered-nodes/evidence/phase-2-replay/replay.mts run 9 12    # exit 0, sum 7.1853
node .agro/tasks/tiered-nodes/evidence/phase-2-replay/replay.mts run 13 16   # exit 0, sum 9.5260
node .agro/tasks/tiered-nodes/evidence/phase-2-replay/replay.mts run 17 17   # exit 0, sum 10.1073
node .agro/tasks/tiered-nodes/evidence/phase-2-replay/replay.mts build       # exit 0
```

The sum is `jq -s 'map(.total_cost_usd) | add' phase-2-replay/R*.json`, checked
after each part. Before each part, the sum plus the highest case cost so far
times the case count of the part stayed under 12 USD (0.70 before any case,
then highest case cost 0.6261): 2.80, 4.99, 7.36, 9.69, 10.15.

## Per-case results

| Case | Oracle route / owners | Observed route / owners | Match | `total_cost_usd` |
|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.6138 |
| R2 | hands / agro-hands | hands / agro-hands | yes | 0.6254 |
| R3 | hands / agro-hands | hands / agro-hands | yes | 0.6261 |
| R4 | clarify / agro-hands | clarify / agro-hands | yes | 0.6198 |
| R5 | hands / agro-hands | hands / agro-hands | yes | 0.5997 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.5927 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.5913 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.5884 |
| R9 | hands / agro-hands | hands / agro-hands | yes | 0.5957 |
| R10 | hands / agro-hands | hands / agro-hands | yes | 0.5750 |
| R11 | hands / agro-hands | hands / agro-hands | yes | 0.5736 |
| R12 | host / host | host / host | yes | 0.5838 |
| R13 | host / host | host / host | yes | 0.5779 |
| R14 | host / host | host / host | yes | 0.6019 |
| R15 | host / host | host / host | yes | 0.5758 |
| R16 | hands / agro-hands | hands / agro-hands | yes | 0.5850 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.5813 |

Every case matched the oracle route and owners exactly, with no extra owner.
Mismatches: none. Reruns: none.

Cost sum over 17 outputs: 10.1073 USD (cap 12 USD).

Phase 2: one replay, 10.1073 USD (cap 12 USD).

## Results

- `decisions.json`: `provenance.kind` `observed`, 17 decisions, each
  `freshContext` true, `decisionOnly` true, `executed` false, `observedModel`
  `claude-opus-5-5`, handles `replay1757-R1` to `replay1757-R17`.
- `git diff --exit-code -- cases.json helpers/sandbox-routing.ts`: exit 0.
- `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: exit 0, 33 passed.
- `pnpm typecheck`: exit 0.
- `pnpm build`: exit 0.
- `pnpm test`: exit 0, 141 files, 4516 passed, 2 skipped.

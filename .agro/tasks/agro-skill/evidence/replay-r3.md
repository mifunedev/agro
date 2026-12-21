# Sandbox-routing replay (US-007), third run

This is the third run. The first run is in `replay-r1.md` (stopped at the R12
mismatch). The second run is in `replay-r2.md` (17/17, 7.0013 USD, against the
freeze before the review repair). After the second run, a review repair changed
`.agro/skills/agro/SKILL.md`, so this run measures the section "Re-freeze after
the default-profile fix" of `freeze.md`. The operator approved exactly one third
run: 17 cases, cap 12 USD, stop at the first mismatch, no rerun, no fix.

One replay. Cap: 12 USD. Cost: 9.9738 USD. Result: all 17 cases R1 to R17 match
their oracles. No rerun. `build` ran and wrote `decisions.json`. Every check
passed.

## Commit replayed

`d1e7c98736ec27772ab9430e1dd8c8cf0b104445` (`task: keep the second routing
replay as replay-r2 (US-007)`) on `task/1792-agro-skill`, in
`.worktrees/task/agro-skill`. The instruction files are the bytes of
`9f4fc10b` (the measured commit of the last freeze section). `git status
--porcelain` printed no line before the freeze.

- Model: `claude-opus-5-5`.
- CLI: `claude` 2.1.352 (Claude Code).
- Node: v24.22.1.
- Finished: 2026-12-18T06:44:53Z (2026-12-17 local).

## Pre-run gate

`sha256sum` of the nine `instructionFiles`, of
`fixtures/sandbox-routing/cases.json`, and of
`fixtures/skill-triggers/cases.json` equal the section "Re-freeze after the
default-profile fix" of `freeze.md`. `.agro/skills/agro/SKILL.md` is
`4f6955df99668caed6e311092a28770701496ed79d1150d463c80fde47c872a6`,
`.agro/skills/agro/references/node.md` is
`54e23285f9ce5f0bd5277351a909c3a667bdf6c11640e70e9f3f6e49e3c0b656`, and
`sandbox-routing/cases.json` is
`dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`.

Frozen provenance (`replay/frozen.json`):
`instructionSha256` `82850c6f7fc7fc0af82dbf440b3ec47ced3ddcd658a23910e1e1f2547466d02f`,
`casesSha256` `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`.

## Driver

`replay/replay.mts` is a byte copy of `replay-r2/replay.mts` (`cmp` exit 0).
The evidence path (line 12) is `.agro/tasks/agro-skill/evidence/replay`, and the
handle prefix (line 111) is `replay1792-`. Nothing changed.

## Commands

Run from the execution directory root, with
`REPLAY_SCRATCH=<scratchpad>/replay4` (a new empty directory):

```bash
node .agro/tasks/agro-skill/evidence/replay/replay.mts freeze      # exit 0
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 1 4     # exit 0, sum 2.3527, max 0.5976
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 5 8     # exit 0, sum 4.7107, max 0.5976
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 9 12    # exit 0, sum 7.0640, max 0.6067
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 13 16   # exit 0, sum 9.3876, max 0.6067
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 17 17   # exit 0, sum 9.9738, max 0.6067
node .agro/tasks/agro-skill/evidence/replay/replay.mts build       # exit 0
```

The sum is `jq -s 'map(.total_cost_usd) | add' replay/R*.json`, checked after
each part. The cost stop `sum + 4 * max >= 12` did not trigger before a later
part (4.74, 7.10, 9.49, 11.81).

## Per-case results

| Case | Oracle route / owners | Observed route / owners | Match | `total_cost_usd` |
|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.5744 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.5976 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.5965 |
| R4 | clarify / agro-node | clarify / agro-node | yes | 0.5843 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.5942 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.5815 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.5924 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.5898 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6067 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.5762 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.5864 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.5841 |
| R13 | host / host | host / host | yes | 0.5775 |
| R14 | host / host | host / host, herdr | yes | 0.5813 |
| R15 | host / host | host / host | yes | 0.5768 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.5879 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.5862 |

Mismatches: none. Reruns: none. A match requires the oracle route and every
oracle owner; R14 adds one owner.

Cost sum over 17 outputs: 9.9738 USD (cap 12 USD).

## Checks

- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: exit 0
  (33 passed).
- `decisions.json` provenance `instructionFiles` names
  `.agro/skills/agro/SKILL.md`; `instructionSha256` is `82850c6f…d02f`;
  `casesSha256` is `dd9ee867…a8bf`: yes.
- `jq -s -e 'map(.total_cost_usd) | add <= 12' replay/R*.json`: exit 0.
- Owner check (replaces the third grep of spec criterion 11, operator decision
  2026-12-17):
  - `git grep -n 'agro-hands' -- .agro/scripts/__tests__/helpers`: exit 1.
  - `jq -e '[.decisions[].response.owners[]] | index("agro-hands") | not'` on
    `decisions.json`: exit 0.
  - `jq -e '[.cases[].oracle.owners[]] | index("agro-hands") | not'` on
    `cases.json`: exit 0.
- `git grep -n 'skills/hands' -- docs AGENTS.md README.md .agro/scripts .agro/cli/README.md`:
  exit 1, no line.
- The nine `instructionFiles` and both `cases.json` files equal the last
  re-freeze values after the run: yes.
- `pnpm typecheck`: exit 0.
- `npx vitest run`: exit 1. Test Files 1 failed, 145 passed (146). Tests 1
  failed, 4909 passed, 3 skipped (4913). The failure is in `baseline.md`:
  `bundle-identity.test.ts` > standalone clipboard inside the actual sandbox >
  serves, uploads, isolates, refuses collisions, and cleans only owned sessions
  (port 3500).

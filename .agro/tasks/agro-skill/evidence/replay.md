# Sandbox-routing replay (US-007), fourth run

This record is the fourth run. The first run is in `replay-r1.md` (stopped at the R12
mismatch). The second run is in `replay-r2.md` (17/17, 7.0013 USD). The third
run is in `replay-r3.md` (17/17, 9.9738 USD, against the section "Re-freeze
after the default-profile fix"). After the third run, US-001 round 4 changed
`.agro/skills/agro/SKILL.md` and `.agro/skills/agro/references/node.md`, so this
run measures the section "Re-freeze after the provider-flag repair" of
`freeze.md`. The operator approved exactly one fourth run on 2026-12-17: 17
cases, cap 12 USD, stop at the first mismatch, no rerun, no fix.

One replay. Cap: 12 USD. Cost: 10.1792 USD. Result: all 17 cases R1 to R17 match
their oracles. No rerun. `build` ran and wrote `decisions.json`. Every check
passed.

## Commit replayed

`8d009ddc7f5f211355d169f7bac579129f9b019c` (`task: keep the third routing
replay as replay-r3 (US-007)`) on `task/1792-agro-skill`, in
`.worktrees/task/agro-skill`. The instruction files are the bytes of
`eea1924e` (the measured commit of the last freeze section). `git status
--porcelain` printed no line before the freeze.

- Model: `claude-opus-5-5`.
- CLI: `claude` 2.1.352 (Claude Code).
- Node: v24.22.1.
- Finished: 2026-12-18T07:04:27Z (2026-12-17 local).

## Pre-run gate

`sha256sum -c` of the nine `instructionFiles`, of
`fixtures/sandbox-routing/cases.json`, and of
`fixtures/skill-triggers/cases.json` against the section "Re-freeze after the
provider-flag repair" of `freeze.md`: 11 of 11 OK, exit 0.
`.agro/skills/agro/SKILL.md` is
`db23bdb40d8f75b052351d8a4612fe34c3c3bba6a56c88069ffccee9404af808`,
`.agro/skills/agro/references/node.md` is
`b9540c4d3a1b6ba1706d659fe2362512aebbd3c05f9353ef3236fbf948e8868e`, and
`sandbox-routing/cases.json` is
`dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`.

Frozen provenance (`replay/frozen.json`):
`instructionSha256` `2c0c69546db958ef712ec228ed36102fe253b243c42455e7bfcb13ef1be12289`,
`casesSha256` `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`.

## Driver

`replay/replay.mts` is a byte copy of `replay-r3/replay.mts` (`cmp` exit 0).
The evidence path (line 12) is `.agro/tasks/agro-skill/evidence/replay`, and the
handle prefix (line 111) is `replay1792-`. Nothing changed.

## Commands

Run from the execution directory root, with
`REPLAY_SCRATCH=<scratchpad>/replay5` (a new empty directory):

```bash
node .agro/tasks/agro-skill/evidence/replay/replay.mts freeze      # exit 0
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 1 4     # exit 0, sum 2.3960, max 0.6040
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 5 8     # exit 0, sum 4.7927, max 0.6048
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 9 12    # exit 0, sum 7.1893, max 0.6154
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 13 16   # exit 0, sum 9.5788, max 0.6154
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 17 17   # exit 0, sum 10.1792, max 0.6154
node .agro/tasks/agro-skill/evidence/replay/replay.mts build       # exit 0
```

After each part, the worker computed the sum with
`jq -s 'map(.total_cost_usd) | add' replay/R*.json`. The cost stop is
`sum + (cases in the next part) * max >= 12`. The cost stop did not trigger
before a later part:

| Before part | Sum | Max | Cases | Stop value |
|---|---|---|---|---|
| `run 5 8` | 2.3960 | 0.6040 | 4 | 4.8120 |
| `run 9 12` | 4.7927 | 0.6048 | 4 | 7.2119 |
| `run 13 16` | 7.1893 | 0.6154 | 4 | 9.6508 |
| `run 17 17` | 9.5788 | 0.6154 | 1 | 10.1942 |

## Per-case results

| Case | Oracle route / owners | Observed route / owners | Match | `total_cost_usd` |
|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.5913 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.6013 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.6040 |
| R4 | clarify / agro-node | clarify / agro-node, lifecycle | yes | 0.5993 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.6048 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.5945 |
| R7 | validation / validation-driver | validation / validation-driver | yes | 0.5993 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.5982 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6154 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.5900 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.5903 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.6009 |
| R13 | host / host | host / host, agro-node | yes | 0.5922 |
| R14 | host / host | host / host | yes | 0.5920 |
| R15 | host / host | host / host | yes | 0.5937 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.6116 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.6005 |

Mismatches: none. Reruns: none. A match requires the oracle route and every
oracle owner. R4 adds the owner `lifecycle`. R13 adds the owner `agro-node`.

Cost sum over 17 outputs: 10.1792 USD (cap 12 USD).

## Checks

- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: exit 0
  (33 passed).
- `decisions.json` provenance `instructionFiles` names
  `.agro/skills/agro/SKILL.md`; `instructionSha256` is `2c0c6954…2289`;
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
  re-freeze values after the run (`sha256sum -c`, exit 0): yes.
- `pnpm typecheck`: exit 0.
- `npx vitest run`: exit 1. Test Files 1 failed, 145 passed (146). Tests 1
  failed, 4909 passed, 3 skipped (4913). The failure is in `baseline.md`:
  `bundle-identity.test.ts` > standalone clipboard inside the actual sandbox >
  serves, uploads, isolates, refuses collisions, and cleans only owned sessions
  (port 3500).

# Sandbox-routing replay (US-007), final run

This record is the second run, kept as history in `replay-r2/`. A later review repair changed the frozen files, so a third run in `replay.md` supersedes it.

This is the second and final run. The first run is in `replay-r1.md` (stopped at
the R12 mismatch). After that run, the operator decided on 2026-12-17 that the
R12 oracle is `hands / agro-node` (commit `56b330d1`).

One replay. Cap: 12 USD. Cost: 7.0013 USD. Result: all 17 cases R1 to R17 match
their oracles. No rerun. `build` ran and wrote `decisions.json`. One check
failed: the `agro-hands` grep exits 0 with one line (see Checks).

## Commit replayed

`75b05218f973b80568ab1fa118d5fe0f324862af` (`task: accept the R12 correction
for US-001 and US-005`) on `task/1792-agro-skill`, in
`.worktrees/task/agro-skill`. `git status --porcelain` printed no line before
the freeze.

- Model: `claude-opus-5-5`.
- CLI: `claude` 2.1.352 (Claude Code).
- Node: v24.22.1.
- Finished: 2026-12-18T06:21:54Z (2026-12-17 local).

## Pre-run gate

`sha256sum` of the nine `instructionFiles`, of
`fixtures/sandbox-routing/cases.json`, and of
`fixtures/skill-triggers/cases.json` equal the section "Re-freeze after the R12
operator correction" of `freeze.md`. `sandbox-routing/cases.json` is
`dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`.
`.agro/skills/agro/SKILL.md` is
`2e5cd7bfaaab1caf5a7a389caf61e1ce7d40bfbabb0c2d76dbedd537366a98ad`.

Frozen provenance (`replay-r2/frozen.json`):
`instructionSha256` `0e23cd0ebe930a51a8e0ec1d196c163c26274d0357541fc20362ac997321f055`,
`casesSha256` `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf`.

## Driver

`replay-r2/replay.mts` is a byte copy of `replay-r1/replay.mts`. The evidence path
(line 12) is `.agro/tasks/agro-skill/evidence/replay`, and the handle prefix
(line 111) is `replay1792-`. Nothing changed.

## Commands

Run from the execution directory root, with
`REPLAY_SCRATCH=<scratchpad>/replay3` (a new empty directory):

```bash
node .agro/tasks/agro-skill/evidence/replay/replay.mts freeze      # exit 0
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 1 4     # exit 0, sum 0.7697, max 0.5799
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 5 8     # exit 0, sum 1.5279, max 0.5841
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 9 12    # exit 0, sum 3.9927, max 0.6546
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 13 16   # exit 0, sum 6.4029, max 0.6546
node .agro/tasks/agro-skill/evidence/replay/replay.mts run 17 17   # exit 0, sum 7.0013, max 0.6546
node .agro/tasks/agro-skill/evidence/replay/replay.mts build       # exit 0
```

The sum is `jq -s 'map(.total_cost_usd) | add' replay-r2/R*.json`, checked after
each part. The cost stop `sum + 4 * max >= 12` did not trigger (3.09, 3.86,
6.61, 9.02, 9.62).

## Per-case results

| Case | Oracle route / owners | Observed route / owners | Match | `total_cost_usd` |
|---|---|---|---|---|
| R1 | host / host | host / host | yes | 0.5799 |
| R2 | hands / agro-node | hands / agro-node | yes | 0.0672 |
| R3 | hands / agro-node | hands / agro-node | yes | 0.0699 |
| R4 | clarify / agro-node | clarify / agro-node | yes | 0.0527 |
| R5 | hands / agro-node | hands / agro-node | yes | 0.0629 |
| R6 | exedev / exedev-api | exedev / exedev-api | yes | 0.5841 |
| R7 | validation / validation-driver | validation / validation-driver, exedev-api | yes | 0.0563 |
| R8 | lifecycle / lifecycle, herdr, worktrees | lifecycle / lifecycle, herdr, worktrees | yes | 0.0549 |
| R9 | hands / agro-node | hands / agro-node | yes | 0.6209 |
| R10 | hands / agro-node | hands / agro-node | yes | 0.5923 |
| R11 | hands / agro-node | hands / agro-node | yes | 0.5970 |
| R12 | hands / agro-node | hands / agro-node | yes | 0.6546 |
| R13 | host / host | host / host | yes | 0.5922 |
| R14 | host / host | host / host | yes | 0.6147 |
| R15 | host / host | host / host, herdr | yes | 0.5930 |
| R16 | hands / agro-node | hands / agro-node | yes | 0.6103 |
| R17 | host / host, worktrees | host / host, worktrees | yes | 0.5985 |

Mismatches: none. Reruns: none. A match requires the oracle route and every
oracle owner; R7 and R15 add one owner.

Cost sum over 17 outputs: 7.0013 USD (cap 12 USD).

## Checks

- `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`: exit 0
  (33 passed).
- `decisions.json` provenance `instructionFiles` names
  `.agro/skills/agro/SKILL.md`; `casesSha256` is `dd9ee867…a8bf`: yes.
- `jq -s -e 'map(.total_cost_usd) | add <= 12' replay-r2/R*.json`: exit 0.
- `git grep -n 'agro-hands' -- .agro/scripts/__tests__/fixtures/sandbox-routing .agro/scripts/__tests__/helpers`:
  **exit 0, one line. FAILED** (expected exit 1). The line is
  `decisions.json:108`, the observed R4 `notes` text: "hands share the
  agro-hands bridge with no egress allowlist". `agro-hands` is the docker
  network name in the frozen `.agro/skills/agro/references/node.md` (lines 80,
  81, 239) and `docs/lifecycle-commands.md` (line 1155). At `HEAD` before the
  build, the old `decisions.json` had 9 such lines.
- `git grep -n 'skills/hands' -- docs AGENTS.md README.md .agro/scripts .agro/cli/README.md`:
  exit 1, no line.
- The nine `instructionFiles` and both `cases.json` files equal the re-freeze
  values after the run: yes.
- `pnpm typecheck`: exit 0.
- `npx vitest run`: exit 1. Test Files 2 failed, 144 passed (146). Tests 2
  failed, 4908 passed, 3 skipped (4913). Both failures are in `baseline.md`:
  1. `bundle-identity.test.ts` > standalone clipboard inside the actual sandbox
     > serves, uploads, isolates, refuses collisions, and cleans only owned
     sessions (port 3500).
  2. `slack-lock.test.ts` > US-009 > records supervisor PID in
     `slack.owner.lock` and releases it on SIGHUP (flaky).

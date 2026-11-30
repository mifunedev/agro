# Retro: state-machines skill updates (#1688, PR #1689)

Run: `/home/exedev/.agro/runs/state-machines-followup/`. Source run: `harness-20261130T005341Z`.

## Outcome

- Stories: US-001 to US-005 accepted. US-002 and US-004 took 2 repair rounds; US-003 took 1.
- Review: 2 rounds (the maximum). Round 1 gave 2 important findings and 4 nits; round 2 gave 1 important finding and 9 nits. Every finding is fixed in the PR or dropped with a reason in the `prd.md` Lessons.
- Eval: `eval.sh` printed `14` before and `17` after, exit 0 both times.
- CI: green on every pushed head. The PR stays unmerged.

## (a) What went well

- All eight retro lessons from `harness-20261130T005341Z` landed in one skill PR. Each lesson maps to a story criterion.
- The tool-tier gate held: `eval.sh` printed `14` (exit 0) before the change and `17` (exit 0) after it.
- The red-first step on the fixture caught nothing unexpected. The three new cases failed with `setup-error` before the fixture existed.
- The F1 ruling went into the run record before any worker story, so the `active` pattern had its evidence from the start.
- Review round 1 found two real gaps that every check missed: the pattern claimed more than F1 proved, and the fixture did not pin the dead-owner guard. Both have a pinned check now (guard mutation exits 12 `LiveOwnerHolds`, witness needs `Sweep`).

## (b) What to improve

- **Worker transport.** A Claude Code worker in a Herdr tab on the brain edited the hand worktree over SSH. US-002 worked, but the hand has no native Node, so each check needed `agro run`. The first worker pane then stopped on an interactive "auto mode default" prompt. The operator closed the worker tab and directed all remaining work into the advisor session. US-003 to US-005 and the repairs ran in the advisor session. Lesson: for a docs-and-fixture skill PR, one session is enough; dispatch a worker only when the work gains from isolation.
- **Fixture design.** The first fixture passed every eval case but left the sweep's owner guard unpinned. A fixture needs a mutation for each guard that the pattern names, not only the headline constant.
- **Pattern scope.** The first draft of the pattern generalized from F1 to the uncatchable path that F1 never exercised. A pattern entry must scope its evidence to the paths that the cited finding proved.
- **Shell quoting.** Two remote heredocs broke on quotes (a TLA prime and an apostrophe). Writing files locally and copying them with `scp` avoided the problem.

## (c) Lessons for the next state-machines round

1. The environment-off control rule has no seeded fixture. A future eval case can add a spec with an environment constant whose main cfg fails and whose control passes.
2. The agent tier stays manual. `eval.md` records the procedure used here: run step 4 by hand on each seeded fixture with the skill before and after.
3. PR2 (`run-sigkill-sweep`) is the first chance to raise the uncatchable half of `cleanup-survives-termination` from model-tier to L3.

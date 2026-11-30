# Retro: SIGKILL sweep and `agro run --prune` (#1690, PR #1691)

Run: `/home/exedev/.agro/runs/state-machines-followup/`. Model gate: `harness-20261130T005341Z/spec/RunCleanupLiveSweep.cfg`.

## Outcome

- Stories: US-001 to US-006 accepted, all in the advisor session (operator direction: this tab only). US-002, US-003, and US-004 took one repair round each after review round 1.
- Model gate: `RunCleanupLiveSweep.cfg` exits 0 (distinct 39), and `RunCleanupLive.cfg` still exits 13 with `loopTo:-1`.
- Live review on `agro-sbx-dev-001` (KVM, `msb 0.7.13`): a SIGKILLed container run and a SIGKILLed microVM run both left residue, and `agro run --prune` removed every resource.
- Routing replay: 17 of 17 cases matched the oracle with the PR #1687 driver.
- Review: 2 rounds (the maximum). Round 1 gave 4 important findings and 5 nits; round 2 gave 2 important findings and 7 nits. The PR fixes 9 of them, and the `prd.md` Lessons drop the rest with a reason. Round 2 found that the round 1 boot-time rule could remove a live run, so the PR reverts that rule.
- CI: green on each pushed head, including the final head before `gh pr ready`.

## (a) What went well

- The model gate from the first run held. The fixed design needed no change to pass `RunCleanupLiveSweep.cfg`.
- The live review exercised the guard by accident. Two transcript attempts captured a wrapper PID, and the sweep kept the resources of both live runs.
- The probe paid off. `msb rm` on a missing name prints exactly `error: sandbox not found: <name>`, which closed R3-3 with a one-line match.
- One docs change paid for one routing replay, as the plan intended.

## (b) What to improve

- **Hand transcripts need a PID check.** A background `cd ... && node ... &` forks a subshell, and `setsid` forks too. The transcript script now checks that the recorded PID equals the PID that it kills, and aborts otherwise.
- **The first microVM e2e failed on a cold image pull.** The e2e waits 15 seconds for a running VM. A pre-pull fixed the run. A cold host needs the pull before the e2e.
- **The replay model route differs.** The brain has `gpt-6.2-sol` only through `openai-codex`, and no `pi` may run on the hand. The record keeps `observedModel: gpt-6.2-sol`, and the PR evidence names the route.
- **Review found what the unit tests missed.** The `--prune` parser read the user command, and the sweep ignored signals. Each fix now has a test. Review round 2 also showed that the round 1 boot-time rule could remove a live run.
- **The secret guard matched `process.env` in test source that a heredoc carried.** The edit went through the Edit tool on a local copy instead.

## (c) Lessons for later work

1. Hosts and containers that share one Docker daemon need unique hostnames and visible PIDs. A per-machine label conflicts with the host-crash case, so the help text states the assumption.
2. A reused PID keeps the resources of a dead run. A boot ID label is the safe fix, and the label change needs a routing replay.
3. The egress proxy temp directory of a SIGKILLed allowlist run is not swept.
4. `msb ls --label` exists in 0.7.13. A later change can label microVMs and sweep by label in place of run records.

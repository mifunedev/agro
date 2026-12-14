# Advisor brief: tier-model (tiered-nodes Phase 2)

Read this file first after a compaction.

## Contract

- Plan: `.agro/tasks/tier-model/prd.md` (copy of `tiered-nodes/phase-2-tier-model.md`). Tracker: `prd.json`.
- Issue #1757. Draft PR #1758 `FROM feat/1757-tier-model TO development`. ADR #1756 (draft source: `/home/sandbox/harness/.agro/tasks/tiered-nodes/adr-tier-model.md`, gitignored).
- Task checkout: `/home/sandbox/harness/.worktrees/feat/1757-tier-model`. Run every command there. The main checkout `/home/sandbox/harness` stays clean on `development`.
- Operator authorization OP-1: implement, squash-merge into `development`, and cut the next minor release per `.agro/skills/release/SKILL.md` (release PR like #1754, fast-forward `main`). Verify tag, GitHub Release, GHCR `agro` and `mifunetu`, npm. Report merge SHA, version, release run ID.
- Role: advisor. Workers make every tracked edit. Advisor runs every gate, writes `prd.json`, `prd.md` Lessons, PR body, this file.
- Never touch `agro-sbx-local` or `agro-sbx-local_workspace`. OQ-15 A: operator moves it after the release.
- Replay cap: 12 USD per run, at most two runs. Above the cap: set `blocked` and stop.
- No Herdr messages to the supervisor, no `/escalate`, no Slack. Report in `prd.json`, PR body, normal output. Escalation = set `blocked`, say BLOCKED, stop.
- Escalate on: blocked prerequisite, decision outside plan or ADR, a criterion that fails twice, release workflow failure, anything touching `agro-sbx-local`.
- Create no issue beyond #1757. Touch no other PR.

## Setup record

- The main checkout's edit to `phase-2-tier-model.md` is committed on the task branch (`456149ec`). The guard refused `git restore`; the remedy was a tagged stash `tier-model-1757-phase2-plan-restore` (`f7c9199f`). The stash stays as a backup.
- Baseline at `456149ec`: all gates green (`evidence/baseline.md`). Docker snapshot: `evidence/pre-docker.txt`.
- Worker rules: `worker-rules.md`.

## Waves

- Wave 1 (worktrees, parallel): P2-US-001 probe, P2-US-002 inventory, P2-US-008 floor and destroy refusal.
- Then in sequence in the task checkout: P2-US-003, P2-US-004, P2-US-005, P2-US-009, P2-US-010, P2-US-011, P2-US-006, P2-US-007.

## Story state

| Story | State | Commit |
|---|---|---|
| P2-US-001 | dispatched | |
| P2-US-002 | dispatched | |
| P2-US-008 | dispatched | |

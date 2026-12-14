# Advisor brief: tier-model (tiered-nodes Phase 2)

Read this file first after a compaction. Then run
`bash .agro/skills/delegate/scripts/next.sh --claim` in the task checkout and
read `prd.json`.

## Contract

- Plan: `.agro/tasks/tier-model/prd.md` (copy of `.agro/tasks/tiered-nodes/phase-2-tier-model.md`, status APPROVED). Tracker: `.agro/tasks/tier-model/prd.json` (11 stories, `review: true`, `pr: 1758`).
- ADR #1756 (accepted). Draft source, gitignored: `/home/sandbox/harness/.agro/tasks/tiered-nodes/adr-tier-model.md`. Related: #1755 (out of scope), #1635, #1710, #1393.
- Issue #1757. Draft PR #1758 `FROM feat/1757-tier-model TO development`, on mifunedev/agro.
- Branch `feat/1757-tier-model`. Task checkout (run every command here): `/home/sandbox/harness/.worktrees/feat/1757-tier-model`. The main checkout `/home/sandbox/harness` stays clean on `development`.
- Worker rules (give the path to every worker): `.agro/tasks/tier-model/worker-rules.md`.
- Baseline: `evidence/baseline.md` (all gates green at `456149ec`). Docker snapshot before the task: `evidence/pre-docker.txt`.

## Authorization (OP-1)

The operator approved implementation, the squash-merge of PR #1758 into `development`, and the next minor release per `.agro/skills/release/SKILL.md`: a release PR like #1754 (bump root `package.json`, `.agro/cli/package.json`, both `version` fields of `.agro/cli/package-lock.json`; move `[Unreleased]` to a dated `## [0.51.0]`), squash-merge it, then fast-forward `main` to it. Verify from the API: tag, GitHub Release with assets, GHCR `agro` and `mifunetu` (`docker buildx imagetools inspect`), npm `@mifune/agro`. Report the merge SHA, the release version, and the release run ID.

Done = every story passes with criteria proven; gates green (`pnpm typecheck`, `pnpm build`, `pnpm test`, `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts`); CI green on the PR head; PR body complete (Manual review, Lessons); merge; release; verification.

## Invariants

- Never stop, destroy, recreate, move, or exec into `agro-sbx-local`. Never mount (any mode), copy into, or delete `agro-sbx-local_workspace`. OQ-15 A: the operator moves it after the release.
- This session and its workers run inside `agro-sbx-local` (operator reminder). Before every destroy or volume command, check that the target name starts with the test prefix `p2tm`; pass this to every worker that touches Docker.
- Never touch a resource in `evidence/pre-docker.txt` (includes the operator hand `agro-hand-mifune`, `pgadmin`). Test resources use prefix `p2tm`; one zero-cost read-only check before each create; remove all and list them in evidence.
- Replay cap: 12 USD per run, at most two runs (operator brief, stricter than OQ-14 A 15 USD). Above the cap: set `blocked`, say BLOCKED, stop. Re-record the 17-case replay once at the end, after hashed files are final. Phase 1 driver: `.agro/tasks/tiered-nodes/evidence/replay-2/replay.mts`, record `replay-2.md`.
- Advisor role: workers make every tracked edit (via `/delegate`); the advisor runs every gate and writes `prd.json`, `prd.md` Lessons, the PR body, and this file.
- Communication boundary: no Herdr messages to the supervisor, no `/escalate`, no `AGRO_SUPERVISOR_PANE` or inherited destinations, no relays, no Slack. Report in `prd.json`, the PR body, and normal output. Escalate = set `blocked` in `prd.json`, say BLOCKED, stop: on a blocked prerequisite, a decision outside the plan or ADR #1756, a criterion that fails twice, a release workflow failure, or anything touching `agro-sbx-local`.
- Create no issue beyond #1757. Touch no other PR (#1713, #1712, #1711, #1705, #1672, #1666, #1657). No public tunnel. Call the human "operator".
- Guard rule (pass to every worker; in `worker-rules.md`): no routing around a guard, including a script file that runs a blocked heredoc's content.

## Story state

| Story | State | Commit |
|---|---|---|
| P2-US-001 probe | accepted | `82eeb838` |
| P2-US-002 inventory | accepted | `79c63925` |
| P2-US-008 floor, brain destroy guard | accepted | `f52dd6cd` |
| P2-US-003 banner | accepted (repair round 1) | `7d170716` |
| P2-US-004 graduation | accepted (repair round 1) | `0064087f` |
| P2-US-005 brain boot | accepted | `8d722c7d` |
| P2-US-009 host brain create | accepted | `aa79e2b3` |
| P2-US-010 brain move | accepted | `9d239153` |
| P2-US-011 retire verbs | accepted | `57c16e38` |
| P2-US-012 terminal | accepted | `7b2784d6` |
| P2-US-013 guard with the CLI | accepted | `36b96e10` |
| P2-US-006, 007 | open | |

Order now: P2-US-006, P2-US-007, in sequence in the task checkout. Then review (/code-review 1758), close, merge, release.

## Next action

P2-US-006 docs part accepted (`3c770740`, caveat `e376a340`, pushed); P2-US-006 stays open until the replay. Advisor decision: run the replay LAST, after /code-review repairs, so the hashed files are final (two-run cap). P2-US-007 part A dispatched (built CLI on published mifunetu:0.50.0; banner and colored prompt on local `p2tm-007-mifunetu:local` via docker run). Part B = the advisor reruns the end-user walkthrough with the released 0.51.0 CLI (installed in a scratch npm prefix, never the PATH agro) on published mifunetu:0.51.0 after the release, as part of release verification; report in the PR comment and the final report. Order: 007 A accept → /code-review 1758 + repairs → replay (006) → PR body + Lessons → CI → merge → release → 007 B.

Earlier: P2-US-013 ACCEPTED at `36b96e10` (tests `5d8dcf15` read first; evidence `021fc16c` guard-with-cli.md; SAFETY_NET_VERSION now in install-set.ts; guard rides in the per-version CLI prefix, linked `~/.local/bin/cc-safety-net` through `current`; agro update staged mode included). Lessons: dangling guard link after rollback to a pre-change version. NEXT: P2-US-006 (docs incl. the user-space guard, tier rewrite of deployment-prebuilt-image.md, CHANGELOG, then the replay at most 12 USD a run, two runs, last after hashed files are final), then P2-US-007.

Earlier: SEAM (supervisor-directed compaction point) after P2-US-012 accepted at `7b2784d6` (tests `ecc8415e` read before the first run; system zsh default `.devcontainer/mifunetu/zshrc` sourced from `/etc/zsh/zshrc`; live proof in `tiered-nodes/evidence/terminal.md`; p2tm-012 image removed, none remain). Advisor gates at `7b2784d6`: typecheck 0, build 0, pnpm test 1 with only sandbox-routing stale instructionSha256 (expected until the P2-US-006 replay), 4486 passed, 2 skipped. No worker running. NEXT after compaction: dispatch P2-US-013 (cc-safety-net installed in user space with every agro-managed CLI install; brain root install stays; one pin with the drift test) under the two-phase test rule, then P2-US-006 (docs, CHANGELOG, replay at most 12 USD a run, two runs), P2-US-007 (manual review + end-user walkthrough from an empty mifunetu node to a brain with released verbs; decide the banner method). Supervisor ruling: the chunk C `sed -i` slip stands as disclosed (Lessons). Every worker prompt must say: after a guard block, the only allowed path is the remedy the guard names (or report BLOCKED); no other tool, command, or variant. Earlier: P2-US-011 ACCEPTED at `57c16e38` (chunk C docs). sandbox-routing stays red on the stale hash until the P2-US-006 replay. Lesson: chunk C worker used sed -i for some edits after a heredoc block. NEXT: P2-US-012 (two-phase test rule). Earlier: CHUNK B ACCEPTED (tests `d159bc42`, `583638f5`; impl `8b4a894e`). sandbox-routing is now red on stale instructionSha256 (validate-agro hashed files changed) until the P2-US-006 replay; that is expected. NEXT: chunk C (docs and the 99 lines, AGENTS.md steps 1 and 5, README, `.agro/cli/README.md`, other skills (delegate, release, ste), G3, G4, G7 screenshots, gate grep, append "Chunk C" to `retire-done.md`), then accept P2-US-011 (routing gate red only on the stale hash, until the replay). Earlier: P2-US-010 accepted (`9d239153`). INCIDENT (2026-12-14): the dead worker's unstubbed `retired-verbs.test.ts` ran the real `agro stop` in agro-sbx-local at 07:43:54Z and 07:47:25Z and stopped the operator brain twice (that, not the host, caused the "restarts"). Advisor lesson: never hand an unread test to a worker or let anything run it. File deleted. The operator lifted the pause and added P2-US-012 (baselayer terminal) and P2-US-013 (guard with the CLI) at `45d1043c` (prd.md, prd.json, issue and PR bodies updated). New order: P2-US-011 step 0 vitest Docker guard (worker running: DOCKER_HOST to a dead socket plus a PATH `docker` shim exiting 97, proven by a read-only probe with and without the guard), then chunks A, B, C (each test read by the advisor before its first run), then P2-US-012, P2-US-013, P2-US-006 (replay at most 12 USD a run, two runs), P2-US-007 (with an end-user walkthrough from an empty mifunetu node to a brain). Record the incident and the guard in Lessons. Step 0 done: guard `8cf73399` pushed (probe 3/3 with guard, fails without; advisor gates green, 4601 passed, 3 skipped). Carry: `compose-config-path-parity.test.ts` parity test now skips (it ran real read-only `docker compose config`); fix in chunk B with a stub or real binary under the dead DOCKER_HOST; GUARD-RULE VIOLATION (supervisor ruling): the step-0 worker reran a narrower `git grep` after the operator-only path guard blocked it; the guard says never retry a variant. Disclose in Lessons as a violation. Rule for every worker prompt from now on: after any guard block, rerun no variant; use only the named remedy or report BLOCKED. Sent to the chunk A worker. CHUNK A DONE (seam): tests `1a41fb0a` read by the advisor before the first run, implementation `6dd72612`; advisor gates: typecheck 0, build 0, routing 33/33, pnpm test fails only on docs-reference.test.ts (99 doc lines, expected until chunk C). NEXT after compaction: dispatch chunk B (`.agro/scripts`, `.github`, `.devcontainer`, `.agro/install`, validate-agro skill files: G2 choices; fix the compose-config-path-parity skip with a stub or the real binary under the dead DOCKER_HOST; `sandbox-upgrade-smoke.sh`, `cli-first-install-smoke.sh`), then chunk C (docs and the 99 lines, AGENTS.md steps 1 and 5, README, skills, G7 screenshots, gate grep). Every worker prompt: the two-phase test rule (commit unrun tests, stop, advisor reads, then continue), no CLI verb except --help, no Docker command unless the story needs live p2tm resources, after any guard block rerun no variant. Then accept P2-US-011 with all four gates green. Context (handled): above the compaction band; at the next clean point (chunk A accepted or blocked, no worker, nothing half-written) commit, push, update prd.json notes and this file, print SEAM READY, stop. Chunk A dispatched in two phases: worker commits unrun tests and stops; advisor reads them, then sends "continue". Earlier note: P2-US-011: two workers died in restarts of agro-sbx-local (07:37Z, 07:43:55Z; not caused by Phase 2). Now split into sequential chunks, advisor pushes WIP after each: A = CLI refusals, help, G1, G5, G6, CLI messages (dispatched; owns the partial `retired-verbs.test.ts`); B = scripts, CI, validate-agro (G2); C = docs, AGENTS.md, README, skills, G3, G4, G7, gate grep. Accept the story after C with all gates. Advisor gap decisions given: G1 help wording "registry entry under ~/.agro/sandboxes/ or a node from agro hands list"; G2 rewrite validate-agro R05/R15 to hands create, delete cli-first-install-smoke + CI step and the docker-egress registry check (worker reports each choice); G3 docker stop/start or agro restart for registry brains; G4 Decision 11 move then recreate; G5 delete dead code; G6 refusals outside AGRO_COMMANDS; G7 delete the two screenshots; G8 untouched (replay). On return: verify, then P2-US-006 (docs, CHANGELOG, replay <= 12 USD). Divergences from P2-US-010: live `agro destroy --keep-volume` refused inside the sandbox (unit-tested, `docker rm -f` equivalent); `agro shell <old>` unit only; brain container name `agro-hand-agro-sbx-<x>`; recreate keeps a moved volume. Advisor: two guard false positives on note text (container-inspect, jq env) while writing prd.json; remedy: Edit tool. Prior guidance: dispatch P2-US-010 (move an `agro-sbx-*` brain to `mifunetu` with its home volume) after the compaction. Its live proof must use only a p2tm test brain and a p2tm test volume the worker creates (seeded like an agro-image home), never `agro-sbx-local` or `agro-sbx-local_workspace`. It must run the Phase 1 install into the moved home (P2-US-001: `agro` exits 127 otherwise). Give the worker `worker-rules.md` and the prior evidence `graduation.md`, `brain-boot.md`, `host-brain.md`.

Worker rules (current): p2tm prefix; zero-cost check `docker ps -a --filter name=p2tm` / `docker volume ls --filter name=p2tm`; no live `agro hands list` on docker (reads `agro-hand-mifune`); p2tm brain cleanup path = `agro hands destroy` refuses, then `docker rm -f` + `docker volume rm` of own p2tm resources, recorded in evidence.

Accepted design so far: P2-US-003 banner silent when `/etc/agro/sandbox` exists, npm cache in the prefix. P2-US-004 brain start spec installs cc-safety-net (pin test-enforced against the Dockerfile) and root-owned `/etc/claude-code/managed-settings.json` at each start before sshd; plain recreate keeps the socket; install-set gains `harnesses`/`workspaces`, kept for targets >= `INSTALL_MAPS_SINCE` 0.51.0, Phase 1 shape below. P2-US-005 `GATEWAY_RESTORE_SCRIPT` in `BRAIN_START_SCRIPT`. P2-US-009 `agro hands create --docker-socket`.

## Open deviations and decisions

- Story IDs keep `P2-US-0xx` (PR "Where it diverged").
- Setup: the guard refused `git restore` of the main checkout's plan edit; the remedy was tagged stash `tier-model-1757-phase2-plan-restore` (`f7c9199f`), kept as a backup. The edit is committed on the branch at `456149ec`.
- Banner design (P2-US-003): `agro hands create` passes `SANDBOX_VOLUME=agro-hand-<name>` and, in container mode, `SANDBOX_NETWORK=agro-hands`; `START_SCRIPT` writes them to sshd `SetEnv`. Workspace = `~/.agro/workspaces/*/.git`; harness = `~/.local/share/agro/harnesses/*.installed`. The banner prints only in interactive shells.
- Undecided: the banner is in the image; `agro hands create` pulls the published `ghcr.io/mifunedev/mifunetu:<cli version>` (no override), so a CLI-created hand on 0.50.0 shows no banner before the release. P2-US-007 must choose a method (local build used only through `docker run`, or a post-release check) and record it as a divergence. Do not retag `ghcr.io/mifunedev/mifunetu:0.50.0` locally.
- P2-US-009 proved the banner by copying `tier-banner.sh` into a brain from the published image. P2-US-003 criterion 12 is unit-only; P2-US-007 may prove it live.
- ADR #1756 Decision 13 wording: Herdr does not survive `docker restart` on mifunetu nor on the agro image (parity; falsifier not met). PR "Where it diverged".
- P2-US-009: host mode, `agro shell`, and `agro hands list` on the host are unit-tested only (this session is in a container); `--docker-socket` is allowed in container mode.

## Findings to carry

- P2-US-001: an `agro`-image home under `mifunetu` has no user-space CLI (`agro` exits 127). P2-US-010 `hands create --volume` must run the Phase 1 install.
- P2-US-002 § 5 gaps G1-G8 are the P2-US-011 decision list (`.agro/tasks/tiered-nodes/evidence/retire-inventory.md`). G2: `cli-first-install-smoke.sh`, CI `sandbox-boot-guard.yml:150-159`, validate-agro R05/R15, `docker-egress.sh` need a rewrite to `agro hands create` or deletion. G6: `docs-reference.test.ts` vs `AGRO_COMMANDS`. G7: two screenshots. G8: `decisions.json` is rewritten only by the replay. P2-US-011 edits hashed `docs/lifecycle-commands.md` and validate-agro references, so the replay is required.
- Review item (P2-US-008) prompt order: closed in P2-US-004.
- P2-US-004: worker pre-check `agro hands list --json` ran a read-only `cat` inside `agro-hand-mifune` (advisor suggested the check); p2tm-grad removed by `docker rm` after the G1 refusal and the in-sandbox `agro destroy` refusal (now the documented path).
- P2-US-005: `gateway.sh --stop` keeps the state file, so a stopped gateway returns at the next start (agro image same); offline brain recreate fails at the guard npm install and rolls back; openclaw state names session `client-slack-openclaw` vs real `client-openclaw`.
- Advisor: one CC Safety Net block (heredoc in a command group) while writing this brief; remedy used: the Edit tool.
- Lessons: wave-1 workers (P2-US-001, P2-US-002) ran guard-blocked heredoc content from scratch script files (evidence only, no tracked effect). Worker rules tightened at `0a86e9db`. Disclose in PR Lessons.
- Lesson: CI shellcheck glob gap (R3).

## Test resources still alive

None. `docker ps -a --filter name=p2tm`, `docker volume ls --filter name=p2tm`, and `docker images | grep p2tm` were empty after P2-US-009.

# PRD: Destroy safety and host-only brain authority (E7)

Status: DRAFT

## User Stories

### US-001: Typed-name destroy of a brain through agro node destroy

**Description:** As an operator, I want `agro node destroy <brain>` to ask for the typed name so that a mistake keeps the operator history.

**Acceptance Criteria:**

- [ ] On the host, `agro node destroy <brain>` with a terminal prints the brain container and its home volume. Then it asks `Type the brain name \`<brain>\` to destroy it:`. The typed name removes the container with `docker rm -f` and the volume with `docker volume rm`. The command exits 0.
- [ ] A wrong typed name exits 1, prints `aborted — nothing was removed`, and the fake docker records no `rm` and no `volume rm` call.
- [ ] Without a terminal and without `--yes`, `agro node destroy <brain>` exits 1 with the refusal `refusing to destroy \`<brain>\` without a terminal — re-run with --yes to confirm non-interactively`, and the fake docker records no `rm` call.
- [ ] `agro node destroy <brain> --yes` skips the prompt, removes the container and the volume, and exits 0.
- [ ] `agro node destroy <brain> --keep-volume --yes` removes the container, records no `volume rm` call, and exits 0.
- [ ] `agro node destroy <hand> --keep-volume` and `--keep-volume` with `--provider console` or `--provider exedev` exit 1 with `--keep-volume applies only to a docker brain`, and the fake docker records no `rm` call.
- [ ] `agro node destroy <hand>` keeps its yes/no confirmation and its current output.
- [ ] `agro destroy <brain>` keeps its current behavior. `agro destroy` and `agro node destroy` share one typed-name prompt function. `git grep -n "Type the" -- .agro/cli/src ':!*__tests__*'` prints one prompt line for the brain noun.
- [ ] `brainDestroyRefusal` names `agro node destroy <brain>` on the host, not `agro destroy`.
- [ ] The `node` help usage line keeps `agro node destroy <name> [--yes] [--keep-volume]`, and `.agro/cli/src/__tests__/lifecycle.test.ts` passes. The `printDestroyHelp` text in `cli.ts` states that the hands destroy asks for the typed name of a docker brain and takes `--keep-volume` for a docker brain only. The destroy paragraph states the typed-name prompt for a brain and `--keep-volume`. The brain move procedure in the help names `agro node destroy <old> --keep-volume`.
- [ ] `pnpm typecheck` exits 0. `npx vitest run .agro/cli/src/commands/__tests__/hands-docker.test.ts .agro/cli/src/__tests__/destroy.test.ts .agro/cli/src/commands/__tests__/shell-hand.test.ts .agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` exits 0.

### US-002: Host-only brain refusals inside a brain

**Description:** As an operator, I want a brain to refuse brain operations so that only the host holds brain authority (decision 7).

**Acceptance Criteria:**

- [ ] The CLI detects "inside a brain" when both `/etc/mifunetu-contract` and `/var/run/docker.sock` exist. The check reads these paths through the injected `exists` dependency. A registry sandbox without `/etc/mifunetu-contract` is not a brain for this check.
- [ ] Inside a brain, `agro node create --provider docker --name <x> --profile brain` exits 1 with a refusal that names `on the host`. The refusal comes before the `docker version` preflight, and the fake docker records no call.
- [ ] Inside a brain, `agro node create --provider docker --name <x> --docker-socket` exits 1 with the same refusal and records no docker call.
- [ ] Inside a brain, `agro node recreate <hand> --docker-socket` exits 1 with a refusal that names `on the host`, and the fake docker records no call.
- [ ] Inside a brain, `agro node recreate <brain>` exits 1 with a refusal that names `on the host`. The fake docker records only read calls (`inspect`, `ps`, `version`), and no `rename`, `run`, `rm`, or `start` call.
- [ ] Inside a brain, `agro node destroy <brain>` and `agro node destroy <brain> --yes` exit 1 with a refusal that names `on the host`, and the fake docker records no `rm` and no `volume rm` call.
- [ ] Inside a brain, `agro node create` with `--profile hand` or `--profile base`, `agro node recreate <hand>`, and `agro node destroy <hand>` keep their current behavior.
- [ ] On the host (no `/etc/mifunetu-contract`), each command above keeps its current behavior.
- [ ] The `node` help guards paragraph states that only the host creates, recreates to, or destroys a docker brain.
- [ ] `pnpm typecheck` exits 0. `npx vitest run .agro/cli/src/commands/__tests__/hands-docker.test.ts` exits 0.

### US-003: Host recreate of a hand in either mode

**Description:** As an operator, I want the host to recreate a hand of either mode so that each docker hand can graduate (decision 12).

**Acceptance Criteria:**

- [ ] On the host, `agro node recreate <hand>` of a hand with the label `agro.hand.mode=container` exits 0. The new container keeps the label `agro.hand.mode=container`. It runs with `--network agro-hands` and `SANDBOX_NETWORK=agro-hands`, and it publishes no port.
- [ ] On the host, `agro node recreate <hand> --docker-socket` of a container-mode hand exits 0, and the new container mounts `/var/run/docker.sock` and keeps the container mode.
- [ ] On the host, recreate of a host-mode hand keeps its current behavior.
- [ ] Inside a brain in container mode, recreate of a host-mode hand still exits 1. The refusal names the brain mode and adds `or run it from the host`.
- [ ] `exec`, `fetch`, `shell`, and the other verbs keep their mode refusal.
- [ ] The `node` help recreate paragraph states that the host recreates a hand of either mode.
- [ ] `pnpm typecheck` exits 0. `npx vitest run .agro/cli/src/lib/hands/__tests__/docker-provider.test.ts .agro/cli/src/commands/__tests__/hands-docker.test.ts` exits 0.

### US-004: Banner graduation step and changelog

**Description:** As a hand user, I want the banner graduation step to name the host so that the step runs on the host.

**Acceptance Criteria:**

- [ ] In `.devcontainer/mifunetu/tier-banner.sh`, the hand `next:` line reads `agro node recreate <name> --docker-socket (on the host)`.
- [ ] The base and brain `next:` lines do not change.
- [ ] `.agro/scripts/__tests__/tier-banner.test.ts` expects the new hand line. `npx vitest run .agro/scripts/__tests__/tier-banner.test.ts .agro/scripts/__tests__/mifunetu-image.test.ts` exits 0.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` for #1802. The entry states three facts. `agro node destroy` asks for the typed name of a brain and takes `--keep-volume`. The CLI inside a brain refuses each brain create, recreate, and destroy. The host recreates a hand of either mode. The entry has 250 characters or less.

### US-005: Manual review transcript

**Description:** As a reviewer, I want a transcript from the built CLI so that I can see the new behavior without a live brain.

**Acceptance Criteria:**

- [ ] `.agro/tasks/destroy-safety/evidence/manual-review.md` records `pnpm build:harness` with exit 0.
- [ ] The transcript records `node .agro/cli/dist/agro.js node destroy --help` with the usage line and the destroy, guards, and recreate paragraphs.
- [ ] The transcript records `node .agro/cli/dist/agro.js node destroy agro-e7-missing-<random> --keep-volume --yes` with its exit status and output. The name does not exist before the run.
- [ ] The transcript records the banner hand line from `sh`. The run sets `MIFUNETU_ROOT` to a new temp directory that holds `etc/ssh/sshd_config.d/agro.conf`. It passes `SANDBOX_NETWORK=agro-hands` and `SANDBOX_NAME=alpha` inline, with a fake `agro` on `PATH`. The run deletes the temp directory.
- [ ] The transcript records `docker ps -a --filter name=agro-hand- --format '{{.Names}}'` before and after. The two lists are identical. The run creates no container, no volume, and no brain.

### US-006: Live brain capture on the host

**Description:** As the operator, I want a live brain capture on the host so that real Docker proves the E3 create and the E7 destroy.

**Acceptance Criteria:**

- [ ] external: the operator runs the capture on the host after the merge. The checkout is `development` at the merge commit. The build is `pnpm install --frozen-lockfile && pnpm build:harness`. The entry point is `node .agro/cli/dist/agro.js`.
- [ ] external: before the create, `docker info` exits 0 and `docker ps -a --filter name=agro-hand-agro-brain-e7` prints no container.
- [ ] external: `node create --provider docker --name agro-brain-e7 --profile brain` exits 0 and prints `harness: claude`.
- [ ] external: `node list` shows `agro-brain-e7`. `docker exec --user sandbox agro-hand-agro-brain-e7 test -d /home/sandbox/.agro/workspaces/harness` exits 0.
- [ ] external: `node destroy agro-brain-e7` with a wrong typed name exits 1, and `docker ps -a` still shows the container.
- [ ] external: `node destroy agro-brain-e7` with the typed name exits 0. `docker ps -a` shows no `agro-hand-agro-brain-e7`, and `docker volume ls` shows no `agro-hand-agro-brain-e7`.
- [ ] external: the in-brain refusals of US-002 wait for the next release, because the brain runs the pinned released `agro`.
- [ ] external: the capture touches no protected node.

## Summary

E7 closes the destroy-safety epic of `spec-agro.md` and row 5 of `closeout-recommendation.md`. Verified state on `development` at `93ca5e1d`:

- `agro node destroy <brain>` refuses a brain and names `agro destroy` (hands.ts `runDestroy`, docker-provider.ts `brainDestroyRefusal`).
- `agro destroy <brain>` asks for the typed name in `confirmByName` and removes the brain in `destroyBrain` (lifecycle.ts). It refuses inside a sandbox through `runningInsideSandbox`, which detects `/etc/mifunetu-contract`.
- No CLI check stops a brain from creating a brain. `create --profile brain` and `recreate --docker-socket` run inside a brain when the socket is mounted.
- `recreate` refuses a hand of the other mode everywhere, including the host (`mismatched` and `modeRefusal` in docker-provider.ts). The new container takes the caller mode from `ready(true)`.
- The banner hand line says `agro node recreate <name> --docker-socket (on the brain)` (tier-banner.sh).

The approach:

1. `agro node destroy` routes a docker brain to the typed-name prompt of `agro destroy`. One function holds the prompt.
2. One predicate detects a docker brain from `/etc/mifunetu-contract` and `/var/run/docker.sock`. The node verbs refuse the brain operations before any docker write.
3. On the host, `recreate` keeps the mode of the old hand.
4. The banner names the host for the graduation step.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/commands/hands.ts` | `runDestroy`, `runRecreate`, the create parse, `HandsDeps.exists`, `HandsDeps.inContainer`, the help text | Command routing, refusals, help |
| `.agro/cli/src/commands/lifecycle.ts` | `confirmByName`, `destroyBrain`, `runDestroy` | The typed-name prompt and the brain removal |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `brain`, `destroyBrain`, `brainDestroyRefusal`, `recreate`, `mismatched`, `modeRefusal`, `ready` | Brain lookup, removal, recreate mode |
| `.agro/cli/src/lib/execution/detect.ts` | `MIFUNETU_CONTRACT_FILE` | The mifunetu node marker |
| `.devcontainer/mifunetu/tier-banner.sh` | `mifunetu_tier_banner` | The hand graduation step |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | docker node command tests | Destroy, refusal, recreate cases |
| `.agro/cli/src/__tests__/destroy.test.ts` | `agro destroy — a mifunetu brain` | The unchanged `agro destroy` path |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | recreate and mode tests | Host recreate of either mode |
| `.agro/cli/src/commands/__tests__/shell-hand.test.ts` | brain refusal text | The reworded refusal |
| `.agro/scripts/__tests__/tier-banner.test.ts` | the hand line case | The banner text |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node destroy <brain>` | Changed | Asks for the typed name; `--yes` skips; refuses without a terminal |
| `agro node destroy --keep-volume` | Added | Keeps the home volume of a docker brain |
| `agro node create --profile brain`, `--docker-socket` | Changed | Exit 1 inside a brain |
| `agro node recreate --docker-socket`, recreate of a brain | Changed | Exit 1 inside a brain |
| `agro node destroy <brain>` inside a brain | Changed | Exit 1 |
| `agro node recreate` on the host | Changed | Accepts a hand of either mode and keeps its mode |
| Banner hand `next:` line | Changed | `(on the brain)` becomes `(on the host)` |

## Storage

N/A: the change reads container labels and mounts that exist today. It adds no label, file, or schema.

## Architectural Decisions

- Decision 7 (host only). The predicate is `/etc/mifunetu-contract` plus `/var/run/docker.sock`. The banner sets the precedent: it skips a registry sandbox (`/etc/agro/sandbox`) and reads the socket. A registry sandbox keeps its current behavior. The refusal guards against mistakes and is not a boundary (#1756 decision 8).
- "Recreate to a brain" covers `recreate --docker-socket` and the recreate of an existing brain, because both results are a brain. E4 (`recreate --profile`) stays deferred.
- `--keep-volume` (decision 16) applies to a docker brain only. A docker hand destroy keeps its current volume rule. Other nodes refuse the flag.
- `agro destroy <brain>` keeps its behavior for the alias release (E1 decision). Both doors call one prompt function.
- Decision 12. On the host, `recreate` keeps the old mode label and network, so the brain that made the hand still reaches it. Inside a brain, the mode refusal stays.
- The live capture runs on the host, by the operator, after the merge. This session runs in a container, and decision 7 lets only the host create a brain. The brain runs the pinned released `agro`, so the in-brain refusals wait for the next release.
- `docs/lifecycle-commands.md` moves to task 6a (closeout row 6a).

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | typed name, wrong name, no terminal, `--yes`, `--keep-volume`, `--keep-volume` refusals | US-001 |
| `.agro/cli/src/__tests__/destroy.test.ts` | existing brain cases stay green | US-001 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | inside-brain refusals for create, recreate, destroy; hand and base unchanged; host unchanged | US-002 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | host recreate of a container-mode hand, graduate, in-brain mode refusal | US-003 |
| `.agro/scripts/__tests__/tier-banner.test.ts` | hand line names the host | US-004 |

## Design Principles

- One typed-name prompt for a brain, shared by both doors.
- Refuse before the first docker write.
- Keep the old mode on recreate; do not move a hand between networks.
- No comments in tracked code (AGENTS.md non-negotiable 5).
- YAGNI: no `recreate --profile`, no `--keep-volume` for a hand.

## Out of Scope

- E4 `recreate --profile` (deferred in the closeout).
- `docs/lifecycle-commands.md` and the `/agro` skill (task 6a).
- A refusal in a registry sandbox.
- The removal of the `agro destroy` alias (decision 14).
- Console brain destroy (decision 10, console team).

## Open Questions

None. The advisor recorded these recommendations as the answers under the operator approval in brief section 13:

1. Brain predicate: `/etc/mifunetu-contract` plus `/var/run/docker.sock` (decision 7 as written).
2. Recreate scope inside a brain: refuse `--docker-socket` and the recreate of a brain.
3. `--keep-volume`: a docker brain only.
4. Host recreate: keep the old mode.
5. Live capture: the operator runs the capture on the host after the merge (US-006, external). The advisor stops and reports before the capture, because the capture needs a live resource and a host action.

## Acceptance Criteria

- [ ] `pnpm typecheck`, `pnpm build:harness`, and `npx vitest run` exit 0, except the baseline failures in `evidence/baseline.md`.
- [ ] Each story US-001 to US-005 has `passes: true` in `prd.json`.
- [ ] CI: Harness and CI: Sandbox Boot Guard pass on the PR head.
- [ ] The run creates no container, volume, or brain, and touches no protected node.
- [ ] external: the operator records the US-006 capture on the host.

## Lessons

1. The plan read criterion 10 of US-001 from the main checkout, which was behind `origin/development`. The usage line already read `<name>`. Evidence: `lifecycle.test.ts:775` failed at `539055c2`. Outcome: fixed in this PR (amended plan `7f5563ef`, repair `c137a438`). Ground a plan on the task worktree, not on the main checkout.
2. The plan command `git grep "Type the" .agro/cli/src -- ':!...'` fails, because git reads a path before `--` as a revision. Outcome: fixed in this PR (amended plan).
3. Review F1: `agro node destroy <brain>` removed a brain from inside a registry sandbox that holds the Docker socket. The refusal keyed only on `/etc/mifunetu-contract`. Outcome: fixed in this PR (`42a6d512`). The refusal now covers any container, as `agro destroy` does.
4. Review F2: the help did not say that a brain destroy removes a moved `<old>_workspace` home volume. Outcome: fixed in this PR (`42a6d512`).
5. Review F3 and the second review pass: `agro node destroy <brain> --yes` on the host skips the typed name. The `/agro` skill tells agents to pass `--yes` for cleanup (`.agro/skills/agro/references/node.md:213`). Outcome: dropped. The operator chose the spec rule (safety table: `--yes` skips the prompt). Task 6a adds a brain warning to the cleanup step of the skill.
6. The refusal text says "inside a brain" when a registry sandbox refuses the destroy. Outcome: dropped. The command and the remedy (`on the host`) are correct, and the change is wording only.
7. `agro node destroy --help` prints the alias help from `cli.ts`. The destroy, guards, and recreate paragraphs are in `agro node --help`. The US-005 transcript records both. Outcome: dropped. The alias ends in the next release (decision 14).
8. On the host, a recreated container-mode hand shows no SSH address, because the host does not resolve names on the `agro-hands` network. The brain that made the hand reaches it. Outcome: dropped. The host keeps the mode by design (decision 12).
9. CC Safety Net blocked one advisor command that ran the plan converter through a variable path (`analysis.dynamic-shell-source`). The advisor ran the converter by its literal path, which is the named remedy. Outcome: disclosed. No other guard block occurred.
10. The live capture (US-006) needs a live resource and a host action, so the operator runs it on the host after the merge. The brain runs the pinned released `agro`, so the in-brain refusals of US-002 wait for the next release. Outcome: external.
11. `npx vitest run` fails only the known flakes: `slack-lock` US-009 signal and lock cases, and the `bundle-identity` clipboard test on port 3500. Outcome: dropped.

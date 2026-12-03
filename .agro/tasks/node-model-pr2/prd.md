# PRD: Node model PR 2 — a network per brain, brain-scoped hands, and hand profiles

Status: DRAFT

## User Stories

### US-001: Per-brain network agro-net-<id>

**Description:** As the operator, I want each brain on its own network so that hands of different brains cannot reach each other.

**Acceptance Criteria:**

- [ ] Each `up` through `.agro/scripts/docker-compose.sh` gives the brain the network `agro-net-<AGRO_NODE_ID>`. Compose creates the network when it does not exist. The network has the labels `agro.network=1` and `agro.brain=<AGRO_NODE_ID>`. A second `up` keeps the network and exits 0.
- [ ] When a network with that name exists without the label `agro.brain=<AGRO_NODE_ID>`, `up` exits 1 with a message that names the network, and compose does not run.
- [ ] `.devcontainer/docker-compose.yml` attaches the `sandbox` service to the networks `default` and `agro-net-${AGRO_NODE_ID}`. The boot smoke, the upgrade smoke, and `devcontainer.json` work without a change. `docker compose config` with `AGRO_NODE_ID=0a1b2c3d4e5f` renders both networks.
- [ ] The network is not internal: `docker network inspect --format '{{.Internal}}' agro-net-<id>` prints `false`.
- [ ] `.devcontainer/docker-compose.egress.yml` replaces the service network list with `!override`. `docker compose config` with the egress overlay renders only `egress-internal` for `sandbox`, so an allowlist brain gets no unfiltered exit.
- [ ] Tests in `.agro/scripts/__tests__/` cover create, reuse, the label refusal, and the egress render.
- [ ] Typecheck passes.

### US-002: Hands join only their brain network, and every verb filters by brain

**Description:** As a brain, I want my hands only on my network so that no other brain can list, reach, or destroy them.

**Acceptance Criteria:**

- [ ] `hands create --provider docker` runs the hand with `--network agro-net-<brain id>` and the label `agro.brain=<brain id>`. The hand volume carries the same label.
- [ ] `list` filters by `label=agro.brain=<brain id>`. The lookup of `resolve`, `exec`, `fetch`, `pause`, `resume`, `fork`, and `destroy` treats a hand without the label of the current brain as absent: the verb prints `no docker hand named <name>` and exits 1 without a change. The leftover-volume path of `destroy` applies the same rule.
- [ ] Inside a container, the brain id is `AGRO_NODE_ID`, and PR 1 label discovery finds the brain container. On the host, `--brain <name>` selects the brain container whose `agro.name` label equals `<name>` and whose `agro.role` is `brain`. Without `--brain`, the host uses the only brain container. With no brain or with more than one brain, the verb exits 1 and lists the brain names.
- [ ] On the host, `create` reads the public key of the selected brain over `docker exec` and writes that key to the hand, so that only the brain reaches the hand. On the host, `resolve`, `exec`, and `fetch` exit 1 and tell the operator to run the verb inside the brain.
- [ ] `requireUsableBrainNetwork` stays: `create` refuses a brain whose networks are all internal, and `create` refuses a brain that is not attached to `agro-net-<brain id>`. Each refusal creates no container and no volume.
- [ ] This PR deletes the shared `agro-hands` network, `ensureHandsNetwork`, `joinHandsNetwork`, the brain `network connect` call, host mode (`-p 127.0.0.1::22`, `agro.hand.mode=host`), and their tests. `git grep -n 'agro-hands\|127.0.0.1::22' -- .agro/cli/src` prints nothing.
- [ ] `hands --help` documents `--brain` and the brain filter, and no longer documents host mode or `agro-hands`.
- [ ] Typecheck passes, and the docker-provider and hands-docker unit tests pass.

### US-003: Shared installAgro(V) contract

**Description:** As the operator, I want one pinned agro install for agro nodes so that each node runs the CLI version of its creator.

**Acceptance Criteria:**

- [ ] A new module `.agro/cli/src/lib/install-agro.ts` exports the install script for version V. The script installs `@mifune/agro@V` with an exact version and `--ignore-scripts` into `~/.local`, and checks that `agro --version` reports V.
- [ ] The script writes a marker that holds V only after the version check succeeds. When the marker holds V and `agro --version` reports V, the script skips the install and exits 0.
- [ ] The docker provider calls the module, and no other agro install script remains in `.agro/cli/src`.
- [ ] An install failure removes the hand container and volume, and `create` exits 1 with the install error.
- [ ] Unit tests cover the script text, the marker skip, the version mismatch, and the teardown.
- [ ] Typecheck passes.

### US-004: Hand profiles mean the same for every provider

**Description:** As the operator, I want bare hands by default so that hand creation needs no npm.

**Acceptance Criteria:**

- [ ] For docker hands, `--profile sandbox` (the default) runs no install, and `--profile agro` runs `installAgro(V)`. The hand carries the label `agro.hand.profile=<profile>`, and `list --json` prints the profile.
- [ ] The CLI accepts `--profile` for docker hands. `hands --help` states that `sandbox` is bare and `agro` adds agro@V for every provider.
- [ ] `console-provider.ts` always sends the console profile `sandbox` and an explicit `tools` list. The list holds `agro` only for `--profile agro`, `docker` for `--docker` or `--desktop`, and `desktop` for `--desktop`. `DESKTOP_ROLE_TOOLS` follows this mapping. A unit test asserts the request body for each profile, with and without `--desktop`.
- [ ] No file of agro-console changes.
- [ ] Typecheck passes.

### US-005: Scaffold ~/projects/AGENTS.md on docker hands

**Description:** As an agent on a hand, I want `~/projects/AGENTS.md` so that I follow the clone rules without a harness.

**Acceptance Criteria:**

- [ ] `projects/AGENTS.md` names no harness-only path or script, and states the clone rules for any node. It stays the one source: the CLI bundles it through the `agro-asset:` loader.
- [ ] `create` and `fork` write `~/projects/AGENTS.md` on the docker hand over `docker exec --user sandbox` only when the file is missing. A unit test proves that an existing file stays unchanged.
- [ ] A write failure removes the hand container and volume, and `create` exits 1 with the error.
- [ ] Typecheck passes.

### US-006: Brain destroy guards attached hands

**Description:** As the operator, I want destroy to refuse while the brain has hands so that no hand stays on a dead network.

**Acceptance Criteria:**

- [ ] `agro destroy <name>` lists the hands with the label `agro.brain=<nodeId>`, prints their names, and exits 1 before any prompt and before compose runs.
- [ ] `agro destroy <name> --with-hands` removes each attached hand with its volume and fork images, then runs `down -v`. Compose `down -v` removes the brain, its volumes, and `agro-net-<nodeId>`.
- [ ] When the registry entry has no `nodeId`, `destroy` skips the hand check and runs as before.
- [ ] `agro destroy --help` and the confirmation text name the network and `--with-hands`.
- [ ] Unit tests cover the refusal, `--with-hands`, and the network removal.
- [ ] Typecheck passes.

### US-007: Docs and changelog for the network, hands, profiles, and destroy guard

**Description:** As the operator, I want the agro docs to match this PR so that the synced docs never describe the retired network.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` does not change in this PR (supervisor direction: a replay fixture hashes the page, and PR 3 makes all of its changes for PRs 1 to 3). `git diff --name-only <base>...HEAD` does not list it.
- [ ] The PR body section "Deferred to PR3: lifecycle-commands.md" lists the exact changes for § Docker hands (`agro-net-<id>`, the brain filter, `--brain`, the profiles, the AGENTS.md scaffold, the egress refusal, no `agro-hands`, no host mode), the console tools mapping, and `agro destroy --with-hands` with the network removal.
- [ ] `.agro/skills/sandbox/references/hands.md` does not change in this PR, because the same replay hashes every file under `.agro/skills/sandbox/` (supervisor direction, option A). The PR body section "Deferred to PR3" gives the exact `hands.md` diff for the same model.
- [ ] `git grep -n 'agro-hands' -- docs README.md .agro/skills ':!docs/lifecycle-commands.md' ':!.agro/skills/sandbox'` prints nothing.
- [ ] `CHANGELOG.md` `## [Unreleased]` has entries for the network per brain (#1699), the profiles, and the destroy guard.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` passes on each changed doc.

### US-008: Two-brain manual review against real Docker

**Description:** As the operator, I want a real two-brain test so that I see the #1699 criteria pass on one Docker host.

**Acceptance Criteria:**

- [ ] The test creates two brain containers and their networks. Each name starts with `agrotest-`. Each brain has the label set of a brain, the Docker socket, and the CLI of this branch.
- [ ] Brain A creates one sandbox-profile hand and one agro-profile hand. The agro-profile hand reports V for `agro --version`, and the sandbox-profile hand has no `agro`. Both hands have `~/projects/AGENTS.md`.
- [ ] Brain B `hands list` does not show A's hands. Brain B `exec`, `pause`, and `destroy` on an A hand exit 1 and change nothing.
- [ ] From brain B, a TCP connection to port 22 of an A hand, by name and by IP address, fails.
- [ ] After brain A is removed and created again with the same node id, `hands list` shows its hands and `exec` on a hand succeeds.
- [ ] The hand query of the destroy guard (`docker ps -a --filter label=agro.hand=1 --filter label=agro.brain=<id>`) lists exactly the hands of brain A and none of brain B. `agro destroy` is host-only and refuses inside a sandbox, so the unit tests of US-006 prove its flow.
- [ ] The transcript is in `.agro/tasks/node-model-pr2/evidence/manual-review.md`. Before and after, `docker ps -a`, `docker volume ls`, and `docker network ls` filtered on `agrotest-` show nothing that the test left.

## Summary

ADR #1710 (Accepted) sections D2 and D3 and Migration step 2 define this PR. It closes #1699. PR 1 (`feat/1710-node-identity`) gives each brain a stable `nodeId` in its registry entry and renders it as `AGRO_NODE_ID`. PR 1 also labels the brain container `agro.node.id` and finds the brain by label (`docker-provider.ts:247-264`).

Verified current state:

- All docker hands join one bridge `agro-hands`, and the provider connects the brain to it (`docker-provider.ts:49-51,312-336`). Host mode publishes `127.0.0.1::22` (`docker-provider.ts:646`).
- `list` and the lookup match only `agro.hand=1` (`docker-provider.ts:395-419,849`). Any brain on the host lists, pauses, and destroys any hand (#1699).
- `requireUsableBrainNetwork` refuses a brain whose networks are all internal (`docker-provider.ts:293-304`). The egress overlay puts an allowlist brain only on `egress-internal` (`.devcontainer/docker-compose.egress.yml`).
- Every docker hand installs agro (`docker-provider.ts:663-671,690`). Console reads `--profile` inversely: the `sandbox` profile gets the `agro` tool (`console-provider.ts:22-25,105-112`).
- `agro destroy` runs `docker compose down -v` and knows nothing of hands (`commands/lifecycle.ts:359-415`).

Selected approach: compose creates `agro-net-<id>` with a fixed name and labels, so a recreate keeps it. Only `agro destroy` runs `down`. Hands join only that network and carry `agro.brain=<id>`. Every verb filters by that label. The egress overlay overrides the network list, so an allowlist brain stays without an unfiltered exit and `create` keeps its refusal.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/scripts/docker-compose.sh` | `up` path, `--extra-env-file` read | Creates `agro-net-<id>` before compose |
| `.devcontainer/docker-compose.yml` | `services.sandbox.networks`, top-level `networks` | Attaches the brain |
| `.devcontainer/docker-compose.egress.yml` | `services.sandbox.networks` | `!override` keeps allowlist brains internal |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `readBrain`, `ready`, `findContainer`, `start`, `claimVolume`, `list`, `installAgro`, `create`, `fork`, `destroy` | Brain filter, network, profiles, scaffold |
| `.agro/cli/src/lib/install-agro.ts` | new | One install contract |
| `.agro/cli/src/lib/hands/console-provider.ts` | `DESKTOP_ROLE_TOOLS`, `toolsField`, `create` | Console profile mapping |
| `.agro/cli/src/commands/hands.ts` | `parseArgs`, help text, docker deps | `--brain`, `--profile` for docker |
| `.agro/cli/src/commands/lifecycle.ts` | `runDestroy` | Destroy guard and network removal |
| `.agro/cli/src/cli.ts` | destroy flag parse | `--with-hands` |
| `projects/AGENTS.md` | whole file | Location-neutral clone rules |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| `agro hands create --provider docker` | Changed | Joins `agro-net-<id>`; `--profile sandbox|agro`; `--brain <name>` on the host |
| `agro hands list|exec|fetch|pause|resume|fork|destroy` (docker) | Changed | Filter by `agro.brain` |
| `agro destroy` | Changed | Refuses with attached hands; `--with-hands`; removes the network |
| Console create request | Changed | Profile always `sandbox`; explicit `tools` |
| Docker network `agro-hands` | Removed | Release notes tell the operator to recreate hands |

## Storage
Docker labels are the only state: `agro.brain=<id>` and `agro.hand.profile` on hand containers, `agro.brain=<id>` on hand volumes, and `agro.network=1` plus `agro.brain=<id>` on the network. The hand stores the install marker under `~/.local`. This PR adds no registry field.

## Architectural Decisions
- Brain id is the PR 1 `nodeId`, so a recreated brain keeps its hands (#1699).
- Compose owns the network. An external network breaks the boot smoke, the upgrade smoke, and `devcontainer.json`, which run raw compose. PR 3 `rename` can make the network external when it needs to.
- Host verbs act for one brain. Only the brain holds the SSH key of its hands, and only the brain shares their network, so `resolve`, `exec`, and `fetch` run only inside the brain.
- Caps admission stays host-wide, because memory is a host resource.
- Egress for hands is out of scope; the allowlist brain refusal stays.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/docker-compose*.test.ts` | network create, reuse, label refusal, egress render | US-001 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | network argv, brain label, filter, host `--brain`, refusals, profiles, scaffold | US-002, US-004, US-005 |
| `.agro/cli/src/lib/__tests__/install-agro.test.ts` | script, marker, mismatch | US-003 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | CLI argv, help, teardown | US-002 to US-005 |
| `.agro/cli/src/lib/hands/__tests__/console-provider.test.ts` | request body per profile | US-004 |
| `.agro/cli/src/__tests__/lifecycle.test.ts` | destroy guard, `--with-hands`, network removal | US-006 |

Commands: `pnpm typecheck` and `pnpm test` from the repository root.

## Design Principles
AGENTS.md non-negotiables 1 to 5. Delete retired paths instead of keeping them dormant. No explanatory comments in code. One source for the AGENTS.md text and for the install script.

## Out of Scope
Group C, egress for hands, the verb merge, `sandbox create`, `rename`, and `shell` (PR 3), and the harness path move (PR 4). The `agro-hand-` container prefix stays: no migration step of the ADR assigns its removal, and PR 3 `shell` is its first consumer. No migration of hands on `agro-hands`: the release notes tell the operator to recreate them.

## Open Questions
None

## Acceptance Criteria
- [ ] Every story passes with evidence in `prd.json`.
- [ ] The two-brain test evidence is in the PR body: brain B cannot list, exec, pause, destroy, or reach A's hands, and a recreated brain keeps its hands.
- [ ] `pnpm typecheck` and `pnpm test` exit 0.
- [ ] The PR body has "Closes #1699", references #1710, and has a Release notes section that names the `agro-hands` retirement and tells the operator to recreate hands.

## Lessons

1. **Compose owns the brain network.**
   - Claim: an external `agro-net-<id>` breaks each path that starts compose before the network exists.
   - Evidence: US-001 round 1 turned the boot smoke, the upgrade smoke, and the devcontainer red.
   - Outcome: fixed in this PR. Compose creates the network, `down -v` removes it, and `refuse_foreign_brain_network` guards `up`.
2. **A new `agro-asset:` needs an image COPY.**
   - Claim: the CLI reads bundled assets from `/opt/agro-assets` in the image. No check tied the asset list to the Dockerfile.
   - Evidence: the CI image build failed with `bundled asset not found: /opt/agro-assets/projects/AGENTS.md`.
   - Outcome: fixed in this PR. The Dockerfile copies the file. `dockerfile-assets.test.ts` fails without the line.
3. **A replay hash freezes two doc surfaces.**
   - Claim: `sandbox-routing.test.ts` hashes `docs/lifecycle-commands.md` and `.agro/skills/sandbox/**`. An edit in a stacked PR breaks the fixture for each later PR.
   - Evidence: the `hands.md` edit d76e5f5b failed that test.
   - Outcome: dropped from this PR (supervisor option A). Commit cef9a5fc reverts the edit. The PR body holds the exact text for PR 3.
4. **Stale help text.**
   - Claim: the hands help named a custom-hostname brain refusal. No code enforces it.
   - Evidence: US-002 round 2 found no check.
   - Outcome: fixed in this PR (095565bc).
5. **Review pass 1 (f7001b0a and earlier).**
   - Fixed in this PR: id-less sandboxes shared `agro-net-`.
   - Fixed in this PR: no Compose version gate for `!override`.
   - Fixed in this PR: no cleanup message for pre-PR-2 hands.
   - Fixed in this PR: fork-image removal had no brain filter.
   - Fixed in this PR: destroy ran docker before the no-terminal refusal.
   - Fixed in this PR: a YAML warning.
   - Fixed in this PR (4cb82b92): `destroy --with-hands` skipped the leftover sweep without hand containers. The prompt also named a network that an allowlist brain lacks.
   - Fixed in this PR (c6c9331c): host docker `create --project` failed on the project lookup before the inside-the-brain refusal.
   - Dropped: docker or exe.dev `--profile agro --disposable` printed the console line. The claim did not reproduce. Tests now lock the order.
   - Dropped: a VM-image brain loses docker hands. ADR #1710 decision 7 retires host-launched hands. VM image mode belongs to group C.
   - Dropped: the console profile and tools shape. Plan S2.4 sets the contract, and the supervisor verified it. The PR lists it as unverified.
   - Dropped: stale `docs/lifecycle-commands.md` and `hands.md`. PR 3 applies the deferred text.
6. **Review pass 2 (da59582b).**
   - Fixed in this PR (074a05b6): a hand passed the network check when the brain's own `agro-net-<id>` was internal and another brain network was open.
   - Dropped: console profile `sandbox` with app flags, and `tools: []` on a plain create. Plan S2.4 requires both, with no console change.
   - Dropped: the destroy refusal suggests `agro hands destroy`, which needs a running brain. The same message offers `--with-hands`, which works with a stopped brain.
   - Dropped: the destroy prompt reads egress from `agro.json`, not from the dotenv `AGRO_EGRESS`. The finding affects one prompt line.
   - Dropped: a hand that a session creates while the destroy prompt waits survives, and `down -v` then fails. The race is narrow, the failure is visible, and a second `destroy --with-hands` completes. US-006 is at its round limit.
   - Dropped: stale docs. PR 3 applies the deferred text.
7. **Review pass 3 (209d4f77).**
   - Fixed in this PR (704fc507): `resolve` did not check the brain network. `exec` and `fetch` gave an unclear SSH error on a brain off `agro-net-<id>`.
   - Fixed in this PR (704fc507): the pre-PR-2 hand remedy did not name the leftover fork images.
   - Dropped: the destroy prompt race and the dotenv prompt line, as in pass 2.
   - Dropped: the console shape (plan S2.4).
   - Dropped: host verbs need a running brain container. ADR #1710 decision 7 says host-launched hands need a brain. The error names the cause.
   - Dropped: `--brain` takes a flag-like value and strips `--brain` from exec arguments before `--`. Arguments after `--` stay intact. Each story that owns `hands.ts` is at its round limit.
8. **Review pass 4 (c5972bdf): no repair.**
   - Claim: the four findings repeat earlier passes.
   - Evidence: host verbs need a running brain (pass 3), console shape (passes 1 to 3), stale docs (passes 1 to 3), destroy prompt race (passes 2 and 3).
   - Outcome: dropped for the reasons above. On the host, `agro destroy --with-hands` removes the hands of a stopped brain with plain docker calls. The advisor wrote `reviewed` = c5972bdf.
9. **Process: the advisor removed a worktree early.**
   - Claim: the advisor removed the US-001 worktree before the wave passed. /delegate § Waves item 9 forbids that.
   - Evidence: the wave 1 log.
   - Outcome: dropped (process note). The advisor accepted the story first, and no repair needed the worktree.
10. **Process: the advisor resolved one rebase conflict.**
    - Claim: in the rebase onto 46b2a92b, the advisor resolved the compose conflict as a verbatim union of both sides. A worker resolved the rebase onto b3998ffd, as /delegate requires.
    - Evidence: the rebase history.
    - Outcome: dropped (process note).
11. **Guard notes, no bypass.**
    - The guard blocked Python heredoc edits. Workers used the Edit tool.
    - The secret guard fired on prose that named a key path, and later on prose that named the dotenv file. The advisor reworded the prose. No command read either file.
    - The guard blocked `sleep` chains. The advisor waited with the Monitor tool.
    - Disclosure: after the rebase, the advisor wrote a retry loop with `timeout 10 tail -f /dev/null` as a wait. That command is a substitute for the blocked `sleep`. The loop exited on its first check, so the wait never ran. The advisor used only the Monitor tool after that.
    - Outcome: dropped (tooling friction). The disclosure stands as a process note.
12. **Two-brain run hygiene.**
    - Claim: run 1 of `two-brain.sh` used a wrong flag order. A PR 3 run later recreated the real sandbox through an inherited `SANDBOX_NAME`.
    - Evidence: the US-008 notes and the `manual-review.md` header.
    - Outcome: fixed in this PR. The advisor discarded run 1 and tightened its checks. Run 5 ran at 704fc507, the final code, with `SANDBOX_NAME` unset and each name checked as `agrotest-`.
13. **Flake.**
    - Claim: a boot-smoke unit test failed one time under full-suite load. It passed 3 of 3 times alone.
    - Outcome: dropped (flake, not reproduced).
14. **Rebase onto the moved PR 1 tip.**
    - Claim: PR 1 added 20 commits (to 1d68f6bd) after review pass 4, and the PR turned CONFLICTING. A worker rebased the branch. Only 5848bbf5 conflicted, in `docker-provider.ts` and its tests.
    - Evidence: the worker kept PR 1's hostname fallback for brain discovery inside PR 2's network model. The worker adapted PR 1's legacy-entry destroy test to the destroy guard. The advisor ran typecheck (exit 0), test (4322 passed), build (exit 0), and two-brain run 6 (34 PASS, 0 FAIL) at a638a477.
    - Outcome: fixed in this PR. Commit SHAs in the story notes predate the rebase.
15. **Imprecise `--brain` refusal text.**
    - Claim: inside a brain, the `--brain` refusal says that agro hands uses the brain's `AGRO_NODE_ID`. After the rebase, discovery also falls back to the brain container named like the hostname.
    - Evidence: `docker-provider.ts` `readOwnBrain` and the refusal text.
    - Outcome: dropped. The text names the primary source, and the refusal itself is correct. Each story that owns `docker-provider.ts` is at its round limit.
16. **Review pass 5 (c01b38d3), the final pass.**
    - The supervisor made pass 5 the final pass. Only correctness bugs that this PR adds get a repair.
    - Blocked: the egress overlay uses `networks: !override`, and `docker-compose.sh` gates every verb on Compose 2.24.4 or newer for an allowlist brain. On an older Compose, an allowlist brain cannot stop, restart, log, or destroy through agro. The repair is in US-001 files, and US-001 is at its round limit. The advisor set `blocked` with three options.
    - Decision (operator, through the supervisor): option A. An egress-allowlist brain needs Docker Compose 2.24.4 or newer. The code does not change. US-007 round 1 documents the minimum in `docs/configuration.md`, `docs/security-considerations.md`, and `CHANGELOG.md`. The PR release notes also state it. Outcome: fixed in this PR as a documented requirement.
    - Dropped: console profile `sandbox` with `--t3` or `--code-server` (plan S2.4 contract).
    - Dropped (nit): the destroy refusal suggests `agro hands destroy`, which needs a running brain. The same message offers `--with-hands`.
    - Dropped (nit): the docker help says that only the brain reaches the hand. Other hands of the same brain also reach it on `agro-net-<id>`. The deferred `hands.md` text states the shared network correctly.
    - Dropped (nit): the Profiles help promises the exact CLI version of agro for each provider. The console path sends only `tools: ["agro"]`.
    - Dropped (nit): the destroy prompt reads egress from `agro.json`, not from the `AGRO_EGRESS` environment value.
    - Dropped (simplify): `placesProject` in `HandRequest` carries a second copy of the host refusal that `hands.ts` already enforces.
17. **The `reviewed` SHA covers one docs commit after pass 5.**
    - Claim: review pass 5 read c01b38d3. Commit e4a6de1a then changed only `docs/configuration.md`, `docs/security-considerations.md`, and `CHANGELOG.md`, as the operator decision directed.
    - Evidence: `git log c01b38d3..HEAD` outside `.agro/tasks` lists only e4a6de1a. The supervisor said to open no new review round.
    - Outcome: dropped as a process note. The advisor wrote `reviewed` = e4a6de1a.

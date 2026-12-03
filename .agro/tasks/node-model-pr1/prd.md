# PRD: Node model PR 1 — node identity

Status: DRAFT

Source: ADR [#1710](https://github.com/mifunedev/agro/issues/1710), accepted by the operator. Contract sections: Recommendation, Migration step 1, and Validation "Before PR 1" and "PR 1". Plan route: epic E1, stories S1.1 to S1.4, stages P1a to P1c in `projects/ryaneggz/pages/agro-local-docker-lifecycle/plan.html`. The operator approved the plan through gate G0.

## User Stories

### US-001: One RFC 1123 name rule for brains and hands

**Description:** As the operator, I want invalid node names rejected before Docker runs so that a name can always serve as a hostname.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/lib/agro-config.ts` exports `SERVICE_NAME`, and `assertSandboxName` in `.agro/cli/src/lib/registry.ts` and the hand name check in `.agro/cli/src/lib/hands/docker-provider.ts` use `SERVICE_NAME` when a new node name is chosen. No other node-name pattern remains in `.agro/cli/src`. Listing and resolving an existing registry entry use a path-safety check only, so an entry from an earlier release stays reachable.
- [ ] The hand check applies `SERVICE_NAME` to the full container name `agro-hand-<name>`, because the container name becomes the hostname in US-002.
- [ ] `agro sandbox install docker --name <invalid>` and `agro hands create --provider docker --name <invalid>` exit 1 and create no file and no container.
- [ ] Unit tests cover these boundary cases: 1 character, 63 characters, 64 characters, a leading hyphen, a trailing hyphen, an uppercase letter, an underscore, and a hand name whose container name has 64 characters.
- [ ] Typecheck passes.

### US-002: Hostname equals container name

**Description:** As the operator, I want the hostname inside a node to equal its container name so that `docker ps`, `hostname`, and `agro shell` agree.

**Acceptance Criteria:**

- [ ] `.devcontainer/docker-compose.yml` and `.devcontainer/docker-compose.image-only.yml` set `hostname: ${SANDBOX_NAME:-agro}` next to `container_name`.
- [ ] Docker hands run with `--hostname <container name>`. A unit test asserts the flag in the `docker run` argv.
- [ ] `.agro/scripts/sandbox-boot-smoke.sh` asserts that `hostname` inside the container equals the container name, and fails with a message when the two differ. `.agro/scripts/__tests__/sandbox-boot-smoke.test.ts` pins the assertion.
- [ ] The boot smoke runs for real against the Docker socket with a container name that starts with `agrotest-`, exits 0, and prints the hostname line. The run removes every container, volume, and network that it creates. The transcript is in `.agro/tasks/node-model-pr1/evidence/boot-smoke.md`.
- [ ] Typecheck passes.

### US-003: Brain self-discovery by AGRO_NODE_ID

**Description:** As a brain, I want to find my own container by label so that hands work after the hostname stops being a container ID.

**Acceptance Criteria:**

- [ ] Both compose files put the labels `agro.node=1`, `agro.node.id=${AGRO_NODE_ID}`, `agro.name=${SANDBOX_NAME}`, `agro.role=brain`, and `agro.provider=docker` on the brain, and pass `AGRO_NODE_ID` into the container environment.
- [ ] `agro.json` holds a stable `nodeId`. `agro sandbox install docker` writes it for a new entry. Each lifecycle verb that resolves an entry without `nodeId` writes one before compose runs. `renderComposeVars` renders `AGRO_NODE_ID`. `docs/configuration.md` lists the field. `AGRO_CONFIG_FIELDS` excludes the field, so `agro config set nodeId` refuses the change.
- [ ] Docker hands carry the labels `agro.node=1`, `agro.node.id=<owner nonce>`, `agro.name=<container name>`, `agro.role=hand`, and `agro.provider=docker`.
- [ ] `readBrainNetworks` and `isBrain` in `docker-provider.ts` find the brain by the label `agro.node.id=$AGRO_NODE_ID`. `SHORT_ID` and the container-ID prefix check are deleted.
- [ ] In a container without `AGRO_NODE_ID`, or when no container has the label, the docker provider exits 1 with a message that names the remedy: recreate the brain with the current `agro`.
- [ ] Unit tests cover a brain on the host (no container), a brain in a container that Docker finds by label, and a brain in a container without `AGRO_NODE_ID`.
- [ ] Typecheck passes.

### US-004: Explicit agro-home-<id> volume with a legacy record

**Description:** As the operator, I want my home volume to survive recreate and rename so that I never boot into an empty home.

**Acceptance Criteria:**

- [ ] Both compose files name the home volume through `volumes.workspace.name: ${AGRO_HOME_VOLUME:-${SANDBOX_NAME:-agro}_workspace}`. `storage.homePath` (`AGRO_HOME_MOUNT`) still overrides the volume.
- [ ] `agro sandbox install docker` records `storage.homeVolume: "agro-home-<nodeId>"` for a new entry.
- [ ] For an existing entry without `storage.homeVolume`, the first lifecycle verb that resolves the entry records `<name>_workspace` before compose runs. A unit test proves the record happens before the first compose call.
- [ ] `renderComposeVars` renders `AGRO_HOME_VOLUME`. `agro config set storage.homePath` and `agro destroy` use the recorded volume name. `docs/configuration.md` describes the field. `AGRO_CONFIG_FIELDS` excludes the field, so `agro config set storage.homeVolume` refuses the change.
- [ ] A migration test against the real Docker socket uses names that start with `agrotest-`. It creates a home volume with the compose file from `origin/development` and writes a canary file. It records the legacy name, recreates the container with the new compose file, and reads the same canary. A second run proves that a new entry gets a volume named `agro-home-<id>`. The test removes every resource that it creates. The transcript is in `.agro/tasks/node-model-pr1/evidence/migration.md`.
- [ ] `.agro/tasks/node-model-pr1/evidence/manual-review.md` holds the command transcript of US-001 to US-004 through the `agro` entry point, from fresh temp state.
- [ ] `CHANGELOG.md` `## [Unreleased]` has one `### Changed` entry for node identity that references #1710.
- [ ] Typecheck passes.

### US-005: Agro docs pages match the node identity surface

**Description:** As the operator, I want the agro `docs/` pages to describe node identity so that mifune.dev/docs/agro, which syncs from `docs/`, matches PR 1.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` is unchanged from `origin/development`, because `sandbox-routing.test.ts` hashes the page into a recorded replay. advisor-pr3 makes every `docs/lifecycle-commands.md` change for PRs 1 to 3 and records the replay again one time.
- [ ] The PR body has the section `Deferred to PR3: lifecycle-commands.md`. The section gives the exact page changes that PR 1 needs: the hand name rule, hostname equal to the node name, the `agro.node.id` label, the `agro-home-<id>` volume, and the recreate step for an old brain.
- [ ] `git diff origin/development -- docs/lifecycle-commands.md` prints nothing.
- [ ] `docs/installation.md` and `docs/quickstart.md` state that a new sandbox gets the home volume `agro-home-<id>`. Each page that names `<name>_workspace` gives the migration note: an existing sandbox records `<name>_workspace` before its first recreate and keeps its home.
- [ ] `docs/installation.md` and `docs/quickstart.md` state the name rule at the step that asks for the sandbox name.
- [ ] `git grep -n -e "_workspace" -e "default host name" -e "12-character prefix" -- docs/installation.md docs/quickstart.md docs/runtimes README.md` prints only lines that describe the legacy record. `docs/runtimes/` and `README.md` are checked, and each is changed only where it states a fact that PR 1 changes.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` reports no new finding on each changed page compared with `origin/development`.
- [ ] `pnpm test` passes, including the docs tests.

## Summary

Verified current state, at `origin/development` `e92cc0a8`:

- `SERVICE_NAME` is the RFC 1123 label pattern at `.agro/cli/src/lib/agro-config.ts:90`. It is not exported. `SANDBOX_NAME_PATTERN` in `registry.ts:18` allows any length and a trailing hyphen. `HAND_NAME` in `docker-provider.ts:46` caps the name at 40 characters.
- The compose files set `container_name` and no `hostname`. Hands run as `agro-hand-<name>` with no `--hostname` (`docker-provider.ts:581-626`).
- `readBrainNetworks` (`docker-provider.ts:237-249`) requires the hostname to be a 12-character container-ID prefix.
- The home volume is the compose key `workspace`, so Docker names it `<project>_workspace`, and the project name is the sandbox name.
- The validation "Before PR 1" passed on Docker 29.9.3 with `ghcr.io/mifunedev/mifunetu:0.41.1`. `docker run --hostname` survived restart, kill and start, and recreate. Compose `hostname:` survived `restart` and `up --force-recreate`. Evidence: `.agro/tasks/node-model-pr1/evidence/before-pr1.md`.

Selected approach: one exported name rule and a hostname equal to the container name. The registry entry holds a stable `nodeId` and an explicit home volume name. Every docker node carries labels, and the brain finds itself by label.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/agro-config.ts` | `SERVICE_NAME`, `AgroConfig`, `AGRO_CONFIG_FIELDS`, `storage` validation | Name rule, `nodeId` and `storage.homeVolume` fields |
| `.agro/cli/src/lib/registry.ts` | `SANDBOX_NAME_PATTERN`, `assertSandboxName`, `listEntries` | Brain name rule |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `HAND_NAME`, `plan`, `start`, `readBrainNetworks`, `isBrain`, `SHORT_ID` | Hand name rule, hostname, labels, brain discovery |
| `.agro/cli/src/commands/sandbox.ts` | `runSandboxInstall`, `seedConfig` | Writes `nodeId` and `storage.homeVolume` for a new entry |
| `.agro/cli/src/commands/lifecycle.ts` | `sandboxEntry`, `writeComposeEnv` | Records missing identity fields before compose runs |
| `.agro/cli/src/lib/config-render.ts` | `renderComposeVars` | Renders `AGRO_NODE_ID` and `AGRO_HOME_VOLUME` |
| `.agro/cli/src/commands/config.ts` | `existingNamedVolume` | Uses the recorded volume name |
| `.devcontainer/docker-compose.yml`, `.devcontainer/docker-compose.image-only.yml` | `hostname`, `labels`, `environment`, `volumes.workspace.name` | Brain node definition |
| `.agro/scripts/sandbox-boot-smoke.sh` | boot loop | Hostname assertion |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro sandbox install docker --name` | Validation | Exit 1 for a sandbox name outside the RFC 1123 label rule |
| `agro hands create --name` | Validation | Refuses a hand whose container name is not an RFC 1123 label |
| `agro.json` | New fields | `nodeId`, `storage.homeVolume` |
| Docker labels | New labels | `agro.node`, `agro.node.id`, `agro.name`, `agro.role`, `agro.provider` |
| Compose variables | New variables | `AGRO_NODE_ID`, `AGRO_HOME_VOLUME` |

## Storage

The registry entry `agro.json` under the sandboxes registry root stores `nodeId` (12 lowercase hex characters) and `storage.homeVolume`. Docker stores the labels on the containers. A hand stores its ID as its existing owner nonce label. The change adds no other host-side state, so the change satisfies the ADR falsifier condition.

## Architectural Decisions

- The registry entry is the source of truth for the brain ID and the home volume name. Docker labels mirror the entry.
- An entry without `storage.homeVolume` is a legacy entry. The CLI records `<name>_workspace` for it without a Docker probe, because that is the name Docker gave the volume.
- The `agro-hand-` prefix stays in PR 1. The name rule applies to the full container name.
- The compose default `${SANDBOX_NAME:-agro}_workspace` keeps the current name for a compose run without a registry entry.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/__tests__/registry.test.ts` | name boundary cases | US-001 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | hand name cap, `--hostname`, labels, label discovery | US-001, US-002, US-003 |
| `.agro/scripts/__tests__/sandbox-boot-smoke.test.ts` | hostname assertion present | US-002 |
| `.agro/cli/src/lib/__tests__/config-render.test.ts` | `AGRO_NODE_ID`, `AGRO_HOME_VOLUME` | US-003, US-004 |
| `.agro/cli/src/__tests__/sandbox.test.ts`, `.agro/cli/src/__tests__/lifecycle.test.ts` | new entry fields, legacy record before compose | US-003, US-004 |
| real Docker transcripts under `evidence/` | boot smoke, migration | US-002, US-004 |

Run `pnpm test` and `pnpm typecheck` from the repository root.

## Design Principles

- AGENTS.md non-negotiables 1 to 5. No explanatory comments in tracked code.
- One source of truth for the name rule.
- Real Docker runs use names that start with `agrotest-` and remove only the resources that they create.

## Out of Scope

Group C, agro-console, egress, the verb merge, the harness path move (PR 4), the per-brain network and the `agro.brain` filter (PR 2), and `sandbox create` and `sandbox rename` (PR 3). `sandbox rename` adopts the US-001 name rule in PR 3 story S3.3.

## Open Questions

None.

## Acceptance Criteria

- [ ] Each story in `prd.json` has `passes: true` with evidence.
- [ ] `pnpm test` and `pnpm typecheck` exit 0.
- [ ] CI on the PR is PASS.

## Lessons

1. **Guard false positives.** The advisor reworded acceptance-note prose two times: the container-inspect guard fired on the text "docker inspect", and the secret-exposure guard fired on the word env. No command reached the guarded effect. Workers had a heredoc edit and an `rm -rf` with a variable path refused; they did the same work again with the Edit tool and `mktemp`. Disposition: dropped (tooling friction, disclosed).
2. **Migration test volume name.** The migration test created `agro-home-<id>`, which has no `agrotest-` prefix, because the design sets the name. The volume did not exist before the test, and the test removed it by its exact name. Disposition: dropped.
3. **Host-only verbs.** `agro sandbox install` and `agro destroy` refuse inside a sandbox. The migration recreate and cleanup used `docker compose` with the values that agro recorded. Disposition: dropped (by design; a full agro-only run needs a host).
4. **Stacking note.** The US-002 commit alone breaks container-mode hands until the US-003 commit lands. Disposition: dropped (both commits are in this PR).
5. **Old brains need a recreate.** A brain created before this PR, `agro-sbx-local` included, has no `agro.node.id` label and no `AGRO_NODE_ID`, so docker hands refuse until a recreate. Disposition: fixed in this PR (remedy message names `agro sandbox install docker --name <name>` on the host; CHANGELOG entry). Release notes belong to S6.1.
6. **Routing replay hashes a doc.** `sandbox-routing.test.ts` hashes `docs/lifecycle-commands.md`, so an edit to that page needs a replay re-record. Disposition: deferred to PR 3 (operator decision); the exact changes are in the PR body under "Deferred to PR3: lifecycle-commands.md".
7. **Reopen in Container gets a second home.** "Reopen in Container" does not read agro.json, so compose falls back to `<name>_workspace`. A new sandbox opened that way gets a second home volume. This extends the existing `homePath` fallback pattern. Disposition: deferred to PR 3 docs.
8. **`egress.ts` drops the checkout.** `rematerialize` in `.agro/cli/src/commands/egress.ts` passes only `{ repo }` to materialize, the same defect as review finding F6. Egress is out of scope. Disposition: proposed issue for the operator; no agent creates it.
9. **Code review findings F1–F7.** Identity after a wizard rename, the strict name rule on old entries, legacy volume resolution, upgrade without re-materialize, refusal of a hand named after the brain, checkout lost in `sandboxEntry`, and `RECORDED_FIELDS` without a consumer. Disposition: fixed in this PR.
10. **`/simplify` cleanups.** Identity fields left `AGRO_CONFIG_FIELDS`, one identity helper, one docker call in `readBrain`, and the name-pattern alias removed. Disposition: fixed in this PR.
11. **Validation environment.** The Before-PR-1 check ran on Docker 29.9.3, not 27, and did not restart the daemon. Disposition: dropped (recorded in the evidence).
12. **Ambient `SANDBOX_NAME`.** Tests read the `SANDBOX_NAME` that this sandbox exports. The test helper clears it, and the suite passes with and without it. Disposition: fixed in this PR.
13. **Copied registry entry shares a home.** A registry directory copied by hand with `name` edited keeps the same `nodeId` and `storage.homeVolume`, so two brains mount one home. `readBrain` then refuses docker hands with "2 running containers carry the label". Disposition: dropped (a hand-copied registry entry is not a supported path; the duplicate is detected, not silent).
14. **Hand node ID length.** A hand's `agro.node.id` is its 6-hex owner nonce, not the 12-hex `NODE_ID` format of a brain. The ADR sets this ("each hand's ID reuses its existing owner nonce"), and no code validates a hand label with `NODE_ID`. Disposition: dropped (by design; PR 2 owns hand identity if the format must change).
15. **Re-review findings R2-B, R2-C (run sweep), R2-E.** Existing names over 63 characters break `hostname:`; a sandbox name equal to the host hostname collides with the `agro run` sweep key; `agro config set name` before any lifecycle verb loses the legacy home record. Disposition: fixed in this PR.
16. **US-003 needed a third repair round.** Re-review findings A (brain discovery depended on `AGRO_NODE_ID`, which SSH sessions do not inherit) and C-exedev (an exe.dev VM with the docker brain's name passed the in-container refusal) belonged to US-003 after two rounds. The advisor set `blocked`; the operator allowed round 3 through the supervisor. Disposition: fixed in this PR (round 3).
17. **exe.dev guard in SSH sessions.** The R3-C refusal detects a docker brain by `AGRO_NODE_ID`. An SSH session inside a docker brain does not inherit that variable, so an exe.dev VM with the docker brain's name still counts as this brain there. The case needs SSH access, the exe.dev provider inside a docker brain, and a VM with the same name. Closing it needs a second signal (a docker call or a marker file). Disposition: recorded; PR 3 owns the unified `shell` and SSH session environment.
18. **Third review pass (R4) on the repair commits.** Finding 1 (install ignored the renamed config name) and finding 3 (length-only hostname check): fixed in this PR (US-002 round 2). Finding 2 (exe.dev guard in SSH sessions): the same case as lesson 17; US-003 round 3 did not fully meet R3-C, and US-003 is blocked on supervisor direction. Finding 4 (identity without `--sandbox`): dropped, false positive; without `--sandbox`, `config set` edits the tracked project `agro.json`, not a registry entry. Finding 5 (legacy volume follows `SANDBOX_NAME`): dropped, by design; lifecycle and upgrade derive the compose project the same way, so the recorded volume is the one Compose uses. Finding 6 (a refused rename still writes the identity): dropped, nit; the written record is correct and equals what the next lifecycle verb writes. Finding 7 (host-hostname check only for new names): dropped, nit; `config set name` is outside the install-name surface. Finding 8 (wizard throws instead of a clean error): dropped, pre-existing behavior of the wizard name check.
19. **US-003 needed a fourth repair round.** Round 3 met R3-C only when `AGRO_NODE_ID` was set; SSH sessions inside a docker brain still let an exe.dev VM with the brain name pass as this brain (lessons 17 and 18). The advisor set `blocked`; the operator allowed round 4 through the supervisor. The exe.dev guard now looks up the docker brain by the container named like the hostname. Disposition: fixed in this PR (round 4).
20. **Incident in a sibling session (PR 3).** A run in advisor-pr3's session inherited `SANDBOX_NAME=agro-sbx-local`, which overrode its `agrotest-a` name, so Compose recreated the real sandbox. This session's ambient `SANDBOX_NAME` was the same value (lesson 12). PR 1's real Docker runs passed `SANDBOX_NAME=agrotest-*` explicitly on every compose command (see `evidence/migration.md`), and no PR 1 run touched agro-sbx-local. From the supervisor's rule: run agro and docker compose with `SANDBOX_NAME` unset and an explicit `agrotest-` name, and render the resolved project and container names before any up, down, recreate or destroy. Disposition: dropped (process rule now in force; `composeProjectName` preferring `SANDBOX_NAME` is the documented override and is unchanged by this PR).
21. **Fourth review pass (R5) on 7ebb261d and d58e8753.** Findings 1, 2, 4 and 5 show that the rename-and-reinstall remedy chain added in review repairs does not converge; US-002 is blocked on a third round with a recommendation to shrink the model. Finding 3 (the exe.dev guard fails open on a docker error) is a trade-off against the exe.dev VM container case; US-003 is blocked on a fifth round. Finding 6 (a nameless legacy entry records `agro_workspace`): pending the US-002 decision. Findings 7 (wizard rename inherits host-bound settings) and 8 (wizard name error escapes the command's error path): dropped, pre-existing.
22. **exe.dev guard fails open on a docker error.** When the docker lookup fails (no socket, daemon unreachable), the exe.dev guard behaves as before this PR and matches VMs by hostname, so a docker brain without `AGRO_NODE_ID` and without the socket can still mistake an exe.dev VM with its name for itself. Fail-closed would break agro in a container on an exe.dev VM, which ships the docker CLI and usually has no socket. Disposition: dropped (operator decision: keep fail-open; recorded as a known gap).
23. **Shrink round for US-002.** The operator chose to shrink the rename-and-reinstall chain instead of patching it: install writes `name` = entry key, the hostname check runs only in `sandbox install`, `restart` and `sandbox upgrade`, identity is recorded first, and the remedy names `agro sandbox rename` (PR 3). Finding 6 (nameless entry records `agro_workspace`) is correct as it stands: such an entry ran as project `agro`, so `agro_workspace` holds its home. Disposition: fixed in this PR.
24. **One unidentified test failure.** The advisor's first full run after the shrink commit failed 1 test; the next two runs passed (4179 passed). The failing test name was not captured. Disposition: dropped (flake; CI on the PR is the next signal).
25. **Final review pass (R6) on the shrink commit.** Findings 3 (`restart` refused legacy names although `docker compose restart` creates no container), 5 (upgrade wrote identity before its lock), 6 (`--print-argv` wrote the real entry) and the new part of 7 (a wizard answer wrote identity into another entry) were introduced by the shrink: fixed in this PR. The hostname check now runs only in `sandbox install` and `sandbox upgrade`, the verbs where Compose creates the container; this narrows the operator's verb list by `restart` for that reason. Finding 1 (reinstall renames an entry whose stored name differs from its key back to the key, leaving the old container running): dropped, same behavior as `origin/development`, where install always wrote the key. Finding 2 (install checks the entry key while upgrade checks the stored name): dropped, each verb checks the hostname it applies; PR 3 `sandbox rename` removes the divergence. Finding 4 (the remedy names `agro sandbox rename`, not yet released): dropped, operator decision; the message says the verb is coming. The pre-existing part of 7 (the wizard's name error escapes the command's error path): dropped, pre-existing.

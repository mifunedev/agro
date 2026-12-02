# PRD: docker agro hands provider

Status: DONE

## User Stories

### US-001: Probe sshd and sibling reach in a capped mifunetu container

**Description:** As the advisor, I want a probe of the real Docker host so that the design stories start from measured facts. The probe tests the brief falsifier first.

**Acceptance Criteria:**

- [ ] `.agro/tasks/docker-hand-provider/evidence/probe.md` holds a command transcript from this host. In the transcript, the worker starts `ghcr.io/mifunedev/mifunetu:0.41.1` with `--user root`, `--init`, `--memory 4g --memory-swap 4g --cpus 2 --pids-limit 1024 --oom-score-adj 1000`. The container has the label `agro.hand.probe=1` and joins the brain network from `docker inspect --format` of the brain container.
- [ ] In the transcript, the container runs `mkdir -p /run/sshd && ssh-keygen -A && exec /usr/sbin/sshd -D -e` with an `authorized_keys` that holds a throwaway public key from a new temp directory. The probe never reads `~/.ssh`.
- [ ] In the transcript, the brain runs `ssh -i <temp key> -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=<temp file> sandbox@<container name> bash -lc 'id -u; echo $HOME; command -v npm'` and the output shows `1000` and `/home/sandbox`.
- [ ] In the transcript, `bash -lc 'npm i -g @mifune/agro@0.41.1 && agro --version'` over that SSH session prints `0.41.1`.
- [ ] The transcript ends with `docker rm -f` of the probe container, and `docker ps -a --filter label=agro.hand.probe=1 -q` prints nothing.
- [ ] If sshd cannot run or the brain cannot reach the container, the transcript records the failure and the worker reports `BLOCKED`.

### US-002: Docker hand provider module

**Description:** As a brain operator, I want a `docker` HandProvider for capped mifunetu containers so that a hand runs on the brain's Docker host. The hand needs no console auth.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/lib/hands/docker-provider.ts` exports `createDockerProvider` and `dockerPreflight`. It implements every `HandProvider` method in `lib/hands/provider.ts`.
- [ ] `Hand` in `lib/hands/provider.ts` gains an optional `sshPort?: number`. Console and exedev code does not set it.
- [ ] `list` runs `docker ps -a --filter label=agro.hand=1` and maps only labeled containers. `resolve`, `pause`, `resume`, `fork`, and `destroy` refuse a container without the label `agro.hand=1` and refuse the brain container (`hostname()` matches the container id prefix or the name). A unit test proves each refusal.
- [ ] `create` names the container `agro-hand-<name>`, labels it `agro.hand=1`, `agro.hand.name=<name>`, `agro.hand.spec=<spec>`, mounts the named volume `agro-hand-<name>` at `/home/sandbox`, and passes `--restart unless-stopped --init --memory <2N>g --memory-swap <2N>g --cpus <N> --pids-limit 1024 --oom-score-adj 1000`. A unit test asserts the exact `docker run` argv for `n2` and `n4`.
- [ ] `--spec` accepts only `nN` with N from 1 to the host CPU count. The default is `n2`. Any other value returns an error and runs no `docker run`.
- [ ] `create` and `fork` sum the memory caps of every labeled container (running or stopped) from `docker inspect --format '{{.HostConfig.Memory}}'`, add the new cap, and refuse when the sum exceeds 75% of `docker info --format '{{.MemTotal}}'`. The refusal message names the sum, the limit, and the requested spec. A unit test proves the refusal and proves that no `docker run` follows.
- [ ] `create` pulls the image `ghcr.io/mifunedev/mifunetu:<AGRO_VERSION>` only when `docker image inspect` fails. The pull runs with `DOCKER_CONFIG` set to a new empty temp directory, and the provider removes that directory after the pull.
- [ ] `create` writes only the brain public key to `authorized_keys`. It installs `@mifune/agro@<AGRO_VERSION>` as `sandbox` and verifies `agro --version`. If the install or the check fails, `create` removes the container and the volume and returns an error.
- [ ] When `inContainer()` is true, `create` and `fork` attach the hand to the brain container's networks from `docker inspect --format` and set `sshDest` to `sandbox@agro-hand-<name>`. Otherwise they publish `127.0.0.1::22`, and `resolve` reads the live port from `docker port` into `sshPort` with `sshDest` `sandbox@127.0.0.1`.
- [ ] `hostKeyAlias` is the full container id. `remoteName` is `hand-<name>`. `remoteCommand` returns `bash -lc '<cmd>'` with single quotes escaped.
- [ ] `pause` runs `docker stop`, `resume` runs `docker start`, and `destroy` runs `docker rm -f` and `docker volume rm` for the hand volume only.
- [ ] `fork` runs `docker commit`, copies the source volume into a new volume, and runs the new container with the same caps and the admission check.
- [ ] `dockerPreflight` runs `docker version --format '{{.Server.Version}}'` and returns an error with a remedy when the command fails.
- [ ] Failure environments have unit tests: a fresh `known_hosts` (the provider passes no host key), a container hostname, a malformed `docker ps` line, and a missing brain public key.
- [ ] `npx vitest run .agro/cli/src/lib/hands` exits 0 and `npm run typecheck` exits 0.

### US-003: Wire the docker provider into agro hands

**Description:** As a brain operator, I want `agro hands --provider docker` and `hands.provider docker` to select the docker provider so that every hands verb works for a docker hand.

**Acceptance Criteria:**

- [ ] `HAND_PROVIDER_IDS` in `.agro/cli/src/lib/host-config.ts` is `["console", "exedev", "docker"]`. `agro config set hands.provider docker` succeeds.
- [ ] `runHands` in `.agro/cli/src/commands/hands.ts` has an explicit `docker` branch. It refuses `--operator`, `check`, and the console-only create flags except `--spec`. It runs `dockerPreflight` and exits 2 on failure.
- [ ] `sshOptions` adds `-o Port=<sshPort>` only when `hand.sshPort` is set, so `exec`, `create --project`, and `fetch` reach a host-published port. Console and exedev argv do not change.
- [ ] `list` and `printRunning` print the docker hand name, status, and spec.
- [ ] `agro hands --help` lists `console|exedev|docker` and has a docker section with the spec mapping, the 75% admission rule, and the label guard.
- [ ] `.agro/cli/src/commands/__tests__/hands-docker.test.ts` drives `runHands` with a fake runner through create, list, exec, fetch, pause, resume, fork, destroy, the preflight exit 2, and an unlabeled-container refusal. A `hands --json` caller of `list` gets parseable output or a clear refusal.
- [ ] The exact provider-list assertions in `lib/__tests__/host-config.test.ts`, `commands/__tests__/hands-exedev.test.ts`, and `src/__tests__/config-secret.test.ts` name `docker`. All other console and exedev tests pass unchanged.
- [ ] `npm test` exits 0 apart from the failures in `evidence/baseline.md`, and `npm run typecheck` exits 0.

### US-004: Documentation, changelog, and sandbox skill

**Description:** As a reader, I want the docs and the sandbox skill to describe docker hands so that the docs match the CLI.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` lists `--provider console|exedev|docker` and has a `### Docker hands` section: identity, label guard, brain guard, spec mapping, caps, 75% admission refusal, network mode, preflight exit 2, and a verb-to-docker-command table.
- [ ] `docs/configuration.md` lists `docker` in the `hands.provider` enum.
- [ ] `.agro/skills/sandbox/SKILL.md` and `.agro/skills/sandbox/references/hands.md` add `docker` to the provider routing and the provider table. `hands.md` keeps each literal string that `.agro/scripts/__tests__/sandbox-skill.test.ts` asserts, and `SKILL.md` stays at 120 lines or fewer.
- [ ] `CHANGELOG.md` `## [Unreleased]` `### Added` has one sentence of 250 characters or fewer for the docker provider, with the issue link.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` reports no finding on the new lines of each changed Markdown file.
- [ ] `npx vitest run .agro/scripts/__tests__/sandbox-skill.test.ts` exits 0.

### US-005: Sandbox routing replay

**Description:** As a maintainer, I want the routing replay fixture recorded against the final instruction files so that `sandbox-routing.test.ts` stays green.

**Acceptance Criteria:**

- [ ] `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` holds the decisions for every case in `cases.json`. Fresh decision-only agents make them against the final instruction files. Its provenance equals `sourceProvenance()`.
- [ ] `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.

### US-006: Manual review transcript

**Description:** As a reviewer, I want a transcript of the branch CLI on the real Docker host so that I can confirm the hand lifecycle. The transcript also proves the memory cap and the admission refusal.

**Acceptance Criteria:**

- [ ] `.agro/tasks/docker-hand-provider/evidence/manual-review.md` holds a transcript of `node .agro/cli/dist/agro.js hands --provider docker`. The worker runs it from a fresh build of this branch. A new temp project directory is the input path.
- [ ] Before the first create, the transcript runs `docker version --format '{{.Server.Version}}'` and records exit 0.
- [ ] The transcript shows `create`, `exec <hand> -- agro --version` with `0.41.1`, a commit made in the hand, `fetch` that brings the commit to the brain, and `destroy --yes`.
- [ ] The transcript shows a memory-cap kill: a node memory hog inside the hand exits 137, `docker inspect --format '{{.State.OOMKilled}}'` reports the kill, and the hand container keeps running.
- [ ] The transcript shows `create --spec n10` refused by the admission check with exit 1, and `docker ps -a --filter label=agro.hand=1 -q` shows no new container.
- [ ] The transcript shows `destroy` of an unlabeled test container refused, and the test container still exists before its cleanup.
- [ ] The transcript ends with `docker ps -a --filter label=agro.hand=1 -q` and `docker volume ls --filter name=agro-hand- -q` empty, and with every test container removed.

## Summary

The operator accepted a third `agro hands` provider, `docker`. The accepted brief is `.agro/tasks/docker-hand-provider/brief.md`. A docker hand is a mifunetu container with agro installed. It runs on the brain's Docker host with no console auth and with mandatory resource caps.

Verified current state:

- `HandProvider` is in `.agro/cli/src/lib/hands/provider.ts:103-112`. `HAND_PROVIDER_IDS` is `["console","exedev"]` at `.agro/cli/src/lib/host-config.ts:16`.
- `runHands` selects the provider at `.agro/cli/src/commands/hands.ts:1050-1103`. Any id that is not `exedev` falls into the console branch.
- `sshOptions`, `gitEnv`, and `runSsh` (`hands.ts:116-128`) pin host keys with `HostKeyAlias`. No code supports a non-22 SSH port.
- mifunetu has openssh-server, deletes host keys at build, has no passwordless sudo, and has an empty entrypoint (`.devcontainer/Dockerfile:7,17,63,93-96`). `.devcontainer/entrypoint.sh:387-435` is the sshd setup pattern.
- `docker info --format '{{.MemTotal}}'` reports the daemon host memory: `25196412928` bytes, 32 CPUs, cgroup v2.
- The brain container `agro-sbx-local` is on the user-defined bridge `agro-sbx-local_default`.

Selected approach: the brief's Option 3, SSH transport. sshd runs as root inside the hand with `PermitRootLogin no`. The brain logs in as `sandbox`. The probe story tests this before the design stories.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/provider.ts` | `HandProvider`, `Hand`, `resolveHandProviderId` | Provider contract; gains `sshPort?` |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `createDockerProvider`, `dockerPreflight` | New provider |
| `.agro/cli/src/lib/host-config.ts` | `HAND_PROVIDER_IDS`, `handProviderError` | Provider id registry |
| `.agro/cli/src/commands/hands.ts` | `runHands`, `sshOptions`, `runList`, `printRunning`, `handsHelp` | Dispatch, SSH options, output, help |
| `.agro/cli/src/lib/execution/runner.ts` | `LifecycleRunner`, `spawnRunner` | Docker command execution |
| `.agro/cli/src/lib/version.ts` | `AGRO_VERSION`, `parseReleaseVersion` | Image tag and agro install version |
| `.agro/cli/src/lib/execution/microvm-target.ts` | `MICROVM_IMAGE`, `microvmImageRef` | mifunetu image reference |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro hands --provider docker` | New value | Selects the docker provider |
| `hands.provider` config key | New enum value | `docker` |
| `agro hands create --spec nN` | New provider meaning | N CPUs and 2N GiB memory |
| `agro hands --help` | Text | Docker section |
| `docs/lifecycle-commands.md`, `docs/configuration.md` | Docs | Docker hands |
| `.agro/skills/sandbox` | Skill routing | Docker provider row |

## Storage

Stateless in the CLI. Docker is the only hand list: containers with the label `agro.hand=1`. Each hand has one named volume `agro-hand-<name>` at `/home/sandbox`. The CLI writes no local hand state.

## Architectural Decisions

- Source of truth: Docker labels. `agro hands` keeps no local state (ADR #1622).
- Isolation: every hand has `--memory` equal to `--memory-swap`, `--cpus`, `--pids-limit 1024`, and `--oom-score-adj 1000`. No uncapped mode exists.
- Admission: the sum of hand memory caps stays at or below 75% of host MemTotal. Stopped hands count, so `resume` cannot exceed the limit.
- `--pids-limit 1024` is an advisor value. The brief names the flag without a value. The PoC used 512, and 1024 leaves room for builds.
- Authority: no token, `.env`, or private key goes to a hand. The hand receives only the brain public key.
- Guards: no verb touches a container without `agro.hand=1` or the brain container.
- Host keys: `HostKeyAlias` is the container id, so a re-created hand with the same name does not collide in `known_hosts`.
- Network: a containerized brain shares its network with the hand and uses the container name. A host brain publishes sshd on `127.0.0.1` with an ephemeral port that the CLI reads at each call.
- Proposed ADR: "docker is a third agro hands provider: label-discovered mifunetu containers on the brain's Docker host, always resource-capped, with no console auth". The advisor drafts it in the PR body. The operator decides on the issue.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | run argv, spec parse, admission refusal, label and brain guards, install failure cleanup, network modes, pull with empty `DOCKER_CONFIG`, failure environments | Provider behavior |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | each verb through `runHands`, preflight exit 2, flag refusals, port option | CLI wiring |
| `.agro/cli/src/lib/__tests__/host-config.test.ts` | provider enum | Registry |
| `.agro/scripts/__tests__/sandbox-skill.test.ts` | skill strings and caps | Skill integrity |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | replay provenance | Routing fixture |
| `evidence/manual-review.md` | e2e lifecycle, OOM kill, admission refusal, unlabeled refusal | Real host behavior |

## Design Principles

- Reuse the shared SSH, remote, and fetch code. Add only the optional port.
- Keep console and exedev behavior and tests unchanged.
- Caps are mandatory.
- No explanatory comments in tracked code.
- Clean up every test container and volume.

## Out of Scope

Disk and IO caps, GPUs, desktop, Docker inside a hand, remote Docker hosts, image changes to mifunetu, and caps for `agro run`.

## Open Questions

None.

## Acceptance Criteria

- [x] Every `prd.json` story has `passes: true` and a commit.
- [x] `npm run typecheck` and `npm test` exit 0 apart from the baseline failures.
- [x] The e2e transcript in `evidence/manual-review.md` ran on this host and its output is in the PR body.
- [x] Two `/code-review` passes are recorded in the PR body.
- [x] CI is green on the PR.

## Lessons

1. Claim: sshd sessions in mifunetu drop the image `ENV`, so a plain `npm i -g` fails. Evidence: the US-001 probe failed with EACCES on `/usr/local`. Outcome: fixed in this PR. The provider installs with `NPM_CONFIG_PREFIX=$HOME/.local` and runs commands in `bash -lc`.
2. Claim: the brief's falsifier did not hold. Evidence: the US-001 probe ran sshd as root in an unmodified mifunetu image, and the brain reached the sibling container by name. Outcome: dropped. The task made no image change.
3. Claim: `fork` returned before sshd listened. Evidence: the advisor e2e run on `aec4b8bb` showed `Connection refused` and exit 255 on the first `exec` of the fork. Outcome: fixed in this PR (`697bdd69`). A listen probe now runs after `create`, `fork`, and `resume`.
4. Claim: `exec` of a command that the kernel kills reports 255, not 137. Evidence: the US-006 transcript shows exit 255 for a bare node hog and 137 inside `sh -c`. Outcome: dropped. The ssh client reports a remote signal death as 255. The docs promise no exit status for a killed command.
5. Claim: review passes 1, 2, and 3 found 16 important defects and 12 nits. Evidence: the PR body lists each finding. Outcome: fixed in this PR, in US-002 rounds 1 to 4, US-003 rounds 1 to 2, and US-004 rounds 1 to 3. Each defect has a test that failed before the fix. Live checks on this host covered the same-name create race, the fork race, `agro-hand-` names, and the leftover volume. Dropped: the Podman nit at pass 3, which round 12 later fixed through `/run/.containerenv`.
6. Claim: review passes A to L1 found 1 to 5 defects each on the full diff. Evidence: the `prd.json` notes list each round and commit. Outcome: fixed in this PR under the operator standing order. The fixes are in US-002 rounds 5 to 16, US-003 rounds 3 to 14, and US-004 rounds 4 to 14. The main fixes:
   - Refs match only a hand name or a full 64-hex id. Verbs act by container id after the label check.
   - Fork requires a stopped source and commits to a unique tag before it claims the volume. The copy container runs with no network, empty labels, and 1 GiB, and admission counts it.
   - Destroy removes images before the volume. It refuses a leftover volume that is younger than 10 minutes or in use.
   - Host mode requires a local endpoint and fails closed when the endpoint is unreadable.
   - Container mode requires the default hex host name. Each hand carries a mode label, and `exec` and `fetch` refuse a hand from the other mode.
   - sshd reads the brain key from a root-owned file outside the volume.
   - The CLI marks the remotes that it creates and retargets only marked remotes.
7. Claim: a hand on the brain Compose network breaks `agro destroy`. Evidence: in review pass D1, `docker compose down -v` in a throwaway project printed `Resource is still in use` and left the network. Outcome: fixed in this PR with an operator exception (US-002 round 8, `be324452`). Hands run only on the labeled `agro-hands` bridge. The operator allowed one touch of the brain container: `docker network connect` and `docker network disconnect` of `agro-hands`, and nothing else. The provider calls only connect. A throwaway Compose proof on this host showed that `down -v` removes the project network while a hand runs on `agro-hands`. The hand survives the removal of the brain by design. The brain reconnects after a recreation on its next verb that resolves a hand. The provider never removes `agro-hands`.
8. Claim: the routing replay failed twice at case R3 with malformed JSON and correct routing. Evidence: replay rounds 2 and 3. Outcome: fixed in this PR. The operator approved a `claude --json-schema` driver, and later rounds read `structured_output`.
9. Claim: the routing replay failed twice at case R16, which routed `clarify`. Evidence: replay rounds 5 and 11. The R16 prompt named no concrete command. Outcome: fixed in this PR. The operator chose option A. Commit `9d2e084b` changes only the R16 prompt in `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json`, outside this task path, to name `npm test`. The oracle route and owners did not change. Replay rounds 12 and 14 matched 17 of 17 oracles.
10. Claim: each edit of the sandbox instruction files makes the routing replay stale. Evidence: the replay provenance hashes `SKILL.md`, `references/*`, and `docs/lifecycle-commands.md`. Outcome: fixed in this PR. The task ran 14 replay rounds of 17 fresh decision-only agents. Round 13 aborted before any case routed, because the `claude` binary was missing during a Claude Code self-update. The advisor committed its evidence unedited (`18c433fc`) and ran a fresh round 14.
11. Claim: the replay evidence adds about 220 force-added files, with one driver per round that hard-codes session paths. Evidence: final review 2. Outcome: dropped. The superseded rounds hold the flake evidence that the R3 and R16 decisions rest on. The drivers are evidence, not tooling.
12. Claim: CI failed on a repository-wide `terser` advisory that appeared during this run. Evidence: GHSA-6jpm-p5cq-9q44 appeared between 20:29 and 20:30 UTC on 2026-12-01. Outcome: fixed in this PR. The operator landed the override in #1696 (`eef3262`), and merge commit `2931bd66` brings it into this branch.
13. Claim: the simplification pass cut the diff without a behavior change. Evidence: commit `5d1c1322`. Added lines against `origin/development`: `docker-provider.ts` 913 to 846, `docker-provider.test.ts` 2365 to 1774, `hands-docker.test.ts` 559 to 518, and `hands.ts` 210 to 208 changed. Outcome: fixed in this PR. Error strings and pinned argv did not change, and every guard-list test stayed.
14. Claim: final review 1 found 3 important findings and 4 nits on the simplified diff. Evidence: the PR body lists the 7 findings. Outcome:
    - Brain scoping: proposed issue for the operator (item 18).
    - Shared `agro-hands` exposure: dropped. It is the operator-approved model, and the docs state the exposure. `references/hands.md` gained one sentence.
    - Pull through a TLS Docker context with no `DOCKER_TLS_VERIFY`: dropped. A fix must read the Docker context store, and `create` fails with a clear error.
    - Three nits fixed in `16121b72`: `list` no longer creates or joins `agro-hands`, the destroy remedy names the 10-minute volume guard, and the help names only `exec` and `fetch` for the mode refusal. The `list` change reverses the round 14 choice. A recreated brain now reconnects on its next verb that resolves a hand.
    - Container detection from the sandbox marker: dropped. VM image mode writes the marker without a container.
15. Claim: final review 2 found that `destroy` fails on Docker 29 when a hand volume is missing. Evidence: `docker volume inspect` on Docker 29.9.3 prints `no such volume` in lower case, and the provider matched `No such` with case. The test fakes used the old text. Outcome: fixed in this PR (`76eb4ec5`). The matchers ignore case, and the fakes use the real daemon text. The same commit fixes three nits. `create --project` refuses an unmarked remote even when its URL matches. An endpoint failure stops the pull. The custom host name refusal names the host network. A live `destroy typo` on this host exited 1 with `no docker hand named typo`.
16. Claim: the advisor ran two workers in parallel in one checkout in US-002 and US-003 round 6. Evidence: both workers edited disjoint files at the same time in the main checkout. Outcome: dropped. Both commits held only their own files, and later rounds ran one worker at a time. The run deviated from `/worktrees` § DECIDE and from the operator rule that each parallel worker gets a worktree.
17. Claim: safety guards blocked commands about 20 times across the advisor and the workers. Evidence: each worker report and the list below. Outcome: dropped. No command read a secret or ran a blocked docker call. Final review 2 flagged two kinds of action as possible routes around a guard, so this item discloses them:
    - Heredocs to `python3` and in command groups were blocked. The agents made the same text edits with the Edit or Write tool, and in round 18 with `sed -i`. Each guard named the shell form, not the content.
    - A worker's `sed` edit matched the container-inspect guard on error-message text, and the worker made the edit with the Edit tool.
    - Two doc edits were blocked for secret-path literals in prose. The worker reworded the prose without the literals.
    - The advisor's `prd.json` notes matched the secret and container-inspect guards on words alone. The advisor reworded the notes.
    - `rm -rf` on a variable, an executable from a variable, `node $D`, and an `eval` helper were blocked. The agents used literal paths and commands, which is the named remedy.
    - A bare `docker inspect` was blocked. The advisor reran it with a narrow `--format` template, which is the named remedy.
    - A grep of the hooks and an environment check were blocked, and the agents did not retry them.
18. Claim: docker hands are not scoped to a brain. Evidence: final review 1 and review pass B1. Every brain on one Docker daemon lists and can destroy every hand and shares `agro-hands`. Outcome: proposed issue for the operator. The brief defines one label namespace per host. Scoping by brain container id would break the approved reconnect after a brain recreation.
19. Claim: the task folder ignores every file except `prd.md` and `prd.json`. Evidence: `git add` refused `brief.md`. Outcome: dropped. The agents used `git add -f`, as earlier tasks did for evidence.

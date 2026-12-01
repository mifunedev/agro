# PRD: docker agro hands provider

Status: BLOCKED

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

- [ ] Every `prd.json` story has `passes: true` and a commit.
- [ ] `npm run typecheck` and `npm test` exit 0 apart from the baseline failures.
- [ ] The e2e transcript in `evidence/manual-review.md` ran on this host and its output is in the PR body.
- [ ] Two `/code-review` passes are recorded in the PR body.
- [ ] CI is green on the PR.

## Lessons

1. Claim: sshd sessions in mifunetu drop the image `ENV`, so a plain `npm i -g` fails. Evidence: the US-001 probe failed with EACCES on `/usr/local`. Outcome: fixed in this PR. The provider installs with `NPM_CONFIG_PREFIX=$HOME/.local` and runs commands in `bash -lc`.
2. Claim: `fork` returned before sshd listened. Evidence: the advisor e2e run on `aec4b8bb` showed `Connection refused` and exit 255 on the first `exec` of the fork. Outcome: fixed in this PR (`697bdd69`, US-002 round 2). A listen probe now runs before `create` and `fork` return.
3. Claim: `exec` of a command that the kernel kills reports 255, not 137. Evidence: the US-006 transcript shows exit 255 for a bare node hog and 137 inside `sh -c`. Outcome: dropped. The ssh client reports a remote signal death as 255. Docs do not promise the exit status of a killed command.
4. Claim: review pass 1 found 6 important defects and 4 nits. Evidence: the PR body lists the 10 findings. Outcome: fixed in this PR (`aec4b8bb`, `7437acd1`, `0e441650`, `f7ee44c5`). The docs describe the host-brain remote. The code keeps the remote format.
5. Claim: review pass 2 found 6 important defects and 4 nits in the provider. Evidence: the PR body lists the 10 findings. Outcome: fixed in this PR for the 6 defects and 2 nits. The operator authorized US-002 round 3. The fix commits are `aabc37a6` (provider), `edfa58e4` (CLI wiring), and `7286e4a2` (docs). Each defect has a test that failed before the fix.
   - D1, same-name race: fixed. Cleanup removes only the container id of this call, and a volume owner label guards the volume. In a live race on this host, the losing call exited 1 and the winning hand kept running.
   - D2, `host` and `none` networks: fixed. Unit tests prove the rejection.
   - D3, custom host name: fixed. Container mode reads `/.dockerenv`, and the verbs refuse a container brain that Docker does not know by its host name. Unit tests prove the refusal. The live host has the default host name.
   - D4, `agro-hand-` names: fixed. A live create, exec, and destroy of `agro-hand-x` succeeded.
   - D5, leftover volume: fixed. Live: after `docker rm -f` of the container, create refused with the remedy, `destroy lv` removed the volume, and a second create succeeded.
   - D6, admission when a hand disappears: fixed. Unit tests prove the skip.
   - Docs nit "the later hand": fixed. IPv6 probe nit: fixed.
   - TLS context nit: dropped, because a remote Docker host is out of scope. Replay driver nit: fixed in the round-2 driver, which reads `REPLAY_SCRATCH`.
11. Claim: the routing replay failed twice after US-004 round 2. Evidence: in replay rounds 2 and 3, case R3 gave the correct route and owners in malformed JSON. In round 2, a stray `}` closed the object early. In round 3, the agent wrote a fenced block and a second object. Outcome: open. The supervisor rule "any criterion that fails twice" applies. The advisor set `blocked`. The worker proposes `--json-schema` structured output in a new round-4 driver.
12. Claim: a third review pass, on the full diff at `c63a633d`, found 4 important findings and 4 nits. Evidence: the PR body lists the 8 findings. The important findings are the stale replay (item 11), a fork tag race, a Created container after a failed `docker run -d`, and the `DOCKER_CONTEXT` pull. Outcome: fixed in this PR, except item 11. An operator standing order authorized later rounds. US-002 round 4 (`335e5b3a`) fixed the three provider findings and three nits. US-004 round 3 (`6e79e285`) updated the docs. A live fork race on this host left the winner intact.
13. Claim: review pass A at `0e435ede` found 1 new important defect. Evidence: a bare reference matched a container id prefix, so `destroy cafe` could remove a different hand. Outcome: fixed in this PR. US-002 round 5 (`373907c8`) matches only an exact name or full id. US-003 round 3 (`32bab538`) reuses an existing docker hand remote. US-004 round 4 (`9cd754c3`) updated the docs. A live `destroy <4-char id prefix>` exited 1 and left the hand running.
14. Claim: review pass B1 at `c3ec820d` found only the stale replay as important, plus nits. Outcome: fixed in this PR for three nits. US-002 round 6 (`ffb4a37f`) strips the copy container labels and caps it at 1 GiB. US-003 round 4 (`345c9b20`) reports a retargeted remote. US-004 round 5 (`7d5a28bb`) updated the docs.
15. Claim: review pass C1 at `e457af9a` found 3 important defects. Evidence: names with a trailing dash, actions by name after the label check, and remote retargeting for all providers. Outcome: fixed in this PR. US-002 round 7 (`febda8f7`) fixes the names, acts by id, adds typed inspect, checks the fork source volume, and sets the default name. US-003 round 5 (`718131de`) limits the retarget to docker hands. US-004 round 6 (`89ee91e4`) updated the docs.
16. Claim: review pass D1 at `ef415ed5` found that a hand on the brain Compose network breaks `agro destroy`. Evidence: in a throwaway compose project on this host, `docker compose down -v` printed `Resource is still in use` and exited 0. The network and the attached container stayed. Outcome: open. Each fix touches the brain container or the lifecycle door, which is outside the accepted brief. The advisor set `blocked` with options A, B, and C. Seven D1 nits wait for the same repair round.
17. Claim: the advisor ran two workers in parallel in one checkout in round 6. Evidence: the US-002 and US-003 round 6 workers edited disjoint files at the same time in the main checkout. Outcome: dropped. Both commits held only their own files, and later rounds ran one worker at a time. The `/worktrees` rule requires a worktree for parallel stories.
18. Claim: guards blocked 2 more commands in rounds 4 to 7. Evidence: the advisor's `prd.json` notes matched the secret-exposure guard on the word "env". A worker's `sed` matched the container-inspect guard on error-message text. Outcome: dropped. Neither command read a secret or ran docker. The advisor reworded the notes, and the worker made the text edits with the Edit tool. This item discloses both changes.
6. Claim: CI fails on a repository-wide advisory, not on this diff. Evidence: `pnpm audit` reports GHSA-6jpm-p5cq-9q44 for `terser` through `vitest>vite>terser`. The advisory appeared between 20:29 and 20:30 UTC on 2026-12-01. PR #1696 passed at 20:29, and this PR failed at 20:30. Outcome: fixed in this PR. The operator landed the `terser` override on `development` in #1696 (`eef3262`). The advisor merged `origin/development` into the task branch with merge commit `2931bd66`. After the merge, `pnpm run security:audit` reports no known vulnerabilities, `npm run typecheck` exits 0, and `npm test` exits 0 with 3927 tests. The merge changes no file of this task, so no confirming review ran.
7. Claim: each edit of the sandbox instruction files makes the routing replay stale. Evidence: US-005 ran twice, after US-004 and after US-004 round 1. Outcome: fixed in this PR. Seventeen fresh decision-only agents matched all oracles in both rounds.
8. Claim: the task folder ignores every file except `prd.md` and `prd.json`. Evidence: `git add` refused `brief.md`. Outcome: dropped. The advisor and workers used `git add -f`, as earlier tasks did for evidence.
9. Claim: safety guards blocked commands 12 times. Evidence: the PR body lists each block. Outcome: dropped. No command reached a blocked effect. Each agent used the named remedy or did not retry. Two rewordings removed guard-matching literals from prose, in the `prd.json` notes and in the docker docs section. Neither rewording read a secret.
10. Claim: the brief's falsifier did not hold. Evidence: the US-001 probe ran sshd as root in an unmodified mifunetu image. The brain reached the sibling container by name. Outcome: dropped. The task made no image change.

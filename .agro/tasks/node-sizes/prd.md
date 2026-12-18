# PRD: docker node sizes from the console table (E5)

Status: APPROVED (operator, 2026-12-18)

Source: `.agro/tasks/graduation-walkthrough/spec-agro.md`, decision 3 and the E5 row of "Delta as epics".

## User Stories

### US-001: Map docker `--spec` to the console table

**Description:** As an operator, I want docker `--spec nN` to use the console table so that one size name means the same on each provider.

**Acceptance Criteria:**

- [ ] `docker-provider.ts` holds one size table: `n2` 1 CPU and 2 GiB, `n4` 2 and 4, `n8` 4 and 8, `n16` 4 and 16, `n32` 8 and 32, `n64` 8 and 64.
- [ ] `agro node create --provider docker --spec n8` runs `docker run` with `--cpus 4`, `--memory 8g`, and `--memory-swap 8g`, and the label `agro.hand.spec=n8`. A unit test asserts the argv.
- [ ] A spec name that is not in the table, for example `n1`, `n3`, or `n128`, exits 1 with `--spec must be one of n2, n4, n8, n16, n32, n64 (got "<spec>")`. A unit test asserts each case.
- [ ] A spec whose table CPUs are more than the host CPU count exits 1 and names the host CPU count. A unit test asserts the refusal.
- [ ] The 75% memory admission counts the table memory of the new node. A unit test asserts a refusal at the limit.
- [ ] Without `--spec`, `create` uses `n4`: `--cpus 2`, `--memory 4g`, and the label `agro.hand.spec=n4`. A unit test asserts the default argv.
- [ ] `pnpm typecheck` exits 0, and the tests of `.agro/cli/src/lib/hands` and `.agro/cli/src/commands` fail only on the failures of `evidence/baseline.md`.

### US-002: Add the docker `--cpus` and `--memory` overrides

**Description:** As an operator, I want `--cpus` and `--memory` on docker `create` and `fork` so that I can set a size that the table does not hold.

**Acceptance Criteria:**

- [ ] `agro node create --provider docker --spec n4 --cpus 3` runs `docker run` with `--cpus 3` and `--memory 4g`. A unit test asserts the argv.
- [ ] `agro node create --provider docker --memory 6g` runs `docker run` with `--memory 6g` and `--memory-swap 6g`, and the CPUs of the default spec. A unit test asserts the argv.
- [ ] `--cpus` accepts a positive number up to the host CPU count, with at most two decimals. Any other value exits 1 and names the rule. A unit test asserts `0`, `-1`, `abc`, and a value above the host count.
- [ ] `--memory` accepts `<N>g` or `<N>m`, with a positive integer `N`, of at least `512m`. Any other value exits 1 and names the rule. A unit test asserts `0g`, `1.5g`, `4G`, `256m`, and `abc`.
- [ ] The 75% memory admission counts the `--memory` value when the flag is given. A unit test asserts the refusal.
- [ ] `agro node fork <hand> --cpus 2 --memory 4g` gives the fork those limits. A unit test asserts the argv.
- [ ] `--cpus` and `--memory` on the console or exedev provider exit 1 and name the docker provider. A unit test asserts each provider.

### US-003: Keep the limits of a node across fork and recreate

**Description:** As an operator, I want `fork` and `recreate` to keep the limits of the source container so that no node changes size without my flag.

**Acceptance Criteria:**

- [ ] `recreate` reads the CPU and memory limits of the old container and passes the same values to `docker run`. A unit test asserts that a hand with the old `n2` limits (2 CPUs, 4 GiB) keeps 2 CPUs and 4 GiB.
- [ ] `fork` without `--spec`, `--cpus`, or `--memory` gives the fork the CPU and memory limits of the source container. A unit test asserts the argv.
- [ ] `fork --spec n8` gives the fork the table values of `n8`. A unit test asserts the argv.
- [ ] When the limits of the source container cannot be read, `fork` and `recreate` exit 1 and name the container. No `docker run` starts. A unit test asserts the refusal.

### US-004: Tell docker users about the new size meaning

**Description:** As an operator, I want the CLI, help, and changelog to state the new `--spec` meaning so that a docker user sees the change.

**Acceptance Criteria:**

- [ ] For one release, docker `create` and `fork` with `--spec nN` print one stderr line with the old and the new meaning, for example `--spec n8 on docker now means 4 CPUs and 8 GiB; it meant 8 CPUs and 16 GiB before this release`. A unit test asserts the line for `create` and `fork`.
- [ ] The docker paragraph of `agro node --help` states the table, the default, `--cpus`, and `--memory`. The docker usage lines of `create` and `fork` name `--cpus <n>` and `--memory <size>`. A unit test asserts the text.
- [ ] The text `--spec nN gives the hand N CPUs and 2N GiB memory` no longer occurs in `.agro/cli/src`.
- [ ] `CHANGELOG.md` has one `### Changed` entry under `## [Unreleased]` that names the new docker `--spec` meaning, the default, and the two overrides, in at most 250 characters, with a link to the issue.

### US-005: Capture the manual review evidence

**Description:** As a reviewer, I want a transcript of the new sizes on local Docker so that I can check real container limits.

**Acceptance Criteria:**

- [ ] Before any create, the story runs `node .agro/cli/dist/agro.js node list --provider docker` and confirms that no container and no volume uses the names `agro-size-e5a` and `agro-size-e5b`. If a name is in use, the story sets `blocked` and creates nothing.
- [ ] The transcript creates one hand with the default spec and one hand with `--spec n4 --cpus 1 --memory 1g`, and records the CPU and memory limits of each container from `docker container inspect --format '{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}'`.
- [ ] The transcript records one refusal: `--spec n3` exits 1 with the rule text.
- [ ] The transcript destroys each node that it creates with `agro node destroy <name> --provider docker --yes`, and shows that no container and no volume of the run remains.
- [ ] The transcript is in `.agro/tasks/node-sizes/evidence/manual-review.md`.

## Summary

Verified current state, at `aa54327c` on `development`:

- `docker-provider.ts:35` sets `DEFAULT_SPEC = "n2"`. `SPEC` (`:176`) accepts any `nN`. `plan` (`:721`) takes N as the CPU count, refuses N above the host CPU count, and admits `2 * N` GiB against 75% of host memory (`:755`). `start` (`:879`) passes `--memory ${2 * cpus}g`, `--memory-swap` with the same value, and `--cpus ${cpus}` (`:906-911`).
- `fork` (`:1030`) plans with the spec label of the source, or `DEFAULT_SPEC`. `recreate` (`:1098`, `:1128`) takes the CPU count from the spec label of the old container.
- `hands.ts` parses `--spec` for create (`:897`) and fork (`:1449-1462`). `consoleOnlyFlag` (`:1815`) refuses `--spec` for exedev create and fork. The docker help states the old meaning (`hands.ts:430-431`).
- The console default is `n4` (`hands.ts:300`). Decision 3 moves docker to the console table and the default to `n4`.

Selected approach: one size table in `docker-provider.ts` replaces the `nN` arithmetic. Two docker-only flags override the table values. `fork` and `recreate` keep the measured limits of the source container, so an existing node keeps its size. The CLI prints the meaning change on stderr for one release.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/docker-provider.ts` | `DEFAULT_SPEC`, `SPEC`, `SPEC_RULE`, `plan`, `admit`, `start`, `fork`, `recreate`, `StartPlan` | Size table, validation, admission, `docker run` limits |
| `.agro/cli/src/lib/hands/provider.ts` | `HandRequest` | New `cpus` and `memory` request fields |
| `.agro/cli/src/commands/hands.ts` | `parseCreate`, fork parser (`:1443-1462`), `consoleOnlyFlag`, `CONSOLE_ONLY_CREATE_FLAGS`, help text | Flags, provider gating, help |
| `CHANGELOG.md` | `## [Unreleased]` | User-visible change |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node create --provider docker --spec` | Changed | Table values replace N CPUs and 2N GiB; only the six table names are valid |
| `agro node create --provider docker` default | Changed | The default changes from `n2` to `n4` |
| `agro node create\|fork --provider docker --cpus --memory` | Added | Docker-only overrides |
| `agro node fork`, `agro node recreate` (docker) | Changed | Keep the limits of the source container |
| stderr of docker `create` and `fork` | Added | One-release notice of the meaning change |

## Storage

No new storage. The label `agro.hand.spec` keeps the spec name. The container limits stay in the Docker HostConfig. A node with `--cpus` or `--memory` keeps the spec name in its label (Open Question 3).

## Architectural Decisions

- The size table is the one source of the docker values. The table copies the console values of decision 3.
- The container HostConfig is the source of the limits of an existing node. The spec label is not, because old labels carry the old meaning.
- The two overrides are docker-only. The console and exedev providers refuse them.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | table argv, invalid names, host CPU refusal, admission, default, overrides, fork and recreate limits, unreadable limits | US-001 to US-003 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | flag parsing, notice line, help text | US-002, US-004 |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | console and exedev refusal of `--cpus` and `--memory` | US-002 |

## Design Principles

- One size name means the same on each provider (decision 3).
- No existing node changes size without a flag that the operator gives.
- No code comments; names, types, and tests carry the intent.
- Under the operator decision of 2026-12-18 (E2 Q1, option B), E5 changes only the CLI, the help, the tests, and the changelog. The docs-and-replay task after E7 updates `docs/`.

## Out of Scope

- `docs/lifecycle-commands.md` and `.agro/skills/`: the docs-and-replay task after E7.
- The SIZE column of `list`: E6.
- Console size values: decision 17, precondition in C4.
- exedev sizes: decision 13. `consoleOnlyFlag` already refuses exedev `--spec`.
- A `--spec` on `recreate`.

## Open Questions

None. The operator decided each question on 2026-12-18:

1. The docker default spec is `n4` (2 CPUs, 4 GiB). The new `n4` equals the current `n2` in CPUs and memory.
2. `fork` and `recreate` keep the measured limits of the source container (US-003).
3. A node with `--cpus` or `--memory` keeps the spec name in its label. E6 shows the real limits in SIZE.
4. US-005 creates `agro-size-e5a` and `agro-size-e5b` on local Docker only, and destroys both at the end of US-005. US-005 touches no protected node. E5 has no paid run.

## Acceptance Criteria

- [ ] Docker `--spec` maps the six table names to the console CPUs and memory, and refuses any other name.
- [ ] Docker `create` without `--spec` uses `n4`.
- [ ] `--cpus` and `--memory` override the table on docker `create` and `fork`, and the console and exedev providers refuse them.
- [ ] `fork` and `recreate` keep the limits of the source container unless a size flag is given.
- [ ] Docker `create` and `fork` with `--spec` print the old and the new meaning on stderr.
- [ ] `pnpm typecheck` exits 0, `pnpm build` exits 0, and `npx vitest run` fails only on the failures of `evidence/baseline.md`.
- [ ] `.agro/tasks/node-sizes/evidence/manual-review.md` exists.

## Lessons

1. Claim: the CC Safety Net stopped each shell command of the advisor after the E2 cleanup. Evidence: the session's working directory was the E2 worktree `.worktrees/task/node-profiles`. The advisor removed that worktree, and the guard denied the next command with rule `cwd.session-unusable`. The guard named a session restart from a directory that exists as the remedy. The advisor stopped and reported. The supervisor restarted the session from `/home/sandbox/harness`. During the E5 grounding, one `cd` into `.worktrees/task/node-sizes` moved the session directory, and the next command moved the session back to the harness root. Outcome: dropped, because the advisor used the named remedy; the advisor now reads and writes each worktree by path.
2. Claim: the advisor kept lesson 1 out of the plan until Close. Evidence: `next.sh` skips the `close` state when `## Lessons` has content. The supervisor ordered the advisor to keep lesson 1 in the top-level `notes` of `prd.json` and to restore it at Close. Outcome: dropped, because the move kept the Close step in the run.
3. Claim: US-003 needed a test file outside its plan list. Evidence: `fork` and `recreate` now read the container limits, and the fake docker of `hands-docker.test.ts` gave the container id for an unknown template. Six tests failed. The worker stopped and reported BLOCKED. The advisor added the file to the US-003 files. Outcome: fixed in this PR.
4. Claim: the final US-003 tests have no red run before the fix. Evidence: the worker wrote the code before the tests during the BLOCKED stop. The changed code failed 47 tests against the old fixtures, so the tests depend on the limits read. Outcome: dropped, because the tests pin the new limits read and pass on the accepted commit `b0f374b3`.
5. Claim: the US-005 refusal used a node name that the operator did not approve. Evidence: the worker ran `create --name agro-size-e5c --spec n3`. The spec check exits 1 before any container or volume exists, and `grep` found no `agro-size-e5c` resource. Outcome: dropped, because the command created nothing.
6. Claim: the review of PR #1797 found no defect. Evidence: one review pass on `85f68a22` returned no finding. Outcome: dropped, because no finding remains.

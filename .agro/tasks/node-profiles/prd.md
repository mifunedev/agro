# PRD: docker node profiles base, hand, and brain (E2)

Status: APPROVED on 2026-12-18 by the operator.

## User Stories

### US-001: Parse `--profile base|hand|brain` for docker nodes

**Description:** As an operator, I want `agro node create --provider docker --profile <p>` to accept `base`, `hand`, and `brain` so that one flag states the intent of a docker node.

**Acceptance Criteria:**

- [ ] `HandRequest` in `.agro/cli/src/lib/hands/provider.ts` carries a docker profile of type `"base" | "hand" | "brain"`. The console profile type `HAND_PROFILES` (`agro`, `sandbox`) stays unchanged until C2.
- [ ] For `--provider docker`, `parseCreate` in `.agro/cli/src/commands/hands.ts` accepts `--profile base`, `--profile hand`, and `--profile brain`. Without `--profile`, the docker profile is `hand` (spec decision 8).
- [ ] For `--provider docker`, `--profile agro` and `--profile sandbox` exit 1 with `--profile must be base, hand, or brain`.
- [ ] For `--provider console`, `--profile` accepts only `agro` and `sandbox`, as today. For `--provider exedev`, `--profile` exits 1 as today.
- [ ] `--profile` leaves `CONSOLE_ONLY_CREATE_FLAGS` for docker `create`. The flag stays console-only for `fork`.
- [ ] `--docker-socket` on docker `create` sets the profile `brain`. The CLI prints `--docker-socket is an alias of --profile brain for one release` on stderr. `--docker-socket` with `--profile base` or `--profile hand` exits 1 and names both flags.
- [ ] Red tests in `hands-docker.test.ts` and `hands.test.ts` fail before the change and pass after it.
- [ ] `pnpm typecheck` exits 0.

### US-002: Start each docker profile

**Description:** As an operator, I want each profile to start the container of its role so that only a brain holds the socket.

**Acceptance Criteria:**

- [ ] `create` labels each new docker node `agro.hand.profile=<profile>`.
- [ ] Profile `hand`: the `docker run` arguments, the start script, and the `agro` install equal the current hand path. The existing hand tests pass unchanged.
- [ ] Profile `brain`: the arguments equal the current `--docker-socket` path, with the socket mount, `AGRO_GUARD_SETTINGS`, and `BRAIN_START_SCRIPT`.
- [ ] Profile `base` (spec decision 11): no socket mount, no published SSH port, and no `AGRO_HAND_PUBKEY`. The start script holds no `sshd`. PID 1 stays alive under `--init`. `create` skips `installAgro` and needs no brain SSH key.
- [ ] `describe` sets `profile` from the label. A docker node without the label reads `hand`, or `brain` when the socket is mounted. The base has `sshHost: null` and `sshDest: null`.
- [ ] `recreate` and `fork` keep the profile of the source label. `recreate --docker-socket` of a hand still makes a brain. Review amendment (2026-12-18): a `fork` of a brain makes a hand, as before E2, because the brain start script restores the gateways of the copied home.
- [ ] Red tests in `docker-provider.test.ts` and `hands-docker.test.ts` assert the `docker run` arguments of each profile.
- [ ] `pnpm typecheck` exits 0.

### US-003: Reach a base through `docker exec`

**Description:** As an operator, I want `agro node shell` and `agro node exec` to reach a base through `docker exec` so that a base needs no sshd.

**Acceptance Criteria:**

- [ ] `agro node exec <base> [--project <owner>/<repo>] -- <cmd>` runs `docker exec --user sandbox <container> sh -lc <cmd>` and returns the exit status of `<cmd>`.
- [ ] `agro node shell <base>` runs `docker exec -it --user sandbox <container> zsh -l`.
- [ ] Without a Docker endpoint, `shell` and `exec` on a base exit 1 and name the host or a brain.
- [ ] `fetch`, `update`, and `create --project` or `--clone` on a base exit 1 and state that a base has no sshd and no `agro` CLI.
- [ ] Red tests in `shell-hand.test.ts` and `hands-docker.test.ts` assert the `docker exec` arguments and each refusal.
- [ ] `pnpm typecheck` exits 0.

### US-004: Name the profiles in help, messages, and the changelog

**Description:** As an operator, I want the help text and the messages to name `--profile brain` so that each next step uses the new flag.

**Acceptance Criteria:**

- [ ] The `node create` usage line and help in `hands.ts` name `--profile base|hand|brain` for docker and keep `--profile agro|sandbox` for console.
- [ ] The brain hints in `cli.ts:179`, `cli.ts:530`, `retired-verbs.ts:11`, `retired-verbs.ts:19`, `registry.ts:165`, `registry.ts:187`, and `lib/execution/runner.ts:68` name `--profile brain` in place of `--docker-socket`.
- [ ] Each test that pins one of these messages changes with it: `retired-verbs.test.ts`, `registry.test.ts`, `execution-target.test.ts`, `lifecycle.test.ts`, and `install.test.ts`.
- [ ] `CHANGELOG.md` `[Unreleased]` has one `### Added` entry of 250 characters or less that names `--profile base|hand|brain` for docker nodes and links the E2 issue.
- [ ] `pnpm typecheck` exits 0, and `pnpm test` fails only on the failures of `evidence/baseline.md`.

### US-005: Capture the manual review evidence

**Description:** As the operator, I want a command transcript of each profile so that the review sees the real container of each profile.

**Acceptance Criteria:**

- [ ] Before any create, the story runs one free read-only check through the same path: `agro node list --provider docker`. If the check fails, the story sets `blocked` and creates nothing.
- [ ] Before any create, `docker ps -a --format '{{.Names}}'` and `docker volume ls --format '{{.Name}}'` list no container and no volume named `agro-base-e2`, `agro-hand-e2`, or `agro-brain-e2`. If one name is taken, the story sets `blocked` and creates nothing.
- [ ] With operator approval, the story creates `agro-base-e2`, `agro-hand-e2`, and `agro-brain-e2` on the local Docker endpoint through `pnpm`-built `node .agro/cli/dist/agro.js`. The story never touches `agro-sbx-local`, `local`, `agro-sbx-grad`, or `agro-sbx-local_workspace`.
- [ ] The transcript shows `docker inspect` of each node: the profile label, the socket mount only on the brain, and no sshd process on the base.
- [ ] The transcript shows `agro node exec agro-base-e2 -- uname -a` with exit 0, and one failure path: `agro node fetch agro-base-e2 --project <owner>/<repo>` with exit 1.
- [ ] The story destroys the three nodes with `agro node destroy <name> --provider docker --yes`. `docker ps -a --filter label=agro.hand.name` then lists none of them.
- [ ] `.agro/tasks/node-profiles/evidence/manual-review.md` holds the transcript.

## Summary

E2 of `spec-agro.md` at `origin/task/grade-sandbox-spec` (`59a0b6d5`). The plan grounds in `origin/development` at `f3e62350` (E1 and E10 merged).

Verified current state:

- Docker refuses `--profile`: `--profile` is in `CONSOLE_ONLY_CREATE_FLAGS`, and `consoleOnlyFlag` exits 1 with `--profile applies only to console hands` (`hands.ts:1747-1760`, `hands.ts:1925-1928`).
- `HAND_PROFILES` is `["agro", "sandbox"]` (`provider.ts:86`). The console uses it, and `parseCreate` checks it (`hands.ts:883-885`).
- `--docker-socket` makes a brain (`hands.ts:837-840`, `docker-provider.ts:940-943`, `docker-provider.ts:868`, `docker-provider.ts:882`).
- Each docker node runs sshd (`START_SCRIPT`, `docker-provider.ts:51-61`) and gets `agro` (`installAgro`, `docker-provider.ts:913-925`). `describe` sets `profile: null` (`docker-provider.ts:585`).
- `exec` and `shell` reach each node over SSH (`hands.ts:1294-1317`, `hands.ts:174-178`, `lifecycle.ts:182`).

Approach: the docker profile becomes a request field, a container label, and a start plan. `hand` keeps the current path, `brain` takes the `--docker-socket` path, and `base` drops sshd and `agro`. E3 adds the brain workspace and harness install. E5 changes the sizes. E6 adds the PROFILE column. E7 adds the brain destroy prompt.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/provider.ts` | `HAND_PROFILES`, `HandRequest` | Request type of each provider |
| `.agro/cli/src/commands/hands.ts` | `parseCreate`, `VALUE_FLAGS`, `CONSOLE_ONLY_CREATE_FLAGS`, `consoleOnlyFlag`, `runExec`, `runFetch`, `runUpdate`, `placeProject`, usage and help | Flag parse, refusals, verbs |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `create`, `start`, `plan`, `describe`, `recreate`, `fork`, `START_SCRIPT`, `BRAIN_START_SCRIPT`, `installAgro`, `PS_FORMAT`, `INSPECT_FORMAT` | Container start of each profile |
| `.agro/cli/src/commands/lifecycle.ts` | `runShellCommand`, `sshToHand` | `agro node shell` |
| `.agro/cli/src/cli.ts`, `.agro/cli/src/retired-verbs.ts`, `.agro/cli/src/lib/registry.ts`, `.agro/cli/src/lib/execution/runner.ts` | brain hints | Messages that name `--docker-socket` |
| `CHANGELOG.md` | `[Unreleased]` | Changelog entry |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node create --provider docker --profile base\|hand\|brain` | new flag value | Docker accepts `--profile`. The default is `hand`. |
| `agro node create --docker-socket` | alias | Maps to `--profile brain` for one release, with a stderr notice. |
| `agro node exec` and `agro node shell` on a base | behavior | `docker exec` in place of SSH. |
| `agro node fetch`, `update`, `create --project` on a base | refusal | Exit 1 with a named reason. |
| Docker label `agro.hand.profile` | new label | E6 reads it for the PROFILE column. |

## Storage

The profile is a Docker container label, `agro.hand.profile`. No file and no database change.

## Architectural Decisions

- The label is the source of truth for the profile of a docker node. A node without the label derives `hand`, or `brain` when the socket is mounted (spec Migration).
- Docker and console profiles stay separate types until C2, because the console API accepts only `agro` and `sandbox` until C1 deploys.
- `base` uses `docker exec` from the host or a brain. The caller gains no privilege (spec decision 11).

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | profile parse, default `hand`, `--docker-socket` alias and conflict, base refusals | US-001, US-002, US-003 |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | console keeps `agro\|sandbox`, exedev refuses `--profile` | US-001 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | `docker run` arguments of each profile, label, `describe`, `recreate`, `fork` | US-002 |
| `.agro/cli/src/commands/__tests__/shell-hand.test.ts` | `shell` on a base through `docker exec` | US-003 |
| `retired-verbs.test.ts`, `registry.test.ts`, `execution-target.test.ts`, `lifecycle.test.ts`, `install.test.ts` | hint text | US-004 |

## Design Principles

- One flag states the intent. `hand` stays the default, so `agro node create X` keeps its result.
- The `hand` and `brain` paths keep their current `docker run` arguments. A test pins each path.
- No comments in tracked code (`AGENTS.md` non-negotiable 5).

## Out of Scope

- Brain workspace and harness install (E3), sizes (E5), the PROFILE and SIZE columns (E6), the brain destroy prompt and host-only refusals (E7), the banner (E8), and `recreate --profile` (E4, deferred).
- Console and exe.dev profiles (C2 and C7).
- `docs/lifecycle-commands.md` and `.agro/skills/agro/`. One docs-and-replay task after E7 updates them for E2 to E7 (operator decision 2026-12-18).

## Open Questions

None. The operator decided each question on 2026-12-18:

1. Docs and the paid replay: option B. E2 to E7 change only the CLI, help, tests, and changelog. One docs-and-replay task after E7 updates `docs/lifecycle-commands.md` and `.agro/skills/agro/`, and runs one routing replay with a cap of 12 USD. E2 has no paid run.
2. Live evidence for US-005: approved. The story creates `agro-base-e2`, `agro-hand-e2`, and `agro-brain-e2` on the local Docker endpoint only. The story destroys all three at its end. Cost: 0 USD.
3. `--docker-socket` is an alias of `--profile brain` with a stderr notice. A conflict with `--profile base` or `--profile hand` exits 1.
4. A base runs `exec sleep infinity` under `--init` as root, so the container stays up with no sshd.
5. `fork` and `recreate` keep the source profile from the label. `recreate --docker-socket` of a base exits 1 and names E4.

## Acceptance Criteria

- [ ] `agro node create --provider docker --profile base|hand|brain` creates the container of spec decision 11 and spec § Profiles, and the label `agro.hand.profile` names the profile.
- [ ] `agro node create --provider docker` without `--profile` creates a hand with the current `docker run` arguments.
- [ ] `--docker-socket` maps to `--profile brain` with a stderr notice.
- [ ] `agro node exec` and `agro node shell` reach a base through `docker exec`.
- [ ] Console `--profile agro|sandbox` and exedev behavior stay unchanged.
- [ ] `pnpm typecheck` exits 0, `pnpm build` exits 0, and `pnpm test` fails only on the failures of `evidence/baseline.md`.
- [ ] `.agro/tasks/node-profiles/evidence/manual-review.md` exists.

## Lessons

1. Claim: the CC Safety Net blocked the advisor's first `prd.json` conversion. Evidence: the command ran `node $S/convert-e2.mjs`, and the guard denied it with rule `analysis.dynamic-shell-source`. The guard named a literal command string as the remedy. The advisor wrote the converter with the Write tool and ran it by its literal path. Outcome: dropped, because the rerun used the named remedy.
2. Claim: the advisor damaged the draft plan during an STE fix. Evidence: a line-number `sed` replaced the US-002 and US-003 description lines with criterion text. The first body of issue #1794 copied the damage. The advisor restored both descriptions with the Edit tool and rebuilt the issue body before the plan commit `e231350a`. Outcome: fixed in this PR.
3. Claim: US-004 needed two files outside its plan list. Evidence: `.agro/scripts/install.sh:67` and `:303`, and the endpoint refusal of `docker-provider.ts`, still named `--docker-socket`. The advisor added both to the story files before dispatch (`8c6ca5aa`). Outcome: fixed in this PR.
4. Claim: the docker `ps` and `inspect` parsers accept the old field counts. Evidence: US-002 (`71b6bf83`) reads 6 to 8 and 8 to 10 fields, because the fixtures of `destroy.test.ts` and `hands.test.ts` build lines in the old format. Docker always returns every field of the format. Outcome: dropped, because a missing field reads as no label and no socket, which is the legacy behavior.
5. Claim: a fork of a brain now makes a brain. Evidence: US-002 criterion 6 keeps the source profile. The fork checks the socket endpoint first, so the caller already holds the socket. Outcome: fixed in this PR, with no privilege gain.
6. Claim: the missing-endpoint refusal of US-003 fires only in a narrow window. Evidence: finding a base already needs Docker, so without Docker the provider preflight exits first. Outcome: dropped, because the preflight gives the same result earlier.
7. Claim: the live review did not capture a brain. Evidence: `agro node destroy` refuses a node that mounts the socket (`docker-provider.ts:429`), and the worker rules ban `agro destroy` in the sandbox. No allowed command in the sandbox could remove a brain that the worker created. The operator chose option A on 2026-12-18: the US-002 unit tests cover the brain row. Outcome: dropped from this PR; E7 adds a live brain capture (`closeout-recommendation.md`).
8. Claim: the container-inspect guard denied a template of the US-005 worker. Evidence: the template held `{{range .Config.Env}}` to show whether `AGRO_HAND_PUBKEY` was absent on the base. The guard named a narrow template as the remedy. The worker narrowed the template to the label, the mounts, and the ports, and did not read the environment again. The US-002 unit tests cover the absent key. Outcome: dropped, because the worker used the named remedy.
9. Claim: the US-005 `fetch` check used a scratch `AGRO_HOME`. Evidence: `fetch` looks for projects under `$AGRO_HOME/workspaces/harness`, and this sandbox keeps the harness at `/home/sandbox/harness`. The worker set `AGRO_HOME` to a scratch directory with a link to the harness, recorded both runs, and deleted the directory. No guard blocked the run. Outcome: dropped, because the setup only reached the base refusal under test.
10. Claim: the container-inspect guard denied an advisor tracker write. Evidence: the `jq` write of the US-005 note held the phrase of lesson 8, and the guard matched the text. The advisor stopped and asked. The operator chose option A on 2026-12-18: write the note with the Edit tool. Outcome: dropped as a recorded guard event with operator approval.
11. Claim: the first review pass found two defects. Evidence: a fork of a brain restored the gateways of a brain, and `node exec` on a base sent no stdin because `docker exec` had no `-i`. Repairs: `dbe9ccd4` (a fork of a brain makes a hand, the amendment of US-002 criterion 6) and `d1a6bce1`. Outcome: fixed in this PR.
12. Claim: the second review pass found that `node shell` on a base failed without a terminal. Evidence: `docker exec -it` refuses to run when stdin is not a TTY. Repair: `13821070` adds `-t` only when stdin is a TTY. Outcome: fixed in this PR.
13. Claim: the third review pass found three defects. Evidence: `node list` read the host source of the socket mount. The other verbs read the path in the container. Thus an unlabeled brain listed as a hand on some hosts. `node exec` on a stopped base printed only the raw docker error. `node exec` on a base had no TTY. Repairs: `872a0630` reads the path in the container for each unlabeled row. The advisor added `hands.test.ts` to the US-002 files, because that test pins the docker calls of the list. `38a0e014` prints an agro error with the `node resume` hint. Outcome: fixed in this PR for the first two. The advisor dropped the third, because `node exec` on a hand also runs ssh without `-t` (`hands.ts:178`).
14. Claim: the fourth review pass found two defects. Evidence: `node exec` and `node shell` on a base started in the last `WORKDIR` of the image (`${AGRO_PROJECT_ROOT}`), not in home. One failed mount read of an unlabeled container failed all of `node list`. Repairs: `1d035c56` passes `-w /home/sandbox`, and `0f950667` lists that row as a hand and keeps the list. The fifth and last review pass on `a19270d7` found no defect. Outcome: fixed in this PR.
15. Claim: two stories went past the repair limit of `next.sh`. Evidence: US-003 has `rounds: 4` and US-002 has `rounds: 3`, and `next.sh` blocks a story with more than 2 rounds and has no override. The operator approved US-003 round 3 on 2026-12-18. Later that day, the operator chose option A with a hard stop for US-003 round 4 and US-002 round 3. The advisor recorded the true counts, and `next.sh` printed `blocked` while US-003 round 3 was open. Outcome: dropped, because the operator approved each round.
16. Claim: the CC Safety Net refused an edit of a worker in the third review round. Evidence: the worker tried to edit `docker-provider.ts` with a Python heredoc. The worker did not retry it in another form. The worker made the edit with the Edit tool. The worker rules name the Edit tool for edits. The effect of the refused command and of the edit is the same. Outcome: dropped as a disclosed guard event.
17. Claim: the advisor did not use the guard exception of 2026-12-18. Evidence: the operator allowed the Edit tool for tracker notes in `prd.json` and `prd.md` when the container-inspect guard blocks the text. No guard blocked a tracker write of the advisor in the repair rounds; each `prd.json` write ran through `jq`. Outcome: dropped, because the exception had no use.
18. Claim: the CC Safety Net denied the advisor's first write of the PR body at Close. Evidence: the command used an unquoted heredoc with shell variables, and the guard denied it with rule `analysis.unsupported-heredoc`. The guard named a quoted delimiter as the remedy. The advisor wrote the body again with a quoted heredoc and literal values. Outcome: dropped, because the rerun used the named remedy.

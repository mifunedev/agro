# PRD: Fixes before release 0.53.0 (6c)

Status: APPROVED

## User Stories

### US-001: A destroy without a container never deletes a volume

**Description:** As an operator, I want a second destroy to keep a home volume so that I do not lose its logins and projects.

**Acceptance Criteria:**

- [ ] `destroy <name>` with no container and with the labeled volume `agro-hand-<name>` exits 1, changes nothing, and runs no `volume rm` and no `image rm`. The age and the users of the volume do not change this result.
- [ ] The error names the volume, says that the volume can hold kept data, names `--volume agro-hand-<name>` for a new node, and names `docker volume rm agro-hand-<name>` for a delete.
- [ ] `destroyBrain` with `keepVolume`, then `destroy` of the same name, runs no `volume rm`. One test runs the two calls in sequence.
- [ ] No message of `create`, `fork`, or a failed cleanup tells the operator to run `agro node destroy` to remove a volume. Each of these messages names `docker volume rm agro-hand-<name>`. When the container of the failed call stays, the message still names `agro node destroy <name>`.
- [ ] When a fork image and the volume stay after a failed cleanup, the message names `docker volume rm agro-hand-<name>` first and `agro node destroy <name>` second.
- [ ] A destroy of a hand or a base with a container still removes the container, the fork image, and its labeled volume. A destroy with only a leftover fork image still removes the image.
- [ ] The help of `agro node` states that a destroy without a container keeps the volume.
- [ ] Each new test fails before the change and passes after it.

### US-002: The agy wrapper gives search filters to the secret-path guard

**Description:** As an operator, I want the secret-path guard to see each search filter of `agy` so that a search for secret files gets a denial.

**Acceptance Criteria:**

- [ ] `grep_search` with `SearchPath` `src` and `Includes` `[".env"]` gets `deny`. The same call with `Includes` as the string `*.pem` gets `deny`.
- [ ] `find_by_name` with `SearchDirectory` `.` and `Pattern` `*.pem` gets `deny`. The same call with `Extensions` `["pem"]` gets `deny`.
- [ ] Each filter of a list is checked. `Includes` `["*.ts", ".env"]` gets `deny`.
- [ ] A filter that excludes files does not cause a denial: `Includes` `["!**/.env"]` and `Excludes` `[".env"]` get `allow`.
- [ ] `Includes` `["*.ts"]`, `Includes` `[".example.env"]`, `Pattern` `*.md`, and `Extensions` `["go"]` get `allow`.
- [ ] The `Query` text of `grep_search` is not a filter: `Query` `.env` with `SearchPath` `src` gets `allow`.
- [ ] `deny-secret-paths.sh` accepts `tool_input.glob` as a string or as a list of strings. A string gives the same decision as before.
- [ ] Each new `deny` test for a filter fails before the change and passes after it.

### US-003: The login banner shows the hand profile for each hand

**Description:** As an operator, I want `profile: hand` in the login banner of each hand so that I get the correct role and next step.

**Acceptance Criteria:**

- [ ] A node with `agro` and `/etc/ssh/sshd_config.d/agro.conf`, without the Docker socket and without `SANDBOX_NETWORK`, shows `profile: hand` and the next step of a hand.
- [ ] A node with `agro` and without that sshd file shows `profile: base`, also when `SANDBOX_NETWORK` is `agro-hands`.
- [ ] A node with the Docker socket still shows `profile: brain`, and a node without `agro` still shows `profile: base`.
- [ ] The new test fails before the change and passes after it.

### US-004: The docs and the skill match the fixes

**Description:** As an operator, I want the docs and the `/agro` skill to state the new rules so that agents and people get the correct procedure.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` states that a destroy without a container keeps the volume and names the delete command. It has no text that says that a second destroy deletes a volume, and the danger block is gone.
- [ ] `docs/security-considerations.md` and `docs/runtimes/overview.md` name `--profile brain` and its alias `--docker-socket` as the flags that mount the Docker socket, and `agro node recreate <hand> --docker-socket` as the graduation.
- [ ] `docs/harnesses/antigravity-cli.md` states that the secret-path guard also checks the search filters.
- [ ] `SKILL.md` and `node.md` of `/agro` let an agent destroy a base that the task did not create only when the operator names that base and asks for its destroy in the current request. Each of these places states the rule: the profile rules, step 9 of the base procedure, and the cleanup.
- [ ] The skill states that the exception never applies to a brain. Every other base stays.
- [ ] The frontmatter of `SKILL.md` is byte-identical to `origin/development`. `SKILL.md` has 120 lines or less.
- [ ] `agro-skill.test.ts` pins the exception, the brain limit, and the keep rule.
- [ ] `CHANGELOG.md` has one entry under `### Fixed` for each of #1812, #1809, and #1815, one entry for the docs fix #1811, and one entry under `### Changed` for the base exception.
- [ ] `ste-check.sh` exits 0 on each changed prose file, or reports only findings that `origin/development` also has.

### US-005: Freeze and manual review evidence

**Description:** As an operator, I want a command transcript and a frozen text so that the paid replay runs one time.

**Acceptance Criteria:**

- [ ] `evidence/manual-review.md` holds a transcript of the hook wrapper, the banner, and the help through their real entry points. It also holds the second destroy against a fake `docker` program on `PATH`. The transcript uses new temp paths and no live Docker resource.
- [ ] `evidence/freeze.md` records the SHA-256 of each file that the routing replay hashes, and names each changed file.
- [ ] The story starts after two reviews of the text and code, and no hashed file changes after the freeze.

### US-006: One routing replay at the frozen text

**Description:** As an operator, I want one paid replay so that `decisions.json` matches the new text.

**Acceptance Criteria:**

- [ ] The replay runs the 17 cases one time, and the total cost is 12 USD or less. The advisor checks the cost after each part.
- [ ] Each case matches its expected route and owners. The run stops at the first mismatch.
- [ ] `decisions.json` holds the recorded results, and `sandbox-routing.test.ts` passes.
- [ ] `evidence/replay.md` records the cost of each case and the total.

## Summary

Section 18 of the advisor brief approves this task before release 0.53.0. The scope is #1812, #1809, #1815, #1811, and the base-destroy exception. Verified state at `b9336706`:

- `destroy` in `docker-provider.ts` sends a name without a container to `removeLeftover`. That function deletes each labeled volume that is 10 minutes old or older and has no user. A kept volume has the same labels as a leftover volume. Docker cannot change the labels of an existing volume, so no check can tell the two apart.
- `create` also tells the operator to run `agro node destroy` when the volume exists. That text leads directly to the loss.
- `agro-agy-hook.sh` gives the guard only `command`, `file_path`, and `path`.
- The installed `agy` 1.6.0 binary names the arguments. `grep_search` has `SearchPath`, `Query`, and `Includes`, a list of glob patterns in which a leading `!` excludes. `find_by_name` has `SearchDirectory`, `Pattern` (a glob), `Excludes` (a list of globs), and `Extensions` (a list without the leading dot). The check read the struct tags in the binary and cost nothing.
- `tier-banner.sh` shows `hand` only with `SANDBOX_NETWORK=agro-hands`. The provider sets that value only for a hand that a brain in a container creates. Only the start script of a hand or a brain writes `/etc/ssh/sshd_config.d/agro.conf` on a `mifunetu` node, and a base never runs that script.

The approach: a destroy without a container refuses and keeps the volume. The operator deletes a leftover volume with `docker volume rm`.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/docker-provider.ts` | `destroy`, `removeLeftover`, `YOUNG_VOLUME_MS`, `claimVolume`, `abandon`, `cleanup`, the create check | The volume rule and the messages |
| `.agro/cli/src/commands/hands.ts` | The help text | The destroy rule |
| `.agro/hooks/agro-agy-hook.sh` | The `jq` translation | The search filters |
| `.agro/hooks/deny-secret-paths.sh` | The input fields | A list in `glob` |
| `.devcontainer/mifunetu/tier-banner.sh` | `mifunetu_tier_banner` | The hand condition |
| `.agro/skills/agro/SKILL.md`, `.agro/skills/agro/references/node.md` | The base rules | The exception |
| `docs/lifecycle-commands.md` | Name collisions, cleanup, destroy table, confirmation policy | The volume rule |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node destroy <name>` without a container | Changed | Exits 1 and keeps a labeled volume |
| `agro node create` and `fork` errors | Changed | Name `docker volume rm` for a volume |
| `agy` `PreToolUse` guard | Changed | Denies a search filter for secret files |
| Login banner | Changed | `profile: hand` for a hand that the host created |
| `/agro` skill | Changed | An agent can destroy a base that the operator names |

## Storage

N/A: the change adds no label, file, or schema. The volume rule needs no marker, so it also protects volumes that 0.52.0 kept.

## Architectural Decisions

- Refuse in place of a marker. A marker would not cover a volume that 0.52.0 kept, and a typed name would not protect the volume with `--yes`.
- The age check and the user check go away with `removeLeftover`, because no code path deletes a volume without its container.
- The wrapper translates `agy` names, and the guard owns the patterns. The guard accepts a list, so the wrapper runs the guard one time.
- `Extensions` values become `*.<extension>` globs. Excluding filters are dropped, because they do not name a target.
- The sshd file is the sign of a hand. `SANDBOX_NETWORK` stays in the start script, because a change there would replace more than the banner needs.
- Affected surfaces. Applied: host and sandbox, lifecycle door, canonical hooks and skill, public docs, verification. Not applicable: Herdr and tmux processes, provider mirrors (symlinks), parallel operation.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | Keep then destroy; labeled volume without a container; create, owner, and cleanup messages | US-001 |
| `.agro/cli/src/commands/__tests__/shell-hand.test.ts` | `agro destroy <name>` of a name without a container keeps the volume | US-001 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | Help text | US-001 |
| `.agro/scripts/__tests__/agy-hooks.test.ts` | Filter cases | US-002 |
| `.agro/scripts/__tests__/tier-banner.test.ts` | Hand without `SANDBOX_NETWORK` | US-003 |
| `.agro/scripts/__tests__/agro-skill.test.ts` | Base exception | US-004 |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | Recorded decisions | US-006 |

## Design Principles

- Fail closed when the CLI cannot prove that data is disposable.
- Delete the obsolete leftover path.
- No comments in tracked code.

## Out of Scope

- Issues #1808, #1810, #1813, #1814, and #1791.
- Brace patterns such as `*.{pem,key}`. The guard does not expand them for any coding harness.
- The release, the live capture, and the F1 proof. The operator runs them after this task.
- A change to the routing cases.

## Open Questions

None. The advisor recorded these recommendations as the answers under sections 13 and 18 of the brief:

1. Volume rule: a destroy without a container refuses and names `docker volume rm`.
2. `agy` arguments: the free check confirmed the names, so the task fixes #1809 and needs no limit in the changelog.
3. Banner: the sshd file alone marks a hand.

## Acceptance Criteria

- [ ] `pnpm typecheck` and `pnpm build:harness` exit 0. `npx vitest run` fails only tests that `evidence/baseline.md` lists.
- [ ] The total replay cost is 12 USD or less, with one run.
- [ ] CI passes on the PR head and on `development` after the merge.
- [ ] The run creates no live resource and touches no protected node.

## Lessons

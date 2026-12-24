# PRD: Node login user `mifune` (E11)

Status: DRAFT

## User Stories

### US-001: The image creates the user `mifune`

**Description:** As the operator, I want the image `mifunetu` to log in as `mifune` so that the prompt reads `mifune@<node name>`.

**Acceptance Criteria:**

- [ ] `.devcontainer/Dockerfile` defines the user name once, as `ARG AGRO_NODE_USER=mifune`, and each later reference to the user or the home uses that argument.
- [ ] The `mifunetu` stage creates `mifune` with uid 1000, the home `/home/mifune`, and the shell `/bin/zsh`. The stage creates no account named `sandbox`.
- [ ] The `mifunetu` stage creates the symlink `/home/sandbox -> /home/mifune`.
- [ ] The image has the label `agro.node.user=mifune`, and `devcontainer.json` and the `devcontainer.metadata` label name `remoteUser` `mifune` and `workspaceFolder` `/home/mifune/harness`.
- [ ] `.agro/install/` files, `.agro/hooks/agy-hooks.json`, `.agro/hooks/agro-agy-hook.sh`, and `.devcontainer/mifunetu/tier-banner.sh` name `/home/mifune` or resolve the home at run time.
- [ ] `verify-sandbox-image.sh` and `mifunetu-smoke.sh` check the user `mifune`, uid 1000, and the symlink.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/mifunetu-image.test.ts .agro/scripts/__tests__/verify-sandbox-image.test.ts .agro/scripts/__tests__/mifunetu-smoke.test.ts .agro/scripts/__tests__/agy-hooks.test.ts .agro/scripts/__tests__/tier-banner.test.ts` exits 0.
- [ ] Typecheck passes.

### US-002: The boot path finds the login user at run time

**Description:** As the operator, I want each boot script to work in both images so that an old sandbox keeps its paths.

**Acceptance Criteria:**

- [ ] Each script under `.agro/scripts/` and `.devcontainer/` that runs inside a node resolves the login user and the home from uid 1000 (`getent passwd 1000`). No such script names `sandbox` or `mifune` as a literal user.
- [ ] `docker-compose.yml` and `docker-compose.image-only.yml` mount the home volume at `${AGRO_NODE_HOME}` and the harness at `${AGRO_NODE_HOME}/harness`, and the healthcheck path uses `${AGRO_NODE_HOME}`.
- [ ] When `AGRO_NODE_HOME` is unset, `docker-compose.sh` sets it from the label `agro.node.user` of the image that the run uses. An image without the label gives `/home/sandbox`. An image that does not exist locally gives `/home/mifune`.
- [ ] A test runs `docker-compose.sh --print-argv` against a fake `docker` for each of the three cases and observes the resolved value.
- [ ] `sandbox-upgrade-smoke.sh` seeds a home volume with the old image as `sandbox`, boots the new image on the volume, and checks that `/home/sandbox/...` paths in the volume still resolve through the symlink.
- [ ] `.github/workflows/sandbox-compatibility.yml` and `sandbox-boot-smoke.sh` run their `docker exec` commands as the user from the image label.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__` exits 0, except for the baseline failures.

### US-003: The docker provider records and uses the node user

**Description:** As a brain operator, I want the CLI to reach each docker node as its own user so that one CLI manages each node.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/lib/node-user.ts` exports `LEGACY_NODE_USER = "sandbox"`, `NODE_USER = "mifune"`, and one function that maps a label value to a user. An empty or absent label maps to `sandbox`.
- [ ] At `node create` and `node recreate`, the docker provider reads `agro.node.user` from the image, mounts the home volume at `/home/<user>`, and writes the label `agro.node.user=<user>` on the container.
- [ ] Each `docker exec --user`, the SSH destination `<user>@<host>`, the VS Code attach label, and the home paths of the provider use the user of the container label.
- [ ] Old node without the label: a test with inspect output that lacks `agro.node.user` observes `--user sandbox`, `sandbox@<host>`, and `/home/sandbox` paths.
- [ ] Recreate on the new image: a test observes that `recreate` of an unlabeled node on an image labeled `mifune` mounts the volume at `/home/mifune` and writes the label `mifune`.
- [ ] Fresh `known_hosts`: a test observes that the ssh argv to a labeled node is `-o StrictHostKeyChecking=accept-new -o HostKeyAlias=<alias>` followed by `mifune@<host>`, with no other change.
- [ ] Stored git remote `sandbox@<host>`: a test observes that `node create --project` and the push path set the remote to `mifune@<host>:projects/<owner>/<repo>` and report the action `set-url` with the previous URL. The fetch check prints the `git remote set-url` command for a stored `sandbox@` URL.
- [ ] `--json` callers: `agro node list --provider docker --json` keeps each key and value type of the current output. The `ssh` value names the user of the label.
- [ ] `console-provider.ts` keeps `sandbox@`.
- [ ] `pnpm exec vitest run .agro/cli` exits 0, except for the baseline failures. Typecheck passes.

### US-004: The registry sandbox uses the node user

**Description:** As the operator, I want `agro node shell`, `agro harness`, and `agro tool` to use the user of the registry sandbox so that each command works after a recreate.

**Acceptance Criteria:**

- [ ] `node shell` of a registry sandbox, `harness.ts`, `tool.ts`, and `execution/status.ts` get the user from the label `agro.node.user` of the sandbox container through `node-user.ts`. An unlabeled container gives `sandbox`.
- [ ] `SANDBOX_HARNESS_PREFIX`, `SANDBOX_INSTALL_SET`, and the other home paths of the CLI derive from `/home/<user>`.
- [ ] A test for each command observes `-u sandbox` for an unlabeled container and `-u mifune` for a labeled container.
- [ ] `pnpm exec vitest run .agro/cli` exits 0, except for the baseline failures. Typecheck passes.

### US-005: The docs name the new user and the migration

**Description:** As a reader, I want the docs to name `/home/mifune` and the migration window so that I know when a sandbox changes user.

**Acceptance Criteria:**

- [ ] `AGENTS.md` (glossary, harness folder), `.agro/skills/supervisor/SKILL.md` (harness folder rule), `docs/`, `README.md`, `.example.env`, and the skills name `/home/mifune/harness` for a sandbox on the new image.
- [ ] The same files state that a sandbox keeps `/home/sandbox/harness` until a recreate on the new image, and that the symlink `/home/sandbox` stays for one release.
- [ ] `docs/lifecycle-commands.md` states that each stored git remote `sandbox@<host>` needs a new URL after a recreate, and that console nodes keep `sandbox`.
- [ ] `CHANGELOG.md` has a `### Changed` entry under `## [Unreleased]`.
- [ ] `ste-check.sh` has no findings on the changed lines.

### US-006: Routing replay

**Description:** As the operator, I want one routing replay when a hashed routing file changes so that the routing fixture matches the new docs.

**Acceptance Criteria:**

- [ ] If no file in `.agro/scripts/__tests__/helpers/sandbox-routing.ts` changes, the story records that no replay ran.
- [ ] Otherwise, one replay runs on `claude-opus-5-5` at a cost of 13 USD or less, 17 of 17 cases match, and `fixtures/sandbox-routing/decisions.json` is rebuilt.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.

### US-007: Manual review transcript

**Description:** As a reviewer, I want a command transcript so that I can check the user resolution without a new container.

**Acceptance Criteria:**

- [ ] `.agro/tasks/node-user/evidence/manual-review.md` records the built CLI help for `node shell` and `node create`, and `docker-compose.sh` with `docker compose config` for a random image name that does not exist.
- [ ] The transcript creates no container, no volume, and no image. A read-only `docker ps -a` and `docker volume ls` before and after show no new name.
- [ ] The transcript passes each environment value inline on the command.

## Summary

Decision 22 and epic E11 of `spec-agro.md` (commit `3e568bf3`) rename the login user of the image `mifunetu` from `sandbox` to `mifune`. Section 33 of the advisor brief adds the migration rule, the scope, and the bind mount. Section 33b names the user `mifune`.

Current state (`origin/development` `36d63360`): the `mifunetu` stage of `.devcontainer/Dockerfile` runs `useradd -m -u 1000 -s /bin/zsh sandbox` (line 64), and the agro image builds on that stage. 91 tracked files outside `.agro/tasks` hold 411 lines with `/home/sandbox`. The CLI names the user `sandbox` in `docker-provider.ts`, `hands.ts`, `lifecycle.ts`, `cli.ts`, `harness.ts`, `tool.ts`, and `execution/status.ts`.

Approach: the image carries the user in the label `agro.node.user`. The CLI copies the label to each docker node at create and reads the label to reach the node. An absent label means `sandbox`. Scripts on the harness bind mount resolve the user from uid 1000, because they also run in old images, including the sandbox of this session.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.devcontainer/Dockerfile` | stage `mifunetu`, `useradd`, `USER`, `WORKDIR`, `LABEL` | Creates the user, the symlink, and the label |
| `.devcontainer/docker-compose.yml`, `docker-compose.image-only.yml` | `volumes`, `healthcheck` | Mount the home and the harness |
| `.agro/scripts/docker-compose.sh` | argv build | Resolves `AGRO_NODE_HOME` from the image label |
| `.devcontainer/entrypoint.sh` | `sandbox_ownership`, `id -u sandbox` | Boot as root, then hand files to uid 1000 |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `HOME_DIR`, `VSCODE_ATTACH_LABEL`, `start`, `parseInspect`, `sshDest` | Docker node create, exec, and SSH |
| `.agro/cli/src/commands/hands.ts` | `sshOptions`, remote `set-url`, `--json` rows | SSH argv, git remotes, machine output |
| `.agro/cli/src/lib/execution/status.ts`, `commands/harness.ts`, `commands/tool.ts`, `commands/lifecycle.ts` | `user: "sandbox"` | Registry sandbox exec |
| `.agro/cli/src/lib/harnesses/catalog.ts` | `SANDBOX_HARNESS_PREFIX` | Home path in the sandbox |
| `.agro/cli/src/lib/hands/console-provider.ts` | `sandbox@` | Stays unchanged |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Image label `agro.node.user` | Added | Names the login user of the image and of each docker node |
| `AGRO_NODE_HOME` | Added | Compose mount root; `docker-compose.sh` resolves the default |
| Prompt | Changed | Reads `mifune@<node name>` on a new image |
| SSH destination, `--json` `ssh` value | Changed | Name the user of the node label |
| `/home/sandbox` symlink | Added for one release | Keeps old absolute paths in a home volume working |

## Storage

The home volume keeps its files. The uid stays 1000, so file ownership stays valid. The container label `agro.node.user` holds the user of each docker node. No registry file changes.

## Architectural Decisions

- The image label is the one source of the user name. The CLI copies the label at create, so a pinned older image gives `sandbox` and a new image gives `mifune`.
- An absent label means `sandbox`. This rule reaches each node made before this change.
- Scripts that run inside a node resolve the user from uid 1000. A literal name breaks either the old image or the new image.
- Console nodes keep `sandbox` until agro-console adopts the image (section 33, decision 3).
- This sandbox is not recreated and keeps `/home/sandbox/harness`.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | user, uid, home, symlink, label in the Dockerfile | US-001 |
| `.agro/scripts/__tests__/verify-sandbox-image.test.ts`, `mifunetu-smoke.test.ts` | the checks name `mifune` and the symlink | US-001 |
| `.agro/scripts/__tests__/docker-compose*.test.ts` | labeled, unlabeled, and absent image | US-002 |
| `.agro/scripts/__tests__/entrypoint.test.ts`, `sandbox-healthcheck.test.ts`, `provision-python.test.ts` | uid 1000 resolution in both images | US-002 |
| `.agro/scripts/__tests__/sandbox-upgrade-smoke.test.ts` | legacy volume on the new image | US-002 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | label write, unlabeled node, recreate adoption | US-003 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | ssh argv, stored remote, `--json` keys | US-003 |
| `.agro/cli/src/__tests__/harness.test.ts`, `tool.test.ts`, `shell-hand.test.ts` | `-u` for labeled and unlabeled containers | US-004 |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | the hashes of changed routing files | US-006 |

## Design Principles

- One source of truth: the image label names the user.
- Keep one rule for old nodes: an absent label means `sandbox`.
- Code is the source of truth. Add no comments.
- Change no behavior of console nodes.

## Out of Scope

- Console and exe.dev nodes.
- A recreate of this sandbox or of any existing node.
- The removal of the `/home/sandbox` symlink. The next release removes the symlink.
- Files under `.agro/tasks/` and released `CHANGELOG.md` sections.
- The v0.55.0 release. The release runs after the merge, under `/release`.

## Open Questions

None. The operator chose the user name `mifune` on 2026-12-24 13:05 (brief section 33b), after a council on `mifunetu`, `mifune`, and `mifunedev`.

## Acceptance Criteria

- [ ] A new image logs in as `mifune`, uid 1000, home `/home/mifune`, with the symlink `/home/sandbox`.
- [x] The CLI reaches an unlabeled docker node as `sandbox` and a labeled docker node as the label user.
- [x] Each script that runs inside a node works in the old image and in the new image.
- [x] The docs state the migration window and the recreate that adopts the new user.
- [x] `CHANGELOG.md` has the `### Changed` entry under `## [Unreleased]`.
- [x] If a hashed routing file changes, the replay matches 17 of 17 cases at 13 USD or less.
- [ ] CI: Harness and CI: Sandbox Boot Guard are green on the PR head.

## Lessons

- Review 1 (medium) found 5 defects: the root uid in the local target, the compose pull order, the brain home under root, `recreate` without `ensureImage`, and the docs for a direct `docker compose` run. Evidence: US-002 round 2, US-003 round 1, US-004 round 2, US-005 round 1 in `prd.json`. Outcome: fixed in this PR.
- Review 2 (medium) found 3 defects. Two were fixed in round 3 (US-002 compose subcommand after the global flags, US-004 account match by the home of `AGRO_PROJECT_ROOT`), each with a red test, under the operator approval in brief section 33c. The third said that console nodes still use `sandbox`. Outcome: fixed in this PR (two); dropped (one), because operator decision 3 limits the scope to the docker image and the docker provider, and console nodes keep `sandbox`.
- Review 3 (medium) found these defects: bash 3.2 array expansion, the image default of the compose file, the `containerUser` failure on a failed inspect, the `AGRO_PROJECT_ROOT` prefix match, the t3-mobile home, and the lost `agro restart` hint of `node shell`. Evidence: US-002 round 4, US-003 round 2, US-004 rounds 3 and 4. Outcome: fixed in this PR.
- Review 4 (medium) found 1 defect: the local build tag did not read the user from the build-context Dockerfile. Evidence: US-002 round 5 at `70219f89`. The advisor reviewed the round 5 diff and ran no fifth full review. Outcome: fixed in this PR.
- The manual review found that `agro node shell --help` still said `-u sandbox`. Evidence: US-007 transcript, US-003 round 3 at `67adc251` with the red test `shell-help.test.ts`. The advisor reviewed the 3-line diff and wrote `reviewed` at `67adc251` without another full review. Outcome: fixed in this PR.
- US-002 (5 rounds), US-003 (3 rounds), and US-004 (4 rounds) went past the 2-round cap. Evidence: the advisor set `blocked` after review 2; the operator approved the repairs in brief section 33c; the later rounds were defects inside this change with one fix each. Outcome: dropped, a process observation with no code change.
- The advisor moved the session into the worktree four times: two `cd` commands before the replay, one `cd` into `evidence/replay` to read results, and one `cd <worktree> ... ; cd /home/sandbox/harness` for the replay `build`. Evidence: each slip returned to the harness root at once; later commands used `(cd <worktree> && ...)` subshells or `git -C`. Outcome: dropped, a process observation.
- Guards blocked seven commands, and each block used the named remedy with no bypass: a variable script path (a literal path), a python heredoc (the Edit tool), `git restore` (a named stash), an unquoted heredoc (a quoted delimiter or the Write tool), a worker `bash -c "$S"` (skipped; the string was checked statically), a worker `docker image inspect` without `--format` (the narrow `--format` that the guard named), and an advisor `jq` filter whose notes text held the word `env` (the notes text was reworded). Outcome: dropped, tooling friction.
- One paid replay ran on `claude-opus-5-5` in two batches with a cap check before each: 17 of 17 cases match at 11.5790592 USD of the 13 USD cap. Evidence: `evidence/replay.md`. Outcome: fixed in this PR (`decisions.json` rebuilt).
- Two baseline tests fail: `bundle-identity` standalone clipboard (port 3500 is in use) and `slack-lock` US-009 signal tests under full-suite load (28 of 28 pass alone). Evidence: `evidence/baseline.md`, the Close run. Outcome: dropped, test flakes outside this change.

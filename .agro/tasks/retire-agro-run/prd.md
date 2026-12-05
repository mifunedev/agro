# PRD: Retire agro run

Status: DRAFT

## User Stories

### US-001: Move the mifunetu image reference out of the microVM module

**Description:** As the operator, I want the docker hands provider to keep working after the microVM module goes away. Hands stay the isolated execution place.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/lib/version.ts` exports `MIFUNETU_IMAGE` with the value `ghcr.io/mifunedev/mifunetu` and exports `mifunetuImageRef(version)`. For a release version, `mifunetuImageRef` returns `ghcr.io/mifunedev/mifunetu:<version>`. For a version that `parseReleaseVersion` rejects, `mifunetuImageRef` throws.
- [ ] `git grep -n 'microvm-target' .agro/cli/src/lib/hands` prints nothing.
- [ ] `pnpm exec vitest run .agro/cli/src/lib/hands/__tests__/docker-provider.test.ts .agro/cli/src/commands/__tests__/hands-docker.test.ts` exits 0.
- [ ] `pnpm typecheck` exits 0.

### US-002: Delete the run verb and its execution targets

**Description:** As the operator, I want agro to stop building isolation inside the brain so that work runs on a hand or on the host.

**Acceptance Criteria:**

- [ ] These files do not exist: `.agro/cli/src/commands/run.ts`, `.agro/cli/src/lib/execution/ephemeral-target.ts`, `.agro/cli/src/lib/execution/microvm-target.ts`, `.agro/cli/src/__tests__/run.test.ts`, `.agro/cli/src/__tests__/run-interrupt.e2e.test.ts`, `.agro/cli/src/__tests__/ephemeral-target.test.ts`, `.agro/cli/src/__tests__/microvm-target.test.ts`.
- [ ] A test in `.agro/cli/src/__tests__/invalid-entry.test.ts` (or the existing unknown-command test) runs `runCli(["run", "--", "true"])` and asserts exit 1 and stderr that contains `unknown command "run"`.
- [ ] The top-level help text of `.agro/cli/src/cli.ts` has no line that starts with `  agro run` or `  ${bin} run`.
- [ ] `git grep -nE 'EphemeralExecutionTarget|MicrovmExecutionTarget|MsbVmExecutionTarget|runRun|RUN_ISOLATIONS|EGRESS_PROXY_IMAGE|EGRESS_SQUID_CONF|MSB_VERSION|KVM_DEVICE' .agro/cli/src` prints nothing.
- [ ] `run` is not a key of the verb table in `.agro/cli/src/command-table.ts`.
- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm exec vitest run .agro/cli/src/__tests__/invalid-entry.test.ts .agro/cli/src/lib/__tests__/egress-policy.test.ts .agro/cli/src/lib/hands` exits 0.

### US-003: Drop run config validation and warn on a leftover key

**Description:** As a user with an old `agro.json`, I want agro to keep working and to name the dead `run` key. Then the upgrade breaks nothing silently.

**Acceptance Criteria:**

- [ ] `git grep -nE 'RunSettings|RunService|RunMicrovmSettings' .agro/cli/src` prints nothing.
- [ ] A test loads a config that holds `run.services` and asserts no error and exactly one stderr line: `agro.json: key "run" is ignored: agro run is retired; remove the key`.
- [ ] A test loads a config without `run` and asserts no warning.
- [ ] `pnpm exec vitest run .agro/cli/src/lib/__tests__/agro-config.test.ts` exits 0.
- [ ] `pnpm typecheck` exits 0.

### US-004: Remove the microsandbox tool

**Description:** As the operator, I want no installable `microsandbox` entry, because its only consumer is gone. Then the catalog in `catalog.ts` stays truthful.

**Acceptance Criteria:**

- [ ] A test asserts that `agro tool install microsandbox` exits non-zero and reports an unknown tool id.
- [ ] A test asserts that `agro tool install microsandbox` exits non-zero as an unknown tool.
- [ ] The `sandbox.test.ts` case that asserts `agro sandbox install microsandbox` refuses still passes.
- [ ] `pnpm exec vitest run .agro/cli/src/__tests__/tool-catalog.test.ts .agro/cli/src/__tests__/tool.test.ts .agro/cli/src/__tests__/sandbox.test.ts` exits 0.

### US-005: Route skills to host, hands, or exedev

**Description:** As an agent, I want one routing rule so that I do not build isolation inside the brain. Isolation or resources go to a hand. Other work runs on the host in `projects/`.

**Acceptance Criteria:**

- [ ] The route table in `.agro/skills/sandbox/SKILL.md` has exactly three routes: `host`, `hands`, `exedev`. The `host` route names `projects/<owner>/<repo>` and worktrees for parallel work.
- [ ] These files do not exist: `.agro/skills/sandbox/references/local-docker.md`, `.agro/skills/sandbox/references/local-msb.md`, `.agro/skills/sandbox/checks/agro-run-matrix.sh`.
- [ ] The hand route in `.agro/skills/sandbox/references/hands.md` uses `agro hands exec <hand> --project <owner>/<repo> -- <command>` with no `agro run`.
- [ ] `.agro/skills/delegate/SKILL.md` § Dispatch record tells the advisor to run baseline, verification, and acceptance commands directly.
- [ ] `git grep -nwE 'agro run|local/docker|local/msb|microsandbox' -- .agro/skills` prints nothing.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/sandbox-skill.test.ts .agro/scripts/__tests__/sandbox-routing.test.ts .agro/scripts/__tests__/standard-skills-link.test.ts` exits 0.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0, or the link test above covers the check when the script has no `--check` flag.

### US-006: Update docs and the CHANGELOG

**Description:** As a user, I want the docs to describe the two execution places and the upgrade path so that I know what replaced `agro run`.

**Acceptance Criteria:**

- [ ] `docs/runtimes/microsandbox.md` does not exist.
- [ ] `git grep -nwE 'agro run|local/docker|local/msb|microsandbox' -- docs README.md .agro/cli/README.md` prints nothing.
- [ ] `CHANGELOG.md` `## [Unreleased]` has a `### Removed` entry. The entry names `agro run`, the `local/docker` and `local/msb` routes, the `run.*` config keys, the `microsandbox` catalog entry, and the manual removal paths `~/.local/bin/msb` and `~/.local/microsandbox`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` reports no new finding on each changed doc.

### US-007: Record the manual review transcript

**Description:** As the advisor, I want a command transcript through the built CLI so that the PR shows the retired behavior from a fresh state.

**Acceptance Criteria:**

- [ ] `.agro/tasks/retire-agro-run/evidence/manual-review.md` holds the commands and outputs below, run against the built CLI (`node .agro/cli/dist/agro.js` or the path that `pnpm build` writes).
- [ ] `agro run -- true` exits 1 and prints `unknown command "run"`.
- [ ] `agro --help` output has no `run` verb line.
- [ ] `agro tool list` output has no `microsandbox` row.
- [ ] In a new `mktemp -d` directory with an `agro.json` that holds `"run": {"env": {"A": "1"}}`, `agro config show` exits 0 and prints the one warning line. The story deletes the temp directory.
- [ ] `agro hands --help` exits 0.
- [ ] The story creates no hand, VM, container, or microVM.

## Summary

ADR #1721 supersedes ADR #1575. The operator approved decisions D1–D7 on the scope page `https://agro-sbx-dev-001.exe.xyz:8990/agro-retire-agro-run/`.

Verified current state on `origin/development` at `091d49f0` (v0.43.0):

- `agro run` lives in `.agro/cli/src/commands/run.ts` (749 lines). It uses `EphemeralExecutionTarget` (`lib/execution/ephemeral-target.ts`) and `MicrovmExecutionTarget` / `MsbVmExecutionTarget` (`lib/execution/microvm-target.ts`). `cli.ts` wires the verb at lines 56, 149, 372-409, and 1474. `command-table.ts:44` lists it.
- The docker hands provider imports only `microvmImageRef` from the microVM module (`lib/hands/docker-provider.ts:2`, `:649`).
- `agro-config.ts` validates `run.*` at lines 269-292 and declares the types at lines 74-89. Unknown top-level keys pass validation (line 109).
- `EGRESS_PROXY_IMAGE` and `EGRESS_SQUID_CONF` in `lib/egress-policy.ts` have no consumer outside `run.ts` and its test. `egressAllowHosts` stays for `lib/registry.ts:14`.
- The `microsandbox` catalog entry is at `lib/tools/catalog.ts:201-233`.

Selected approach: delete the verb, both targets, the `run.*` validation, and the `microsandbox` catalog entry. Move the image reference next to `officialImageRef`. Rewrite the `sandbox` skill to three routes. Ship as the next minor release.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/version.ts` | `officialImageRef`, new `mifunetuImageRef`, `MIFUNETU_IMAGE` | Image reference home |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `create` | Docker hand image |
| `.agro/cli/src/cli.ts` | usage text, `printRunHelp`, `parseRunArgs`, dispatcher | Verb wiring |
| `.agro/cli/src/command-table.ts` | verb table | Verb registry |
| `.agro/cli/src/lib/execution/index.ts` | re-exports | Execution barrel |
| `.agro/cli/src/lib/egress-policy.ts` | `EGRESS_PROXY_IMAGE`, `EGRESS_SQUID_CONF` | Dead exports after deletion |
| `.agro/cli/src/lib/agro-config.ts` | `validateAgroConfig`, `readAgroConfig`, `Run*` types | Config schema |
| `.agro/cli/src/lib/tools/catalog.ts` | `microsandbox` entry | Tool registry |
| `.agro/skills/sandbox/SKILL.md` | route table, decision order | Execution routing |
| `.agro/skills/delegate/SKILL.md` | § Dispatch record | Check command form |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro run` | Removed | Exits 1 through the unknown-command path |
| `agro tool install microsandbox` | Removed | Unknown tool |
| `agro.json` `run.*` | Deprecated | Ignored with one stderr warning |
| `sandbox` skill routes | Changed | `host`, `hands`, `exedev` |

## Storage

N/A. The change is stateless. `agro.json` keeps its format. An installed `msb` binary stays on disk until the user removes it.

## Architectural Decisions

- Source of truth for execution routing: `.agro/skills/sandbox/SKILL.md`. Provider directories are symlinks.
- No retired-verb stub (D1). The `agro node` retirement set the precedent.
- No msb hands provider (D2).

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/__tests__/version.test.ts` or the nearest version test | `mifunetuImageRef` release and non-release | US-001 |
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | existing cases | US-001 |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | existing cases | US-001 |
| `.agro/cli/src/__tests__/invalid-entry.test.ts` | `run` exits through unknown command | US-002 |
| `.agro/cli/src/lib/__tests__/agro-config.test.ts` | leftover `run` warns once; no warning without it | US-003 |
| `.agro/cli/src/__tests__/tool.test.ts`, `tool-catalog.test.ts` | `microsandbox` is unknown | US-004 |
| `.agro/scripts/__tests__/sandbox-skill.test.ts`, `sandbox-routing.test.ts` | three routes | US-005 |

Run targeted test files only. The host has 3.9 GB of memory and no swap. CI runs the full suite.

## Design Principles

- Delete obsolete paths. Leave no dormant alternative.
- No explanatory comments in tracked code.
- One canonical source for each policy.

## Out of Scope

- An msb hands provider or other new hands providers.
- Changes to `agro egress`, the compose sandbox, or the AGENTS.md non-negotiables.
- Edits to `.agro/tasks/*` history and released CHANGELOG sections.
- The version bump and release. The release owner cuts 0.44.0.

## Open Questions

None.

## Acceptance Criteria

- [ ] Each story passes.
- [ ] `pnpm typecheck` exits 0.
- [ ] CI is green on the task PR.
- [ ] `git grep -nwE 'agro run|local/docker|local/msb' -- . ':!CHANGELOG.md' ':!.agro/tasks' ':!*__tests__*'` prints only the retirement warning in `.agro/cli/src/lib/agro-config.ts`.

## Lessons

- The routing record `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` hashes `docs/lifecycle-commands.md`. US-006 edited that file after US-005 recorded the replay, so the record went stale. US-005 reopened and the worker ran a fresh 17-case replay (17 of 17 matched). Outcome: dropped. The cost was one extra replay. A later plan can put docs edits before the replay story.
- The US-005 worker started 17 fresh decision-only agents for the replay. `/delegate` says workers stay flat. The replay needs fresh contexts by design. Outcome: dropped. The eval procedure requires fresh agents.
- Code review finding: the leftover `run` key warning named no remedy. Outcome: fixed in this PR (`93669125`).
- Code review finding: the removal of `agro run --prune` left no documented cleanup for resources of killed runs. Outcome: fixed in this PR (`b6071d63`, CHANGELOG steps by the `agro.run.id` label and `msb rm --force agro-run-<id>`).
- Code review finding: the CHANGELOG msb removal path ignored `NPM_USER_PREFIX` and the `hostTools.microsandbox` receipt. Outcome: fixed in this PR (`b6071d63`).
- Code review finding: US-002 deleted the test that pins the egress proxy image by digest. Outcome: fixed in this PR (`8b3254e8`).
- The task-level grep criterion matched the retirement warning and the tests that assert absence. Outcome: fixed in this PR. The criterion now excludes tests and names the warning.
- The secret-exposure guard denied two advisor commands because their text held a msb removal path and the string `run.env`. No command read a secret file. Outcome: dropped as tooling friction.
- The US-003 worker wrote the source before the tests. The tests check the exact required output. Outcome: dropped as a process observation.
- The second review pass covered only the three repair commits. The advisor read each diff and checked its sources instead of a new `/code-review` run. Outcome: dropped as a process observation.

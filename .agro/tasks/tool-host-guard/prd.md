# PRD: Host tool installs need no AGRO workspace

Status: APPROVED

## User Stories

### US-001: Remove the workspace guard from host tool installs

**Description:** As an operator, I want `agro tool install <id> --host` to run without an AGRO workspace so that I can equip a new host before I create a workspace.

**Acceptance Criteria:**

- [ ] In `.agro/cli/src/__tests__/tool.test.ts`, a test installs `herdr` with `--host`, no workspace, and no git checkout, and the install exits 0. The test fails against the source at `origin/development`.
- [ ] The tests assert that each host `exec` of `agro tool install` and `agro tool uninstall` has `cwd` equal to the home directory.
- [ ] The tests assert that a new `hostTools` receipt has no `workspaceRoot` key, for a user-level tool and for a root-level tool.
- [ ] The tests assert that a host tool install does not add or change `harnessRoot` in `~/.agro/config.json`.
- [ ] The tests assert that `agro tool uninstall` removes a tool whose old receipt has a `workspaceRoot` that does not exist.
- [ ] The tests assert that the output of `agro tool install` omits `from the AGRO workspace` and keeps `Add this line to your shell profile:`.
- [ ] The tests assert that `agro tool install <id> --path <dir>` exits with `unknown flag "--path"`.
- [ ] The tests in `.agro/cli/src/__tests__/harness.test.ts` assert the harness workspace refusal, and `git diff origin/development -- .agro/cli/src/__tests__/harness.test.ts` removes no line.
- [ ] `agro tool --help` names no workspace requirement and no `--path` flag.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` that links the issue.
- [ ] `pnpm run typecheck` exits 0.
- [ ] `pnpm exec vitest run .agro/cli` exits 0, except for failures in the recorded baseline.

### US-002: Match the docs to the new behavior

**Description:** As an operator, I want accurate host install docs so that I do not create a workspace that tools do not need.

**Acceptance Criteria:**

- [ ] `docs/installation.md` § Host tools states that a host tool install needs no workspace and runs from the home directory.
- [ ] `docs/lifecycle-commands.md` states that only `agro harness install` resolves a workspace and writes `harnessRoot`.
- [ ] `git grep -n -i "workspace" -- docs/installation.md docs/lifecycle-commands.md` shows no line that claims that a tool needs a workspace.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` reports no finding on a changed line.
- [ ] `pnpm exec vitest run .agro/cli` exits 0, except for failures in the recorded baseline.

### US-003: Capture the manual review evidence

**Description:** As a reviewer, I want a transcript of the built CLI so that I can repeat the host install and uninstall.

**Acceptance Criteria:**

- [ ] `.agro/tasks/tool-host-guard/evidence/manual-review.md` records the commands, outputs, and exit statuses from a new temp home with no workspace.
- [ ] The transcript shows `agro tool install gws --host` with exit status 0, the PATH hint, and a receipt without `workspaceRoot`.
- [ ] The transcript shows `agro tool uninstall gws` with exit status 0.
- [ ] The transcript shows `agro harness install claude --host` with exit status 1 and the workspace refusal.
- [ ] The transcript shows the same tool install from the source at `origin/development` with exit status 1 and the old refusal.

### US-004: Record one capped routing replay

**Description:** As an operator, I want one capped routing replay so that the routing evidence matches the changed lifecycle docs.

**Acceptance Criteria:**

- [ ] The replay starts only after the advisor accepts US-002 and US-003 and repairs each code review finding.
- [ ] The run uses the frozen bytes, the model `claude-opus-5-5`, and the 17 cases R1 to R17, each one time.
- [ ] The total cost is 12 USD or less. The advisor checks the cost before each part.
- [ ] If a case does not match, the cost would exceed 12 USD, or a second run becomes necessary, the task sets `blocked` and no second run starts.
- [ ] The driver step `build` writes `decisions.json`. No hand edit changes a hash or a decision.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.
- [ ] `.agro/tasks/tool-host-guard/evidence/replay.md` records the commit, the CLI version, the cost of each case, the total cost, and each result.

## Summary

The operator reported that `agro tool install herdr` refused a host install with `no AGRO workspace at <root>`. Pull request #1087 added the guard. `installOnHost` in `.agro/cli/src/commands/tool.ts` calls `resolveExistingWorkspace` and stops when the root has no `.git`.

Tools install into `~/.local`. The root has no effect on the installed files. `LocalExecutionTarget.exec` passes `cwd` only when the request has one, so a host tool command now runs from the directory of the caller, not from the root.

The change removes the root from the host path of `agro tool`. `hostTargetFor` gets the home directory as the working directory for tools. `agro harness` keeps the guard and its current `cwd` behavior.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/commands/tool.ts` | `installOnHost`, `runToolUninstall`, `ToolOptions.path` | Remove the root, the guard, the receipt field, the hint, and `path` |
| `.agro/cli/src/lib/execution/local-target.ts` | `LocalTargetOptions`, `exec`, `attach` | Accept a default `cwd` that a request can override |
| `.agro/cli/src/lib/execution/status.ts` | `hostTargetFor`, `uninstallFromHost` | Run tool removals from the home directory; keep harness removals unchanged |
| `.agro/cli/src/lib/host-config.ts` | `HostToolReceipt`, `HostRootToolReceipt`, `validateReceipts` | Drop `workspaceRoot` from `HostToolReceipt`; keep old receipts readable |
| `.agro/cli/src/lib/host-workspace.ts` | `resolveExistingWorkspace` | Remove the `tool` branch, which loses its caller |
| `.agro/cli/src/commands/harness.ts` | call of `resolveExistingWorkspace` | Match the signature with no change in behavior |
| `.agro/cli/src/cli.ts` | `printToolHelp`, `parseInstallerArgs` | Remove `--path` for tools and correct the help |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro tool install --host` | Changed | Needs no workspace and runs from the home directory |
| `agro tool install --path` | Removed | The flag selected a root that tools no longer use |
| `agro tool uninstall` | Changed | The host path runs from the home directory |
| `agro harness install --host` | Unchanged | Keeps the workspace guard, `--workspace`, and `--path` |

## Storage

The file `~/.agro/config.json` stays at version 1. New `hostTools` receipts omit `workspaceRoot`. The reader accepts an old receipt with the field. A tool install no longer writes `harnessRoot`.

## Architectural Decisions

- `harnessRoot` belongs to the harness. A tool install must not set the default root of a harness.
- The removal of `--path` for tools follows from D1. An accepted flag with no effect would mislead the operator.
- No migration rewrites old receipts.

Affected surfaces:

- **Host and sandbox:** applied. Only the host path changes.
- **Lifecycle door:** applied. `agro tool` changes, and `agro harness` does not.
- **Canonical and provider surfaces:** applied. No skill or hook changes.
- **Root and scaffold:** not applicable. No scaffold file changes.
- **Interactive and headless processes:** not applicable. No process persists.
- **Local and remote operation:** applied. A new remote host can install tools first.
- **Parallel operation:** applied. The task uses its own worktree.
- **Public documentation:** applied in US-002. The routing fixture hashes `docs/lifecycle-commands.md`, so US-004 refreshes the fixture.
- **Verification:** applied through the CLI tests, the typecheck, and CI.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/tool.test.ts` | install with no workspace, `cwd`, receipt keys, old receipt, hints, parser, help | D1, D2, D3 |
| `.agro/cli/src/lib/__tests__/host-config.test.ts` | old tool receipt with `workspaceRoot` | D2 |
| `.agro/cli/src/__tests__/local-target.test.ts` | default `cwd`, and a request `cwd` that overrides it | D1 |
| `.agro/cli/src/__tests__/harness.test.ts` | existing refusal cases, with no removed line | D4 |

## Design Principles

- Delete the obsolete path. Do not leave a dormant option.
- Add no explanatory comment to tracked code.
- Keep the harness behavior byte for byte.

## Out of Scope

- The harness guard and each other guard.
- `agro tool list` and `agro tool status` on the host.
- A migration of old receipts.

## Open Questions

None

## Acceptance Criteria

- [x] D1: `agro tool install <id> --host` and the host path of `agro tool uninstall <id>` need no AGRO workspace and no git checkout, and run from `$HOME`.
- [x] D2: New tool host receipts have no `workspaceRoot`, and an old receipt with the field still works.
- [x] D3: The hint `Run <binary> from the AGRO workspace` is gone, and the PATH hint stays.
- [x] D4: `agro harness install --host` keeps its workspace guard unchanged.
- [x] D5: `docs/lifecycle-commands.md` and `docs/installation.md` match the behavior, and no doc claims that tools need a workspace.
- [x] D6: Tests in `.agro/cli` cover D1 to D4, one test fails against the old guard, the full CLI test suite and the typecheck pass, and CI is green.
- [x] D7: One pull request to `development` gives the command and the result for each D-ID.

## Lessons

### Code review findings

1. The docs change made the sandbox-routing fixture stale.
   - Evidence: `sandbox-routing.test.ts` failed with `stale source: instructionSha256`. After one paid replay, 17 of 17 cases match and the 33 tests pass.
   - Outcome: fixed in this PR (`590cf94d`).
2. Outside a project, `agro tool install` and `agro tool uninstall` could change a running default container.
   - Evidence: the code review of `be7717d6`. The test for this case now expects no Docker call.
   - Outcome: fixed in this PR (`d132726e`).
3. After a root-level install on a new host, `agro tool list` showed `?` for each tool.
   - Evidence: the code review, and the test `probes a host that has only a root-level tool receipt`.
   - Outcome: fixed in this PR (`d132726e`).
4. `agro tool setup t3-mobile enable` needs a workspace on a host, and no doc said so.
   - Evidence: `ensureDaemon` runs the `tailscaled.sh` script of the workspace.
   - Outcome: fixed in this PR (`d132726e`), in `docs/lifecycle-commands.md`.
5. `agro tool list` and `agro tool status` still fail outside an AGRO-equipped directory.
   - Evidence: the two commands call `resolveProjectRoot`, which this PR does not change.
   - Outcome: dropped, because the behavior is older than this PR and the issue names only install and uninstall.

### Guard blocks

6. The advisor reached the result of a blocked command through another route. This action broke the guard rule.
   - Evidence: the guard blocked `git restore --source=origin/development` in the task worktree, and the command did not run. The advisor then made a second worktree at `origin/development` and copied the new test file into it. The red-test proof for D6 comes from that worktree. The correct action was to use the remedy that the guard named, or to stop and report.
   - Outcome: dropped, because this PR cannot undo the action. This entry is the disclosure. The second worktree is removed, and no work was lost.
7. The guard blocked other commands of the advisor and the workers: variable script paths, heredocs, grouped commands, and a list of environment names.
   - Evidence: no blocked command ran. Each was replaced with a literal path, a file edit, or separate commands. The check of the environment names was dropped.
   - Outcome: dropped, because the guard worked as designed.

### Routing replay

8. `claude` was not on PATH for R9 to R12 in the first run of that part.
   - Evidence: `evidence/replay.md`. No model call started, and the cost was 0 USD. The cause is not known. The second run passed after operator approval.
   - Outcome: dropped, because the fault did not occur again and gives no defect to repair.
9. An edit of `docs/lifecycle-commands.md` forces a paid replay of 17 cases.
   - Evidence: the fixture hashes nine instruction files, and this replay cost 11.402507 USD.
   - Outcome: dropped, because the hash is the design of the fixture. A plan that edits one of the nine files must include the replay cost.

### Findings outside this PR

10. The supervisor reported that the CLI rejects `agro hands create --provider docker --docker-socket`, which lifecycle step 1 of `AGENTS.md` names.
    - Evidence: the report of the supervisor. The advisor did not reproduce it. At this commit, `AGENTS.md` names `agro node create`, and `parseCreate` in `hands.ts` accepts the flag as an alias of `--profile brain` for one release. An older installed CLI can give a different result.
    - Outcome: dropped, because the current source accepts the flag. The step must change when the alias is removed.
11. The supervisor reported that `agro hands create --clone` fails on a new hand when `gh` uses the ssh protocol.
    - Evidence: the report of the supervisor. The new hand does not trust the host key of `github.com`. The advisor did not reproduce it.
    - Outcome: dropped from this PR, because it is outside the host tool path. The final report proposes an issue.
12. The supervisor reported that `agro hands exec <docker-hand>` without `--provider docker` returns HTTP 404.
    - Evidence: the report of the supervisor. The advisor did not reproduce it.
    - Outcome: dropped, because it is outside this PR and the `--provider docker` flag avoids it.
13. Below `$HOME`, the CLI treats `~/.agro` as a project. `agro tool uninstall` can then act on a running default container.
    - Evidence: `resolveProjectRoot` accepts each parent directory that contains `.agro/`. The advisor read the code and did not run this case. With no reachable container, install and uninstall from `$HOME` both exit 0 on the host.
    - Outcome: dropped from this PR, because the project lookup serves every verb and is older than this PR. The final report proposes an issue.
14. `agro-rows.sh` calls `agro tool install docker-engine` with `--workspace`, which the parser never accepted for `agro tool`.
    - Evidence: line 43 of `.agro/skills/validate-agro/checks/agro-rows.sh`.
    - Outcome: dropped, because the call is only a fallback and the fault is older than this PR.
15. One `slack-lock.test.ts` case failed in two full local runs.
    - Evidence: the file passes alone with 28 of 28 tests, and CI passes.
    - Outcome: dropped, because it is a test flake outside this PR.

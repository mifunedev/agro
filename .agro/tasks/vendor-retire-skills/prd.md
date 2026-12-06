# PRD: agro vendor removes retired skill paths

Status: DRAFT

## User Stories

### US-001: Manifest carries a retire list

**Description:** As a maintainer, I want `.agro/manifest.json` to hold a `retire` list of payload globs so that a PR that retires a skill adds one line.

**Acceptance Criteria:**

- [ ] `Manifest` in `.agro/cli/src/lib/manifest.ts` has the field `retire?: string[]`.
- [ ] The function `loadManifest` returns the parsed `retire` array for an array value, and returns `retire: []` for an absent key or a non-array value.
- [ ] `.agro/manifest.json` holds `"retire": ["skills/sandbox/**", "skills/remote-sandbox/**"]`.
- [ ] `.agro/cli/src/__tests__/manifest.test.ts` asserts the three `loadManifest` results above, and the existing `toEqual` cases include `retire: []`.
- [ ] `pnpm test .agro/cli/src/__tests__/manifest.test.ts` exits 0.
- [ ] `pnpm --dir .agro/cli typecheck` exits 0.

### US-002: Vendor deletes listed paths and prints each one

**Description:** As an operator, I want `agro vendor` to delete each matched target file and print its path, so that a retired skill leaves the project.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/lib/vendor.ts` exports `retireControlPayload(targetOh, manifest, opts, report)`. The function deletes each regular file under `targetOh` whose relative path matches a `retire` glob, and returns the count of deleted files.
- [ ] The function calls `assertDestInTarget` for each path before it deletes the path. The function never follows a symlink and never deletes a path outside `targetOh`.
- [ ] After the deletions, the function removes each directory under a matched glob that holds no file.
- [ ] `runUpdate` in `.agro/cli/src/commands/update.ts` calls `retireControlPayload` before `copyControlPayload`. `runUpdate` prints one line `remove <rel>` for each deleted file, with the `[dry-run] ` prefix under `--dry-run`.
- [ ] The summary line of `runUpdate` reports the count of removed files, for example `0 created, 2 overwritten, 1 removed, 0 skipped`.
- [ ] Under `--dry-run`, `runUpdate` prints each `remove <rel>` line and deletes no file.
- [ ] Red test first: in `.agro/cli/src/__tests__/update.test.ts`, a target that holds `.agro/skills/sandbox/SKILL.md` and a source manifest with `"retire": ["skills/sandbox/**"]` ends without `.agro/skills/sandbox/`, and stdout contains `remove skills/sandbox/SKILL.md`. The test fails before the change and passes after it.
- [ ] A target skill that no `retire` glob names, for example `.agro/skills/my-skill/SKILL.md`, stays byte for byte after the run.
- [ ] A source manifest with `"retire": []`, or with no `retire` key, leaves every target file in place.
- [ ] A null manifest (whole-tree mode) deletes no file.
- [ ] The retire step skips each path that a `manifest.exclude` glob matches, for example `skills/sandbox/.env` and `skills/sandbox/auth.json`.
- [ ] The retire step reports `remove <rel>` and counts the file only after the deletion succeeds, or under `--dry-run`.
- [ ] A `retire` entry without a `*` matches the path itself and each path under it, so `skills/remote-sandbox` acts as `skills/remote-sandbox/**`.
- [ ] The `agro vendor --help` text in `.agro/cli/src/cli.ts` states that `agro vendor` deletes the files that the source `retire` list matches, and that `--dry-run` previews the deletions.
- [ ] The retire step reads only the directories under the literal prefix of each `retire` entry. An unreadable directory outside those prefixes, such as `.agro/logs`, does not stop `agro vendor`.
- [ ] The retire step skips each non-string `retire` element. The retire step removes a trailing `/` from each entry.
- [ ] The retire step resolves each path with `realpathSync` and deletes no file whose real path lies outside `realpathSync(targetOh)`. A symlinked intermediate folder, such as `.agro/skills -> <outside dir>`, leaves each file in the outside directory in place.
- [ ] Red test first: equal versions without `--force` make `runUpdate` delete each listed file and print `remove <rel>`. The run then prints `already up to date`, copies no file, and returns 0.
- [ ] Under `--dry-run` with equal versions, `runUpdate` prints `[dry-run] remove <rel>` and deletes no file.
- [ ] A refused downgrade deletes no file and returns 1.
- [ ] Red test first: the retire step skips each path that the source payload ships. On an equal version without `--force`, a shipped file under a retired glob stays in place. The run prints no `remove` line for the file.
- [ ] When a run with equal versions deletes files, `runUpdate` prints `<n> removed` before `already up to date`.
- [ ] A `retire` entry with a wildcard in its first path segment, such as `**` or `*/x`, gets a refusal. `agro vendor` prints an error that names the entry and returns 1. The run deletes no file and copies no file.
- [ ] A `retire` entry with a `.` or `..` segment gets the same refusal.
- [ ] `pnpm test .agro/cli/src/__tests__/vendor.test.ts .agro/cli/src/__tests__/update.test.ts` exits 0.
- [ ] `pnpm --dir .agro/cli typecheck` exits 0.

### US-003: Docs and changelog describe the retire list

**Description:** As an operator, I want the docs and the changelog to state that `agro vendor` deletes retired paths so that I need no manual `rm -rf` step.

**Acceptance Criteria:**

- [ ] `docs/installation.md` § Equip an existing repo states that `agro vendor` deletes each file that the source `retire` list matches, prints each removed path, and honors `--dry-run`.
- [ ] `git diff origin/development -- docs/lifecycle-commands.md` prints nothing, because `sandbox-routing.test.ts` hashes that file.
- [ ] The `CHANGELOG.md` `[Unreleased]` section has one entry for the change that links issue #1733.
- [ ] The `CHANGELOG.md` `[Unreleased]` entry that tells the operator to run `rm -rf .agro/skills/sandbox` states that `agro vendor` now deletes the folder.
- [ ] `docs/installation.md` has a blank line between the retire paragraph and the line that starts with `Flags are in`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/installation.md` exits 0.
- [ ] `pnpm test .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.

### US-004: Manual review transcript

**Description:** As the advisor, I want a command transcript of the real entry point so that the PR `## Manual review` section shows the behavior.

**Acceptance Criteria:**

- [ ] `.agro/tasks/vendor-retire-skills/evidence/manual-review.md` holds the transcript of the built CLI `node .agro/cli/dist/agro.js vendor --from <task worktree> --dry-run`, then the same command without `--dry-run`.
- [ ] The transcript runs in a new temp directory that the story creates. The directory holds `.agro/cli/package.json` with version `0.0.1`, `.agro/skills/sandbox/SKILL.md`, and `.agro/skills/my-skill/SKILL.md`.
- [ ] The transcript shows `remove skills/sandbox/SKILL.md` in both runs, no `skills/sandbox/` after the second run, and `skills/my-skill/SKILL.md` after both runs.
- [ ] The story deletes the temp directory after the transcript and deletes no other data.

## Summary

Issue #1733 records the defect. PR #1730 retired `.agro/skills/sandbox`, and its Lessons hold the origin. `agro vendor` copies the control payload and deletes no file. An upgraded project keeps the retired `sandbox` skill next to `hands` and `validate-agro`. The `[Unreleased]` CHANGELOG section tells the operator to run `rm -rf .agro/skills/sandbox` by hand.

Verified current state:

- `agro vendor` in `.agro/cli/src/cli.ts` (the `first === "vendor"` branch) calls `runUpdate` for a local source and for a remote source through `runWithRemoteSource`.
- `runUpdate` in `.agro/cli/src/commands/update.ts` is the only caller of `copyControlPayload` and `copyRootPayload` outside tests.
- `agro update` is an alias of `agro self-upgrade`. That command upgrades the installed CLI and does not call `runUpdate`. The repository has no other payload update path.
- `runUpdate` returns early with `already up to date` when the source and target CLI versions are equal and `--force` is absent. In that case no copy runs.
- `loadManifest` in `.agro/cli/src/lib/manifest.ts` parses `include`, `exclude`, and `rootInclude`. `globToRegExp` converts a glob to a regular expression.
- `.agro/manifest.json` has no `retire` key. `.agro/skills/` holds neither `sandbox` nor `remote-sandbox`.
- `walkFiles` in `.agro/cli/src/lib/vendor.ts` skips symlinks, `node_modules`, and `dist`.
- The target holds no record of the shipped file contents. No baseline digest exists to detect a local edit.

Selected approach: add a `retire` glob list to the manifest. `runUpdate` reads the list from the source manifest and deletes each matching target file before the copy step. The copy step reuses `globToRegExp`, `walkFiles`, `assertDestInTarget`, and the `CopyReport` callback.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/manifest.ts` | `Manifest`, `loadManifest`, `globToRegExp` | Parse the `retire` list; match globs. |
| `.agro/manifest.json` | `retire` | Hold the seeded list `skills/sandbox/**`, `skills/remote-sandbox/**`. |
| `.agro/cli/src/lib/vendor.ts` | `retireControlPayload` (new), `walkFiles`, `assertDestInTarget`, `CopyAction`, `CopyReport` | Delete matched target files inside the target `.agro`. |
| `.agro/cli/src/commands/update.ts` | `runUpdate` | Call the retire step before `copyControlPayload`; print `remove <rel>`; extend the summary line. |
| `.agro/cli/src/cli.ts` | `first === "vendor"` branch | Entry point; no change. |
| `docs/installation.md` | § Equip an existing repo | User-facing description. `docs/lifecycle-commands.md` stays unchanged, because the sandbox routing replay hashes it. |
| `CHANGELOG.md` | `## [Unreleased]` | Record the change; replace the manual `rm -rf` remedy. |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `.agro/manifest.json` | New key | `retire`: an array of globs relative to `.agro/`. |
| `agro vendor` stdout | New line | `remove <rel>` for each deleted file, with the `[dry-run] ` prefix under `--dry-run`. |
| `agro vendor` summary line | Changed text | Adds `<n> removed`. |
| `CopyAction` type | New member | `"remove"`, reported through the existing `CopyReport` callback. |

## Storage

N/A. The change adds one key to a tracked JSON file. The CLI writes no new state.

## Architectural Decisions

- The source manifest is the source of truth for the `retire` list. The target manifest plays no part, because an old target cannot name a skill that a later release retires.
- The retire step deletes only files that a listed glob matches. The step never infers a retired path from the difference between the source tree and the target tree. That rule keeps each user-authored skill outside the list in place.
- The retire step runs before the copy step. The retire step skips each path that the source payload ships (operator decision of 2026-12-06, US-002 round 5). An equal-version run therefore keeps a shipped file.
- The retire step refuses an entry whose first path segment holds a wildcard, such as `**` or `*/x`, and an entry with a `.` or `..` segment. `agro vendor` then prints an error that names the entry, deletes no file, copies no file, and returns 1 (operator decision of 2026-12-06).
- The retire step reuses `assertDestInTarget` and skips symlinks, as `copyControlPayload` does.
- The existing `--dry-run` flag covers the retire step. The plan adds no new flag.
- `runUpdate` serves the local source and the remote source of `agro vendor`. One call site covers both.
- Local edits (operator decision 2A): the step deletes a listed file even when the file holds local edits, and prints the path. The target holds no baseline digest, so the step cannot detect a local edit. Git history in the target project restores a deleted file.
- Equal version (operator decision 3A, which reverses 3B on 2026-12-06): the retire step runs on each `agro vendor` run. The rule includes equal versions without `--force`. A project that an older CLI stamped with the new version still loses its retired files. A refused downgrade and a refused source exit 1 before any change and delete no file.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/manifest.test.ts` | `loadManifest` returns `retire` array; absent key gives `[]`; non-array gives `[]` | US-001 parsing |
| `.agro/cli/src/__tests__/vendor.test.ts` | `retireControlPayload` deletes matched files and empty directories; keeps an unmatched skill; skips a symlink; deletes nothing under `dryRun`; empty list and null manifest delete nothing | US-002 unit behavior |
| `.agro/cli/src/__tests__/update.test.ts` | Upgrade with `retire: ["skills/sandbox/**"]` deletes the folder and prints `remove skills/sandbox/SKILL.md`; dry-run keeps the file. Summary counts removals. Equal versions without `--force` delete the listed files and print `already up to date` | US-002 integration, issue acceptance criteria |
| `.agro/tasks/vendor-retire-skills/evidence/manual-review.md` | Built CLI transcript | US-004 |

Run the suite from the repository root with `pnpm test`. Run the typecheck with `pnpm --dir .agro/cli typecheck`.

## Design Principles

- Delete only what a list names. Never delete by inference.
- Print each deletion. A silent deletion hides data loss.
- Keep one source of truth: the source manifest owns the list.
- Reuse the existing copy guards and the existing `--dry-run` flag. Add no new flag.
- Add no explanatory comment to tracked code, per the root `AGENTS.md`.

## Out of Scope

- Detection of local edits through a baseline digest or a git status check.
- A retire list for `rootInclude` paths at the project root.
- Retirement of provider mirror symlinks. `link-providers.sh` owns those links.
- A change to `agro update` or `agro self-upgrade`, which upgrade only the CLI.
- The spec skill work in `.worktrees/skill/1731-spec-skill`.

## Open Questions

None. On 2026-12-06 the operator approved the plan and answered each question:

1. Scope of deletion: accepted. The step deletes every file that a listed glob matches, including a user-authored file inside a listed folder.
2. Local edits: option A. The step deletes a listed file with local edits and prints the path.
3. Equal version: option A. On 2026-12-06 the operator reversed the first answer (option B). The retire step runs when the versions are equal and `--force` is absent.
4. Dry-run: the existing `--dry-run` flag covers the retire step. The plan adds no new flag.
5. Commands: the list applies only through `runUpdate`, which serves every `agro vendor` source.

## Acceptance Criteria

- [ ] `agro vendor` deletes each target file that a listed `retire` glob matches and prints `remove <rel>` for each file.
- [ ] A skill that the `retire` list does not name stays in the target project.
- [ ] An empty or absent `retire` list leaves the target project unchanged.
- [ ] `.agro/manifest.json` lists `skills/sandbox/**` and `skills/remote-sandbox/**`.
- [ ] The `CHANGELOG.md` `[Unreleased]` section records the change.
- [ ] `pnpm test` and `pnpm --dir .agro/cli typecheck` exit 0 on the task branch.

## Lessons

1. A later folder with a retired name loses its files on each upgrade. Evidence: the `retire` list applies on every run, and operator decision 1 deletes each matched file. Outcome: dropped; the operator accepted this behavior on 2026-12-06.
2. An older host CLI can vendor the new payload, skip the `retire` step, and stamp the new version. Each later `agro vendor` then prints `already up to date` and keeps the retired folder. Evidence: review pass 4 on `9e4bbd27`; `runUpdate` returns before the retire step on an equal version. Outcome: fixed in this PR; the operator reversed decision 3B, and US-002 round 4 runs the retire step on an equal version. The fix applies only when the CLI that runs `agro vendor` holds this change. An older host CLI still skips the `retire` list.
3. A retire glob matched excluded secret files such as `.env` and `auth.json`. Evidence: review pass 1; US-002 round 1 tests. Outcome: fixed in this PR; the operator accepted the narrower deletion.
4. The retire step followed a symlinked intermediate folder and deleted files outside the target `.agro/`. Evidence: review pass 3; US-002 round 3 red test. Outcome: fixed in this PR at `ae334fad`.
5. The retire step walked the whole target `.agro/` tree and stopped on an unreadable folder outside the listed paths. Evidence: review pass 2. Outcome: fixed in this PR at `e5aca461`.
6. An edit to `docs/lifecycle-commands.md` breaks `sandbox-routing.test.ts`, because the routing replay hashes that file. Evidence: CI run 47613012855 failed with `stale source: instructionSha256`. Outcome: fixed in this PR; the docs moved to `docs/installation.md`, with operator approval.
7. The plan command `pnpm test -- <file>` runs the whole suite. Evidence: the baseline run. Outcome: fixed in this PR; the plan uses `pnpm test <file>`.
8. The advisor committed an empty `prd.md` at `a7e316b0`, because a one-line Python edit opened the file for write before the read. Evidence: review pass 3. Outcome: fixed in this PR at `fa4dc53e`.
9. Round 4 deleted a retired path that the source still ships on an equal-version run, and no copy restored the file. Evidence: review pass 5 on `ebb73dac`. Outcome: fixed in this PR at `81b340b5`; the retire step skips each shipped path, with operator approval.
10. A broad `retire` entry such as `**` or `*/x` could delete the control plane in every downstream project. Evidence: review pass 5. Outcome: fixed in this PR at `81b340b5`; the operator approved a guard that refuses the run.
11. An equal-version run printed `remove` lines. The last line said only `already up to date`. Evidence: review pass 5. Outcome: fixed in this PR at `81b340b5`; the run prints `<n> removed` first.
12. A symlinked file or a `node_modules` folder inside a retired folder keeps the folder. Evidence: review pass 6 on `0c522f97`. Outcome: dropped; the retire step never follows a symlink, `agro vendor` ships no symlink, and the `exclude` list protects `node_modules`.
13. Review passes 1 to 6 raised nits that this PR drops. The nits name emptied folders under a mid-path wildcard, a stop on an undeletable file, a symlinked `.agro` root, and a non-string `exclude` entry. The nits also name the unchanged `docs/lifecycle-commands.md` and the CHANGELOG note for an older CLI. Outcome: dropped. Each nit is an edge case, a pre-existing behavior of `runUpdate`, a hashed file, or a case that lesson 2 records.

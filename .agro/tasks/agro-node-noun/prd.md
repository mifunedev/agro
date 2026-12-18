# PRD: E1, the `agro node` noun

Status: BLOCKED

Evidence base: `mifunedev/agro` `origin/development` at `03d80e8a5b6993e27d71674e4dd8f424125ec6a8` (v0.52.0). Each `file:line` below refers to that SHA. The spec is `spec-agro.md` on `origin/task/grade-sandbox-spec`, folder `.agro/tasks/graduation-walkthrough/`. The decision record is ADR mifunedev/agro#1766, which the operator accepted on 2026-12-17.

## User Stories

### US-001: Add the `agro node` noun for every node verb

**Description:** As an operator, I want `agro node <verb>` to run each node verb so that one noun meets each node intent (spec decision 6).

**Acceptance Criteria:**

- [ ] `AGRO_COMMANDS` in `.agro/cli/src/command-table.ts` has the key `node`. The verb list of `node` holds each entry of `HANDS_VERBS` plus `shell`.
- [ ] `agro node list --provider docker --json` reaches the same code path as `agro hands list --provider docker --json`. A unit test with a stubbed provider proves equal stdout and equal exit codes.
- [ ] Each error and usage line of `agro node <verb>` starts with `agro node <verb>`, not `agro hands <verb>`. A unit test checks `agro node exec` with no hand: stderr starts with `agro node exec: usage:`.
- [ ] `agro node --help` prints a usage block with the noun `node` on each line, and exits 0.
- [ ] `agro node` with no verb prints the usage block and exits 1, as `agro hands` does today (`.agro/cli/src/commands/hands.ts:1856-1858`).
- [ ] `agro node bogus` exits 1 and names the expected verbs.
- [ ] The test at `.agro/cli/src/__tests__/lifecycle.test.ts:562-563` changes: `agro node list` no longer reports `unknown command "node"`.
- [ ] `agro --help` lists `node <args...>` (`.agro/cli/src/cli.ts:146` today lists `hands <args...>`).
- [ ] `npx vitest run .agro/cli` exits 0, and `pnpm typecheck` exits 0.

### US-002: Move `shell` and `destroy` under `agro node`, with top-level aliases

**Description:** As an operator, I want `agro node shell` and `agro node destroy --keep-volume` so that every node verb lives under one noun (spec decision 16).

**Acceptance Criteria:**

- [ ] `agro node shell <name>` calls the same function as `agro shell <name>` (`runShellCommand`, `.agro/cli/src/cli.ts:1342-1346`). A unit test with a stubbed `runShellCommand` proves the call and its arguments.
- [ ] `agro node destroy <name> --keep-volume` resolves `<name>` by the rule that Open Question 2 settles. A unit test covers a registry sandbox and a docker hand.
- [ ] `agro node destroy <brain>` keeps the typed-name prompt of `agro destroy` (`docs/lifecycle-commands.md:1240` section). `--yes` skips the prompt. Without a terminal and without `--yes`, the command exits 1.
- [ ] `agro shell <name>` still runs, and stderr carries one line that names `agro node shell <name>`. Exit code and stdout stay unchanged.
- [ ] `agro destroy <name>` still runs, and stderr carries one line that names `agro node destroy <name>`. Exit code and stdout stay unchanged.
- [ ] The tests in `.agro/cli/src/commands/__tests__/shell-hand.test.ts` and `.agro/cli/src/__tests__/destroy.test.ts` pass with the new stderr line.
- [ ] `npx vitest run .agro/cli` exits 0.

### US-003: Keep `agro hands` as an alias for one release

**Description:** As an operator with scripts on `agro hands`, I want the old noun to work for one release. Then my scripts do not break twice after 0.51.0 (spec decision 4, Migration).

**Acceptance Criteria:**

- [ ] `agro hands <verb> <args>` runs `agro node <verb> <args>`. Exit code and stdout match the `agro node` form. A unit test proves this for `list`, `exec`, and `destroy`.
- [ ] `agro hands <verb>` writes one stderr line that names the new command, for example `agro hands list: use agro node list`.
- [ ] `agro hands create --docker-socket` and `agro hands recreate <name> --docker-socket` map to the brain form that Open Question 1 settles. A unit test proves the mapped arguments.
- [ ] The alias line is one constant in `.agro/cli/src/retired-verbs.ts` or `.agro/cli/src/commands/hands.ts`, so that US-008 removes it in one place.
- [ ] `npx vitest run .agro/cli` exits 0.

### US-004: Point each retired-verb refusal and help text at `agro node`

**Description:** As an operator who types a removed verb, I want the refusal to name the `agro node` door so that I reach the current command in one step (spec E1, decision 6).

**Acceptance Criteria:**

- [ ] `agro sandbox install` exits 1, and stderr names `agro node create <name> --profile brain` (subject to Open Question 1).
- [ ] `agro sandbox list` exits 1, and stderr names `agro node list`.
- [ ] `agro sandbox upgrade` exits 1, and stderr names `agro node recreate <name>`.
- [ ] Bare `agro sandbox` exits 1 and lists the three doors above.
- [ ] `agro stop` exits 1, and stderr names `agro node pause <name>` and `agro node resume <name>`.
- [ ] `agro ps` exits 1, and stderr names `agro node list`.
- [ ] `agro logs` keeps its current text (`.agro/cli/src/retired-verbs.ts:36-39`).
- [ ] The help texts in `.agro/cli/src/cli.ts` at lines 173, 175, 319, 325, 487, 513, and 532 name `agro node`, not `agro hands`.
- [ ] The constants at `.agro/cli/src/__tests__/retired-verbs.test.ts:102-121` and the assertions at lines 235, 274, and 276 change to the new text, and the test passes.
- [ ] `git grep -n 'hands' .agro/cli/src/retired-verbs.ts` prints no line.

### US-005: Match `agro node exec` in the secret-exposure hook

**Description:** As an operator, I want the hook `.agro/hooks/deny-env-dump.sh` to treat `agro node exec` as a remote exec. Then the rename opens no gap in the secret guard.

**Acceptance Criteria:**

- [ ] The pattern at `.agro/hooks/deny-env-dump.sh:32` matches `agro node exec`. The pattern still matches `agro hands exec`, because the alias of US-003 still runs it.
- [ ] The perl branch at `.agro/hooks/deny-env-dump.sh:82` treats `agro node exec` the same as `agro hands exec`.
- [ ] The deny messages at lines 347 and 351 name `agro node exec`.
- [ ] `.agro/scripts/__tests__/hooks.test.ts` has a deny case for each of these inputs: `agro node exec box -- printenv <secret name>`, a heredoc that prints `os.environ` through `agro node exec`, and a base64 decode through `agro node exec`. The cases at lines 281, 365, and 414 stay.
- [ ] `npx vitest run .agro/scripts/__tests__/hooks.test.ts .agro/scripts/__tests__/agy-hooks.test.ts` exits 0.

### US-006: Print the `agro node` next steps from the installer

**Description:** As a new user, I want `.agro/scripts/install.sh` to print the `agro node` commands so that the first commands I type are the current doors.

**Acceptance Criteria:**

- [ ] `.agro/scripts/install.sh:67` prints the brain create command that Open Question 1 settles, with the suffix `(on the host)`.
- [ ] `.agro/scripts/install.sh:303-304` print the same brain create command and `agro node shell <name>`.
- [ ] `git grep -n 'agro hands\|agro shell' .agro/scripts/install.sh` prints no line.
- [ ] The assertions at `.agro/scripts/__tests__/install.test.ts:129` and `:850` change to the new text.
- [ ] `npx vitest run .agro/scripts/__tests__/install.test.ts` exits 0.

### US-007: Update the verb reference and the changelog

**Description:** As a reader of `docs/lifecycle-commands.md`, I want the verb table and the removed-verb table to name `agro node` so that the reference matches the CLI. E10 owns every other doc and skill.

**Acceptance Criteria:**

- [ ] The verb table row at `docs/lifecycle-commands.md:87` names `agro node` and states that `agro hands` is an alias for one release.
- [ ] The removed-verb table at `docs/lifecycle-commands.md:94-110` names the doors of US-004, `agro node shell <name>`, and `agro node destroy <name>`.
- [ ] The sections at `docs/lifecycle-commands.md:139` (`agro shell`), `:569` (`agro hands`), and `:1240` (`agro destroy`) name the `agro node` form and the one-release alias.
- [ ] `CHANGELOG.md` `## [Unreleased]` has one `### Changed` entry for the noun, the aliases, and the hook change, with the issue link.
- [ ] `npx vitest run .agro/cli/src/__tests__/docs-reference.test.ts .agro/cli/src/__tests__/docs.test.ts` exits 0.

### US-008: End the aliases one release later

**Description:** As the maintainer, I want the next release to remove the aliases. Then the window has a fixed end (spec decisions 14 and 15). This story is `external`. It starts only after the `agro node` release ships.

**Acceptance Criteria:**

- [ ] `external`: the release that ships US-001 to US-007 has a tag before this story starts.
- [ ] `RETIRED_VERBS` in `.agro/cli/src/retired-verbs.ts` holds `hands`. `agro hands <any verb>` exits 1 with `agro hands: removed. Use agro node <verb>.`
- [ ] `agro hands create --docker-socket` exits 1, and stderr names the brain form of Open Question 1.
- [ ] Top-level `agro shell` and `agro destroy` exit 1 and name `agro node shell` and `agro node destroy` (decision 16).
- [ ] The `agro hands exec` branch of `.agro/hooks/deny-env-dump.sh` stays (Open Question 4).
- [ ] `npx vitest run .agro/cli .agro/scripts/__tests__/hooks.test.ts` exits 0.

### US-009: Capture the manual review transcript

**Description:** As the advisor, I want a command transcript of the new CLI so that Close fills the PR `## Manual review` section from evidence. This story depends on US-001 to US-007.

**Acceptance Criteria:**

- [ ] `.agro/tasks/agro-node-noun/evidence/manual-review.md` exists and holds each command with its stdout, stderr, and exit code.
- [ ] Each command runs through the built CLI entry point that a user types, `agro <args>`, on the host.
- [ ] The transcript covers `agro node --help`, `agro node list --json`, `agro hands list` (alias line on stderr), `agro shell --help`, `agro sandbox install`, `agro stop`, and `agro ps`.
- [ ] The transcript covers one hook run of `.agro/hooks/deny-env-dump.sh` on `agro node exec box -- printenv <secret name>`, with the deny result.
- [ ] The transcript covers `bash .agro/scripts/install.sh --help` with the new next steps.
- [ ] Before the story creates a docker node, the story runs `docker info` as a free read-only check. If the check exits non-zero, the story sets `blocked` and creates nothing.
- [ ] With operator approval only, the story creates one docker hand with a new name `agro-hand-e1-<random>`, runs `agro node exec`, then runs `agro node destroy <name> --yes`. `agro node list` shows no row for that name at the end.
- [ ] The story touches no protected node: `agro-sbx-local`, `local`, `agro-sbx-grad`, or `agro-sbx-local_workspace`.
- [ ] The story passes each environment value inline on the command and writes no env file.

## Summary

Today `agro hands` holds the node verbs (`.agro/cli/src/command-table.ts:12`, dispatch at `.agro/cli/src/cli.ts:1382-1389`). `agro shell` and `agro destroy` are top-level verbs (`.agro/cli/src/cli.ts:1342-1355`). The retired-verb refusals name `agro hands` (`.agro/cli/src/retired-verbs.ts:9-41`). The hook `.agro/hooks/deny-env-dump.sh` matches `agro hands exec` (lines 32 and 82). The installer prints `agro hands create` and `agro shell` (`.agro/scripts/install.sh:67`, `:303-304`). `agro node` is an unknown command today (`.agro/cli/src/__tests__/lifecycle.test.ts:562-563`).

The approach: add the key `node` to `AGRO_COMMANDS`. Route `agro node <verb>` to `runHands` with a noun argument, so that each prefix reads `agro node <verb>`. Route `agro node shell` and `agro node destroy` to the current top-level handlers. Keep `agro hands`, `agro shell`, and `agro destroy` as aliases for one release, each with one stderr line. Then rename the refusals, the hook, the installer, and the verb reference. US-008 ends the aliases in the next release.

E1 changes no profile behavior. E2 adds `--profile base|hand|brain`. E5 changes `--spec`. E10 owns each other doc and the `/hands` skill.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/command-table.ts` | `HANDS_VERBS`, `AGRO_COMMANDS` | Verb registry. US-001 adds `node`. |
| `.agro/cli/src/cli.ts` | dispatch at lines 1246-1250, 1342-1355, 1382-1389; help at lines 146, 173, 175, 319, 325, 487, 513, 532 | Top-level routing and help text. |
| `.agro/cli/src/commands/hands.ts` | `runHands` (line 1844), `handsHelp` (line 212), `prefix` (line 1882) | Node verb handler. The noun becomes a parameter. |
| `.agro/cli/src/commands/lifecycle.ts` | `runShellCommand`, `runDestroy` | Handlers for `shell` and `destroy`. |
| `.agro/cli/src/retired-verbs.ts` | `RETIRED_VERBS`, `retiredVerbRefusal`, `sandboxRefusal` | Refusal text. US-008 adds `hands`. |
| `.agro/hooks/deny-env-dump.sh` | `REMOTE_EXEC` (line 32), perl branch (line 82), deny messages (lines 347, 351) | Secret-exposure guard. |
| `.agro/scripts/install.sh` | lines 67, 303-304 | Installer next steps. |
| `docs/lifecycle-commands.md` | lines 87, 94-110, 139, 569, 1240 | Verb reference. |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node <verb>` | New | Each verb of `HANDS_VERBS`, plus `shell`. `destroy` gains `--keep-volume`. |
| `agro hands <verb>` | Alias | Runs `agro node <verb>` and prints the new command on stderr, for one release. |
| `agro shell`, `agro destroy` | Alias | Run `agro node shell` and `agro node destroy` and print the new command on stderr, for one release. |
| `agro sandbox`, `agro stop`, `agro ps` | Changed text | Refusals name `agro node` doors. Exit code stays 1. |
| `.agro/hooks/deny-env-dump.sh` | Changed match | Matches `agro node exec` and `agro hands exec`. |
| `.agro/scripts/install.sh` | Changed text | Next steps name `agro node`. |

## Storage

N/A. E1 renames commands and adds no persistent state. Node labels stay as they are (`agro.hand=1`).

## Architectural Decisions

- One handler owns each verb. `agro node`, `agro hands`, `agro shell`, and `agro destroy` call the same functions. No verb gets a second implementation.
- The noun is a parameter of `runHands`, so that each message names the noun that the user typed or the new noun. Open Question 3 settles which noun the alias messages print.
- The alias stderr line and the alias table live in one module, so that US-008 deletes one block.
- The hook keeps matching `agro hands exec` after the alias ends. A guard that drops an old spelling of a remote exec costs nothing to keep and protects stale scripts.
- The canonical source of each primitive is under `.agro/`. No story edits a provider mirror.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/commands/__tests__/hands.test.ts` | `agro node` verbs, prefixes, help, unknown verb | US-001 |
| `.agro/cli/src/__tests__/lifecycle.test.ts` | line 562-563 case flips to a known command | US-001 |
| `.agro/cli/src/commands/__tests__/shell-hand.test.ts` | `agro node shell`, `agro shell` alias line | US-002 |
| `.agro/cli/src/__tests__/destroy.test.ts` | `agro node destroy --keep-volume`, typed name, `--yes`, no terminal | US-002 |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | `agro hands` alias stdout, exit code, stderr line, `--docker-socket` map | US-003 |
| `.agro/cli/src/__tests__/retired-verbs.test.ts` | each refusal text | US-004 |
| `.agro/scripts/__tests__/hooks.test.ts` | `agro node exec` deny cases | US-005 |
| `.agro/scripts/__tests__/install.test.ts` | next-step text at lines 129, 850 | US-006 |
| `.agro/cli/src/__tests__/docs-reference.test.ts` | verb reference matches the CLI | US-007 |
| `.agro/cli/src/__tests__/retired-verbs.test.ts` | `agro hands` refusal after the alias window | US-008 |

Run each test with `npx vitest run <path>` from the repository root. The root `vitest.config.ts` includes `.agro/cli/**/__tests__` and `.agro/scripts/__tests__`.

## Design Principles

- One noun per intent: `agro node` holds every node verb (decision 6).
- Each alias names its replacement on stderr, so that a user learns the new door from the old one.
- Stdout and exit codes of an alias match the new form, so that scripts that parse stdout keep working.
- No comments in tracked code (`AGENTS.md` non-negotiable 5).
- YAGNI: E1 adds no profile, size, or list column. E2, E5, and E6 own those changes.

## Out of Scope

- `--profile base|hand|brain` behavior (E2), brain setup (E3), profile change (E4), sizes (E5), list columns (E6), and the host-only brain refusals (E7).
- The banner `.devcontainer/mifunetu/tier-banner.sh` (E8).
- Each doc and skill other than `docs/lifecycle-commands.md`, and the `/agro` skill (E10).
- The `mifunetu` login user (E11).
- The console API (C1).

## Open Questions

1. `<brain create form>`: decision 6 and the E1 row make the `agro sandbox install` refusal and the installer name `agro node create <name> --profile brain`. E2 adds `--profile`, and E2 depends on E1. Which form does E1 print, and does `agro node create` accept `--profile brain` before E2? Options:
   - A. E1 adds `--profile brain` to `agro node create` and `recreate` as a docker-only synonym of `--docker-socket`. E2 then adds `base` and `hand`.
   - B. E1 prints `agro node create --provider docker --docker-socket`. E2 changes the text to `--profile brain`.
   - C. E1 prints `--profile brain` before the flag exists.
2. `<destroy resolution>`: `agro destroy` acts on registry sandboxes (`runDestroy`). `agro hands destroy` acts on hands and refuses a brain (`docs/lifecycle-commands.md:1072-1075`). Which handler does `agro node destroy <name>` call? The proposal: resolve as `agro shell` does (registry entry first, then hands of each provider), and keep the typed-name prompt for a brain. The spec does not settle this.
3. `<alias message noun>`: during the alias window, do the usage and error lines of `agro hands <verb>` say `agro node <verb>` or `agro hands <verb>`? The proposal: `agro node <verb>`, after the one alias line.
4. `<hook after alias>`: does the hook keep the `agro hands exec` match after US-008? The proposal: keep the match. The spec does not settle this.
5. `<alias-end placement>`: does US-008 ship on this task branch as a second PR, or as its own task after the release? Decision 14 fixes the release, not the branch.
6. `<issue number>`: the operator opens the issue after approval. The changelog entry of US-007 and `prd.json` need the number.

## Acceptance Criteria

- [ ] `agro node <verb>` runs each node verb, `shell` and `destroy --keep-volume` included.
- [ ] `agro hands`, `agro shell`, and `agro destroy` run as aliases with one stderr line each.
- [ ] Each retired-verb refusal names an `agro node` door.
- [ ] The hook denies the `agro node exec` secret cases and the `agro hands exec` secret cases.
- [ ] The installer prints `agro node` next steps.
- [ ] `pnpm test` exits 0, and `pnpm typecheck` exits 0.
- [ ] `.agro/tasks/agro-node-noun/evidence/manual-review.md` exists.

## Lessons

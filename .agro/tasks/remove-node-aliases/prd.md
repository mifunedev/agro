# PRD: Remove the agro hands, agro shell, and agro destroy aliases

Status: DRAFT

## User Stories

### US-001: The CLI refuses the three removed aliases

**Description:** As an operator, I want `agro hands`, `agro shell`, and `agro destroy` to stop running so that the CLI has one lifecycle noun, `agro node`.

**Acceptance Criteria:**

- [ ] `agro hands list`, `agro shell`, and `agro destroy` exit 1, run no command, and print a refusal that names the `agro node` replacement (`agro node <verb>`, `agro node shell [name]`, `agro node destroy <name>`).
- [ ] `RETIRED_VERBS` in `.agro/cli/src/retired-verbs.ts` holds `hands`, `shell`, and `destroy`, and `retiredVerbRefusal` gives each one a refusal line in the form of the existing entries.
- [ ] `agro --help` has no `hands`, `shell`, or `destroy` alias line. `agro node shell --help` and `agro node destroy --help` contain no text "for one release" and no text "is an alias".
- [ ] `aliasNotice`, `destroyAliasNotice`, and `handsAliasNotice` no longer exist in `.agro/cli/src`.
- [ ] For a name with a registry entry, `agro node destroy <name>` still runs the registry teardown: `docker-compose.sh down -v`, the typed-name confirmation, and the removal of the entry. The existing destroy tests pass with the `agro node destroy` form.
- [ ] Each host-only refusal and each hint that named `agro destroy` or `agro shell` names `agro node destroy` or `agro node shell`.
- [ ] A test in `.agro/cli/src/__tests__/retired-verbs.test.ts` fails on the base commit `8727c05a` and passes on the branch.
- [ ] `pnpm run typecheck`, `pnpm run build:harness`, and `pnpm exec vitest run .agro/cli` exit 0, except for the baseline failures.

### US-002: The docs and the changelog name only agro node

**Description:** As a reader of the docs, I want each page to name only the `agro node` commands so that no page teaches a removed command.

**Acceptance Criteria:**

- [ ] `git grep -n -E 'agro (hands|shell|destroy)\b' -- docs AGENTS.md .agro/cli/README.md .agro/skills` prints only lines that state the removal.
- [ ] `docs/lifecycle-commands.md` has no alias table rows for the three verbs. Its section "`agro destroy` and its confirmation policy" describes the same policy under `agro node destroy`.
- [ ] The `AGENTS.md` line "Run `agro destroy <name>` only for operator-authorized teardown." names `agro node destroy <name>`.
- [ ] Each `--docker-socket` line stays unchanged.
- [ ] `CHANGELOG.md` has one `### Removed` entry under `## [Unreleased]` that names the three aliases and links the issue.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` exits 0 on each changed Markdown file under `docs/`.

### US-003: Manual review transcript

**Description:** As the advisor, I want a command transcript of the removed aliases so that the PR shows the real CLI output.

**Acceptance Criteria:**

- [ ] `.agro/tasks/remove-node-aliases/evidence/manual-review.md` holds the output and exit status of `node .agro/cli/dist/agro.js hands list`, `node .agro/cli/dist/agro.js shell`, `node .agro/cli/dist/agro.js destroy`, `node .agro/cli/dist/agro.js --help`, and `node .agro/cli/dist/agro.js node destroy --help`, run after `pnpm run build:harness`.
- [ ] The transcript runs `node .agro/cli/dist/agro.js node destroy agro-missing-<random> --provider docker` with a new random name and no matching node. The transcript shows the "no docker hand named" message.
- [ ] The story creates no live resource, and it touches no existing node.

## Summary

v0.53.0 added `agro node` and kept `agro hands`, `agro shell`, and `agro destroy` as one-release aliases. v0.54.0 still ships the three aliases: at tag `v0.54.0`, `.agro/cli/src/cli.ts` line 1270 maps `hands` to `node`, line 1380 runs `shell`, and line 1412 runs `destroy`. The operator decided on 2026-12-24 to remove the three aliases for v0.55.0.

The removal follows the pattern of E1: each removed verb becomes a retired verb with a refusal that names its replacement. `agro node destroy <name>` keeps the registry teardown for a registered sandbox. The change removes only the aliases. The work starts from `origin/development` at `8727c05a647980fefea48a8a848ba52ac1b17a0d`.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/cli.ts` | `main`, `printAgroHelp` lines 138 to 149, `printShellHelp`, `printDestroyHelp`, `aliasNotice`, `destroyAliasNotice` | Dispatch and help of the aliases |
| `.agro/cli/src/commands/hands.ts` | `handsAliasNotice` | The `agro hands` notice |
| `.agro/cli/src/retired-verbs.ts` | `RETIRED_VERBS`, `retiredVerbRefusal` | Refusals of removed verbs |
| `.agro/cli/src/commands/lifecycle.ts` | `hostOnlyRefusal`, `runDestroy` | Host-only refusal text and the registry teardown |
| `.agro/cli/src/commands/clipboard.ts` | hint text | Names `agro shell` |
| `docs/lifecycle-commands.md` | alias table, destroy policy section | Verb reference; a hashed routing file |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro hands`, `agro shell`, `agro destroy` | Removed | Each prints a refusal and exits 1 |
| `agro --help` | Changed | The three alias lines go away |
| `agro node destroy --help`, `agro node shell --help` | Changed | The alias sentences go away |

## Storage

N/A. The change keeps the registry under `~/.agro/sandboxes/` and its teardown unchanged.

## Architectural Decisions

- `agro node` is the only lifecycle noun. A removed verb is a retired verb, as in E1.
- `agro node destroy <name>` stays the one door for the registry teardown.
- The hook `.agro/hooks/deny-env-dump.sh` keeps its `agro hands exec` pattern, because a deny of a retired form is harmless and its tests pin the pattern.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/retired-verbs.test.ts` | `hands`, `shell`, and `destroy` refuse with the replacement and exit 1 | US-001 |
| `.agro/cli/src/__tests__/destroy.test.ts` | the registry teardown through `agro node destroy` | US-001 |
| `.agro/cli/src/__tests__/lifecycle.test.ts`, `.agro/cli/src/commands/__tests__/hands.test.ts`, `hands-docker.test.ts`, `hands-exedev.test.ts`, `hands-project.test.ts`, `shell-hand.test.ts`, `.agro/cli/src/__tests__/clipboard.test.ts`, `execution-target.test.ts`, `invalid-entry.test.ts` | the alias cases move to the `agro node` form or to a refusal | US-001 |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | the hash of `docs/lifecycle-commands.md` | US-002; a hash change needs a paid replay |

## Design Principles

- Delete the obsolete path. Keep no dormant alias.
- Use one term for each concept: `agro node`.
- Code is the source of truth. Add no comments.

## Out of Scope

- The `--docker-socket` flag alias of `--profile brain`. The operator named only the three verbs.
- The hook pattern in `.agro/hooks/deny-env-dump.sh`.
- The v0.55.0 release. The operator owns the release.
- The paid routing replay. `docs/lifecycle-commands.md` is a hashed routing file, so the advisor stops and reports before any paid replay.

## Open Questions

1. What does a removed alias do? Recommendation: A, a retired-verb refusal with the replacement and exit 1, as E1 did. B: an unknown-command error.
2. Does `--docker-socket` go away too? Recommendation: no. It stays out of scope, because the operator named three verbs.

## Acceptance Criteria

- [ ] `agro hands`, `agro shell`, and `agro destroy` refuse with exit 1 and name the `agro node` replacement.
- [ ] `agro node destroy <name>` still tears down a registered sandbox.
- [ ] No page under `docs/`, `AGENTS.md`, `.agro/cli/README.md`, or `.agro/skills` teaches a removed alias.
- [ ] `CHANGELOG.md` has the `### Removed` entry under `## [Unreleased]`.
- [ ] CI is green on the PR.

## Lessons

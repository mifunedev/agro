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
- [ ] With `--docker-socket`, each verb that took the flag exits 1, runs nothing, and prints a refusal that names `--profile brain`. The help has no `--docker-socket` alias line.
- [ ] On the host, `agro node recreate <hand> --profile brain` graduates a docker hand to a brain and keeps its name and its volume, as `recreate --docker-socket` did on `8727c05a`. `recreate <hand> --docker-socket` refuses and names `agro node recreate <hand> --profile brain`. Inside a brain, `recreate --profile brain` exits 1 before any change.
- [ ] A test in `.agro/cli/src/__tests__/retired-verbs.test.ts` fails on the base commit `8727c05a` and passes on the branch. A test of the `--docker-socket` refusal fails on `8727c05a` and passes on the branch.
- [ ] `pnpm run typecheck`, `pnpm run build:harness`, and `pnpm exec vitest run .agro/cli` exit 0, except for the baseline failures.

### US-002: The docs and the changelog name only agro node

**Description:** As a reader of the docs, I want each page to name only the `agro node` commands so that no page teaches a removed command.

**Acceptance Criteria:**

- [ ] `git grep -n -E 'agro (hands|shell|destroy)\b' -- docs AGENTS.md .agro/cli/README.md .agro/skills` prints only lines that state the removal.
- [ ] `docs/lifecycle-commands.md` has no alias table rows for the three verbs. Its section "`agro destroy` and its confirmation policy" describes the same policy under `agro node destroy`.
- [ ] The `AGENTS.md` line "Run `agro destroy <name>` only for operator-authorized teardown." names `agro node destroy <name>`.
- [ ] `git grep -n -e '--docker-socket' -- docs AGENTS.md .agro/cli/README.md .agro/skills .devcontainer` prints only lines that state the removal. Each command example uses `--profile brain`.
- [ ] `CHANGELOG.md` has one `### Removed` entry under `## [Unreleased]` that names the three aliases and `--docker-socket`, and links the issue.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` exits 0 on each changed Markdown file under `docs/`.

### US-003: Manual review transcript

**Description:** As the advisor, I want a command transcript of the removed aliases so that the PR shows the real CLI output.

**Acceptance Criteria:**

- [ ] `.agro/tasks/remove-node-aliases/evidence/manual-review.md` holds the output and exit status of `node .agro/cli/dist/agro.js hands list`, `node .agro/cli/dist/agro.js shell`, `node .agro/cli/dist/agro.js destroy`, `node .agro/cli/dist/agro.js --help`, and `node .agro/cli/dist/agro.js node destroy --help`, run after `pnpm run build:harness`.
- [ ] The transcript runs `node .agro/cli/dist/agro.js node destroy agro-missing-<random> --provider docker` with a new random name and no matching node. The transcript shows the "no docker hand named" message.
- [ ] The transcript runs `node .agro/cli/dist/agro.js node create agro-missing-<random> --provider docker --docker-socket` and shows exit 1 and the refusal that names `--profile brain`.
- [ ] The story creates no live resource, and it touches no existing node.

### US-004: Routing replay

**Description:** As the operator, I want one routing replay of the changed hashed files so that the agent routing stays correct after the removal.

**Acceptance Criteria:**

- [ ] After US-002, the advisor freezes the hashed routing files. The advisor runs one replay of the 17 cases in `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` on `claude-opus-5-5`, with a 13 USD cap.
- [ ] `.agro/tasks/remove-node-aliases/evidence/replay.md` records the frozen hashes, the result of each case, and the total cost.
- [ ] All 17 cases match, and the total cost is 13 USD or less. On a mismatch or a cost above the cap, the advisor sets `blocked` and stops.

## Summary

v0.53.0 added `agro node` and kept `agro hands`, `agro shell`, and `agro destroy` as one-release aliases. v0.54.0 still ships the three aliases: at tag `v0.54.0`, `.agro/cli/src/cli.ts` line 1270 maps `hands` to `node`, line 1380 runs `shell`, and line 1412 runs `destroy`. The operator decided on 2026-12-24 to remove the three aliases for v0.55.0. The operator also decided to retire the `--docker-socket` flag, the one-release alias of `--profile brain`.

The removal follows the pattern of E1: each removed verb becomes a retired verb with a refusal that names its replacement. `agro node destroy <name>` keeps the registry teardown for a registered sandbox. The change removes only the aliases and the flag. The work starts from `origin/development` at `8727c05a647980fefea48a8a848ba52ac1b17a0d`.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/cli.ts` | `main`, `printAgroHelp` lines 138 to 149, `printShellHelp`, `printDestroyHelp`, `aliasNotice`, `destroyAliasNotice` | Dispatch and help of the aliases |
| `.agro/cli/src/commands/hands.ts` | `handsAliasNotice` | The `agro hands` notice |
| `.agro/cli/src/retired-verbs.ts` | `RETIRED_VERBS`, `retiredVerbRefusal` | Refusals of removed verbs |
| `.agro/cli/src/commands/lifecycle.ts` | `hostOnlyRefusal`, `runDestroy` | Host-only refusal text and the registry teardown |
| `.agro/cli/src/commands/clipboard.ts` | hint text | Names `agro shell` |
| `.agro/cli/src/commands/hands.ts` | `DOCKER_SOCKET_FLAG`, the create and recreate parsers | The `--docker-socket` flag |
| `docs/lifecycle-commands.md` | alias table, destroy policy section | Verb reference; a hashed routing file |
| `.agro/skills/agro/references/node.md`, `.agro/skills/validate-agro/references/rationale.md`, `.agro/skills/validate-agro/references/validation.md` | `--docker-socket` examples | Hashed routing files |
| `.devcontainer/mifunetu/tier-banner.sh`, `.agro/skills/validate-agro/checks/agro-rows.sh` | `--docker-socket` text | The banner and a validation check |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro hands`, `agro shell`, `agro destroy` | Removed | Each prints a refusal and exits 1 |
| `agro --help` | Changed | The three alias lines go away |
| `agro node destroy --help`, `agro node shell --help` | Changed | The alias sentences go away |
| `--docker-socket` | Removed | The flag prints a refusal that names `--profile brain` and exits 1 |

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
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts` | `--docker-socket` refuses with exit 1 and names `--profile brain` | US-001 |
| `.agro/scripts/__tests__/tier-banner.test.ts` | the banner names `--profile brain` | US-002 |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | the hashes of the changed routing files | US-002 and US-004 |

## Design Principles

- Delete the obsolete path. Keep no dormant alias.
- Use one term for each concept: `agro node`.
- Code is the source of truth. Add no comments.

## Out of Scope

- The hook pattern in `.agro/hooks/deny-env-dump.sh`.
- The v0.55.0 release. The operator owns the release.
- A second paid replay. The operator approved one replay at a 13 USD cap.

## Open Questions

None. The operator made three decisions on 2026-12-24. A removed alias becomes a retired verb with exit 1, as in E1. This PR retires `--docker-socket`. The operator approves one replay at a 13 USD cap. `agro node recreate <hand> --profile brain` replaces `recreate --docker-socket` (option A, 2026-12-24 10:50).

## Acceptance Criteria

- [ ] `agro hands`, `agro shell`, and `agro destroy` refuse with exit 1 and name the `agro node` replacement.
- [ ] `agro node destroy <name>` still tears down a registered sandbox.
- [ ] No page under `docs/`, `AGENTS.md`, `.agro/cli/README.md`, or `.agro/skills` teaches a removed alias.
- [ ] `--docker-socket` refuses with exit 1 and names `--profile brain`.
- [ ] `CHANGELOG.md` has the `### Removed` entry under `## [Unreleased]`.
- [ ] The routing replay matches 17 of 17 cases at 13 USD or less.
- [ ] CI is green on the PR.

## Lessons

- Claim: the US-001 worker deleted code that only the aliases used: the brain branch of `runDestroy`, `parseDestroyArgs`, and their tests. Evidence: worker commits `67501057` and `ddda0d18`; `agro node destroy` still tears down a registry sandbox (US-001 notes, `destroy.test.ts`). Outcome: fixed in this PR.
- Claim: the retirement of `--docker-socket` removed the in-place graduation of a hand to a brain. Evidence: the advisor stopped at US-001, and the operator chose option A on 2026-12-24 10:50. Outcome: fixed in this PR; `agro node recreate <hand> --profile brain` graduates the hand and keeps its name and volume.
- Claim: the `recreate` refusal now applies inside any container, not only inside an AGRO sandbox. Evidence: US-001 worker diff in `.agro/cli/src/commands/hands.ts`. Outcome: fixed in this PR; the stricter refusal is intended.
- Claim: the US-002 docs pass also fixed STE findings in the lines that it changed. Evidence: worker commit `77133865`; `ste-check.sh` has no findings on the changed docs. Outcome: fixed in this PR.
- Claim: the paid routing replay cost 11.3698 USD for 17 cases, under the 13 USD cap. Evidence: `evidence/replay.md`; 17 of 17 match on `claude-opus-5-5`. Outcome: dropped, because the cost is a record and not a defect.
- Claim: `.agro/hooks/deny-env-dump.sh` still denies the retired `agro hands exec` form. Evidence: the plan Out of Scope names the hook. Outcome: dropped, because a deny of a retired form is harmless and its tests pin the pattern.
- Claim: CC Safety Net blocked a variable script path, a python heredoc, a `git restore`, and an unquoted heredoc during the run. Evidence: the advisor used a literal path, the Edit tool, a named stash, and the Write tool, which are the remedies that the guard names. No workaround routed around a guard. Outcome: dropped, because each block took its named remedy.
- Claim: the code review of PR #1841 found no defect. Evidence: `/code-review low 1841`. Outcome: dropped, because no finding exists.

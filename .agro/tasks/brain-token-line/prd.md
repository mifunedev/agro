# PRD: Brain token profile line

Status: DRAFT

## User Stories

### US-001: State the brain token limit in the help and the docs

**Description:** As a brain user, I want the help and the docs to state the brain token limit. Then an HTTP 403 for an app flag has a documented cause and remedy.

**Acceptance Criteria:**

- [ ] The console section of `agro node --help` (`.agro/cli/src/commands/hands.ts`) holds the line "A brain token cannot create `--profile brain`; use `--operator`." directly after "Each app flag requires `--profile brain`."
- [ ] `docs/lifecycle-commands.md` holds the same line directly after "Each of the three flags requires `--profile brain`."
- [ ] `.agro/cli/src/commands/__tests__/hands.test.ts` pins the help line. The test fails before the help change and passes after it.
- [ ] `CHANGELOG.md` has one `### Changed` entry under `## [Unreleased]` that links issue #1834 and has 250 characters or fewer.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/lifecycle-commands.md` exits 0.
- [ ] `pnpm typecheck` and `pnpm build:harness` exit 0. `npx vitest run` shows no failure that `evidence/baseline.md` does not list, except the `sandbox-routing` hash failure until US-002.

### US-002: Record the routing replay and the manual review

**Description:** As the advisor, I want one routing replay of the changed docs so that `decisions.json` matches the hashed instruction files.

**Acceptance Criteria:**

- [ ] The advisor freezes the hashed files after one review, then runs one replay with a 13 USD cap. The replay stops at the first mismatch.
- [ ] `.agro/tasks/brain-token-line/evidence/replay.md` records the cost, the commits, and one result for each case. Each case matches its oracle.
- [ ] `decisions.json` holds the new provenance, and `sandbox-routing.test.ts` passes.
- [ ] `.agro/tasks/brain-token-line/evidence/manual-review.md` holds a transcript of the built CLI: `node .agro/cli/dist/agro.js node --help` prints the new line. The command sends no request to a provider.

## Summary

The operator chose D1 A in `final-open-items.md`. agro-console v1.29.0 returns HTTP 403 `BRAIN_TOKEN_PROFILE_FORBIDDEN` when a brain token sends a profile that maps to `agro`. The profile `brain` maps to `agro`, and each app flag requires `--profile brain`. A brain token therefore cannot use an app flag. Only `--operator` can. Today the help and the docs do not say this. This task adds one line to each.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/commands/hands.ts` | console help text, the line "Each app flag requires `--profile brain`." | The help that a user reads |
| `docs/lifecycle-commands.md` | the `--docker`, `--t3`, and `--code-server` bullet | Public docs; a hashed routing file |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | the help prose pin near line 1693 | Pins the help |
| `.agro/scripts/__tests__/helpers/sandbox-routing.ts` | `instructionFiles` | Hashes `docs/lifecycle-commands.md` |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` | provenance | Replay record |
| `CHANGELOG.md` | `## [Unreleased]` | Release notes |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node --help` | text | One new line in the console section |
| `docs/lifecycle-commands.md` | text | One new sentence |

## Storage

N/A: the change is text only and stores no state.

## Architectural Decisions

The console owns the rule. The CLI does not refuse the request before it sends it, because the console decides the authority. The text states the console behavior and the remedy.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/commands/__tests__/hands.test.ts` | the help prose contains the new line | The help line |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | the observed replay matches the current instructions | The replay record |

## Design Principles

Keep the change to one line in each surface. Use the exact operator wording.

## Out of Scope

- Any CLI behavior change, such as a refusal before the request.
- `.agro/skills/agro/SKILL.md` and `references/node.md`: the operator decision names the docs and the help only.
- A live console request (G3 and item 6 A).

## Open Questions

None.

## Acceptance Criteria

- [ ] The help and `docs/lifecycle-commands.md` hold the exact line "A brain token cannot create `--profile brain`; use `--operator`."
- [ ] The replay ran once at 13 USD or less, and each case matches.
- [ ] `pnpm typecheck`, `pnpm build:harness`, and the full `npx vitest run` show no failure that the baseline does not have.

## Lessons

- **The code review found no defect.** Evidence: `/code-review low 1835` on `18699f7c` returned no finding. Outcome: dropped, because there is nothing to fix.
- **Two replay cases named one owner that the oracle does not name.** Evidence: R4 adds `lifecycle`, and R15 adds `worktrees`. The grader requires each oracle owner and accepts extra owners. Outcome: dropped, because the grader accepts the cases and `replay.md` records them.
- **The advisor brief named a docs grep that does not match the wrapped sentence.** Evidence: the docs break the line after "A brain", so `grep 'A brain token cannot'` exits 1. The worker recorded `grep 'token cannot'`. Outcome: dropped, because the transcript shows the exact line.
- **The guard blocked one worker command.** Evidence: `analysis.dynamic-shell-source` for a `node` path in a variable. The worker ran the command again with a literal path. Outcome: dropped, because this is tooling friction.
- **The first `gh pr create` failed.** Evidence: the advisor ran it from the main checkout without `--head`, and `gh` refused. The advisor ran it again with `--head task/1834-brain-token-line`. Outcome: dropped, because the second run opened #1835.

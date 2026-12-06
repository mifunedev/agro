# PRD: Split the sandbox skill into hands and validate-agro

Status: DRAFT

## Metadata

```yml
pull_request_title: "FROM skill/[issue#]-split-sandbox-skill TO development"
branch: "skill/[issue#]-split-sandbox-skill"
```

## User Stories

### US-001: Rename the sandbox skill to hands

**Description:** As an agent that runs project work, I want the skill named `hands` so that the skill name matches the `agro hands` command.

**Files:** `.agro/skills/sandbox/**` to `.agro/skills/hands/**`, `.agro/scripts/__tests__/sandbox-skill.test.ts` to `hands-skill.test.ts`, `.agro/scripts/__tests__/helpers/sandbox-routing.ts`, `.agro/scripts/__tests__/sandbox-routing.test.ts`, `.agro/scripts/__tests__/remote-sandbox.test.ts`, `.agro/scripts/__tests__/remote-sandbox-adapters.test.ts`, `.agro/scripts/__tests__/remote-sandbox-suite.test.ts`, `.github/workflows/ci-harness.yml`, `docs/lifecycle-commands.md`.

**Acceptance Criteria:**

- [ ] `git mv .agro/skills/sandbox .agro/skills/hands` runs in its own commit before any content edit. `.agro/skills/sandbox` does not exist.
- [ ] `git log --follow --oneline .agro/skills/hands/references/hands.md` prints at least one commit from before the move.
- [ ] `.agro/skills/hands/SKILL.md` has `name: hands`.
- [ ] `git mv .agro/scripts/__tests__/sandbox-skill.test.ts .agro/scripts/__tests__/hands-skill.test.ts` runs. The test reads `.agro/skills/hands`.
- [ ] The retired-skill check in `hands-skill.test.ts` lists `sandbox` and `remote-sandbox`. The check does not list `hands`.
- [ ] Each `.agro/skills/sandbox` path in the files of this story becomes `.agro/skills/hands`. This includes `SKILL=` and the `setsid bash` line in `references/validation.md`.
- [ ] `git grep -n "skills/sandbox" -- . ':!CHANGELOG.md' ':!.agro/tasks' ':!.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json'` prints no line.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/hands-skill.test.ts .agro/scripts/__tests__/remote-sandbox.test.ts .agro/scripts/__tests__/remote-sandbox-adapters.test.ts .agro/scripts/__tests__/remote-sandbox-suite.test.ts` exits 0 from the repository root.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0. `test -f .claude/skills/hands/SKILL.md` exits 0.

### US-002: Extract AGRO validation and the exedev route into validate-agro

**Description:** As an agent that validates an AGRO release, I want a separate validation skill so that validation terms do not load hand routing.

**Files:** `.agro/skills/hands/{SKILL.md,references/validation.md,references/providers.md,references/rationale.md,references/exedev.md,scripts/,checks/,adapters/}`, `.agro/skills/validate-agro/**`, `.agro/scripts/__tests__/hands-skill.test.ts`, `.agro/scripts/__tests__/validate-agro-skill.test.ts`, `.agro/scripts/__tests__/helpers/sandbox-routing.ts`, `.agro/scripts/__tests__/remote-sandbox.test.ts`, `.agro/scripts/__tests__/remote-sandbox-adapters.test.ts`, `.agro/scripts/__tests__/remote-sandbox-suite.test.ts`, `.github/workflows/ci-harness.yml`.

**Acceptance Criteria:**

- [ ] Before the move, the advisor confirms that `validate-agro-skill.test.ts` fails on the US-001 tree.
- [ ] `git mv` moves `references/validation.md`, `references/providers.md`, `references/rationale.md`, `references/exedev.md`, `scripts/`, `checks/`, and `adapters/` from `.agro/skills/hands/` to `.agro/skills/validate-agro/`. The move runs in its own commit before any content edit.
- [ ] `git log --follow --oneline .agro/skills/validate-agro/references/validation.md` prints at least one commit from before US-001.
- [ ] `.agro/skills/validate-agro/SKILL.md` has `name: validate-agro`, a description of 1024 characters or less with `TRIGGER when:`, and 120 lines or less.
- [ ] The description names the fresh-install check, the hosting matrix, the cgroup probe, the restart test, and the Hermes generated home.
- [ ] The description names the Docker egress allowlist, validation adapters, and the exe.dev command API.
- [ ] The description states that the skill validates AGRO itself, not a user application, and routes application work to `/hands`.
- [ ] `validate-agro/SKILL.md` has a `## Shared safety` section. The section copies each guard in § Guard map with the destination `validate-agro`, word for word.
- [ ] `validate-agro-skill.test.ts` asserts each of those guard strings with `toContain`.
- [ ] `validate-agro/SKILL.md` names the `exedev` route and the validation driver. The grader labels `exedev` and `validation` in `cases.json` keep a source.
- [ ] The `exedev.md` link to `hands.md` becomes `../../hands/references/hands.md`.
- [ ] `hands/SKILL.md` drops the `exedev` route row and the `## Validation and supporting resources` section. One line routes validation to `../validate-agro/SKILL.md`.
- [ ] The case `states one ordered default` in `hands-skill.test.ts` ends its slice at the heading that follows `## Select a route` in the new `hands/SKILL.md`. The case does not name `## Validation and supporting resources`.
- [ ] In `validation.md`, the words "in the Sandbox skill" become "in the `hands` skill". `git grep -n "Sandbox skill" -- .agro/skills` prints no line.
- [ ] The validation contract, the provider stop scope, and the exedev assertions move from `hands-skill.test.ts` to `validate-agro-skill.test.ts`. Each of the two test files checks that each local link resolves.
- [ ] `instructionFiles` in `helpers/sandbox-routing.ts` names `.agro/skills/validate-agro/SKILL.md` and the four moved references under `.agro/skills/validate-agro/references/`.
- [ ] Each `.agro/skills/hands/{scripts,checks,adapters}` path in the remote-sandbox tests and `ci-harness.yml` becomes `.agro/skills/validate-agro/...`. The `SKILL=` value in `validation.md` becomes `.agro/skills/validate-agro`.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/hands-skill.test.ts .agro/scripts/__tests__/validate-agro-skill.test.ts .agro/scripts/__tests__/remote-sandbox.test.ts .agro/scripts/__tests__/remote-sandbox-adapters.test.ts .agro/scripts/__tests__/remote-sandbox-suite.test.ts` exits 0.

### US-003: Scope the hands skill to host-or-hand work

**Description:** As an agent that offloads work, I want host-or-hand guidance only in the hands skill so that each first error has a remedy.

**Files:** `.agro/skills/hands/SKILL.md`, `.agro/skills/hands/references/hands.md`, `.agro/scripts/__tests__/hands-skill.test.ts`.

**Acceptance Criteria:**

- [ ] `hands/SKILL.md` has a description of 1024 characters or less with `TRIGGER when:`, and the file has 120 lines or less.
- [ ] The description names each subcommand in `HANDS_VERBS` at `.agro/cli/src/command-table.ts:13`.
- [ ] The description routes AGRO validation to `/validate-agro`, interactive processes to `/herdr`, and checkout isolation to `/worktrees`.
- [ ] The description contains none of these strings: `hosting matrix`, `cgroup probe`, `restart test`, `Hermes home`, `Docker egress`, `validation adapter`.
- [ ] The route table lists `host` and `hands` only. The `## Select a route` heading stays, so the `../SKILL.md#select-a-route` link in `hands.md` resolves.
- [ ] Each `toContain` string of the cases `retains capability, isolation, authority, and credential guards` and `states one ordered default` at sourceSha stays asserted in `hands-skill.test.ts`, except the exedev strings that US-002 moved.
- [ ] `hands.md` § Prerequisites states that a console brain reads the brain token, then the `agro auth login` credentials. The remedy for `no console token` asks the operator to run `agro auth login`.
- [ ] `hands.md` documents `agro hands lifecycle <hand>`. The reference states that the `lifecycle` subcommand needs operator authority.
- [ ] `hands.md` § Failure remedies is a table with the header `| Failure | Remedy |`. The first four rows hold the exact text in § Remedy table, in that order.
- [ ] The rows after the first four hold each sentence of § Failure remedies at sourceSha. Each guard string that `hands-skill.test.ts` asserts stays word for word.
- [ ] `hands-skill.test.ts` asserts the auth remedy, the `lifecycle` authority, the table header, and the four first rows of § Remedy table.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/hands-skill.test.ts` exits 0.

### US-004: Update the public docs and the changelog

**Description:** As an operator, I want the docs to link the new skills so that each link reaches the skill that owns the task.

**Files:** `docs/lifecycle-commands.md`, `CHANGELOG.md`.

**Acceptance Criteria:**

- [ ] The paragraph of `docs/lifecycle-commands.md` that links the sandbox skill (lines 24 to 26 at sourceSha) links two skills. The `hands` skill owns host-or-hand selection. The `validate-agro` skill owns AGRO validation.
- [ ] That paragraph names the routes `host` and `hands`, and does not name `exedev` as a route.
- [ ] § Shared behavior names the `hands` skill. The string "The `sandbox` skill" does not occur in the file.
- [ ] § Hands from a brain links `.agro/skills/hands/SKILL.md`.
- [ ] `CHANGELOG.md` § `[Unreleased]` has a `### Changed` entry. The entry names `hands`, `validate-agro`, the retired name `sandbox`, and the issue link.
- [ ] The changelog entry states that `agro vendor` keeps a retired skill in an upgraded project. The changelog entry gives the cleanup command `rm -rf .agro/skills/sandbox`.

### US-005: Re-record the routing decisions after the last instruction edit

**Description:** As the advisor, I want fresh routing decisions on the final instruction files so that the observed replay proves each route after the split.

**Files:** `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json`.

**Acceptance Criteria:**

- [ ] US-005 starts after US-001 to US-004 pass. No later story changes a file in `instructionFiles`.
- [ ] `git diff --exit-code e196871759a5846aca6291076331ea6db152b7c6 -- .agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` exits 0.
- [ ] 17 fresh decision-only contexts, one for each case R1 to R17, record decisions in `decisions.json`. Each context executes no command.
- [ ] Each recorded route and owner set equals the oracle in `cases.json`.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0, including the case `grades actual fresh decision-only records against current instructions`.

### US-006: Add and run the trigger eval for the two skills

**Description:** As the advisor, I want a fixed trigger eval so that a later description change has a measured baseline.

**Files:** `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json`, `.agro/scripts/__tests__/skill-triggers.test.ts`, `.agro/tasks/split-sandbox-skill/evidence/trigger-eval.md`.

**Acceptance Criteria:**

- [ ] `cases.json` holds exactly 20 queries for `hands` and exactly 20 queries for `validate-agro`. Each query has `id`, `query`, `skill`, `should_trigger`, and `split`.
- [ ] Each skill has exactly 10 should-trigger queries and exactly 10 near-miss should-not-trigger queries.
- [ ] Each skill has exactly 12 `train` queries (6 positive, 6 negative) and exactly 8 `validation` queries (4 positive, 4 negative).
- [ ] The `hands` near-miss set includes "restart my sandbox", "install herdr", "set a secret", "create a worktree", and "release v<version>".
- [ ] The `validate-agro` near-miss set includes "run pnpm test on hand <hand>" and "validate my app on a remote VM".
- [ ] `skill-triggers.test.ts` checks the schema, the exact counts, the unique IDs, and the split counts. `pnpm exec vitest run .agro/scripts/__tests__/skill-triggers.test.ts` exits 0.
- [ ] One fresh-context run executes each of the 40 queries 3 times with the model of the advisor session. The run makes exactly 120 model calls.
- [ ] Each call runs `claude -p "<query>" --output-format stream-json --verbose` from the repository root at the task commit, so the skill catalog holds every skill under `.agro/skills/`.
- [ ] A call counts as a trigger when its output holds a `Skill` tool call whose `skill` input equals the skill name of the query.
- [ ] `trigger-eval.md` records the model ID, the commit, and the trigger rate of each query, grouped by split.
- [ ] Each should-trigger query has a trigger rate above 0.5. Each should-not-trigger query has a trigger rate below 0.5. If a query fails, the record names the query, and the story does not pass.

### US-007: Capture the manual review evidence

**Description:** As the reviewer, I want one command transcript so that the PR `## Manual review` section shows the split from operator entry points.

**Files:** `.agro/tasks/split-sandbox-skill/evidence/manual-review.md`.

**Acceptance Criteria:**

- [ ] `manual-review.md` holds the command, the exit status, and the output tail of each command below.
- [ ] The transcript runs `bash .agro/scripts/link-providers.sh --check`.
- [ ] The transcript runs `pnpm exec vitest run .agro/scripts/__tests__/hands-skill.test.ts .agro/scripts/__tests__/validate-agro-skill.test.ts .agro/scripts/__tests__/sandbox-routing.test.ts .agro/scripts/__tests__/skill-triggers.test.ts .agro/scripts/__tests__/remote-sandbox.test.ts .agro/scripts/__tests__/remote-sandbox-adapters.test.ts .agro/scripts/__tests__/remote-sandbox-suite.test.ts`.
- [ ] The transcript runs `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/hands/SKILL.md .agro/skills/validate-agro/SKILL.md`, and the command exits 0.
- [ ] The transcript runs `git grep -n "skills/sandbox" -- . ':!CHANGELOG.md' ':!.agro/tasks'`, and the command prints no line.
- [ ] The transcript runs `git diff --exit-code e196871759a5846aca6291076331ea6db152b7c6 -- .agro/skills.lock .agro/manifest.json`, and the command exits 0.
- [ ] The transcript creates no hand, no VM, and no provider resource.

## Summary

Verified current state at `e196871759a5846aca6291076331ea6db152b7c6` (v0.46.0):

- #1604 added a `hands` skill. #1618 merged the `hands` skill and the `remote-sandbox` skill into one `sandbox` skill.
- At #1618 the `sandbox` skill chose among four routes: `local/docker`, `local/msb`, `mifune-console`, and `exedev`.
- #1723 retired `agro run`, `local/docker`, and `local/msb`. The skill now selects `host`, `hands`, or `exedev`. The route table calls `exedev` a validation route.
- The skill holds two jobs. Routing uses `SKILL.md` and `references/hands.md`, 328 lines in total.
- Validation uses `validation.md`, `providers.md`, `rationale.md`, `exedev.md`, `scripts/`, `checks/`, and `adapters/`. These files hold 1258 lines: 588 lines of Markdown and 670 lines of shell.
- Half of the trigger phrases in the description are validation terms. The name `sandbox` collides with the AGRO glossary term for the persistent project container.
- `hands.md` does not document `agro hands lifecycle`. `hands.md` names `agro auth login` only for the validation adapter. `CONSOLE_TOKEN_MISSING` in `hands.ts:56` names `agro auth login` as the remedy.
- The case `sandbox routing observed replay` grades `decisions.json` against the bytes of each file in `instructionFiles`. `docs/lifecycle-commands.md` is in that list.

Selected approach: rename first, then extract. US-001 renames the whole skill, so each later path points at a stable location. US-002 moves validation out of `hands`. US-003 refines `hands`. US-004 edits the docs. US-005 records routing decisions after the last instruction edit.

Interim state: the observed replay case fails from US-001 until US-005 passes, because each story edits an instruction file. Stories US-001 to US-004 do not run `sandbox-routing.test.ts` as a criterion. Each other test stays green after each story.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/sandbox/SKILL.md` | frontmatter, `## Shared safety`, `## Select a route` | Becomes `hands/SKILL.md`; source of the validate-agro guards |
| `.agro/skills/sandbox/references/hands.md` | § Prerequisites, § Failure remedies, line 18 anchor link | Moves with the rename; gets the auth, lifecycle, and remedy changes |
| `.agro/skills/sandbox/references/exedev.md` | line 8 link to `hands.md` | Moves to `validate-agro`; link changes |
| `.agro/skills/sandbox/references/{validation,providers,rationale}.md` | `SKILL=` variable, `setsid bash` line | Move to `validate-agro` |
| `.agro/skills/sandbox/{scripts,checks,adapters}/` | `run.sh`, `lib.sh`, adapters, checks | Move to `validate-agro` |
| `.agro/cli/src/command-table.ts` | `HANDS_VERBS` | Subcommand list for the `hands` description |
| `.agro/cli/src/commands/hands.ts` | `CONSOLE_TOKEN_MISSING`, `lifecycle` help | Source for the auth and lifecycle text |
| `.agro/scripts/__tests__/sandbox-skill.test.ts` | retired-skill list, guard cases, validation case | Becomes `hands-skill.test.ts`; validation cases move out |
| `.agro/scripts/__tests__/helpers/sandbox-routing.ts` | `instructionFiles`, `sourceProvenance`, `gradeObservedFile` | Grader inputs and the provenance check |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` | provenance, decisions | Re-recorded in US-005 |
| `.agro/scripts/__tests__/remote-sandbox*.test.ts` | `SOURCE`, `LIB`, `SKILL` constants | Path updates in US-001 and US-002 |
| `.github/workflows/ci-harness.yml` | shellcheck step, line 128 | Path updates in US-001 and US-002 |
| `docs/lifecycle-commands.md` | lines 24 to 26, § Shared behavior, § Hands from a brain | Public links |
| `CHANGELOG.md` | `## [Unreleased]` | Changelog entry |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `/sandbox` skill | Removed | Retired name |
| `/hands` skill | Added | Host-or-hand selection and `agro hands` operation |
| `/validate-agro` skill | Added | AGRO validation scenarios, adapters, and the exe.dev command API |
| `.claude/skills`, `.agents/skills` | Unchanged | `link-providers.sh` links each surface to `.agro/skills`. `link-providers.sh` lists `.pi/skills` and `.codex/skills` as retired surfaces |
| `.agro/skills.lock`, `.agro/manifest.json` | Unchanged | The lock has no sandbox entry. The manifest ships `skills/**` |
| `agro` CLI | Unchanged | No verb, flag, or output changes |

## Storage

N/A. The task moves skill files and test fixtures. No runtime state changes.

## Architectural Decisions

- The operator confirmed the reversal of #1618 on 2026-12-06. #1618 merged the skills because one router chose among four routes. #1723 removed two of those routes.
- ADR #1314 gives `remote-sandbox` the remote VM lifecycle and the AGRO expectation suite. `validate-agro` takes that ownership unchanged under a new name. The PR body records the new owner against #1314.
- ADR #1721 retires `agro run`. Neither new skill names `agro run`, and the existing test assertion against `agro run` stays.
- ADRs #1622 and #1698 add the exedev and docker hand providers. Both providers stay in `/hands`. The `validate-agro` exedev adapter is a validation VM, not a hand provider.
- The skill name follows the CLI command that the skill drives. `/hands` pairs with `agro hands`.
- `validate-agro` is a separate skill. The name states that the skill checks AGRO itself. The skill stays out of `/release`, because the checks also run before a release and during install debugging.
- `.agro/manifest.json` ships `skills/**` to each user project. Each description costs context in each user session. This fact drives both names and the near-miss eval cases.
- `docs/lifecycle-commands.md` and `agro <verb> --help` own verb syntax. Neither skill copies the verb table.
- Fold-in threshold. Content enters `/hands` only when the content passes all four checks:
  1. The content names an `agro hands` subcommand or a step of the host-or-hand default.
  2. The content is a guard, a default, an order of steps, or a failure remedy. Plain syntax fails this check.
  3. `git grep` finds the content in no other skill under `.agro/skills/`.
  4. `hands/SKILL.md` stays at 120 lines or less, the description stays at 1024 characters or less, and the US-005 and US-006 results do not drop.
- Content that fails a check goes to `docs/lifecycle-commands.md`, to the skill that holds it, or to `AGENTS.md`.
- Vendored projects. `vendor.ts` at sourceSha has no removal logic, so an upgraded project keeps `.agro/skills/sandbox`. The CHANGELOG gives the cleanup command, as #1723 did for retired `agro run` resources.

- Failure path. Each move runs in its own commit. If `git log --follow` shows no pre-move commit, the worker stops and reports `BLOCKED`. To roll back a story, the advisor runs `git revert` on the commits of that story.

### Remedy table

| Failure | Remedy |
|---|---|
| `no console token` | Ask the operator to run `agro auth login`, then run the command again. |
| A hand without status `running` | Without an operator request to resume the hand, do not resume the hand. Report the status to the operator, and offer the host. |
| The brain HEAD and the hand HEAD differ | Stop. Report both HEAD values to the operator. |
| The `docker` provider refuses a write | Stop. Do not add the label `agro.hand=1` or change the brain container. Report the refusal to the operator. |

### Guard map

| Guard text at sourceSha | Destination |
|---|---|
| Use `agro` as the control interface, not as a provider name. | `hands`, `validate-agro` |
| Get explicit operator authority before billable create or fork operations. | `hands`, `validate-agro` |
| Agree on resource ownership and teardown scope before creation. | `hands`, `validate-agro` |
| Never silently switch to weaker isolation after a refusal. | `hands`, `validate-agro` |
| Stop at a guard. Follow its remedy or report the block. | `hands`, `validate-agro` |
| Installed help remains the authority. | `hands`, `validate-agro` |
| Do not shell-poll logs with sleep loops. | `hands`, `validate-agro` |
| Do not infer billable authority from a route selection. | `hands`, `validate-agro` |
| Keep provider, runtime, and resource role separate. | `hands` only: the guard defines the hand role |
| The host is the default place for work in `projects/<owner>/<repo>`. | `hands` only: the guard is the host-or-hand default |
| When work needs isolation or its own resources, use a hand. | `hands` only |
| Never build nested isolation inside the brain. | `hands` only |
| Preserve checkout changes. Commit work before it moves to a hand. | `hands` only |


## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/hands-skill.test.ts` | metadata, routes `host` and `hands`, ordered default, guards, local links, auth, lifecycle, remedy rows, retired names | The `hands` entrypoint and references |
| `.agro/scripts/__tests__/validate-agro-skill.test.ts` | metadata, local links, `exedev.md` sections, shared safety guards, `SKILL=` path, no shell polling | The `validate-agro` entrypoint and references |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | R1 to R17 grading, provenance invalidation, observed replay | Route decisions after the split |
| `.agro/scripts/__tests__/skill-triggers.test.ts` | schema, exact counts, unique IDs, split counts | The trigger eval fixture |
| `.agro/scripts/__tests__/remote-sandbox.test.ts` | driver behavior | The moved validation driver |
| `.agro/scripts/__tests__/remote-sandbox-adapters.test.ts` | adapter contract | The moved adapters |
| `.agro/scripts/__tests__/remote-sandbox-suite.test.ts` | suite layout | The moved checks |

Write each new or changed skill test first. Confirm that the test fails on the tree before the story. Then make the change.

## Design Principles

- Keep one source of truth for each policy. The CLI help and `docs/lifecycle-commands.md` own syntax. The skills own judgment.
- Scope each skill to one coherent job, per the agentskills.io best practices.
- Keep each guard of the `sandbox` skill. The split moves text and does not weaken a guard.
- Keep each story green, except the declared observed replay case.
- Move files with `git mv` in a separate commit. Then rewrite only the lines that a story names.
- Edit the canonical `.agro/` source. Never patch a provider mirror.
- Add no comment to tracked code.

## Out of Scope

- A general `agro` CLI map skill. Other skills and the docs already own the other verb families.
- A rename of the `sandbox-routing` and `remote-sandbox` test files and fixture folders. The names stay, so the diff stays small.
- Changes to the `agro` CLI, `agro egress`, or the persistent sandbox lifecycle. The split changes skill text only.
- Description tuning after the first eval run. A later task tunes against the US-006 baseline.
- A change that keeps `validate-agro` out of the vendored payload. The change touches `.agro/manifest.json`. Close records the option in the PR Lessons section.
- A pointer to the `hands` skill in `agro hands --help`. That pointer couples CLI output to the skill catalog.
- Removal logic for retired skills in `agro vendor`. The change touches the CLI. The CHANGELOG cleanup command follows the #1723 precedent.
- A comment on ADR #1314. The PR body records the new owner. The operator decides on an issue comment.
- A browser journey. The task changes no user interface.

## Open Questions

None. The operator approved three decisions on 2026-12-06. The plan reverses #1618 in part. The validation skill is `validate-agro`. The trigger eval runs 120 model calls with the model of the advisor session.

## Acceptance Criteria

- [ ] `.agro/skills/hands/` and `.agro/skills/validate-agro/` exist, and `.agro/skills/sandbox/` does not exist.
- [ ] Each moved file keeps its history under `git log --follow`.
- [ ] Each guard string that the sourceSha skill test asserts stays asserted in `hands-skill.test.ts` or `validate-agro-skill.test.ts`.
- [ ] `hands.md` holds the auth remedy, the `lifecycle` subcommand, and the four rows of § Remedy table.
- [ ] `validate-agro/SKILL.md` holds each guard that § Guard map sends to `validate-agro`.
- [ ] The routing cases keep their bytes, and the observed replay case passes on the final commit.
- [ ] The US-006 eval record shows each query on the correct side of 0.5.
- [ ] The docs link both skills, and `CHANGELOG.md` § `[Unreleased]` names the split.
- [ ] The CI harness workflow passes on the task branch.
- [ ] `git grep -n "skills/sandbox"` prints no line outside `CHANGELOG.md` and `.agro/tasks/`.

## Lessons

- **A remedy row blocked an explicit resume request.** Review pass 1 flagged the plan row "Do not resume the hand". The row conflicted with § Cleanup. The row also conflicted with the `resume` trigger. Outcome: fixed in this PR (c2f1d44b). The advisor amended § Remedy table before the repair.
- **The `no console token` remedy let the agent sign in as the operator.** `agro auth login` credentials carry operator authority. Outcome: fixed in this PR (c2f1d44b). The remedy now asks the operator to sign in.
- **The `hands` reference had no lifecycle setter.** The description names the `lifecycle` verb, but `hands.md` showed only the read form. Outcome: fixed in this PR (c2f1d44b). `hands.md` documents `--idle-timeout`.
- **The trigger-eval record overstated the max-turns result.** Review pass 2 found 3 calls that ended before any skill choice: `hands-09-1`, `hands-10-3`, and `validate-agro-12-1`. Each query is a should-not-trigger query, and each rate stays at 0/2 without the inconclusive call. Outcome: fixed in this PR (fd7dfde5).
- **The two skill tests duplicated helpers and parsed `HANDS_VERBS` with a regex.** /simplify found the duplicate `localLinks` and frontmatter parsing. Outcome: fixed in this PR (a065b77e). `helpers/skill-doc.ts` holds the shared helpers, and the test imports `HANDS_VERBS`.
- **An upgraded project keeps the retired `sandbox` skill.** Both review passes found that `agro vendor` removes no retired skill. In an upgraded project, three skill descriptions overlap. The plan keeps CLI changes out of scope, and the CHANGELOG gives the cleanup command. Outcome: proposed issue for the operator: `agro vendor` removes a skill that the payload no longer ships.
- **The `--operator` path prints a second login message.** `CONSOLE_CONFIG_MISSING` prints `not logged in to agro-console: run agro auth login`, and no remedy row names that message. § Prerequisites already forbids a sign-in by the agent. Outcome: dropped. A `hands.md` edit forces a new routing replay for a nit.
- **The docs verb table omits `agro hands lifecycle`.** The docs had the gap before this PR. Outcome: dropped. `docs/lifecycle-commands.md` is an instruction file, and an edit forces a new routing replay for a gap outside the change.
- **Two remedy rows overlap for a `docker` refusal.** Outcome: dropped. The plan requires each sentence of § Failure remedies at sourceSha, and an edit forces a new replay.
- **No route covers a user application on an exe.dev VM without the hand tag.** Outcome: dropped. The plan scopes `validate-agro` to AGRO itself, and `/hands` owns application work on a hand.
- **The skill descriptions repeat terms.** /simplify found that the `validate-agro` description lists each check twice, and that both skills point at each other. Outcome: dropped. The US-006 eval is the baseline, and the plan leaves description tuning to a later task.
- **Instruction prose repeats facts.** /simplify found repeated Boundaries sentences, repeated condition text in remedy rows, and two lines about the validation `console` adapter in `hands.md`. Outcome: dropped. Each edit forces a new routing replay.
- **Paths and file lists are literals in five test files and the CI workflow.** /simplify proposed one shellcheck glob in `ci-harness.yml` and a glob for `instructionFiles`. /simplify also proposed shared skill-path constants and a rename of the `sandbox-routing` files. Outcome: dropped. The plan keeps the `sandbox-routing` names, and a glob changes the provenance contract.
- **The vendored payload ships `validate-agro` to each user project.** Outcome: dropped. The plan records the option, and the change touches `.agro/manifest.json`. The operator decides.
- **R14 recorded an extra owner.** The round-1 replay returned `host, herdr` for R14. Outcome: dropped. The grader accepts extra owners by design.
- **The trigger-eval command added safety flags.** Each call ran with `--tools Skill,Read,Glob,Grep`, a disallowed-tool list, and `--max-turns 3`. The flags kept a query such as `release v0.47.0` from any action. Outcome: dropped. The streams show only `Skill`, `Read`, `Grep`, and `Glob` calls.

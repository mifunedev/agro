# PRD: agro hands auto-pause idle timeout

Status: DRAFT

The spec artifact is [`spec/index.html`](spec/index.html) (scope, evidence, console decision, CLI mock) and [`spec/plan.html`](spec/plan.html) (kanban and Gantt).

## User Stories

### US-001: Console provider reads and writes the idle timeout

**Description:** As the `agro hands` command, I want console provider methods that read and write the idle timeout of one hand. I also want a create request that carries the idle timeout. Then the CLI verb has one tested client.

**Acceptance Criteria:**

- [ ] `ConsoleHandProvider` in `.agro/cli/src/lib/hands/console-provider.ts` has `lifecycle(ref)` and `setIdleTimeout(ref, minutes)`. `minutes` is a positive integer, `0` (off), or `null` (console default).
- [ ] Each method first sends `GET /api/nodes/<ref>` to get the node UUID, then sends `GET` or `PATCH /api/nodes/<uuid>/lifecycle`. The PATCH body is exactly `{"idleTimeoutMinutes":<minutes>}`.
- [ ] Each method returns one value built from the console `NodeLifecycleView` body. The fields are `id`, `index`, `alias`, `tier`, `autoPauseApplies`, `idleTimeoutMinutes` (effective), `storedIdleTimeoutMinutes`, `idleMinutes` (`min`, `max`, `canDisable`, `default`), and `lastAutoPauseAt`.
- [ ] A 403 response with code `BRAIN_TOKEN_FORBIDDEN` gives the error `lifecycle needs operator authority: rerun with --operator`.
- [ ] A 422 response with code `LIFECYCLE_SETTING_OUT_OF_RANGE` on PATCH gives the error `--idle-timeout <value> is outside the allowed range for hand <ref>; run agro hands lifecycle <ref> --operator to see the range`. `<value>` is the number, `off`, or `default`.
- [ ] `create` with `idleTimeoutMinutes` set (a number or `0`) adds `"lifecycle":{"idleTimeoutMinutes":<n>}` to the `POST /api/nodes` body. Without it, the body does not change. A 422 `LIFECYCLE_SETTING_OUT_OF_RANGE` on create gives the error `--idle-timeout <value> is outside the allowed range for this account; run agro hands lifecycle <hand> --operator to see the range`.
- [ ] The worker writes the tests before the code. A new test file `.agro/cli/src/lib/hands/__tests__/console-provider.test.ts` covers each criterion above with a fake `fetch`, and asserts the method, path, and body of each request.
- [ ] `npx vitest run .agro/cli/src/lib/hands/__tests__/console-provider.test.ts .agro/cli/src/commands/__tests__/hands.test.ts` exits 0.
- [ ] `npm run typecheck` exits 0.

### US-002: Add `agro hands lifecycle` and `create --idle-timeout`

**Description:** As an operator, I want `agro hands lifecycle <hand> [--idle-timeout <minutes|off|default>] [--json]` and `agro hands create --idle-timeout <minutes|off|default>` so that I can read and set auto-pause from the CLI.

**Acceptance Criteria:**

- [ ] `HANDS_VERBS` in `.agro/cli/src/command-table.ts` includes `lifecycle`, and `handsHelp` lists `agro hands lifecycle <hand> [--idle-timeout <minutes|off|default>] [--json]` and the `--idle-timeout` create flag, with a paragraph that matches the Help tab of the spec mock.
- [ ] `--idle-timeout` accepts a whole number of minutes greater than 0 (`^[1-9][0-9]*$`), `off` (sends `0`), or `default`. On `lifecycle`, `default` sends `null`. On `create`, `default` sends no lifecycle field. Any other value exits 1 with `--idle-timeout must be a whole number of minutes, off, or default` and sends no request. The flag accepts `--idle-timeout <v>` and `--idle-timeout=<v>`.
- [ ] `agro hands lifecycle <hand>` prints five lines and exits 0. The lines are `hand: #<index> <alias>`, `tier: <tier>`, `auto-pause: <state>`, `range: <min>-<max> min, off allowed|off not allowed`, and `last auto-pause: <time or ->`. `<state>` is `after <n> min idle`, `after <n> min idle (console default)` when the stored value is null, `off`, or `does not apply (disposable or monthly hand)`.
- [ ] With `--idle-timeout`, `lifecycle` sends the PATCH, then prints the same five lines for the returned state.
- [ ] With `--json`, `lifecycle` prints one JSON line with exactly the fields of the spec `--json shapes` table, and nothing else on stdout. On an error, stdout is empty, stderr has one line, and the exit status is 1.
- [ ] `lifecycle` with no hand, with two hands, or with an unknown flag exits 1 with the same messages as `pause`.
- [ ] With `--provider exedev` or `--provider docker`, `lifecycle` exits 1 with `lifecycle applies only to console hands`, and `create --idle-timeout` exits 1 with `--idle-timeout applies only to console hands`. Neither sends a request or runs a provider command.
- [ ] The worker writes the tests before the code. Tests in `.agro/cli/src/commands/__tests__/hands.test.ts` cover each criterion above through `runHands` with a fake `fetch`, including the brain-authority 403 line and the 422 line.
- [ ] `npx vitest run .agro/cli/src/commands/__tests__/` exits 0.
- [ ] `npm run typecheck` exits 0.

### US-003: Document the verb and the flag

**Description:** As an operator, I want the docs and the changelog to describe `agro hands lifecycle` and `create --idle-timeout` so that I can find the feature without the source.

**Acceptance Criteria:**

- [ ] `docs/hands-auto-pause.md` (new) documents `agro hands lifecycle <hand> [--idle-timeout <minutes|off|default>] [--json]` and `agro hands create --idle-timeout <minutes|off|default>`. The page states the five-line output, the `--json` fields, the three values, operator authority with the line `lifecycle needs operator authority: rerun with --operator`, the console range check, and the console-only scope. `docs/README.md` links the page under § Configure and operate.
- [ ] `docs/lifecycle-commands.md` and `.agro/skills/sandbox/references/hands.md` do not change, because the sandbox routing replay hashes both files. `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.
- [ ] `CHANGELOG.md` has one `### Added` entry under `## [Unreleased]`, at most 250 characters, linked to issue #1717.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh docs/hands-auto-pause.md docs/README.md` exits 0.
- [ ] `npx vitest run` exits 0 for each docs or changelog test that the change touches (for example `git grep -ln "docs/README.md\|CHANGELOG" -- '*test*'`).

### US-005: Validate lifecycle arguments before the credential lookup

**Description:** As an operator, I want `agro hands lifecycle` and `create --idle-timeout` to refuse a bad argument before the credential check, so that I see the real error without credentials.

**Acceptance Criteria:**

- [ ] On the console provider, `runHands` validates the `lifecycle` arguments before `resolveHandsConsoleConfig`. Without credentials, `--idle-timeout 1.5`, no hand, two hands, and an unknown flag each exit 1 with the same message as with credentials. The output does not contain `not logged in to agro-console`.
- [ ] On the console provider, `create --idle-timeout 1.5` exits 1 with `--idle-timeout must be a whole number of minutes, off, or default` without credentials.
- [ ] Valid arguments without credentials still exit 2 with `not logged in to agro-console: run agro auth login`, and the CLI sends no request.
- [ ] The worker writes the tests before the code. Tests in `.agro/cli/src/commands/__tests__/hands.test.ts` cover each criterion above with no credentials and a fake `fetch` that records no call.
- [ ] `npx vitest run .agro/cli/src/commands/__tests__/ .agro/cli/src/lib/hands/__tests__/` exits 0.
- [ ] `npm run typecheck` exits 0.

### US-004: Capture the manual review transcript

**Description:** As a reviewer, I want a command transcript of the built CLI against the live console so that I can confirm what shipped.

**Acceptance Criteria:**

- [ ] `.agro/tasks/cli-node-lifecycle/evidence/manual-review.md` holds the commands and the observed output of the built CLI `node .agro/cli/dist/agro.js` after `npm --prefix .agro/cli run build` exits 0.
- [ ] The transcript has `node .agro/cli/dist/agro.js hands lifecycle 96 --operator` and the same command with `--json`, with the observed output and exit status. On a host without `agro auth login` credentials, the output is the credential refusal. The transcript names the `console-provider.test.ts` and `hands.test.ts` tests for the operator read, the five-line output, and the `--json` output.
- [ ] The transcript has the brain-authority read `node .agro/cli/dist/agro.js hands lifecycle 96` and its observed line and exit status.
- [ ] The transcript has three local refusals that send no request: `--idle-timeout 1.5`, `lifecycle` with no hand, and `--provider docker create --idle-timeout 30`. Each refusal prints its own message and exits 1 without operator credentials. The tests in `hands.test.ts` are the evidence for the `--idle-timeout 1.5` and missing-hand refusals.
- [ ] The story runs no PATCH, no create, no pause, and no destroy against a real node. The transcript states that only tests cover the write path.
- [ ] The transcript contains no token, no credential path content, and no email address.

## Summary

agro 0.43.0 has no flag or verb for node lifecycle settings. The console card "Auto-pause when idle" writes `idleTimeoutMinutes` per node. The operator created node 96 (`tranquil-grove-j2r76c`) with `agro hands --operator create --spec n4 --profile agro --docker --json` and found no way to set auto-pause from the CLI.

agro-console (`development` at `576378b1`) already serves `GET` and `PATCH /api/nodes/[id]/lifecycle`. GET needs role viewer, PATCH needs role operator, and both accept the user API token that `agro hands --operator` sends. The route parses the id with `parseNodeIdParam`, so it takes only a UUID. A live probe without credentials returned 400 for `/api/nodes/96/lifecycle` and 401 for a UUID path. A brain token gets 403 `BRAIN_TOKEN_FORBIDDEN`, because the route is not in `BRAIN_TOKEN_ROUTES`. `POST /api/nodes` accepts `lifecycle.idleTimeoutMinutes`, and a brain token can call it.

The selected approach adds two console provider methods and one verb. The CLI resolves `<hand>` to a UUID with `GET /api/nodes/<ref>`, then calls the lifecycle route. No console change is necessary.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/console-provider.ts` | `createConsoleProvider`, `ConsoleHandProvider`, `ConsoleHandRequest`, `readNode`, `handPath` | Console client: new `lifecycle` and `setIdleTimeout`; create body gains `lifecycle` |
| `.agro/cli/src/lib/console-api.ts` | `callApi`, `asRecord`, `asText`, `createConsoleNode` | HTTP transport and error codes; reused without change |
| `.agro/cli/src/commands/hands.ts` | `runHands`, `handsHelp`, `parseCreate`, `CONSOLE_ONLY_CREATE_FLAGS`, `VALUE_FLAGS`, `oneHand`, `consoleOnlyFlag` | Verb dispatch, flag parsing, output |
| `.agro/cli/src/command-table.ts` | `HANDS_VERBS` | Verb registry |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | `runHands` tests, `HANDS_VERBS` help test | Command tests |
| `docs/hands-auto-pause.md`, `docs/README.md` | new page, index link | Public docs (the routing replay hashes `docs/lifecycle-commands.md`) |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro hands lifecycle <hand> [--idle-timeout <minutes\|off\|default>] [--json]` | New verb | Reads or sets the idle timeout of one console hand |
| `agro hands create --idle-timeout <minutes\|off\|default>` | New flag | Sends `lifecycle.idleTimeoutMinutes` on create |
| `GET /api/nodes/<uuid>/lifecycle` | Existing console API, new caller | Read |
| `PATCH /api/nodes/<uuid>/lifecycle` | Existing console API, new caller | Write `{"idleTimeoutMinutes": n \| 0 \| null}` |

## Storage

N/A. The console stores the setting in `nodes.idle_timeout_minutes`. The CLI keeps no state.

## Architectural Decisions

- The console is the source of truth for the value and for the range. The CLI does not copy the tier caps, because the caps differ by tier and by console config.
- The CLI validates only the value shape before it sends a request.
- `lifecycle` is a method of `ConsoleHandProvider` only, like `awaitDesktop`. The `HandProvider` interface does not change, because exe.dev and docker hands have no idle timeout.
- No agro-console change. Adding the lifecycle route to `BRAIN_TOKEN_ROUTES` widens a security boundary that the request does not need. Brain authority gets a clear refusal line.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/console-provider.test.ts` | read; set n, off, default; 403 brain; 422 range; create with and without lifecycle; create 422 | US-001 |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | human output four states; `--json` shape; bad value; no hand; two hands; unknown flag; exedev and docker refusal; help lists the verb | US-002 |
| `.agro/tasks/cli-node-lifecycle/evidence/manual-review.md` | built CLI, live read-only read, local refusals | US-004 |

## Design Principles

- Follow `AGENTS.md`: no explanatory comments in tracked code; one source of truth; smallest change.
- Reuse `callApi`, `oneHand`, and the existing error-line pattern.
- Keep the `--json` contract one line and stable.

## Out of Scope

- `coldAfterHours`, `autoDeleteDays`, `ttlHours`, `wakeOnRequest`, and `dismissNotice`.
- Lifecycle fields in `agro hands list`. The list body has only the stored value.
- exe.dev and docker hands.
- Any agro-console change, deploy, or migration.
- A live PATCH or a live create. The operator contract forbids commands that change a real node.

## Open Questions

None.

## Acceptance Criteria

- [ ] Each story in `prd.json` has `passes: true` with a commit.
- [ ] `npm run typecheck` exits 0 and `npx vitest run` shows no failure outside `evidence/baseline.md`.
- [ ] `docs/hands-auto-pause.md` and `CHANGELOG.md` describe the verb and the flag.
- [ ] The PR body has evidence for each criterion and a `## Lessons` section.
- [ ] CI is green on the PR head, and the PR is ready for review and not merged.

## Lessons

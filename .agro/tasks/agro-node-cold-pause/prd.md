# PRD: agro node cold-pause

Status: DRAFT

## User Stories

### US-001: Add the cold pause calls to the console provider

**Description:** As a CLI maintainer, I want the console provider to read and request a cold move so that one typed source holds the contract.

**Acceptance Criteria:**

- [ ] `coldPause("otter")` sends `GET /api/nodes/otter`, then `GET /api/nodes/<uuid>/cold-pause`, and returns `id`, `index`, `alias`, `moveToCold`, `pauseId`, and `requestedAt`.
- [ ] `requestColdPause("otter")` sends the same two reads, then `POST /api/nodes/<uuid>/cold-pause` with the body `{ "pauseId": "<uuid>" }`, and returns `id`, `index`, `alias`, `status`, and `requestedAt`.
- [ ] No test request sends an alias or an index to a `/cold-pause` path.
- [ ] When `pauseId` is null, `requestColdPause` sends no `POST` and returns an error that names the hand.
- [ ] A 403 `BRAIN_TOKEN_FORBIDDEN` or `BRAIN_TOKEN_TARGET_FORBIDDEN` on any of the three requests returns `cold-pause needs operator authority: rerun with --operator`.
- [ ] Each of the 7 API refusals after `NOT_FOUND` returns the console line `HTTP <status> <code>: <message>` unchanged.
- [ ] A 2xx body without the contract fields returns an error and no value.
- [ ] `pnpm exec vitest run .agro/cli/src/lib/hands/__tests__/console-provider.test.ts` exits 0.
- [ ] Typecheck passes.

### US-002: Add the cold-pause verb

**Description:** As an operator, I want `agro node cold-pause <hand> [--status] [--json]` so that I can move a paused disk to cold storage before its cold delay ends.

**Acceptance Criteria:**

- [ ] `agro node cold-pause <hand>` requests the move, prints one line with the hand and `requestedAt`, and exits 0.
- [ ] `agro node cold-pause <hand> --status` sends only GET requests and prints four lines: `hand`, `move to cold`, `pause id`, and `requested at`.
- [ ] `--json` prints one JSON line on stdout for each of the two forms.
- [ ] An error prints nothing on stdout, prints one line on stderr, and exits 1, with and without `--json`.
- [ ] A missing hand, a second hand, and an unknown flag each exit 1 and send no request.
- [ ] `--provider docker` and `--provider exedev` exit 1 with `cold-pause applies only to console hands`.
- [ ] Missing console credentials exit 2.
- [ ] `agro node --help` and `agro --help` name `cold-pause`.
- [ ] `pnpm exec vitest run .agro/cli/src` exits 0.
- [ ] Typecheck passes.

### US-003: Document the verb

**Description:** As an operator, I want the command reference to describe `cold-pause` so that I know its authority, its output, and its limits.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` gives the synopsis, the output, the authority, the exit status, and the wait after a request.
- [ ] `.agro/skills/agro/references/node.md` names the verb and its authority.
- [ ] `CHANGELOG.md` has one entry of 250 characters or less under `## [Unreleased]` `### Added`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` reports no new finding on the added lines.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/agro-skill.test.ts` exits 0.

### US-004: Record the manual review evidence

**Description:** As an operator, I want a transcript of the built CLI against a stub console so that I can confirm the requests, the output, and the exit statuses.

**Acceptance Criteria:**

- [ ] `.agro/tasks/agro-node-cold-pause/evidence/manual-review.md` holds a transcript of the built `agro.js` against a local stub console.
- [ ] The transcript shows an alias that resolves to a UUID before each `/cold-pause` request.
- [ ] The transcript shows the request form, the `--status` form, the `--json` form, and two or more failure paths with exit statuses.
- [ ] The run starts with a new temporary home, uses no real credential, and stops the stub.

## Summary

The console ships Move to Cold in `mifunedev/agro-console` PR #1145 (`17502f87`). The CLI has no verb for it.

The verified API contract at `17502f87` is:

| Request | Minimum role | Success |
|---|---|---|
| `GET /api/nodes/<uuid>/cold-pause` | viewer | `200` `{ id, moveToCold, pauseId, requestedAt }` |
| `POST /api/nodes/<uuid>/cold-pause` with `{ "pauseId": "<uuid>" }` | operator | `202` `{ id, status, requestedAt }` |

- `moveToCold` is `available`, `requested`, or `unavailable`. `pauseId` is null when `moveToCold` is `unavailable`.
- Both routes use `parseNodeIdParam`, which accepts only a UUID. An alias or an index returns `400 BAD_REQUEST` with `Invalid computer id`.
- The `POST` refusals are `404 NOT_FOUND`, `409 NODE_DISPOSABLE`, `409 NODE_NOT_PAUSED`, `409 COLD_PAUSE_CHANGED`, `503 COLD_PAUSE_INACTIVE`, `409 COLD_PAUSE_ALREADY_STARTED`, `409 NODE_OPERATION_CONFLICT`, and `409 COLD_PAUSE_NOT_READY`.
- `BRAIN_TOKEN_ROUTES` omits both routes, so a brain token gets `403 BRAIN_TOKEN_FORBIDDEN`. The verb needs operator authority.
- A repeated `POST` for the same pause keeps the first `requestedAt`.

The selected approach follows `agro node lifecycle`. The provider resolves `<hand>` through `GET /api/nodes/<ref>` and uses the returned `id` for each `/cold-pause` request.

State machines step: not eligible. The CLI keeps no state and does no retry. The console owns the pause lifecycle, and the `pauseId` binds each request to one pause.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/console-provider.ts` | `ConsoleHandProvider`, `readNode`, `lifecycleCall`, `OPERATOR_AUTHORITY_LINE` | Resolve the hand and call the API |
| `.agro/cli/src/commands/hands.ts` | `handsHelp`, `parseLifecycle`, `runLifecycle`, `runHands` | Parse, route, and print the verb |
| `.agro/cli/src/command-table.ts` | `HANDS_VERBS` | Register the verb |
| `.agro/cli/src/cli.ts` | top-level help | List the verb |
| `docs/lifecycle-commands.md` | node verb reference | Describe the verb |
| `.agro/skills/agro/references/node.md` | lifecycle paragraphs | Tell agents about the verb |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node cold-pause <hand> [--status] [--json]` | New | Request the move, or read its state |
| `agro node --help`, `agro --help` | Changed | Name the verb |
| Console API | None | The CLI calls two existing routes |

Affected surfaces from `AGENTS.md`:

- Applied: lifecycle door, canonical `.agro/` source, public documentation, local and remote operation, verification.
- Not applicable: host and sandbox, root and scaffold, interactive and headless processes, parallel operation. The verb is one short HTTP exchange with no shared state.

## Storage

N/A. The CLI stores nothing.

## Architectural Decisions

- The console is the source of truth for each refusal. The CLI prints the console line and keeps no copy of the refusal messages.
- The CLI reads `pauseId` immediately before the `POST`. The CLI does not retry on `COLD_PAUSE_CHANGED`, because the operator must see the new pause.
- When `pauseId` is null, the CLI cannot form a valid `POST`. It exits 1 and names the node status, or the unavailable move for a paused node.
- When `moveToCold` is `requested`, the CLI still sends the `POST`. The console keeps the first `requestedAt`.
- The JSON output keeps the API field names and adds `index` and `alias`, as `lifecycle --json` does.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/console-provider.test.ts` | resolve, read, request, null `pauseId`, refusals, authority, malformed body | US-001 |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | output forms, parse errors, provider refusal, credentials, help | US-002 |
| `.agro/scripts/__tests__/agro-skill.test.ts` | the verb and its authority in `node.md` | US-003 |

## Design Principles

- Reuse the `lifecycle` resolution path. Add no second resolver.
- Add no explanatory comment to tracked code.
- Keep the change in the files that the stories name.

## Out of Scope

- A wait for the completed move. The console check runs every 5 minutes and sets no time limit.
- A cancel action. The API has none.
- A cold delay setting for a node or an organization.
- A change to `agro-console`.
- A live `POST`. The evidence uses a local stub.

## Open Questions

None

## Acceptance Criteria

- [ ] `pnpm run typecheck`, `pnpm run build`, `pnpm run lint`, and `pnpm test` exit 0 on the task branch, or each failure is in the recorded baseline.
- [ ] A test proves that the CLI sends the UUID, not the alias, to each `/cold-pause` path.
- [ ] The PR is open, ready, green, and unmerged.

## Lessons

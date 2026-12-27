# PRD: Add agro app and agro domain

Status: APPROVED on 2026-12-26 for US-001 to US-007 and US-009. US-008 is external and waits for the operator.

## User Stories

### US-001: Share the console session and keep the failure body

**Description:** As a CLI maintainer, I want one shared console session so that each console noun handles credentials in the same way.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/lib/console-session.ts` exports the console session function. The function returns the config, the authority, and an IO that redacts the token.
- [ ] `openConsole` in `.agro/cli/src/commands/hands.ts` calls that function. `hands.ts` defines no `redactor` and no `hiding`.
- [ ] A failed `ApiResult` from `callApi` holds the parsed response body in `body`. A network failure has no `body`.
- [ ] A test proves that the wrapped stdout and stderr print `[redacted]` in place of the token.
- [ ] Each existing test in `.agro/cli/src/commands/__tests__/hands.test.ts` and `.agro/cli/src/lib/hands/__tests__/console-provider.test.ts` passes with no edit to an expected value.
- [ ] `pnpm run typecheck` exits 0.

Files: `.agro/cli/src/lib/console-session.ts`, `.agro/cli/src/lib/console-api.ts`, `.agro/cli/src/commands/hands.ts`, `.agro/cli/src/lib/__tests__/console-session.test.ts`

### US-002: Add the console app client

**Description:** As a CLI maintainer, I want one client for the app routes so that each app verb uses the same reads.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/lib/console-apps.ts` resolves a node reference with `GET /api/nodes/<ref>` and uses the returned UUID in each later path.
- [ ] A create without a name sends `POST /api/nodes/<uuid>/app` with `{port}`. A create with a name sends `POST /api/nodes/<uuid>/apps` with `{name, port}`.
- [ ] Publish, unpublish, and delete send the `revision` that `GET /api/nodes/<uuid>/apps` returns. The default app uses the `/app` paths. A named app uses the `/apps/<name>` paths.
- [ ] A 403 with `BRAIN_TOKEN_FORBIDDEN` or `BRAIN_TOKEN_TARGET_FORBIDDEN` gives `needs operator authority: rerun with --operator`.
- [ ] A 403 with `FORBIDDEN` names the console role that the verb needs: `operator` for create and unpublish, `admin` for publish and delete.
- [ ] A 404 from `GET /apps` after a successful node read names `features.appAliases` and `features.multiApps`. A 404 from publish or unpublish after a successful app read names `features.publicApps`.
- [ ] If the list does not hold the app, the client sends no write. The error names the app and the node.
- [ ] A 409 `REVISION_CONFLICT` gives an error that tells the user to run the command again. The client sends no second write.
- [ ] Each other failure prints the HTTP status, the code, and the message of the console.
- [ ] `pnpm exec vitest run .agro/cli/src/lib/__tests__/console-apps.test.ts` exits 0.

Files: `.agro/cli/src/lib/console-apps.ts`, `.agro/cli/src/lib/__tests__/console-apps.test.ts`

### US-003: Add the app verbs create, list, publish, unpublish, and delete

**Description:** As an operator, I want to manage an app from the CLI so that I do not need the console web UI.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/commands/app.ts` exports `runApp`. Each verb accepts `--node`, `--operator`, and `--json`, in the forms `--flag value` and `--flag=value`.
- [ ] `create` without `--port` exits 1, names `--port`, and sends no request. For a port value other than a positive integer, `create` does the same.
- [ ] Each verb without `--node` exits 1, names `--node`, and sends no request.
- [ ] `create` prints the app name, the port, the state, the visibility, and the URL. When the console gives no URL, the command prints `url: -`.
- [ ] `create` states that the app is private and names `agro app publish`.
- [ ] `list` prints the columns `APP`, `PORT`, `STATE`, `VISIBILITY`, and `URL`. The default app shows as `(default)`.
- [ ] `list --json` prints one array. Each other verb with `--json` prints one object. Each object has the keys `node`, `name`, `port`, `state`, `unavailableReason`, `visibility`, `revision`, and `url`. The default app has the name `""`.
- [ ] `delete` asks for confirmation, and the default answer is no. A refusal exits 1 and sends no write. `--yes` and `-y` skip the question.
- [ ] A missing credential exits 2. A usage error or a console refusal exits 1. A success exits 0.
- [ ] `--help` prints the usage and exits 0. No verb prints the usage and exits 1. An unknown verb or flag exits 1 and names it.
- [ ] `pnpm exec vitest run .agro/cli/src/commands/__tests__/app.test.ts` exits 0.

Files: `.agro/cli/src/commands/app.ts`, `.agro/cli/src/commands/__tests__/app.test.ts`

### US-004: Add agro app promote

**Description:** As an operator, I want to promote an app to a fork so that the app and its domains move with no DNS change.

**Acceptance Criteria:**

- [ ] `agro app promote [<app>] --node <node> --to <fork>` resolves both references to UUIDs and sends `{revision, targetNodeId}` to the promote path of the app.
- [ ] A command without `--to` exits 1, names `--to`, and sends no request.
- [ ] The command asks for confirmation before the write. The question names the source, the fork, and the fact that the console offers no promotion back to the source. `--yes` and `-y` skip the question.
- [ ] On 409 `PROMOTE_PROBE_PENDING`, the client waits 2 seconds and sends the request again, for up to 20 seconds. After the limit, the command exits 1 and prints the checks.
- [ ] On 409 `PROMOTE_NOT_READY`, the command sends no second request, prints each check with its result, and exits 1.
- [ ] `PROMOTE_NO_FORK_COPY` gives an error that states that the app must exist before the fork. `APP_DEFAULT_REQUIRED` gives an error that tells the user to promote the named apps first.
- [ ] A network failure during the write exits 1. The error states that the result is unknown and names `agro app list` for both nodes.
- [ ] A 404 from promote after a successful read of both nodes and the app names `features.appPromotion`.
- [ ] A 403 with `FORBIDDEN` names the console role `admin`.
- [ ] A success prints the app, the source, the fork, and the URL that the client read before the promotion.
- [ ] `promote --json` prints one object with the keys `name`, `from`, `to`, `visibility`, `revision`, and `url`.
- [ ] `pnpm exec vitest run .agro/cli/src/commands/__tests__/app.test.ts .agro/cli/src/lib/__tests__/console-apps.test.ts` exits 0.

Files: `.agro/cli/src/lib/console-apps.ts`, `.agro/cli/src/commands/app.ts`, `.agro/cli/src/lib/__tests__/console-apps.test.ts`, `.agro/cli/src/commands/__tests__/app.test.ts`

### US-005: Add agro domain

**Description:** As an operator, I want to manage a custom domain from the CLI so that an app serves my own hostname.

**Acceptance Criteria:**

- [ ] `.agro/cli/src/commands/domain.ts` exports `runDomain` with the verbs `add`, `list`, `verify`, and `remove`. Each verb needs `--node` and accepts `--operator` and `--json`.
- [ ] `add <domain> [--app <app>]` sends `{hostname}` or `{hostname, app}` to `POST /api/nodes/<uuid>/app/hostnames`.
- [ ] `add` prints the domain, the app, the state, and the CNAME and TXT records from the response. The output has no statement about an issued certificate.
- [ ] `add` states that the domain serves traffic only when its state is `active` and the app is public.
- [ ] `list` prints the columns `DOMAIN`, `APP`, `STATE`, and `ERROR`. `list --json` prints one array with the DNS records of each domain.
- [ ] `verify` and `remove` find the hostname id with `GET /api/nodes/<uuid>/app/hostnames`. The match ignores case and one final dot. An absent domain exits 1 and sends no write.
- [ ] `verify` exits 0 only when the TXT check and the CNAME check pass. Otherwise it exits 1 and prints each failed record with its expected value.
- [ ] On 409 `CUSTOM_HOSTNAME_STALE_PROOF`, `verify` exits 1 and prints the new TXT record from the response body.
- [ ] `remove` asks for confirmation, and the default answer is no. `--yes` and `-y` skip the question.
- [ ] A 404 after a successful node read names `features.customDomains`. For `add --app`, it also names the app and `features.multiApps`.
- [ ] A 403 maps to the operator authority line or to the console role `admin`, as in US-002.
- [ ] `pnpm exec vitest run .agro/cli/src/commands/__tests__/domain.test.ts .agro/cli/src/lib/__tests__/console-domains.test.ts` exits 0.

Files: `.agro/cli/src/lib/console-domains.ts`, `.agro/cli/src/commands/domain.ts`, `.agro/cli/src/lib/__tests__/console-domains.test.ts`, `.agro/cli/src/commands/__tests__/domain.test.ts`

### US-006: Register and document both nouns

**Description:** As an agent, I want both nouns in the help, the docs, and `/agro` so that I can find the commands and their limits.

**Acceptance Criteria:**

- [ ] `AGRO_COMMANDS` has the keys `app` and `domain` with their verb lists. `main` in `.agro/cli/src/cli.ts` calls `runApp` and `runDomain`. `agro --help` has one line for each noun.
- [ ] `docs/lifecycle-commands.md` has one row for each noun in "The verbs" and one section for both nouns.
- [ ] The section states the console-only scope, the node reference forms, and `--operator`.
- [ ] The section states the console role of each verb and the required console flags.
- [ ] The section states the end-to-end order and the rule that the app must exist before the fork.
- [ ] The section states that, after a promotion, `agro app list` on the fork can show the wrong URL.
- [ ] `.agro/skills/agro/SKILL.md` § Other verbs has one row for `app` and one row for `domain`. Each row links the new docs section. The file has 140 lines or fewer.
- [ ] `.agro/cli/README.md` has one row for each noun.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` `### Added` that links the pull request or the issue.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/agro-skill.test.ts .agro/cli/src/__tests__/docs-reference.test.ts .agro/cli/src/__tests__/cli-first-help.test.ts` exits 0.
- [ ] In `pnpm test`, the only new failure against the baseline is the stale source failure of `.agro/scripts/__tests__/sandbox-routing.test.ts`. US-007 removes that failure.

Files: `.agro/cli/src/command-table.ts`, `.agro/cli/src/cli.ts`, `.agro/cli/src/__tests__/cli-first-help.test.ts`, `docs/lifecycle-commands.md`, `.agro/skills/agro/SKILL.md`, `.agro/cli/README.md`, `CHANGELOG.md`

### US-007: Run one routing replay

**Description:** As the advisor, I want one replay on the frozen text so that the routing fixture matches the hashed files.

**Acceptance Criteria:**

- [ ] The review of US-006 is complete before the freeze, so that one replay covers each hashed edit.
- [ ] The advisor runs at most one replay, at 13 USD or less. The operator approved this spend on 2026-12-26.
- [ ] The advisor records a cost estimate before the run. If the estimate is more than 13 USD, the advisor sets `blocked` and runs nothing.
- [ ] All 17 cases match, and the driver rebuilds `decisions.json`. `.agro/tasks/agro-app-domain/evidence/replay.md` records the cost.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.

Files: `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json`, `.agro/tasks/agro-app-domain/evidence/replay.md`, `.agro/tasks/agro-app-domain/evidence/replay/`

### US-008: Run the flow on the live console

**Description:** As an operator, I want one live run so that the plan rests on the real console and the website gets a real transcript.

This story is `external: true`. The operator controls the flags, the credentials, the DNS records, and the cost.

**Acceptance Criteria:**

- [ ] `external`: the operator turns on `appAliases`, `multiApps`, `publicApps`, `customDomains`, and `appPromotion` on the target console, and approves the run and its cost.
- [ ] `external`: before each write, `agro app list --node <node> --operator` exits 0. If the command fails, the run stops and creates nothing.
- [ ] `external`: the run creates an app, adds and verifies a domain, publishes, forks the node, and promotes the app. The domain returns the app from the fork.
- [ ] `external`: `.agro/tasks/agro-app-domain/evidence/live-run.md` holds the transcript with no token. It names each resource and confirms the removal of each one.

Files: `.agro/tasks/agro-app-domain/evidence/live-run.md`

### US-009: Capture the manual review transcript

**Description:** As a reviewer, I want a transcript of the built CLI so that I can check each verb without a console account.

**Acceptance Criteria:**

- [ ] The run uses the built `agro` entry point against a fake console on a free loopback port. The run passes `AGRO_CONSOLE_URL` and a dummy `AGRO_CONSOLE_TOKEN` inline.
- [ ] The run uses a new temp home and sends no request to another host.
- [ ] `.agro/tasks/agro-app-domain/evidence/manual-review.md` shows each `app` verb and each `domain` verb with its output and exit status.
- [ ] The transcript shows four refusals: a brain-token 403, a role 403, a disabled flag, and `PROMOTE_NOT_READY`.
- [ ] The transcript states that the console is a fake and names the contract version, agro-console v1.31.0.
- [ ] The run stops the fake console and deletes the temp home.

Files: `.agro/tasks/agro-app-domain/evidence/manual-review.md`

## Summary

The CLI has no `app` verb and no `domain` verb. The console has a route for each required operation. This plan adds two console-only nouns that call those routes. ADR #1865 (Draft) holds the options and the consequences.

The contract comes from the source of agro-console v1.31.0, with no live request. The CLI base is `mifunedev/agro` `e87e4ef3`.

Story order: US-001, US-002, US-003, US-004, US-006, US-007. US-005 needs US-001 and US-002, and can run in parallel with US-003 and US-004. US-006 needs US-004 and US-005. US-008 needs US-006. US-009 needs US-006 and does not wait for US-008.

The plan has no first probe story. The console is an existing provider, and the operator has approved no live request. US-008 measures the real console before the website uses the output.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/console-api.ts` | `callApi`, `ApiResult`, `resolveHandsConsoleConfig`, `formatTable`, `confirmDestroy` | HTTP client, credentials, table, confirmation |
| `.agro/cli/src/commands/hands.ts` | `openConsole`, `hiding`, `redactor`, `brainHome` | Source of the shared session |
| `.agro/cli/src/lib/hands/console-provider.ts` | `isOperatorRefusal`, `OPERATOR_AUTHORITY_LINE`, `normalizeHandRef` | Precedent for the 403 mapping and node references |
| `.agro/cli/src/command-table.ts` | `AGRO_COMMANDS` | Verb registry |
| `.agro/cli/src/cli.ts` | `printAgroHelp`, `main` | Help and dispatch |
| `.agro/scripts/__tests__/agro-skill.test.ts` | "names one owner for each top-level verb outside node" | Forces one skill row for each key |
| `.agro/scripts/__tests__/helpers/sandbox-routing.ts` | `instructionFiles` | Hashes the skill and the docs |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro app` | new noun | `create`, `list`, `publish`, `unpublish`, `promote`, `delete` |
| `agro domain` | new noun | `add`, `list`, `verify`, `remove` |
| `agro node` | none | Same output and exit codes |
| Console HTTP API | consumer | Calls existing `unstable` routes |
| `/agro` skill | text | Two owner rows |
| `docs/lifecycle-commands.md` | docs | Two verb rows and one section |

## Storage

N/A: the console holds each app and each domain. The CLI writes no file.

## Architectural Decisions

- **Identity:** a node and an optional app name identify an app. Each verb requires `--node`. An omitted app name means the default app of the node. (Operator decision, 2026-12-26)
- **Authority:** the nouns run with operator authority only. (Operator decision, 2026-12-26) The nouns use the resolver of `agro node`, with `--operator` and the credentials fallback. The console decides each permission. The CLI never selects operator authority on its own when a brain token exists.
- **Provider:** console only. The nouns have no `--provider` flag.
- **Revision:** the CLI reads the revision before each write and never repeats a write after a conflict.
- **Exposure:** create, attach, and publish stay separate commands.
- **Promotion:** the target is a fork. `--to production` has no special meaning.

Affected surfaces:

| Surface | Status |
|---|---|
| Host and sandbox | Applied: the nouns run where `agro` and a console credential exist |
| Lifecycle door | Applied: both nouns are under `agro` |
| Canonical and provider surfaces | Applied: the skill edit is in `.agro/skills/agro/` |
| Root and scaffold | Not applicable: no scaffold file changes |
| Interactive and headless processes | Not applicable: each command ends |
| Local and remote operation | Applied: `--yes` and `--json` need no terminal |
| Parallel operation | Applied: the console revision refuses a stale write |
| Public documentation | Applied: US-006 |
| Verification | Applied: US-001 to US-009 |

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/__tests__/console-session.test.ts` | credential order, redaction, failure body | US-001 |
| `.agro/cli/src/lib/__tests__/console-apps.test.ts` | paths, bodies, revision read, 403 and 404 mapping, probe retry | US-002, US-004 |
| `.agro/cli/src/commands/__tests__/app.test.ts` | arguments, output, JSON, confirmation, exit codes | US-003, US-004 |
| `.agro/cli/src/lib/__tests__/console-domains.test.ts` | hostname lookup, stale proof, 404 mapping | US-005 |
| `.agro/cli/src/commands/__tests__/domain.test.ts` | DNS records, verify exit codes, confirmation | US-005 |
| `.agro/cli/src/__tests__/cli-first-help.test.ts` | one help line for each noun | US-006 |
| `.agro/scripts/__tests__/agro-skill.test.ts` | one owner row for each key, no test edit | US-006 |
| `.agro/cli/src/__tests__/docs-reference.test.ts` | each documented verb exists, no test edit | US-006 |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | the fixture matches the hashed files | US-007 |

Each unit test injects `fetch`. The response fixtures copy the shapes of agro-console v1.31.0.

## Design Principles

- One command is one console operation. No command publishes as a side effect.
- The CLI reports the state that the console returns. It predicts nothing.
- Each refusal names the next action.
- The code has no explanatory comments (`AGENTS.md`, property 5).

## Out of Scope

- Brain-token authority for the `app` and `domain` verbs. That authority is a later console security decision.
- A change to agro-console, its flags, its token scopes, or its route stability.
- Apps on docker nodes or exe.dev nodes.
- Port changes, access grants, custom aliases, and access mode.
- DNS edits at a DNS provider.
- `agro node fork --json`. The fork prints its index, and `--to` accepts the index.
- The website steps 6 to 8. A website pull request adds them from the US-008 transcript.

## Open Questions

The operator answered questions 1 to 3 on 2026-12-26. `## Architectural Decisions` and US-007 hold the answers. Questions 4 to 6 stay open and do not block the plan.

4. When can a release include the nouns?
   - A. After US-009. A disabled flag gives a clear error. (Recommended)
   - B. After US-008 passes on the live console.
5. Which console does US-008 use, and which flags does the operator turn on for the run?
6. When does the console team give a stability commitment for the app and domain routes?

## Acceptance Criteria

- [ ] Each story except the external story US-008 passes.
- [ ] `pnpm run typecheck`, `pnpm run build:harness`, and `pnpm test` exit 0, except the failures that `.agro/tasks/agro-app-domain/evidence/baseline.md` records.
- [ ] `agro node` prints the same output and exit codes as before the change in each existing test.
- [ ] Only the US-008 run and the approved US-007 replay send a request beyond loopback.
- [ ] No output, log, or evidence file holds a console token.

## Lessons

- A confirmation prompt wrote to stdout, so `agro app delete web --json | jq` hid the question and broke the JSON. Evidence: the code review of #1867. Outcome: fixed in this PR (`f36ea9d9`).
- An empty argument, for example an unset `"$APP"`, selected the default app. `agro app delete "" --yes` then deleted the default app. Evidence: the acceptance review of US-005. Outcome: fixed in this PR (`bd3d0d1e`).
- Review finding: a delete or a remove whose success response has no record reports a failure. Outcome: dropped. agro-console v1.31.0 returns the record for each of these writes.
- Review finding: `domain verify` exits 1 when the response has no `checks`. Outcome: dropped. agro-console v1.31.0 returns `checks` in each verify response.
- Review finding: `promote` sends the revision that it read before the question. Outcome: dropped. The conflict protects the state that the operator confirmed, and the console keeps the source revision while a probe is pending.
- A 4,000 byte limit on the hashed text kept the replay below its cap. Evidence: 3,362 bytes of growth and a cost of 12.6189 USD. Outcome: dropped, because the limit belongs to this task.
- The signal tests of `slack-lock.test.ts` US-009 fail at times in a full run and pass alone. Evidence: `evidence/baseline.md`. Outcome: dropped as a known flake outside the change.

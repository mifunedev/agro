# PRD: CLI tests never reach a live provider

Status: APPROVED

## User Stories

### US-001: Refuse provider traffic in the vitest process and its child processes

**Description:** As an operator, I want the test suite to refuse each remote request so that no test can act on a real node.

**Acceptance Criteria:**

- [x] A new test file, `.agro/scripts/__tests__/vitest-provider-guard.test.ts`, fails on `36e1abff` and passes after the change. Each request in the file names a host under `.invalid`.
- [x] In a test process, `fetch` to a host that is not loopback rejects with the text `agro vitest guard: unstubbed request to <host>`. The test covers a string, a `URL`, and a `Request`.
- [x] In a test process, `fetch` to a server on `127.0.0.1` still succeeds.
- [x] A test calls `runHands(["list", ...])` with the console provider and no injected `fetch`. The command exits with a nonzero status, and stderr contains the guard text.
- [x] A child `node` process that inherits the test environment rejects the same `fetch` with the guard text.
- [x] `ssh` on the test `PATH` exits 97 with the text `agro vitest guard: unstubbed ssh call` on stderr.
- [x] The guard keeps a value of `NODE_OPTIONS` that the caller set.
- [x] `npx vitest run` gives no failure that the baseline does not have.
- [x] Typecheck passes.

## Summary

Issue #1791 records two live requests from test runs. `defaultDeps()` in `hands.ts` uses `globalThis.fetch`, the environment, and the stored console credentials. A test that injects no provider config resolves the console provider, and `resolveConsoleConfig` uses `https://console.mifune.dev` as the default URL.

`vitest.config.ts` already has a guard of this type for Docker. It puts a refusing `docker` program first on `PATH`. This task adds the same protection for the two other provider paths: `fetch` for the console and `ssh` for exe.dev.

One small module replaces `globalThis.fetch` with a function that refuses each HTTP host other than loopback. `vitest.config.ts` loads the module in two ways. `setupFiles` loads it in each test process. `NODE_OPTIONS=--import=<module URL>` loads it in each child `node` process that inherits the environment. A refusing `ssh` program goes on the test `PATH`.

No product code changes.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `vitest.config.ts` | `test.env`, `test.setupFiles` | Loads the guard in each test process and child process |
| `.agro/scripts/__tests__/helpers/provider-guard/fetch.mjs` | new module | Refuses `fetch` to a remote host |
| `.agro/scripts/__tests__/helpers/provider-guard/ssh` | new program | Refuses `ssh` |
| `.agro/cli/src/commands/hands.ts` | `defaultDeps`, `runHands` | The unchanged path that the guard must cover |
| `.agro/cli/src/lib/console-api.ts` | `callApi` | Changes the refusal into `request failed: <text>`; unchanged |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Test environment | Extended | Two refusals, next to the Docker refusal |

## Storage

N/A. The guard is stateless.

## Architectural Decisions

- The guard is in the vitest configuration, so a new test needs no action to get the protection.
- The guard refuses by host and has no list of providers. A new provider with an HTTP API is covered without a change.
- A test that injects its own `fetch` or runner is not affected.
- The module URL in `NODE_OPTIONS` comes from `pathToFileURL`, so a space in the repository path causes no split.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/vitest-provider-guard.test.ts` | Remote `fetch` in three input forms, loopback `fetch`, `runHands` without an injected `fetch`, child `node` process, `ssh` | The refusal on each provider path |
| `.agro/scripts/__tests__/vitest-docker-guard.test.ts` | Existing cases | The Docker guard still works |

## Design Principles

- Fail closed.
- Follow the pattern of the Docker guard.
- Add no comment to tracked code and no dependency.

## Out of Scope

- A child process that gets an environment without `NODE_OPTIONS` or the test `PATH`. The test that builds such an environment also owns its isolation.
- Programs other than `node` and `ssh` that use the network, such as `curl` and `npm`.
- A change to `defaultDeps()` or to another part of the CLI.
- A changelog entry. The change affects only tests.
- A separate manual review story. The change has no user interface, server, CLI, or API change. The PR gives the test commands.

## Open Questions

None. § Architectural Decisions holds the recommended answers. No choice changes scope or safety.

## Acceptance Criteria

- [x] A CLI test with no injected provider config fails closed and sends no request to a remote host.
- [x] The diff changes no file under `.agro/cli/src/` and no file that the routing replay hashes.
- [x] `pnpm typecheck` and `pnpm build:harness` exit 0.

## Lessons

1. **Test isolation belongs in the vitest configuration.**
   - Claim: a default in product code can reach a live provider from any test that forgets an injection.
   - Evidence: the new `runHands` case had no guard text before the change. With the guard, it gets the refusal text and a nonzero status.
   - Outcome: fixed in this PR.
2. **The guard does not follow redirects.**
   - Claim: a loopback test server that redirects to a remote host passes the guard, because the guard checks only the requested URL.
   - Evidence: reasoned from `fetch.mjs`. No run tested this case.
   - Outcome: dropped. A live provider request does not start from a loopback redirect.
3. **The code review found no defect.**
   - Claim: the review of PR #1821 at `e0b4c5e2` gave no finding.
   - Evidence: `/code-review low 1821`.
   - Outcome: dropped, no action.

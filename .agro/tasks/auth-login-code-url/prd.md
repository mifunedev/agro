# PRD: Open the console sign-in page with the code from `agro auth login`

Status: DRAFT

## User Stories

### US-001: Open the sign-in page with the code in the URL

**Description:** As an operator, I want `agro auth login` to open the sign-in page with the code in the URL so that I do not copy the code.

**Acceptance Criteria:**

- [x] The link that `agro auth login` prints is `verification_uri` with the query parameter `code` set to `user_code`, and it keeps each existing query parameter.
- [x] When stdout is a desktop terminal, the CLI opens that link one time through the injected opener before the first poll. Amended after review: the CLI opens the link only when the link is on the same console.
- [x] The CLI opens no browser when stdout is not a terminal, when `SSH_CONNECTION` or `SSH_TTY` exists, or on Linux without `DISPLAY` and `WAYLAND_DISPLAY`.
- [x] When the opener is missing or fails, the CLI prints no error, continues to poll, and exits 0 after the approval.
- [x] The CLI starts the opener as a program with an argument list and with no shell.
- [x] When `verification_uri` is not a valid `http:` or `https:` URL, the CLI opens nothing, prints `unexpected device authorization response`, and exits 1.
- [x] The output also shows the plain `verification_uri` and `user_code` for manual entry. One line tells the operator to compare the codes in the browser and the terminal.
- [x] Stdout, stderr, and the opener arguments never hold `device_code` or the token.
- [x] `agro auth --help` and `docs/lifecycle-commands.md` describe the link, the browser, and the manual entry.
- [x] `CHANGELOG.md` has one entry of at most 250 characters with the pull request link under `## [Unreleased]`.
- [x] `pnpm run typecheck`, `pnpm run build`, and `pnpm test` exit 0, except for a failure that `evidence/baseline.md` records.

### US-002: Capture the manual review evidence

**Description:** As a reviewer, I want a transcript of the real CLI so that I can see the sign-in output without a console account.

**Acceptance Criteria:**

- [x] `evidence/manual-review.md` holds a transcript of the built `agro auth login` against a local fake console. The run uses a new temporary `XDG_CONFIG_HOME`.
- [x] The transcript shows that a fake opener on `PATH` receives the link with the code as its only argument.
- [x] The transcript holds no `device_code` value and no token value.

## Summary

`runLogin` in `.agro/cli/src/commands/auth.ts` prints `Open <url> and enter the code <code>`. The operator then copies the code into the console page `/device`.

The SSH sign-in method already carries its credential in the link. `apps/gateway/src/ssh-console.ts` in `mifunedev/agro-console` prints `<console>/auth/ssh-key?token=<token>&user=<user>`. The page previews the request, and the page waits for a click on the approve button.

The console page `/device` already reads the query parameter `code` and fills the input. The sign-in redirect keeps that parameter. The CLI can thus build the link from the two fields that the API returns now. The console pull request adds the automatic preview. Each pull request works with an earlier release of the other side.

The SSH method prints its link and opens no browser. The browser opener is new.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/commands/auth.ts` | `runLogin`, `AuthDeps`, `defaultDeps`, `authHelp` | Build the link, print it, call the opener |
| `.agro/cli/src/lib/browser.ts` | `browserCommand`, `openBrowser` (new) | Select and start the platform opener |
| `.agro/cli/src/__tests__/auth.test.ts` | `harness`, `deviceFlow`, `DEVICE` | Cover the sign-in flow |
| `docs/lifecycle-commands.md` | Section `agro auth` | Describe the behavior |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro auth login` output | Changed | Link with the code, manual entry line, compare line |
| `agro auth login` side effect | Added | Opens the default browser on a desktop terminal |
| Console `/device?code=<code>` | Used, unchanged | The query parameter exists in the console today |
| Console device API | Unchanged | No new request or response field |

## Storage

N/A. The change stores no new data. The credentials file keeps its format and its mode.

## Architectural Decisions

- The parameter name is `code`. The console page `/device` and its sign-in redirect use that name now. The SSH parameter `token` names a secret, and the code is not that secret.
- The CLI builds the link with `URL.searchParams`. The API gets no `verification_uri_complete` field, because the two existing fields hold all the data of the link.
- The console owns the expiry, the code validation, and the approval. The CLI repeats none of these checks.
- The opener is a dependency of `runAuth`, so each test runs without a browser.
- The openers are `open` on macOS, `rundll32 url.dll,FileProtocolHandler` on Windows, and `xdg-open` on Linux.
- The command has no new flag.
- Surfaces of `AGENTS.md`:
  - Applied: host and sandbox, interactive processes, local and remote operation, public documentation, verification.
  - Not applicable: lifecycle door, provider mirrors, scaffold, parallel operation. The change adds no verb, no skill, no scaffold file, and no shared state.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/auth.test.ts` | Link holds the code; existing query stays; opener gets the link once, before the first poll | Link construction |
| `.agro/cli/src/__tests__/auth.test.ts` | Opener failure continues to the approval | Fallback |
| `.agro/cli/src/__tests__/auth.test.ts` | `javascript:`, `file:`, and malformed `verification_uri` exit 1 and open nothing | Link validation |
| `.agro/cli/src/__tests__/auth.test.ts` | Output holds the plain URL, the code, and the compare line; no secret in any output | Manual entry and secrecy |
| `.agro/cli/src/lib/__tests__/browser.test.ts` | Command for each platform; no command without a terminal, over SSH, or without a display; a missing program does not throw | Opener selection |

## Design Principles

- Keep the smallest change that removes the copy step.
- Keep the approval in the browser, under the signed-in user.
- Add no explanatory comment to tracked code.

## Out of Scope

- The automatic preview on `/device`, which the console pull request owns.
- A change of the device API, the code format, or the expiry of 900 seconds.
- A flag or a setting that disables the browser.

## Open Questions

None.

## Acceptance Criteria

- [x] `agro auth login` prints a link that holds the code, and a desktop terminal opens that link. Amended after review: the CLI opens the link only when the link is on the same console.
- [x] The manual entry works without the link.
- [x] No CLI path approves a code.
- [x] The pull request links the pull request of `mifunedev/agro-console`.

## Lessons

The scopes `review 1` and `review 2` name the two independent `/code-review` passes.

- Review 1 and review 2: the CLI printed raw control characters from the console response. Evidence: scenario E3 of `evidence/manual-review.md`. Outcome: fixed in this PR (`792b56e4`).
- Review 2: the CLI opened a link on another console. Evidence: scenario E2 of `evidence/manual-review.md`. Outcome: fixed in this PR (`792b56e4`).
- Review 2: the transcripts were older than the browser refactor. Evidence: `evidence/manual-review.md` now names the tested revision `792b56e4`. Outcome: fixed in this PR (`4334fe2f`).
- Simplify: two modules shared the browser launch. Evidence: `openInBrowser` in `.agro/cli/src/lib/browser.ts` now owns selection, spawn, and failure. Outcome: fixed in this PR (`0dcff256`).
- Review 2: the CLI prints no reason when the link is on another console. Evidence: scenario E2. Outcome: dropped, because the link and the compare line still print.
- Review 2: `callApi` and `runLogin` print the `code` and `login` values of the server raw. Evidence: read of `.agro/cli/src/commands/auth.ts`. Outcome: dropped from this PR, because the behavior is older than this change. The advisor proposes it to the operator.
- Simplify: the console can return `verification_uri_complete`. Evidence: RFC 8628 defines the field. Outcome: dropped, because the plan mirrors the SSH sign-in page.
- Process: parallel full test runs reach the process limit of the container. Evidence: the first two baselines peaked at 1034 of 1024 processes and probably contributed to a Herdr restart. A later run beside a browser worker peaked at 828, and one Slack lock test timed out. The suite alone peaked at 513 and passed. Outcome: dropped, because it is a process observation. Each later run was alone.
- Process: a hook blocked a variable script path of a worker. Evidence: the worker used the remedy that the hook named. No guard bypass is known. Outcome: dropped, because it is tooling friction.
- Process: the task has no issue, no `Closes` line, and no `next.sh --claim`. Acceptance ran in the task worktree and not in the main checkout. Evidence: agents never open issues, and the supervisor accepted the first deviation. Outcome: dropped, because it is a process observation.

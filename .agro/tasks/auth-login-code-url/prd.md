# PRD: Open the console sign-in page with the code from `agro auth login`

Status: DRAFT

## User Stories

### US-001: Open the sign-in page with the code in the URL

**Description:** As an operator, I want `agro auth login` to open the sign-in page with the code in the URL so that I do not copy the code.

**Acceptance Criteria:**

- [ ] The link that `agro auth login` prints is `verification_uri` with the query parameter `code` set to `user_code`, and it keeps each existing query parameter.
- [ ] When stdout is a desktop terminal, the CLI opens that link one time through the injected opener before the first poll.
- [ ] The CLI opens no browser when stdout is not a terminal, when `SSH_CONNECTION` or `SSH_TTY` exists, or on Linux without `DISPLAY` and `WAYLAND_DISPLAY`.
- [ ] When the opener is missing or fails, the CLI prints no error, continues to poll, and exits 0 after the approval.
- [ ] The CLI starts the opener as a program with an argument list and with no shell.
- [ ] When `verification_uri` is not a valid `http:` or `https:` URL, the CLI opens nothing, prints `unexpected device authorization response`, and exits 1.
- [ ] The output also shows the plain `verification_uri` and `user_code` for manual entry. One line tells the operator to compare the codes in the browser and the terminal.
- [ ] Stdout, stderr, and the opener arguments never hold `device_code` or the token.
- [ ] `agro auth --help` and `docs/lifecycle-commands.md` describe the link, the browser, and the manual entry.
- [ ] `CHANGELOG.md` has one entry of at most 250 characters with the pull request link under `## [Unreleased]`.
- [ ] `pnpm run typecheck`, `pnpm run build`, and `pnpm test` exit 0, except for a failure that `evidence/baseline.md` records.

### US-002: Capture the manual review evidence

**Description:** As a reviewer, I want a transcript of the real CLI so that I can see the sign-in output without a console account.

**Acceptance Criteria:**

- [ ] `evidence/manual-review.md` holds a transcript of the built `agro auth login` against a local fake console, with a new temporary `XDG_CONFIG_HOME`.
- [ ] `evidence/manual-review.md` holds a transcript of the built `agro auth login` against a local fake console. The run uses a new temporary `XDG_CONFIG_HOME`.
- [ ] The transcript shows that a fake opener on `PATH` receives the link with the code as its only argument.
- [ ] The transcript holds no `device_code` value and no token value.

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

- [ ] `agro auth login` prints a link that holds the code, and a desktop terminal opens that link.
- [ ] The manual entry works without the link.
- [ ] No CLI path approves a code.
- [ ] The pull request links the pull request of `mifunedev/agro-console`.

## Lessons

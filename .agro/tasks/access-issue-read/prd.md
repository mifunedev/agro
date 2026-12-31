# PRD: One typed issue read for a Hand

Phase 4, client part, of the Organization Access & Audit milestone. The milestone contract is `agro-credential-broker` in `ryaneggz/pages`, approved by the operator on 2026-12-29 (OP-01 with decisions D1 to D9, OP-03 with D16). Story IDs come from that contract.

## Summary

Add `agro access issue <number>` to the CLI. The command returns the number, title and state of one issue and takes no access token.

## User Stories

### US-001: Define one issue read

As a Hand user I want one typed read command so I can get the title and state without supplying an access token.

- [x] Test the schema against a fake service before wiring transport. Accept issue number 42 and reject URLs, arbitrary headers, alternate targets and methods.
- [x] Return number, title and state on stdout. Denial, transient failure and invalid input have distinct exits and no provider body.

## Architectural Decisions

- **One command.** `agro access issue <number> [--json]`. The number is the only operand. No flag names a repository, a URL, a header, a method or a grant.
- **The Hand sends an operation and a number.** The request is `{"operation":"issue.read","number":42}`. The broker derives the repository from the grant, so the Hand cannot name a target.
- **Strict in both directions.** The client accepts only an answer with exactly the expected fields and the requested number. Any other answer is a transient failure. No text of an unexpected answer reaches stdout or stderr.
- **Four exits.** `0` for a result, `2` for invalid input, `3` for a denial, `4` for a transient failure. Exit `1` stays the general failure of the CLI.
- **No transport yet.** The command takes a channel function. The default channel fails with exit `4` until US-003 adds the pinned channel. The command never falls back to a console token, a GitHub token or a direct request.

## Out of Scope

The transport, the Hand assignment and the pinned key (US-003). Grants, the repository and the upstream call (US-005, US-006).

## Acceptance Criteria

A fake service answers for issue 42 and the command prints number, title and state. Each invalid input stops before the service gets a request.

## Lessons

- **"Decimal number" did not explain the refusal of `4.2`.** An independent review of `a928c5931..654981f8` found no required fix and five optional ones. The help, the error and the docs now say "integer". Outcome: fixed in this PR.
- **The docs did not say how the title is escaped.** The one-line output uses `\uXXXX`, and `--json` keeps the exact title. Outcome: fixed in this PR.
- **The tests for invalid input did not check the reason.** A wrong message could pass. Each case now asserts its exact message. Outcome: fixed in this PR.
- **The request was built two times.** The parser now takes the expected number. Outcome: fixed in this PR.
- **Tag characters (U+E0000 to U+E007F) and zero-width characters in a title reach stdout.** They cannot control a terminal. The PRD does not require a filter, and an escape of all format characters breaks joined emoji. Outcome: dropped for this reason; US-006 selects the title that leaves the broker.
- **`runAccess` has no time limit.** A channel that never settles would let Node exit 0 with no output. No channel exists today. Outcome: dropped here; the transport of US-003 must bound its own wait.
- **A change of `SKILL.md` or `docs/lifecycle-commands.md` makes the routing replay stale.** The review ran before the replay, so one replay was enough. US-003 edits the same documents and needs one more replay. Outcome: dropped, a fact for the plan of US-003.
- **The replay used native subagents.** `evidence/replay.md` gives the method and its limits. Outcome: dropped, recorded as a limit.
- **The worker wrote the tests together with the code, not before it.** Outcome: dropped, a process observation.

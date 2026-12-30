# PRD: One typed issue read for a Hand

Phase 4, client part, of the Organization Access & Audit milestone. The milestone contract is `agro-credential-broker` in `ryaneggz/pages`, approved by the operator on 2026-12-29 (OP-01 with decisions D1 to D9, OP-03 with D16). Story IDs come from that contract.

## Summary

Add `agro access issue <number>` to the CLI. The command returns the number, title and state of one issue and takes no access token.

## User Stories

### US-001: Define one issue read

As a Hand user I want one typed read command so I can get the title and state without supplying an access token.

- [ ] Test the schema against a fake service before wiring transport. Accept issue number 42 and reject URLs, arbitrary headers, alternate targets and methods.
- [ ] Return number, title and state on stdout. Denial, transient failure and invalid input have distinct exits and no provider body.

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

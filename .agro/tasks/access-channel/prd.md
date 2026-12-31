# PRD: Hand side of the access channel

Phase 4 of the Organization Access & Audit milestone. The milestone contract is `agro-credential-broker` in `ryaneggz/pages`, approved by the operator on 2026-12-29 (OP-01 with decisions D1 to D9). The operator approved the two temporary Hands (OP-21) and these stories on 2026-12-31. Story IDs come from that contract. The Console part is a separate pull request in `mifunedev/agro-console`.

## Summary

Let `agro access issue <number>` send its request through the connection that Console opens to the hand. The hand sends no identity and holds no token.

## User Stories

### US-003: Bind two Hand connections

As an operator I need each connection tied to one current Hand assignment so a copied grant ID has no value.

- [x] Check two distinct pinned development Hands and reject a swapped ID, stale assignment, wrong key or replayed channel.
- [x] Block the release if a narrow dialer cannot work without granting shell, remote forwarding or general tunneling to the broker.

### US-004: Review the two-day experiment

As a reviewer I want evidence before enabling a live provider.

- [x] Timebox the initial fake-provider test to two working days. Record both connection identities and scrubbed success and denial traces.
- [x] Stop if verification depends on a guest claim, a guest bearer token, or a shared transport key inside the broker.

## Architectural Decisions

- **One helper on the hand.** `agro access listen` listens on `127.0.0.1:17893` for the connector of Console and on a local socket for `agro access issue`. It opens no outbound connection.
- **No identity from the hand.** A line to the connector holds only a request number and the typed request of US-001. The hand sends no hand name, no organization and no token.
- **No retry.** When the connection closes, each waiting read fails as unavailable. The helper never sends a request again on another connection.
- **Local access.** The local socket belongs to the user of the helper. Root on the hand can use the connection. The contract accepts that limit.

## Out of Scope

Grants, the GitHub call and the install of the helper on a hand, which Console owns.

## Acceptance Criteria

Without a connection, a valid read exits 4. With a connection, the command prints the three fields of the issue or the denial. Two hands with a fake provider read through separate connections.

## Lessons

- **A listener on the loopback address must check who connects.** The security pass found that any local account could take the place of the Console connection and answer with forged text. Outcome: fixed in this PR (`8aa958917`). The helper accepts only a socket of the account `agroaccess`.
- **The helper cannot protect a port that it does not hold.** A local program that takes port 17893 first can send reads as this computer. Outcome: dropped. `docs/lifecycle-commands.md` states the limit; a socket unit that root owns would remove it.
- **An invalid answer for an unknown request number did not close the stream.** The code review found it. Outcome: fixed in this PR (`2108bf04a`).
- **A failed accept stopped the helper with an exception.** The code review found it. Outcome: fixed in this PR (`2108bf04a`).
- **A test with a wait of 200 ms could fail on a slow machine.** Outcome: fixed in this PR (`2108bf04a`).
- **A read that times out frees its slot in the helper while the broker can still count it.** This needs a stall of 15 seconds, and the broker answers within 10. The result is a closed stream and a new connection. Outcome: dropped, because it fails closed and recovers.
- **Process.** One worker command had an empty heredoc to `python3`, which the worker rules forbid. It held no code and had no effect. Outcome: dropped.

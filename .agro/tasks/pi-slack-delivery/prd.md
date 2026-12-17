# PRD: Return delayed Pi results to the original Slack conversation

Status: DRAFT

## User Stories

### US-001: Keep the Slack destination through a monitor chain

**Description:** As a Slack operator, I want Pi to send the final result after its acknowledgment so that I can act without checking the terminal.

**Owner:** Bridge worker. **Depends on:** None. **Decisions:** D1–D3.

**Files:** `src/index.ts`, `src/delivery.ts`, `tests/delivery.test.ts`, `vitest.config.ts` in `pi-messenger-bridge`.

**Acceptance Criteria:**

- [ ] First, reproduce the missing reply with mocked Pi and Slack. End the acknowledgment turn without pending tools. Chain two delayed `pi-loop` monitors. Assert that the test fails on the missing final post.
- [ ] For both success and blocker cases, the mock receives one direct acknowledgment and one final assistant reply, in order. Channel posts use the original thread. Direct messages omit the thread ID.
- [ ] An ordinary direct reply arrives once. A subsequent local turn sends nothing. No route uses the last active chat as a fallback.
- [ ] Interleave two Slack requests with a local turn. Complete the chains in reverse order. Each result reaches only its original destination.
- [ ] Internal progress, tool output, raw monitor notices and forged Slack or monitor text produce no posts. Missing or ambiguous ownership produces no posts.
- [ ] Replay callbacks during and after delivery. Assert one successful final post. After a definite rejection, retry only the failed delivery. After an uncertain send outcome, do not resend automatically.
- [ ] Simulate cancellation, timeout and bridge restart separately. Late callbacks cannot post or claim a new request.
- [ ] In the bridge worktree, `npm test` runs the delivery suite. `npm test`, `npm run typecheck` and `npm run build` each exit 0.

### US-002: Verify the local bridge build from AGRO

**Description:** As an AGRO operator, I want evidence for the local build so that I can distinguish its behavior from the installed bridge.

**Owner:** AGRO worker. **Depends on:** US-001. **Decision:** D4.

**Files:** `docs/integrations/slack.md`, `.agro/scripts/__tests__/gateway.test.ts`, `.agro/tasks/pi-slack-delivery/evidence/manual-review.md`.

**Acceptance Criteria:**

- [ ] First, show that the gateway test rejects a missing local build instead of substituting the installed bridge. Keep ordinary gateway tests independent of a sibling checkout.
- [ ] Load the US-001 `dist/index.js` entry point with mocked Pi and Slack. Verify the acknowledgment and delayed success or blocker in a channel thread and a flat direct message. Assert no internal or unrelated posts.
- [ ] In the AGRO worktree, `pnpm test .agro/scripts/__tests__/gateway.test.ts` and `pnpm typecheck` each exit 0. Record a run that executes the local build case without skipping it.
- [ ] Document routing, retry limits, ambiguous outcomes, cancellation, timeout and loss of pending work on restart. Distinguish the local build from the unchanged gateway pin.
- [ ] Record the sandbox command transcript in `evidence/manual-review.md` under this task. Start with a nonexistent input in a fresh temporary directory. Pass test settings inline. Record the build path, destinations, post counts and exit codes. Remove only the temporary fixtures from this run.

## Summary

The bridge stores one `pendingRemoteChat` destination. At `turn_end`, a reply without pending tools clears that destination. A delayed monitor result can then lose its route. Another request can also replace the destination. The bridge must associate each continuation with its originating request instead.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| Bridge `src/index.ts` | `sendUserMessage`, `turn_start`, `turn_end`, `sendMessage` | Bind trusted inbound metadata to Pi work. Use the same destination for typing and replies. |
| Bridge `src/delivery.ts` | Request and monitor ownership | Track child monitors and final delivery separately from the acknowledgment. |
| Bridge `vitest.config.ts` | Vitest discovery | Include the delivery tests in the package test run. |
| AGRO `.agro/scripts/__tests__/gateway.test.ts` | `piFixture`, `launchPi` | Keep gateway checks isolated from installed state. Exercise the local extension with mocks. |
| AGRO `docs/integrations/slack.md` | Slack reply behavior | Explain the local contract and its limits. |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Slack channel | Reply routing | Preserve the original thread across delayed turns. |
| Slack direct message | Reply routing | Send both replies to the original conversation without a thread. |
| Pi monitor events | Correlation | Accept only a unique link to trusted work. Never infer ownership from prose. |

## Storage

Keep request ownership, monitor links and delivery state in memory for one bridge session. Release expired and closed routes. Do not persist Slack content or recover routes from history.

## Architectural Decisions

- **D1.** Trust inbound transport metadata, not message prefixes. Bind the destination once per request. Never use a shared current destination.
- **D2.** Link each child monitor to its parent through trusted event metadata. An acknowledgment does not close pending work. Only the final assistant success or blocker ends the chain. If Pi cannot prove ownership, send nothing and report the limitation locally.
- **D3.** Reserve delivery before the asynchronous send. Suppress duplicate events. Distinguish definite rejection from unknown acceptance. Invalidate outstanding work on cancellation, timeout or session replacement.
- **D4.** Test the local build through its package entry point. Keep the AGRO package pin and installation unchanged. Mock results do not establish live Slack delivery.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| Bridge `tests/delivery.test.ts` | Acknowledgment, chained monitors, success, blocker, direct reply | D1–D2: destination, content, order and count |
| Bridge `tests/delivery.test.ts` | Overlap, local turns, forged text, progress, ambiguous ownership | D1–D2: isolation |
| Bridge `tests/delivery.test.ts` | Duplicate events, retry, uncertain acceptance, cancellation, timeout, restart | D3: no duplicate or stale delivery |
| AGRO `.agro/scripts/__tests__/gateway.test.ts` | Missing build and explicit local build with mocks | D4: entry point and unchanged gateway configuration |

## Design Principles

- **Applied:** Sandbox execution, separate repository worktrees, canonical AGRO tests, public documentation and local verification. Keep each worker in its own worktree.
- **Applied:** Local and remote session isolation. Do not depend on an attached terminal. Test session changes with mocks only.
- **Not applicable:** Host changes, lifecycle verbs, provider mirrors, scaffold changes and interactive or headless service changes. The tests start no gateway.

## Out of Scope

No UI change or browser review. This local task ships no release and needs no changelog. Exclude live Slack, secret access, installed edits, service restarts, deployment, publication, remote writes and third-repository changes. Do not create issues, convert the plan or commit changes. The advisor owns acceptance.

## Open Questions

None.

## Acceptance Criteria

- [ ] Both mock suites demonstrate one acknowledgment and one final reply per successful delivery chain, with no cross-conversation posts.
- [ ] The bridge and AGRO checks exit 0. The transcript identifies the local artifact and proves that the integration case ran.
- [ ] The documentation states the delivery limits. The gateway pin and installed bridge remain unchanged.

## Lessons

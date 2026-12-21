# PRD: Return delayed Pi results to the original Slack conversation

Publication: [Bridge PR #3](https://github.com/ryaneggz/pi-messenger-bridge/pull/3) merged. [AGRO PR #1771](https://github.com/mifunedev/agro/pull/1771) remains a draft.

## User Stories

### US-001: Keep the Slack destination through a monitor chain

**Description:** As a Slack operator, I want Pi to send the final result after its acknowledgment so that I can act without checking the terminal.

**Owner:** Bridge worker. **Depends on:** None. **Decisions:** D1–D3.

**Files:** `src/index.ts`, `src/delivery.ts`, `tests/delivery.test.ts`, `vitest.config.ts`, `CHANGELOG.md` in `pi-messenger-bridge`.

**Acceptance Criteria:**

- [ ] First, reproduce the missing reply with mocked Pi and Slack. End the acknowledgment turn without pending tools. Chain two delayed `pi-loop` monitors. Assert that the test fails on the missing final post.
- [ ] For both success and blocker cases, the mock receives one direct acknowledgment and one final assistant reply, in order. Channel posts use the original thread. Direct messages omit the thread ID.
- [ ] An ordinary direct reply arrives once. A subsequent local turn sends nothing. No route uses the last active chat as a fallback.
- [ ] Interleave two Slack requests with a local turn. Complete the chains in reverse order. Each result reaches only its original destination.
- [ ] Internal progress, tool output, raw monitor notices and forged Slack or monitor text produce no posts. Missing or ambiguous ownership produces no posts.
- [ ] Replay callbacks during and after delivery. Assert one successful final post. After a definite rejection, retry only the failed delivery. After an uncertain send outcome, do not resend automatically.
- [ ] Simulate cancellation, timeout and bridge restart separately. Late callbacks cannot post or claim a new request.
- [ ] In the bridge worktree, `npm test` runs the delivery suite. `npm test`, `npm run typecheck` and `npm run build` each exit 0.

### US-002: Verify and pin the published bridge from AGRO

**Description:** As an AGRO operator, I want the gateway to pin the same bridge commit that passed the integration test.

**Owner:** AGRO worker. **Depends on:** US-001. **Decision:** D4.

**Files:** `docs/integrations/slack.md`, `.agro/scripts/__tests__/gateway.test.ts`, `.agro/tasks/pi-slack-delivery/evidence/manual-review.md`, `.agro/scripts/gateway.sh`, `.pi/UPSTREAM.md`, `CHANGELOG.md`, `.agro/tasks/pi-slack-delivery/prd.md`.

**Acceptance Criteria:**

- [ ] First, show that the gateway test rejects a missing local build instead of substituting the installed bridge. Keep ordinary gateway tests independent of a sibling checkout.
- [ ] Load the US-001 `dist/index.js` entry point with mocked Pi and Slack. Verify the acknowledgment and delayed success or blocker in a channel thread and a flat direct message. Assert no internal or unrelated posts.
- [ ] In the AGRO worktree, `pnpm test .agro/scripts/__tests__/gateway.test.ts` and `pnpm typecheck` each exit 0. Record a run that executes the local build case without skipping it.
- [ ] Document routing, retry limits, ambiguous outcomes, cancellation, timeout and loss of pending work on restart. Distinguish the gateway pin from the build in a running session.
- [ ] Install the merged bridge commit in a fresh temporary directory. Verify that build with mocks. Pin its exact SHA, update the changelog and publish both PRs.
- [ ] Record the sandbox command transcript in `evidence/manual-review.md` under this task. Start with a nonexistent input in a fresh temporary directory. Pass test settings inline. Record the build path, destinations, post counts and exit codes. Remove only the temporary fixtures from this run.

### US-003: Remediate Vite and semver security audit findings

**Description:** As an AGRO maintainer, I want `pnpm run security:audit` to pass on PR #1771 so that CI verifies the pinned bridge integration.

**Owner:** AGRO worker. **Depends on:** US-002.

**Files:** `package.json`, `pnpm-lock.yaml`, `.agro/tasks/pi-slack-delivery/prd.md`.

**Acceptance Criteria:**

- [ ] Update `pnpm.overrides` in `package.json` and regenerate `pnpm-lock.yaml` so `vite` resolves to `>=7.3.8` (`GHSA-p4f5-76q4-ffq7`) and `semver` resolves to `>=7.8.6` (`GHSA-rfgr-cjwv-66j6`).
- [ ] `pnpm install --frozen-lockfile` exits 0.
- [ ] `pnpm run security:audit` exits 0 with zero vulnerabilities.
- [ ] `pnpm typecheck`, `pnpm run build:harness` and `AGRO_LOCAL_BRIDGE_ENTRY=/tmp/agro-delivery-pin.ajVNUYbR/node_modules/pi-messenger-bridge/dist/index.js pnpm test .agro/scripts/__tests__/gateway.test.ts` each exit 0.
- [ ] Update `.agro/tasks/pi-slack-delivery/prd.md` to document US-003 and keep a non-empty `## Lessons` section that passes the STE check.

## Summary

Before bridge PR #3, the bridge stored one `pendingRemoteChat` destination. At `turn_end`, a reply without pending tools cleared that destination. A delayed monitor result could lose its route. Another request could also replace the destination. The merged bridge associates each verified continuation with its originating request.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| Bridge `src/index.ts` | `sendUserMessage`, `turn_start`, `turn_end`, `sendMessage` | Bind trusted inbound metadata to Pi work. Use the same destination for typing and replies. |
| Bridge `src/delivery.ts` | Request and monitor ownership | Track child monitors and final delivery separately from the acknowledgment. |
| Bridge `vitest.config.ts` | Vitest discovery | Include the delivery tests in the package test run. |
| AGRO `.agro/scripts/__tests__/gateway.test.ts` | `AGRO_LOCAL_BRIDGE_ENTRY` | Exercise an explicit local or installed entry point with mocks. |
| AGRO `.agro/scripts/gateway.sh` | `FORK_PIN` | Select the verified bridge commit. |
| AGRO `docs/integrations/slack.md` | Slack reply behavior | Explain the pinned behavior and its limits. |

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
- **D4.** Test the local build and the fresh installation through `dist/index.js`. Pin the verified merge commit without replacing a running gateway. Mock results do not establish live Slack delivery.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| Bridge `tests/delivery.test.ts` | Acknowledgment, chained monitors, success, blocker, direct reply | D1–D2: destination, content, order and count |
| Bridge `tests/delivery.test.ts` | Overlap, local turns, forged text, progress, ambiguous ownership | D1–D2: isolation |
| Bridge `tests/delivery.test.ts` | Duplicate events, retry, uncertain acceptance, cancellation, timeout, restart | D3: no duplicate or stale delivery |
| AGRO `.agro/scripts/__tests__/gateway.test.ts` | Missing build, local build and installed merge commit with mocks | D4: entry point and exact gateway pin |

## Design Principles

- **Applied:** Sandbox execution, separate repository worktrees, canonical AGRO tests, public documentation and local verification. Keep each worker in its own worktree.
- **Applied:** Local and remote session isolation. Do not depend on an attached terminal. Test session changes with mocks only.
- **Not applicable:** Host changes, lifecycle verbs, provider mirrors, scaffold changes and interactive or headless service changes. The tests start no gateway.

## Out of Scope

No UI change or browser review. Exclude live Slack, secret access, edits to installed files, service restarts, deployment, releases, AGRO merge and third-repository changes. The advisor owns publication and acceptance.

## Open Questions

None.

## Acceptance Criteria

- [ ] Both mock suites demonstrate one acknowledgment and one final reply per successful delivery chain, with no cross-conversation posts.
- [ ] The bridge and AGRO checks exit 0. The transcript identifies the local artifact and proves that the integration case ran.
- [ ] The documentation states the delivery limits. The gateway pin matches the tested merge commit. The running bridge remains unchanged.

## Lessons

- The original build returned only the acknowledgment in both delayed cases. The bridge suite passed 105 tests after the fix. Bridge PR #3 merged as `2a543d15235656aa2321310c1a0378df8dd3a6fa` with the same tree as `4fb04c2`.
- The advisor verified the npm lock for the fresh install. The gateway suite passed 43 of 43 tests against its `dist/index.js`. Four mock chains produced eight posts: an acknowledgment and a success or blocker in each original thread or DM. No internal or unrelated text reached the mock. This does not prove live or exactly-once delivery.
- The default gateway run passed 42 tests and skipped the opt-in case. `pnpm typecheck` exited 0. Use the explicit entry point to test a published build.
- Safety Net rejected the variable shim path. The advisor used the named literal command that Safety Net prescribed. No workaround was used.
- `pnpm.overrides` required an exact `vite: 7.3.8` override to re-resolve the auto-installed peer dependency cleanly. Both `vite` (`7.3.8`) and `semver` (`7.8.6`) passed `pnpm run security:audit` with zero vulnerabilities.

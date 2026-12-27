# PRD: Update the host CLI first in the node update brain route

Status: DRAFT

## User Stories

### US-001: Add the host CLI update to the node update brain route

**Description:** As an operator, I want the `agro node update <docker brain>` NEEDS-IMAGE route to start with `agro update --version <target>` on the host, so that the recreated brain gets the new image.

**Acceptance Criteria:**

- [ ] For a docker brain, the `next` value that `imageRoute` returns (`.agro/cli/src/commands/hands.ts:1918-1922`) reads `on the host: agro update --version <target>, then <dockerBrainImageRoute>; agro node recreate keeps the image of the node`. `<target>` is the target version that `updateReport` receives.
- [ ] The `Updates:` help text (`.agro/cli/src/commands/hands.ts:323-327`) and `docs/lifecycle-commands.md:829` show the same route with `<version>` in place of the target.
- [ ] The console brain route and the hand route do not change.
- [ ] A test in `.agro/cli/src/commands/__tests__/hands.test.ts` fails before the fix and passes after the fix.
- [ ] `CHANGELOG.md` has one `### Fixed` entry under `## [Unreleased]` that links the PR.
- [ ] `git grep -n "on the host: copy the flags" -- .agro/cli/src docs` prints no line.
- [ ] `pnpm exec vitest run .agro/cli/src/commands/__tests__/hands.test.ts .agro/cli/src/__tests__/docs-reference.test.ts` exits 0.

### US-002: Routing replay

**Description:** As the advisor, I want one routing replay after the change to `docs/lifecycle-commands.md`, so that `sandbox-routing.test.ts` passes on the new hash.

**Acceptance Criteria:**

- [ ] Before the paid run, the advisor estimates the cost from the frozen bytes and the last replay. If the estimate is more than 13 USD, the advisor sets `blocked` and runs nothing.
- [ ] Otherwise, one replay on `claude-opus-5-5` runs at 13 USD or less. All 17 cases match, and the driver rebuilds `fixtures/sandbox-routing/decisions.json`.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.

### US-003: Capture the manual review transcript

**Description:** As a reviewer, I want a command transcript, so that I can confirm the new route without a live brain.

**Acceptance Criteria:**

- [ ] `.agro/tasks/brain-update-hint/evidence/manual-review.md` shows the help text from the built CLI and the guarding test run.
- [ ] The transcript creates, changes, and destroys no node.

## Summary

`agro node update` runs `agro update --version <target>` on each node over SSH. When a docker brain needs a new image, `imageRoute` returns a route without the host CLI update. `agro node create` runs the image of the CLI version (`docs/lifecycle-commands.md:438-439`). The `agro update` NEEDS-IMAGE line (`self-upgrade.ts:353`), the image hint in `runner.ts:70`, and the `agro sandbox upgrade` refusal (`retired-verbs.ts:21-24`) already start with the update. The fix adds the update to the `imageRoute` route.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/commands/hands.ts` | `imageRoute`, `updateReport`, the `Updates:` help text | Prints the route |
| `.agro/cli/src/commands/self-upgrade.ts` | `dockerBrainImageRoute` | Holds the flag copy, the destroy, and the create; unchanged |
| `docs/lifecycle-commands.md` | line 829 | Quotes the route; a hashed routing file |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node update` text and `--json` `next` | Changed | The docker brain route starts with the host CLI update |
| `agro node --help` | Changed | The `Updates:` text shows the new route |

## Storage

N/A. The change touches printed text only.

## Architectural Decisions

`dockerBrainImageRoute` stays unchanged, because three callers already put the update before it. `imageRoute` takes the target version as a new parameter.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/commands/__tests__/hands.test.ts` | the docker brain NEEDS-IMAGE cases near lines 3739 and 3782 | The route starts with `agro update --version <target>` |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | the hash and the 17 cases | The replay matches the new docs |

## Design Principles

Keep one route shape for each node type. Change the smallest set of lines.

## Out of Scope

The console brain route, the hand route, and `dockerBrainImageRoute`.

## Open Questions

None.

## Acceptance Criteria

- [ ] Each story passes.
- [ ] `pnpm run typecheck`, `pnpm run build:harness`, and `pnpm test` exit 0, except the known baseline flakes.
- [ ] At most one replay runs, at 13 USD or less.

## Lessons

- Claim: the review found an overlong line in the `Updates:` help text. Evidence: `hands.ts:325` was 111 characters wide. Outcome: fixed in this PR (US-001 repair 1, 4f43c53c).
- Claim: the review found no other finding. Evidence: the review traced `target` from `deps.version` to the text and `--json` output, and found no other docker brain route without the host update. Outcome: dropped, because nothing needs a fix.
- Claim: the review ran before the freeze, so the one replay hashed the reviewed text. Evidence: the only later change outside `.agro/tasks` is the generated `decisions.json`, and `sandbox-routing.test.ts` passes 33 of 33. Outcome: dropped, because the order needs no change.
- Claim: on the host, the new first step `agro update --version <target>` does nothing, because the host CLI already runs the target version. Evidence: `updateHand` sets the target from `deps.version`. Outcome: dropped, because the step is harmless on the host and needed when the command runs on a brain.
- Claim: `agro config --help` and the `create --volume` help move a registry sandbox without the host update. Evidence: `cli.ts:170-172` and `hands.ts:580-583`. Outcome: dropped, because those moves apply a configuration change and need no new image.
- Claim: the guard blocked commands that used shell-variable paths. Evidence: two blocks, one each in the US-002 and US-003 workers. Outcome: dropped, because each command was rerun with literal paths as the guard names.
- Claim: the replay cost 12.3828 USD. Evidence: `evidence/replay.md`. Outcome: dropped, because the cost is below the approved 13 USD cap.
- Claim: the full suite failed one slack-lock US-009 signal test. Evidence: `evidence/baseline.md` lists the test as a known flake. Outcome: dropped, because the failure is a baseline flake.

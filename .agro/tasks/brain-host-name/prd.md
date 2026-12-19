# PRD: A docker brain manages its own nodes

Status: APPROVED

## User Stories

### US-001: The provider accepts the host name of an agro brain

**Description:** As an operator, I want a brain from `agro node create --profile brain` to pass the brain identity check so that the docker node verbs run inside the brain.

**Acceptance Criteria:**

- [ ] When the host name is `agro-hand-<name>`, the provider inspects that container. The provider accepts the container only when its name and its configured host name equal the host name, its label `agro.hand` is `1`, and it mounts the Docker socket.
- [ ] When one of these checks fails, the verb exits 1 with the current "does not know by its host name" error and changes nothing.
- [ ] A 12-character hex host name keeps its current check. Each other host name, such as `web`, is still refused.
- [ ] `pause`, `resume`, `destroy`, `recreate`, and `fork` refuse the brain itself by name and by full id with `it is this brain`.
- [ ] Each new test fails before the change and passes after it.

### US-002: An agro brain joins the hands network from the default bridge

**Description:** As an operator, I want a brain on the default `bridge` network to reach its nodes so that `create`, `exec`, and `fetch` work inside the brain.

**Acceptance Criteria:**

- [ ] For a brain that US-001 accepts by its `agro-hand-<name>` host name, the provider accepts `bridge` as a usable network. The provider then connects the brain to `agro-hands`.
- [ ] For a brain that US-001 accepts by its `agro-hand-<name>` host name, the provider accepts `agro-hands` as the only network when `agro-hands` has the label `agro.hand.network=1` and is not internal. The provider then makes no network connect.
- [ ] The provider still refuses `host`, `none`, and a brain with only internal networks, for each host name form.
- [ ] A brain container with a hex host name and only `bridge` is still refused.
- [ ] The only change to the brain container is `docker network connect agro-hands <brain>`.
- [ ] A test runs `create`, `resolve`, `list`, and `destroy` of a hand from a brain with the host name `agro-hand-b1` and the network `bridge`. Each verb passes.
- [ ] Each new test fails before the change and passes after it.

### US-003: The base procedure keeps an existing base

**Description:** As an operator, I want an agent to leave my existing base in place so that I keep the base and its volume.

**Acceptance Criteria:**

- [ ] The procedure `Run a build on a base` in `references/node.md` starts with `agro node list`. If the named base exists and is `running`, the agent uses the base and skips the create step.
- [ ] If the name belongs to a node of another profile, or the base is not `running`, the agent stops and asks the operator.
- [ ] Step 1 of the procedure states that `agro node exec` refuses a base that a brain in the other mode created. The agent then stops and asks the operator.
- [ ] If the project folder exists on the base, the agent does not clone, reset, or delete the folder. The agent compares the commits and stops when the values differ.
- [ ] The procedure and the cleanup section permit a destroy only for a base that this task created. `SKILL.md` states the same rule.
- [ ] `references/node.md`, `docs/lifecycle-commands.md`, and the node help in `hands.ts` state the accepted host names and the accepted networks of US-001 and US-002.
- [ ] `agro-skill.test.ts` pins the existing-base branch and the destroy rule. Each new assertion fails on the old text.
- [ ] The frontmatter of `SKILL.md` is byte-identical to `origin/development`. `SKILL.md` has 120 lines or less.
- [ ] `CHANGELOG.md` has one entry under `### Fixed` of 250 characters or less, with the issue link.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` exits 0 on the two skill files and the docs page.

### US-004: The final text is reviewed and frozen

**Description:** As an operator, I want the full review before the paid run so that one replay is enough.

**Acceptance Criteria:**

- [ ] `evidence/manual-review.md` holds a transcript of the built CLI: the changed help paragraph, `node list --provider docker`, and one refusal. The story creates no node.
- [ ] Two code reviews of `origin/development...HEAD` finish before the freeze. The second review returns no finding that needs an edit.
- [ ] `evidence/freeze.md` holds the SHA-256 of the nine `instructionFiles` and of both `cases.json` files. Both `cases.json` files equal `origin/development`.
- [ ] `evidence/replay/replay.mts` differs from the 6a driver only in the evidence path and the handle prefix.

### US-005: One routing replay records the new decisions

**Description:** As an operator, I want one capped replay against the frozen text so that the routing evidence matches the shipped skill.

**Acceptance Criteria:**

- [ ] The run uses the frozen bytes, the model `claude-opus-5-5`, and the 17 cases R1 to R17, each one time.
- [ ] The total cost is 12 USD or less. Before each part, the advisor stops when the sum plus the case count of the part times the largest case cost is 12 USD or more.
- [ ] At the first mismatch, the run stops, the task sets `blocked`, and no second paid run starts.
- [ ] The driver step `build` writes `decisions.json`. No hand edit changes a hash or a decision.
- [ ] `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.
- [ ] `evidence/replay.md` records the commit, the CLI version, the cost of each case, the total cost, and each result.

## Summary

The last review of 6a (#1806) found F1 and F2. The operator approved this task (6b) before the release. Verified state on `origin/development` at `8b295d1b`:

- F1, first refusal: `start` gives each node the host name `agro-hand-<name>`. `readBrainNetworks` accepts only a 12-character hex host name. Every docker node verb in such a brain exits 1.
- F1, second refusal: a brain create runs on the host, so its mode is `host` and `start` passes no `--network`. The brain has only the network `bridge`. `requireUsableBrainNetwork` refuses `bridge`, and `docker-provider.test.ts:2152` pins the refusal.
- With only the first refusal fixed, `list`, `pause`, `resume`, and `destroy` pass. `create`, `fork`, `recreate`, `exec`, and `fetch` still exit 1, because these verbs join `agro-hands` first.
- F2: the base procedure in `references/node.md` always creates a base and always destroys it.

The approach: fix both refusals, fix the text, review twice, freeze, then run one paid replay.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/docker-provider.ts` | `readBrainNetworks`, `isBrain`, `SHORT_ID` | Brain identity |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `requireUsableBrainNetwork`, `joinHandsNetwork` | Brain network |
| `.agro/cli/src/commands/hands.ts` | `handsHelp` | Help text |
| `.agro/skills/agro/references/node.md` | Prerequisites, `Run a build on a base`, Cleanup | F2 and network text |
| `.agro/scripts/__tests__/helpers/sandbox-routing.ts` | `instructionFiles` | Hash check |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Docker node verbs inside an agro brain | Fix | The verbs run instead of exit 1 |
| `/agro` skill | Fix | An existing base stays |
| `docs/lifecycle-commands.md` | Update | Host name and network rules |

## Storage

N/A. The task adds no stored state.

## Architectural Decisions

- The label, the name, the configured host name, and the socket mount identify an agro brain. The container id identifies each other brain, as before.
- Egress mode stays closed. An internal network, `host`, and `none` are still refused, so the provider gives no new route out to a closed brain.
- `bridge` already has a route out. The join adds one thing: the hands and the brain can reach each other on `agro-hands`, as they do for each other container brain.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` | Host name accepted, four failed checks, self refusal, `bridge` join, kept refusals | US-001, US-002 |
| `.agro/scripts/__tests__/agro-skill.test.ts` | Existing base, destroy rule | US-003 |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | Observed record | US-005 |

## Design Principles

- Smallest change: no new flag and no change to the create command.
- Keep each refusal that protects egress mode.

## Out of Scope

- Findings (a) to (h): issues #1808 to #1815.
- A live run. A brain runs the pinned released `agro`, so only a run after the release can prove the fix on real Docker.
- The release.

## Open Questions

None. On 2026-12-18 the operator chose option A for question 1:

- The provider accepts the network `bridge` only for a brain that passes the US-001 identity check: name, configured host name, label, and socket mount.
- The networks `host` and `none` stay refused. A brain with only internal networks stays refused.
- After review 1, the operator chose option A for a brain that the host graduated from a hand. The provider also accepts `agro-hands` as the only network, only for a brain that passes the same identity check.
- Rejected: start each brain on `agro-hands` (B), and fix only the host name (C).

## Acceptance Criteria

- [ ] `pnpm typecheck` and `pnpm build:harness` exit 0.
- [ ] `npx vitest run` has no failure outside `evidence/baseline.md`.
- [ ] The task made one paid run with a total cost of 12 USD or less.
- [ ] The run created no container, volume, or brain, and touched no protected node.

## Lessons

1. Claim: the host name fix alone did not make the docs true.
   Evidence: the plan found a second refusal. A brain from the host has only the network `bridge`, and the provider refused it.
   Outcome: fixed in this PR (`d1b26a26`), by operator decision 1A.
2. Claim: a brain that the host graduated from a hand could not use its nodes.
   Evidence: review 1. The hand came from a container brain, so the new brain has only `agro-hands`, and the provider refused it with an empty network list.
   Outcome: fixed in this PR (`74824d4c`), by operator decision A.
3. Claim: the base procedure did not name the mode limit of a base.
   Evidence: review 1. `agro node exec` refuses a base that a brain in the other mode created.
   Outcome: fixed in this PR (`e3c47765`). The text states the limit; the command did not change.
4. Claim: the base procedure had unclear steps for a missing folder and for an early stop.
   Evidence: the worker reread the final text before review 2.
   Outcome: fixed in this PR (`366ca30b`).
5. Claim: the reviews before the freeze kept the replay to one paid run.
   Evidence: review 1 found two defects in frozen-file scope. Review 2 and the PR review found nothing to edit. The replay cost 11.0270 USD.
   Outcome: dropped. The plan already held this order.
6. Claim: an agent does not destroy an older base, even when the operator names that base for a destroy.
   Evidence: the destroy rule in `SKILL.md` and `node.md` has no exception. The rule follows the operator decision "never destroy a base that the procedure did not create".
   Outcome: dropped. An exception changes the frozen text and needs a new replay.
7. Claim: no live run proves the fix.
   Evidence: the provider tests use a fake Docker runner. A brain runs the pinned released `agro`.
   Outcome: dropped. Only a run after the release can prove the fix on real Docker.
8. Claim: the first hand create in a new brain can exit 1 because the brain has no SSH key.
   Evidence: source reading by the US-001 worker. The CLI names the `ssh-keygen` command.
   Outcome: fixed in this PR (`3d9ad939`). The skill now states the requirement; the create behavior did not change.
9. Claim: the advisor broke the harness-root rule again.
   Evidence: a bare `cd` moved the session into the 6b worktree from the first setup call to the start of review 1. Task 6a had the same mistake. All commits went to the task branch.
   Outcome: dropped. The supervisor corrected the advisor, and the session returned to the root.
10. Claim: the exit status of two replay parts is not recorded.
    Evidence: the advisor cap check used `tee /dev/stderr`, which truncated the console output of parts 5-8 and 9-12. The result files and the decision files prove the eight results.
    Outcome: dropped. `evidence/replay.md` states the limit.
11. Claim: guards blocked seven commands.
    Evidence: `analysis.dynamic-shell-source` blocked the advisor twice, the US-003 worker once, and the US-004 worker once. `analysis.unsupported-heredoc` blocked the advisor once, while the advisor wrote the issue texts, and the `replay.md` worker once. Each rerun used the remedy that the guard names. The secret-exposure guard denied one documentation search that named a key file, and the worker did not retry it.
    Outcome: dropped. The guards work as designed.

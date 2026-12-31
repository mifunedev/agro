# PRD: Brain and hand coding-worker boundary

Status: DRAFT

## User Stories

### US-001: State the boundary in the canonical skills

**Description:** As an advisor on a brain, I want one explicit rule for coding workers so that no coding agent starts on a hand.

**Acceptance Criteria:**

- [ ] `.agro/skills/agro/SKILL.md` and `.agro/skills/agro/references/node.md` state that advisors and coding workers edit and commit on the brain. The commits go to `hand-<node>`.
- [ ] Both files limit a hand to dev servers, builds, tests, and browser checks. Both files forbid a coding agent on a hand and state that a hand needs no coding-harness login.
- [ ] `node.md` § Execute limits a commit on the node to files that a command generates there.
- [ ] `.agro/skills/delegate/SKILL.md` documents the dispatch pattern: a native subagent edits on the brain, the advisor pushes to `hand-<node>`, and the advisor verifies with `agro node exec`. The file forbids a remote coding-agent worker on a hand.
- [ ] `.agro/skills/supervisor/SKILL.md` § The brief template sets one requirement. A brief that names a hand states the brain edit checkout and the hand verification role separately.
- [ ] New test cases for the four files fail before the skill edits and pass after the edits.
- [ ] `CHANGELOG.md` has one entry of 250 characters or less under `## [Unreleased]`.
- [ ] The `ste-check.sh` finding count of each file is not above the baseline: `node.md` 0, `supervisor` 0, `agro` 2, `delegate` 4.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.

### US-002: Refresh the routing record

**Description:** As a maintainer, I want one replay of the routing cases on the final text so that `decisions.json` holds real decisions for the changed files.

**Acceptance Criteria:**

- [ ] The operator approves the live spend before the replay starts.
- [ ] 17 of 17 cases match the oracles, and `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.
- [ ] `evidence/replay.md` records the model, the text commit, and the cost.

## Summary

An advisor on a brain received a brief that named a hand. The advisor started `claude -p` workers in tmux on the hand. That made the hand depend on a Claude login, split the git history, and caused memory contention with the dev server and headless Chrome.

Verified current state: `/agro` selects a hand for the dev server, the build, and the test, but no file says where coding workers run. `node.md` § Execute step 3 tells the reader to commit the result on the node. That step invites edits on the node.

Approach: state the rule in the two `/agro` files, the dispatch pattern in `/delegate`, and the brief requirement in `/supervisor`.

The state-machines step does not apply, because the change edits instructions and no lifecycle state.

Affected surfaces:

- **Host and sandbox:** applied. The rule states where edits and checks run.
- **Lifecycle door:** not applicable. No verb changes.
- **Canonical and provider surfaces:** applied. The edits are in `.agro/`. The link check proves the symlinks.
- **Root and scaffold:** not applicable. The skills have one canonical source.
- **Interactive and headless processes:** applied. The rule forbids tmux worker wrappers on a hand.
- **Local and remote operation:** applied. The rule covers each provider.
- **Parallel operation:** not applicable. The worktree rules do not change.
- **Public documentation:** not applicable. `docs/` describes the CLI, and the CLI does not change.
- **Verification:** applied. See the Test Plan.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/agro/SKILL.md` | § Profiles and roles | The rule |
| `.agro/skills/agro/references/node.md` | § Choose when, § Execute step 3 | The rule and the limit on commits |
| `.agro/skills/delegate/SKILL.md` | New section for the pattern, § Dispatch record | The dispatch pattern |
| `.agro/skills/supervisor/SKILL.md` | § The brief template | The brief requirement |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` | `instructionSha256` | The record that the `/agro` edit makes stale |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| Skill text | Modify | Agents read the new rule |

## Storage
N/A. The change holds no state.

## Architectural Decisions
- `/agro` owns the rule. `/delegate` owns the dispatch pattern. `/supervisor` owns the brief.
- The advisor pushes to the hand. Workers never push.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/agro-skill.test.ts` | The boundary in `/agro`, `node.md`, and `/delegate` | US-001 |
| `.agro/scripts/__tests__/supervisor-skill.test.ts` | The brief template separates the two roles | US-001 |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | Existing observed replay | US-002 |

## Design Principles
- Smallest realistic change. Link to the owner instead of a copy of the full rule.
- `/agro` `SKILL.md` stays at 140 lines or less, because a test sets that limit.

## Out of Scope
- A CLI guard that refuses a coding agent on a hand.
- A change to `agro node` verbs or to `docs/`.
- An evidence story. The change has no user interface, server, CLI, or API change.

## Open Questions
- US-002 needs live spend. The last replay cost 13.63 USD. The approval is open.

## Acceptance Criteria
- [ ] US-001 and US-002 pass.
- [ ] `pnpm run typecheck`, `pnpm run build`, and `pnpm test` exit 0.
- [ ] Simplify, security check, and code review leave no open finding.
- [ ] CI is green, and the PR is ready for review.

## Lessons

- **A push recipe for the main checkout fails for a worktree.** The advisor review reproduced two gaps in scratch repositories. The linked recipe pushed the HEAD of the main checkout. A push of a new branch did not change the HEAD of the node. Outcome: fixed in this PR, in `bae40c43`.
- **A hand must verify the integrated task branch.** The code review reproduced the gap with two parallel stories. Each story passed alone, and the hand never had both stories. Outcome: fixed in this PR, in `90a2d329`.
- **The pattern had no rule for a rejected push and no install step.** The code review found both gaps. Outcome: fixed in this PR, in `90a2d329`.
- **`/improve` § Where to run starts an agent session on a hand.** The code review found the conflict with the new rule. The advisor asked the operator for the edit, and the approval covered only US-002. Outcome: dropped, because the file is outside the contract. The final report repeats the question.
- **`docs/lifecycle-commands.md` tells the reader to commit the result on the hand before a fetch.** The code review found the conflict with `node.md`. The advisor asked the operator for the edit, and the approval covered only US-002. Outcome: dropped, because the file is outside the contract. A later edit makes the routing record stale again.
- **Simplify found repeated rule text and brittle assertions.** Outcome: fixed in this PR, in `90a2d329`. Dropped: a move of the worktree push rule into `node.md`, because existing tests pin the paths there.
- **The security check has no finding.** The change adds no secret, no permission, and no executable code outside the tests. Outcome: dropped, because no change is necessary.
- **An edit of the two `/agro` files needs a routing replay.** The brief did not name the replay. The plan found it. Outcome: fixed in this PR. The operator approved one replay, and 17 of 17 cases match.
- **The replay ran through `claude -p` on the brain.** The approval named native subagents. The existing driver gives each case a fresh, read-only context and checks the model. The CLI used the subscription login. Outcome: dropped, because no change is necessary.
- **Acceptance ran in the task worktree, not in the main checkout.** This task does not own the tracked `agro.json` change in the main checkout. Outcome: dropped, because CI also checks the branch in a clean checkout.
- **`slack-lock.test.ts` failed two times under two parallel shards.** One case had a timeout on SIGINT. One case read the PID file before the write on SIGTERM. The file passed 3 of 3 runs alone after each failure, and the last full run passed. Outcome: dropped, because the failure is a test flake.
- **Seven `herdr-default.test.ts` cases fail on this VM.** The VM has no `zsh`. The baseline has the same failures, and CI installs `zsh`. Outcome: dropped, because the cause is the VM.
- **Guard block, secret-exposure guard, advisor.** The guard denied a setup script that read an issue number from the environment. Nothing ran. The advisor wrote the step again with `jq` arguments and no environment read. No session read a secret. Outcome: dropped, because no change is necessary.

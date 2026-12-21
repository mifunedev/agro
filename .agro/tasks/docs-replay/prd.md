# PRD: Docs and routing replay for the node profiles

Status: APPROVED

## User Stories

### US-001: The public docs match the node verbs

**Description:** As an operator, I want the lifecycle docs to describe the merged node verbs so that each documented command works as written.

**Acceptance Criteria:**

- [x] `docs/lifecycle-commands.md` has a `## Profiles` section for `base`, `hand`, and `brain`, and no `## Tiers` section. No tracked file outside `.agro/tasks/` links to `#tiers`.
- [x] The section states which profile has sshd, the `agro` CLI, and the Docker socket. It states that `hand` is the default docker profile.
- [x] The docker `create` usage names `--profile base|hand|brain`, `--cpus`, `--memory`, `--volume`, and `--harness`. The docker `fork` usage names `--spec`, `--cpus`, and `--memory`.
- [x] Each brain create example uses `--profile brain`. The doc names `--docker-socket` on `create` only as a one-release alias. `recreate <hand> --docker-socket` stays the graduation command.
- [x] The doc states that a brain create runs the workspace step and the harness step, that the default harness is `claude`, and that a failed step keeps the brain and exits 1.
- [x] The `--spec` table shows `n2`, `n4`, `n8`, `n16`, `n32`, and `n64` with the CPUs and the memory of `SIZES` in `docker-provider.ts`. The default is `n4`. No text says that `nN` means N CPUs.
- [x] The list section names the columns `NAME`, `PROVIDER`, `PROFILE`, `SIZE`, and `STATUS`, the `-` rule, the container-limit form of `SIZE`, and the `--json` keys `profile`, `size`, and `desc`. `grep -n 'DESC' docs/lifecycle-commands.md` prints no line.
- [x] The doc states the destroy rules of a brain: the typed name, `--yes`, the refusal without a terminal, and `--keep-volume`. No text says that `agro node destroy` refuses a brain on the host.
- [x] The doc states that only the host creates, recreates, or destroys a brain, and that the host recreates a hand of either mode.
- [x] The doc states that `shell` and `exec` reach a base through `docker exec`, and that `fetch`, `update`, `--project`, and `--clone` refuse a base.
- [x] `docs/deployment-prebuilt-image.md` says "the profile" in the banner row, names the printed line `profile: base`, and links to `lifecycle-commands.md#profiles`.
- [x] `CHANGELOG.md` has one entry under `## [Unreleased]`, `### Changed`, of 250 characters or less, with the issue link.
- [x] `bash .agro/skills/ste/scripts/ste-check.sh` reports no finding on a line that this story adds.

### US-002: The /agro skill matches the node verbs

**Description:** As an agent, I want the `/agro` skill to name the real columns and the brain risk so that I never destroy a brain accidentally.

**Acceptance Criteria:**

- [x] The node selection step of `SKILL.md` names the five columns and reads `desc` from `agro node list --json`. `grep -rn 'DESC' .agro/skills/agro` prints no line.
- [x] The cleanup step of `references/node.md` warns that `--yes` skips the typed name of a brain, and that the destroy then deletes the brain home volume.
- [x] The cleanup step permits `--yes` on a docker node only when `agro node list` shows the profile `base` or `hand`. For a brain, the operator runs the destroy on the host without `--yes`.
- [x] `SKILL.md` describes `base`, `hand`, and `brain` as current docker profiles. It states that an agent uses a profile, a column, or a size only when installed help shows it.
- [x] The default route does not change: the default never creates a node, and an agent creates a base only on operator request.
- [x] The skill keeps the `app` and `domain` verbs marked Proposed.
- [x] The frontmatter of `SKILL.md` is byte-identical to `origin/development`. `SKILL.md` has 120 lines or less.
- [x] `agro-skill.test.ts` pins the five columns, the `desc` key, the brain warning, and the host-only rule. Each new assertion fails on the old skill text.
- [x] `npx vitest run .agro/scripts/__tests__/agro-skill.test.ts .agro/scripts/__tests__/skill-triggers.test.ts` exits 0.
- [x] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md` exits 0.

### US-003: The final text is checked and frozen

**Description:** As an operator, I want every edit finished before the paid run so that one replay is enough.

**Acceptance Criteria:**

- [x] `evidence/manual-review.md` holds a transcript of the built CLI: `node --help`, `node list --provider docker`, the same list with `--json`, and one refusal that runs no change. The transcript agrees with the docs and the skill.
- [x] The story creates no node and changes no node.
- [x] One code review of the diff `origin/development...HEAD` finished before the freeze. Each finding has a repair or a recorded reason.
- [x] `evidence/freeze.md` holds the SHA-256 of the nine `instructionFiles` and of both `cases.json` files. Both `cases.json` files equal `origin/development`.
- [x] `evidence/replay/replay.mts` differs from the E10 driver only in the evidence path and the handle prefix.

### US-004: One routing replay records the new decisions

**Description:** As an operator, I want one capped replay against the frozen text so that the routing evidence matches the shipped skill.

**Acceptance Criteria:**

- [x] The run uses the frozen bytes, the model `claude-opus-5-5`, and the 17 cases R1 to R17, each one time.
- [x] The total cost is 12 USD or less. Before each part, the advisor stops when the sum plus the case count of the part times the largest case cost is 12 USD or more.
- [x] At the first mismatch, the run stops, the task sets `blocked`, and no second paid run starts.
- [x] The driver step `build` writes `decisions.json`. No hand edit changes a hash or a decision.
- [x] `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.
- [x] `evidence/replay.md` records the commit, the CLI version, the cost of each case, the total cost, and each result.

## Summary

E2 to E8 changed the node verbs and left the docs and the `/agro` skill for this task (6a). Verified state on `origin/development` at `c0d7abbc`:

- `docs/lifecycle-commands.md` still has the tier table, the `DESC` column, the old `--spec` meaning, the manual brain setup, and the brain refusal of `agro node destroy`.
- `SKILL.md` lines 76 to 80 select a node by the removed `DESC` column. Lines 46 to 58 call the profiles and the columns Proposed.
- `references/node.md` line 213 passes `--yes` with no warning about a brain.
- `docs/deployment-prebuilt-image.md` lines 42 and 66 name the tier. The banner prints `profile:`.
- `sandbox-routing.ts` hashes nine files. Three of these are edited here, so `decisions.json` becomes stale and needs one replay.

The approach: finish all text, review the text, freeze the text, then run one paid replay. The CLI help in `hands.ts` is the source for each statement.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/commands/hands.ts` | `handsHelp`, `brainOperationRefusal`, `runDestroy` | Source of truth for the docs |
| `.agro/cli/src/lib/hands/docker-provider.ts` | `SIZES`, `setUpBrain`, `brain` | Source for sizes, setup, and brain rules |
| `.agro/cli/src/commands/lifecycle.ts` | `destroyBrain`, `confirmByName` | Source for the typed-name rule |
| `.devcontainer/mifunetu/tier-banner.sh` | `mifunetu_tier_banner` | Source for the banner text |
| `.agro/scripts/__tests__/helpers/sandbox-routing.ts` | `instructionFiles`, `gradeDecisions` | Hash check and replay oracle |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `docs/lifecycle-commands.md` | Update | Profiles, sizes, columns, brain setup, destroy rules |
| `docs/deployment-prebuilt-image.md` | Update | Banner wording and one anchor |
| `/agro` skill | Update | Node selection, profiles, brain warning |

## Storage

N/A. The task changes text and test fixtures only.

## Architectural Decisions

- Installed help stays the authority. The skill ships with the repository, and an older installed CLI can lack a profile.
- The routing oracles do not change. A mismatch is a stop, not an oracle edit.
- The paid run comes after the review, because each later edit of a hashed file needs a second paid run.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/agro-skill.test.ts` | Columns, `desc` key, brain warning, host-only rule | Skill text |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | Observed record | Replay result and hashes |
| `.agro/scripts/__tests__/skill-triggers.test.ts` | Existing cases | The description did not change |
| `.agro/cli/src/__tests__/compose-verbs.test.ts` | Existing cases | Lifecycle reference |

## Design Principles

- One source of truth: the docs restate the help and add no new rule.
- Smallest change: edit only the statements that E2 to E8 made false.

## Out of Scope

- The CLI, its help, and the banner script.
- The trigger eval. The skill description does not change, so the E10 eval stays valid.
- `README.md`, `AGENTS.md`, `.agro/cli/README.md`, and the other pages that use `--docker-socket`. The alias still works, and row 6a does not list these files.
- The `validate-agro` and `worktrees` skills.
- The release.

## Open Questions

None. The advisor recorded these recommendations as the answers under the operator approval of brief section 13:

1. Other pages with `--docker-socket`: leave them. The command works for one release, and row 6a limits the scope.
2. Creation of a base by an agent: only on operator request. This keeps the current route and the current oracles.
3. The anchor `#tiers`: rename the section to `## Profiles` and update its one link.

## Acceptance Criteria

- [x] `pnpm typecheck` and `pnpm build:harness` exit 0.
- [x] `npx vitest run` has no failure outside `evidence/baseline.md`.
- [x] `git diff --name-only origin/development` prints only the task folder, `CHANGELOG.md`, the two docs pages, the two skill files, `agro-skill.test.ts`, and `decisions.json`.
- [x] The task made one paid run with a total cost of 12 USD or less.

## Lessons

1. Claim: a docker brain from `agro node create --profile brain` cannot run the docker node verbs.
   Evidence: review finding F1. `docker-provider.ts` starts each node with the host name `agro-hand-<name>`, and `readBrainNetworks` accepts only a 12-character hex host name. The docs and `node.md` say that the verbs work on a brain.
   Outcome: dropped from this PR. The operator approved task 6b, which fixes the provider before the release.
2. Claim: the base procedure in `node.md` can destroy a base that the procedure did not create.
   Evidence: review finding F2. The procedure always runs the create step and the destroy step.
   Outcome: dropped from this PR. The operator approved task 6b, which fixes the procedure and records a new replay.
3. Claim: a review after the replay is too late for a finding in frozen text.
   Evidence: two reviews ran before the freeze, and the third review still found F1 and F2 in the frozen files. Each text repair then needs a new paid replay.
   Outcome: dropped. Task 6b runs its full review before its replay.
4. Claim: the first draft of the skill sent work to a base over SSH and had no base procedure.
   Evidence: a review before the freeze.
   Outcome: fixed in this PR (`d25de3b7`).
5. Claim: the docs omitted the SSH key change of a host `recreate` and the rule for an unreadable `installSet`.
   Evidence: a review before the freeze, and the transcript.
   Outcome: fixed in this PR (`9c483134`).
6. Claim: eight defects exist outside this diff.
   Evidence: findings (a) to (h) in the US-004 notes of `prd.json`. The last review also reported finding (d).
   Outcome: dropped from this PR. The operator asked for one issue for each finding. The advisor opens the issues after the merge.
7. Claim: the advisor and one worker broke the harness-root rule.
   Evidence: the advisor ran `cd` into the worktree in the first setup call. The `replay.md` worker ran one read-only hash check with `cd` in a subshell, then repeated it with absolute paths.
   Outcome: dropped. The supervisor corrected the advisor, and the session returned to the root.
8. Claim: the first review pass used the stale local `development` as its base.
   Evidence: the pass reported older tasks.
   Outcome: dropped. Each later pass used `origin/development` or the PR number.
9. Claim: the safety guard blocked a script path from a variable three times.
   Evidence: `analysis.dynamic-shell-source`, for the US-003 worker, the US-001 repair worker, and the advisor. Each rerun used the remedy that the guard names, a literal path. A guard also blocked a banner run of the last review, and the review did not retry it.
   Outcome: dropped. The guard works as designed.

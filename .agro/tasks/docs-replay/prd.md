# PRD: Docs and routing replay for the node profiles

Status: APPROVED (operator standing approval, 2026-12-18, brief section 13)

## User Stories

### US-001: The public docs match the node verbs

**Description:** As an operator, I want the lifecycle docs to describe the merged node verbs so that each documented command works as written.

**Acceptance Criteria:**

- [ ] `docs/lifecycle-commands.md` has a `## Profiles` section for `base`, `hand`, and `brain`, and no `## Tiers` section. No tracked file outside `.agro/tasks/` links to `#tiers`.
- [ ] The section states which profile has sshd, the `agro` CLI, and the Docker socket. It states that `hand` is the default docker profile.
- [ ] The docker `create` usage names `--profile base|hand|brain`, `--cpus`, `--memory`, `--volume`, and `--harness`. The docker `fork` usage names `--spec`, `--cpus`, and `--memory`.
- [ ] Each brain create example uses `--profile brain`. The doc names `--docker-socket` on `create` only as a one-release alias. `recreate <hand> --docker-socket` stays the graduation command.
- [ ] The doc states that a brain create runs the workspace step and the harness step, that the default harness is `claude`, and that a failed step keeps the brain and exits 1.
- [ ] The `--spec` table shows `n2`, `n4`, `n8`, `n16`, `n32`, and `n64` with the CPUs and the memory of `SIZES` in `docker-provider.ts`. The default is `n4`. No text says that `nN` means N CPUs.
- [ ] The list section names the columns `NAME`, `PROVIDER`, `PROFILE`, `SIZE`, and `STATUS`, the `-` rule, the container-limit form of `SIZE`, and the `--json` keys `profile`, `size`, and `desc`. `grep -n 'DESC' docs/lifecycle-commands.md` prints no line.
- [ ] The doc states the destroy rules of a brain: the typed name, `--yes`, the refusal without a terminal, and `--keep-volume`. No text says that `agro node destroy` refuses a brain on the host.
- [ ] The doc states that only the host creates, recreates, or destroys a brain, and that the host recreates a hand of either mode.
- [ ] The doc states that `shell` and `exec` reach a base through `docker exec`, and that `fetch`, `update`, `--project`, and `--clone` refuse a base.
- [ ] `docs/deployment-prebuilt-image.md` says "the profile" in the banner row, names the printed line `profile: base`, and links to `lifecycle-commands.md#profiles`.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]`, `### Changed`, of 250 characters or less, with the issue link.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` reports no finding on a line that this story adds.

### US-002: The /agro skill matches the node verbs

**Description:** As an agent, I want the `/agro` skill to name the real columns and the brain risk so that I never destroy a brain accidentally.

**Acceptance Criteria:**

- [ ] The node selection step of `SKILL.md` names the five columns and reads `desc` from `agro node list --json`. `grep -rn 'DESC' .agro/skills/agro` prints no line.
- [ ] The cleanup step of `references/node.md` warns that `--yes` skips the typed name of a brain, and that the destroy then deletes the brain home volume.
- [ ] The cleanup step permits `--yes` on a docker node only when `agro node list` shows the profile `base` or `hand`. For a brain, the operator runs the destroy on the host without `--yes`.
- [ ] `SKILL.md` describes `base`, `hand`, and `brain` as current docker profiles. It states that an agent uses a profile, a column, or a size only when installed help shows it.
- [ ] The default route does not change: the default never creates a node, and an agent creates a base only on operator request.
- [ ] The skill keeps the `app` and `domain` verbs marked Proposed.
- [ ] The frontmatter of `SKILL.md` is byte-identical to `origin/development`. `SKILL.md` has 120 lines or less.
- [ ] `agro-skill.test.ts` pins the five columns, the `desc` key, the brain warning, and the host-only rule. Each new assertion fails on the old skill text.
- [ ] `npx vitest run .agro/scripts/__tests__/agro-skill.test.ts .agro/scripts/__tests__/skill-triggers.test.ts` exits 0.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md` exits 0.

### US-003: The final text is checked and frozen

**Description:** As an operator, I want every edit finished before the paid run so that one replay is enough.

**Acceptance Criteria:**

- [ ] `evidence/manual-review.md` holds a transcript of the built CLI: `node --help`, `node list --provider docker`, the same list with `--json`, and one refusal that runs no change. The transcript agrees with the docs and the skill.
- [ ] The story creates no node and changes no node.
- [ ] One code review of the diff `origin/development...HEAD` finished before the freeze. Each finding has a repair or a recorded reason.
- [ ] `evidence/freeze.md` holds the SHA-256 of the nine `instructionFiles` and of both `cases.json` files. Both `cases.json` files equal `origin/development`.
- [ ] `evidence/replay/replay.mts` differs from the E10 driver only in the evidence path and the handle prefix.

### US-004: One routing replay records the new decisions

**Description:** As an operator, I want one capped replay against the frozen text so that the routing evidence matches the shipped skill.

**Acceptance Criteria:**

- [ ] The run uses the frozen bytes, the model `claude-opus-5-5`, and the 17 cases R1 to R17, each one time.
- [ ] The total cost is 12 USD or less. Before each part, the advisor stops when the sum plus the case count of the part times the largest case cost is 12 USD or more.
- [ ] At the first mismatch, the run stops, the task sets `blocked`, and no second paid run starts.
- [ ] The driver step `build` writes `decisions.json`. No hand edit changes a hash or a decision.
- [ ] `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.
- [ ] `evidence/replay.md` records the commit, the CLI version, the cost of each case, the total cost, and each result.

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

- [ ] `pnpm typecheck` and `pnpm build:harness` exit 0.
- [ ] `npx vitest run` has no failure outside `evidence/baseline.md`.
- [ ] `git diff --name-only origin/development` prints only the task folder, `CHANGELOG.md`, the two docs pages, the two skill files, `agro-skill.test.ts`, and `decisions.json`.
- [ ] The task made one paid run with a total cost of 12 USD or less.

## Lessons

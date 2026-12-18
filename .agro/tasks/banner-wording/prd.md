# PRD: docker node banner wording (E8)

Status: APPROVED (operator, 2026-12-18)

Source: `.agro/tasks/graduation-walkthrough/spec-agro.md`, decisions 1, 5, and 7, and the E8 row of "Delta as epics".

## User Stories

### US-001: Print the profile names and the `agro node` steps in the banner

**Description:** As an operator, I want the docker login banner to name the profile and the `agro node` verbs so that the banner matches the CLI.

**Acceptance Criteria:**

- [ ] The banner prints the line `profile: base` where it printed `tier: sandbox`. A unit test asserts each of the four node cases of `.agro/scripts/__tests__/tier-banner.test.ts`.
- [ ] The banner prints `profile: hand` and `profile: brain` for a hand and a brain. No banner line starts with `tier:`. A unit test asserts both.
- [ ] No next-step line of `.devcontainer/mifunetu/tier-banner.sh` contains `agro hands`. `git grep -n "agro hands" -- .devcontainer/mifunetu/tier-banner.sh` exits 1.
- [ ] A brain prints `next: agro node create --provider docker --name <hand>`. A unit test asserts the line.
- [ ] A base with `agro` prints `next: agro node create --provider docker --name <name> (on the brain)`. A unit test asserts the line.
- [ ] A hand with a workspace and a harness prints `next: agro node recreate <name> --docker-socket (on the brain)`. A unit test asserts the line for the hand `alpha`. (Amended on 2026-12-18 after the review: the operator chose option A.)
- [ ] A base without `agro` prints the current install step: `npm i -g @mifune/agro`, or `curl -fsSL https://mifune.dev/install.sh | sh` without `node`. A unit test asserts both lines.
- [ ] A node with `/etc/agro/sandbox` still prints nothing, and a non-interactive shell still prints nothing. The existing tests pass.
- [ ] `shellcheck .devcontainer/mifunetu/tier-banner.sh` exits 0.
- [ ] The tests of `.agro/scripts/__tests__/tier-banner.test.ts` and `.agro/scripts/__tests__/mifunetu-image.test.ts` pass.

### US-002: Apply decision 5 to the glossary and the changelog

**Description:** As an operator, I want the `AGENTS.md` glossary to name the profiles so that each agent uses one vocabulary.

**Acceptance Criteria:**

- [ ] The `AGENTS.md` glossary defines **profile** as `base`, `hand`, or `brain`, and defines **base** as a node with no `agro` and no Docker socket. The **sandbox** entry keeps its meaning: the project container of `.devcontainer/`.
- [ ] The **hand** and **brain** entries name the profile, and use the verb noun `agro node`.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh AGENTS.md` reports no finding in the changed lines.
- [ ] `CHANGELOG.md` has one `### Changed` entry under `## [Unreleased]` that names the banner profile names and the `agro node` steps, in at most 250 characters, with a link to the issue.

### US-003: Capture the manual review evidence

**Description:** As a reviewer, I want a banner transcript for each node case so that I can check the wording without a new image.

**Acceptance Criteria:**

- [ ] The transcript runs the banner with `sh -ic` against a new temp root (`MIFUNETU_ROOT`) and a new temp `HOME` for a base without `agro`, a base with `agro`, a hand, and a brain. The run sets each environment value inline on the command.
- [ ] The transcript records the four banners and one node with `/etc/agro/sandbox` that prints nothing.
- [ ] The transcript deletes each temp path that it creates, and touches no node and no container.
- [ ] The transcript is in `.agro/tasks/banner-wording/evidence/manual-review.md`.

## Summary

Verified current state, at `6a45682d` on `development`:

- `.devcontainer/mifunetu/tier-banner.sh` prints four lines: `name:`, `tier:`, `volume:`, and `next:` (`:48`). It prints nothing when `/etc/agro/sandbox` exists (`:4`) and in a non-interactive shell (`:51-53`).
- The tier is `sandbox` without `agro` (`:26`), `brain` with the Docker socket (`:33`), `hand` with the agro sshd file on the network `agro-hands` (`:36`), and `sandbox` in each other case (`:39`).
- The next-step lines name `agro hands create` (`:34`, `:40`) and `agro hands recreate $name --docker-socket (on the brain)` (`:37`).
- `.devcontainer/Dockerfile:93` copies the script to `/etc/profile.d/mifunetu-tier.sh`. `.agro/scripts/__tests__/mifunetu-image.test.ts:68-70` pins that copy. `.agro/scripts/__tests__/tier-banner.test.ts` pins each banner.
- `recreate` accepts `--docker-socket` and no `--profile` (`hands.ts:225`). E4 adds `recreate --profile`, and the operator deferred E4.
- Decision 7 makes brain authority host only. E7 adds the refusal inside a brain.
- The `AGENTS.md` glossary (`:100-104`) defines **sandbox**, **brain**, and **hand**, and no **base** or **profile**.

Selected approach: change the words of the banner and its tests. Keep the file name, the copy path, and the detection rules.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.devcontainer/mifunetu/tier-banner.sh` | `mifunetu_tier_banner` | Banner text |
| `.agro/scripts/__tests__/tier-banner.test.ts` | `lines`, each case | Banner contract |
| `AGENTS.md` | glossary | Vocabulary of decision 5 |
| `CHANGELOG.md` | `## [Unreleased]` | User-visible change |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| Docker login banner | Changed | `sandbox` becomes `base`; the steps name `agro node` |
| `AGENTS.md` glossary | Changed | Adds **profile** and **base** |

## Storage

N/A. The banner reads files and prints text. It stores nothing.

## Architectural Decisions

- The detection rules of the banner do not change. Only the printed words change.
- The banner text is the contract. `tier-banner.test.ts` is its source of truth.
- The next step of a hand names a command that parses today. A command of the deferred E4 does not appear.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/tier-banner.test.ts` | each node case, the marker case, the non-interactive case | US-001 |
| `.agro/scripts/__tests__/mifunetu-image.test.ts` | the banner copy | US-001 |

## Design Principles

- One vocabulary: the banner, the CLI, and the glossary name the same profiles (decisions 1 and 5).
- A banner step names a command that runs today.
- No new detection logic; E6 owns the profile of an unlabeled node.

## Out of Scope

- A rename of `tier-banner.sh` or of `/etc/profile.d/mifunetu-tier.sh`.
- `docs/deployment-prebuilt-image.md:42`, which names "the tier": the docs task (row 6a of `closeout-recommendation.md`).
- The login user `mifunetu` (decision 22, E11, cut).
- A new image build. The banner reaches docker nodes with the next image release.

## Open Questions

None. The operator decided each question on 2026-12-18:

1. The second banner line uses the key `profile:`. No code reads the banner line outside the banner tests.
2. The graduation step of a hand names `--docker-socket`, which `recreate` parses today. The step changes to `--profile brain` when E4 lands.
3. The graduation step runs `(on the brain)`. The operator first chose `(on the host)`. The review then showed that `recreate` from the host refuses a hand that a brain in container mode created (`docker-provider.ts:665-671`). On 2026-12-18 the operator chose option A: keep `(on the brain)`. When E7 adds the host-only rule of decision 7, E7 also updates this banner step.
4. A base without `agro` keeps the current install step.
5. E8 changes the `AGENTS.md` glossary (US-002). The docs task after E7 changes `docs/deployment-prebuilt-image.md:42`.

## Acceptance Criteria

- [ ] The banner prints `base`, `hand`, or `brain`, and each next step names `agro node` or an install step.
- [ ] The banner detection rules and the silent cases do not change.
- [ ] The `AGENTS.md` glossary defines **profile** and **base**.
- [ ] `pnpm typecheck` exits 0, `pnpm build` exits 0, and `npx vitest run` fails only on the failures of `evidence/baseline.md`.
- [ ] `.agro/tasks/banner-wording/evidence/manual-review.md` exists.

## Lessons

1. Claim: the advisor's Q3 recommendation named a command that fails today. Evidence: the banner prints the graduation step only for a hand on `agro-hands`, which a brain in container mode creates. `recreate` from the host refuses that hand with `hand <name> was created by a brain in container mode; run this verb from a brain in container mode` (`docker-provider.ts:665-671`). The review of `8bdae713` found it (finding 2). The operator chose option A on 2026-12-18. Repair: `482b9921` returns the step to `(on the brain)`. Outcome: fixed in this PR; E7 updates the step when it adds the host-only rule (`closeout-recommendation.md`, row 5).
2. Claim: the review reported that the create steps say `(on the brain)` while the graduation step said `(on the host)` (finding 1). Evidence: decision 7 limits only the creation of a brain to the host. The creation of a hand or a base from a brain stays valid. Outcome: dropped, because the steps do not contradict decision 7.
3. Claim: the review reported a gap between the glossary and the banner (finding 3). The glossary defines a base as a node with no `agro`. The banner prints `profile: base` for a node with `agro` off `agro-hands`. Evidence: the glossary follows the profiles of the spec. The banner fallback is detection that E8 keeps unchanged by design, and E6 owns the profile of an unlabeled node. Outcome: dropped, because the glossary is correct and the detection is out of scope.
4. Claim: the US-001 worker broke a dispatch rule. Evidence: the worker changed `tier-banner.test.ts` first with `sed -i`, not with the Edit tool. No guard blocked the command, and the change is in an owned path. Outcome: dropped as a disclosed rule break; later edits used the Edit tool.
5. Claim: the CC Safety Net denied one command of the US-002 worker. Evidence: the command ran `ste-check.sh` through a path variable, and the guard named a literal command string as the remedy. The worker reran the command with a literal path. Outcome: dropped, because the worker used the named remedy.
6. Claim: the repair commit has no second review. Evidence: the review ran once, on `8bdae713`. The operator ordered no second review on 2026-12-18. The advisor wrote `reviewed` as `482b9921`, the repair commit, and recorded the order in `prd.json`. The repair changes one banner line and one test line. Outcome: dropped, by operator order.
7. Claim: the manual review transcript shows the old graduation step. Evidence: US-003 ran at `9c5a58b4`, before the repair, and recorded `(on the host)` as observed. The unit test pins `(on the brain)` on the head. Outcome: dropped, because the transcript records an observed run and the test covers the repair.

# PRD: Point the /agro skill at the owner of each other verb and align the hashed docs

Status: DRAFT

## User Stories

### US-001: Cut the app and domain verbs from /agro and add the Other verbs table

**Description:** As an agent, I want the `/agro` skill to name only real verbs and the owner of each other verb.

**Acceptance Criteria:**

- [ ] The `description` of `.agro/skills/agro/SKILL.md` names no `agro app` and no `agro domain`, and names no proposed verb.
- [ ] `.agro/skills/agro/SKILL.md` has no `## Proposed verbs` section.
- [ ] `.agro/skills/agro/SKILL.md` has one `## Other verbs` table. Each live top-level verb outside `node` has one row: `auth`, `config`, `secret`, `langfuse`, `self-upgrade` (alias `update`), `vendor`, `restart`, `compose`, `egress`, `workspace`, `harness`, `tool`, `gateway`, `escalate`, and `clipboard`. Each row names one owner: a `docs/` page or a skill. One more row states that each retired verb refuses and names its replacement.
- [ ] Each owner path in the table resolves in the repository.
- [ ] The change adds no file under `.agro/skills/agro/references/` except the four files of US-003 (brief § 46).
- [ ] `.agro/skills/validate-agro/references/providers.md` line 69 states that `console_exec` uses the SSH destination from `agro node create --json`. The line states that the console login user comes from the console `loginUser` field: `mifune` on console 1.30.0 with `features.mifuneLoginUser`. The line names no fixed `sandbox` user.
- [ ] Each NEEDS-IMAGE next step in `docs/lifecycle-commands.md` shows the text that the CLI prints after #1860. `grep -n 'NEEDS-IMAGE\|next.*node recreate' docs/lifecycle-commands.md` shows no next step that names `node recreate` as the remedy, and no "change the baselayer" row maps to `node recreate`.
- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` `### Changed` that links this PR.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/agro-skill.test.ts .agro/scripts/__tests__/validate-agro-skill.test.ts .agro/cli/src/__tests__/docs-reference.test.ts .agro/cli/src/__tests__/docs.test.ts` exits 0.

### US-002: Stop the claim that node recreate gives a new image

**Description:** As an operator, I want each CLI message and doc to state that `agro node recreate` keeps the image. Then I replace the node to get a new image.

**Acceptance Criteria:**

- [ ] `agro sandbox upgrade` prints that AGRO retired the verb and that `agro node recreate <name>` keeps the image of the node. The message names the brain route of #1860: `agro update --version <target>` on the host, then `agro node destroy <name> --keep-volume`, then `agro node create --provider docker --name <name> --profile brain --volume <volume>` (`.agro/cli/src/retired-verbs.ts:15`).
- [ ] The retired-verbs table has no row that maps "change the baselayer" to `agro node recreate <name>` (`.agro/cli/src/retired-verbs.ts:21`).
- [ ] The image-CLI hint at `.agro/cli/src/lib/execution/runner.ts:69` ends after the `node create` command and names no `node recreate`. The brain `node destroy` in that hint and in `agro config --help` (`.agro/cli/src/cli.ts:170`) carries `--provider docker --keep-volume`.
- [ ] `agro config --help` (`.agro/cli/src/cli.ts:169`), `docs/configuration.md:53`, and `docs/quickstart.md:149` state that `agro node recreate <name>` applies a config or secret change and keeps the image of the node.
- [ ] `.agro/scripts/provision-python.sh:79` names no `agro node recreate` as the way to change the baselayer.
- [ ] `git grep -n -A1 'baselayer' -- .agro/cli/src .agro/scripts docs ':!*__tests__*'` prints no line that pairs the baselayer with `node recreate`.
- [ ] `pnpm exec vitest run .agro/cli/src/__tests__/retired-verbs.test.ts .agro/cli/src/__tests__/execution-target.test.ts .agro/scripts/__tests__/provision-python.test.ts .agro/cli/src/__tests__/cli-first-help.test.ts` exits 0.

### US-003: Cover tool, harness, gateway, and workspace in /agro

**Description:** As an agent, I want `/agro` to route the `tool`, `harness`, `gateway`, and `workspace` verbs. Then I choose each verb and where it runs from one skill.

**Acceptance Criteria:**

- [ ] `.agro/skills/agro/references/tool.md`, `harness.md`, `gateway.md`, and `workspace.md` exist. Each file names the live subcommands of its verb, when to use the verb, and where the verb runs: host, sandbox, or both.
- [ ] Each subcommand in each file matches the CLI source and `agro <verb> --help` at the branch head. The worker records each `--help` output in the commit report.
- [ ] Each file links the owning `docs/` page for flag detail and copies no flag table from it.
- [ ] `.agro/skills/agro/SKILL.md` routes each of the four files. The description and the TRIGGER text name the four verbs. The Do NOT text names no `agro tool` and no `agro harness`.
- [ ] The § Other verbs rows of `tool`, `harness`, `gateway`, and `workspace` link the new files. Each other row keeps its pointer.
- [ ] `instructionFiles` in `.agro/scripts/__tests__/helpers/sandbox-routing.ts` lists the four new files, so that the routing hash covers them.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/agro-skill.test.ts .agro/cli/src/__tests__/docs-reference.test.ts` exits 0.

### US-004: Routing replay

**Description:** As the advisor, I want one replay of the routing cases on the frozen text so that `decisions.json` matches the changed hashed files.

**Acceptance Criteria:**

- [ ] If no hashed routing file changes, the story records that no replay ran.
- [ ] Before the paid run, the advisor estimates the replay cost from the frozen instruction bytes and the cost of the last replay. If the estimate is more than 13 USD, the advisor sets `blocked` with the estimate and runs nothing.
- [ ] Otherwise, the advisor runs one replay on `claude-opus-5-5` at 13 USD or less. All 17 cases match, and the driver rebuilds `fixtures/sandbox-routing/decisions.json`.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.

### US-005: Capture the manual review transcript

**Description:** As a reviewer, I want a transcript of the new skill sections and the routing test so that I can check the change.

**Acceptance Criteria:**

- [ ] `.agro/tasks/agro-skill-other-verbs/evidence/manual-review.md` holds the `## Other verbs` table, the new skill description, and the output of `sandbox-routing.test.ts` with exit status 0.

## Summary

Verified at origin/development fe462e15 and brief § 40 and § 41:

- The `/agro` description and § Proposed verbs name `agro app create`, `agro domain add`, and `agro app promote`. The CLI has no `app` and no `domain` command, and no epic owns them. The close-out cut W8a steps 6 to 8 for that reason.
- The skill routes only `node`. The § 40 coverage table maps each other verb to an owner page or skill.
- `providers.md:69` names `sandbox@<ip>`. #1859 left `providers.md` unchanged, because the file is a hashed routing file.
- `docs/lifecycle-commands.md:428-434` and `:818-820` show `next ... node recreate`. #1860 changes the CLI text and leaves the hashed doc to this PR.
- `decisions.json` lists 9 hashed files, including `.agro/skills/agro/SKILL.md`, `providers.md`, and `docs/lifecycle-commands.md`. A byte change in one of them fails `sandbox-routing.test.ts` until a replay rebuilds the fixture.

- `retired-verbs.ts:15,21`, `runner.ts:69`, `cli.ts:169`, `docs/configuration.md:53`, `docs/quickstart.md:149`, and `provision-python.sh:79` name `node recreate` as the way to change the baselayer or to apply any change. `agro node recreate` keeps the image (#1814). Brief § 42.2 folds these lines into this PR. `provision-python.sh:79` has the same defect.

The approach puts every hashed edit of § 41 into one PR, so that one replay covers all of them.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/agro/SKILL.md` | description, § Proposed verbs, new § Other verbs | Skill routing text |
| `.agro/skills/validate-agro/references/providers.md` | line 69 | Console adapter prose |
| `docs/lifecycle-commands.md` | lines 428-434, 818-820 | NEEDS-IMAGE next step |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` | provenance, decisions | Replay record |
| `.agro/tasks/agro-skill-other-verbs/evidence/replay/` | driver and results | Replay evidence |
| `.agro/cli/src/retired-verbs.ts` | `sandbox upgrade` door, retired table | Removed-verb messages |
| `.agro/cli/src/lib/execution/runner.ts` | image-CLI hint, line 69 | Move hint |
| `.agro/cli/src/cli.ts` | config help, line 169 | Config help |
| `docs/configuration.md`, `docs/quickstart.md` | lines 53 and 149 | Config docs |
| `.agro/scripts/provision-python.sh` | uv hint, line 79 | Boot error hint |
| `CHANGELOG.md` | `## [Unreleased]` | Changed entry |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `/agro` skill | text | No proposed verbs; new pointer table |
| `docs/lifecycle-commands.md` | docs | New NEEDS-IMAGE next step |

## Storage

N/A: the change edits text and the replay fixture.

## Architectural Decisions

The skill points to each owner and copies no reference text. The website spec keeps the app and domain verbs as deferred (brief § 40).

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/agro-skill.test.ts` | existing cases | The skill keeps its required text |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | observed replay | The fixture matches the hashed files |
| `.agro/cli/src/__tests__/retired-verbs.test.ts` | `UPGRADE_DOOR`, retired table | No recreate as a baselayer change |
| `.agro/cli/src/__tests__/execution-target.test.ts` | image-CLI hint | No trailing `node recreate` |
| `.agro/scripts/__tests__/provision-python.test.ts` | uv hint | No recreate as a baselayer change |

## Design Principles

The task keeps one source of truth for each verb and adds no reference file.

## Out of Scope

New `agro app` or `agro domain` verbs, reference files for verbs other than `tool`, `harness`, `gateway`, and `workspace`, and changes to the routing cases.

## Open Questions

None

## Acceptance Criteria

- [ ] Each story passes.
- [ ] `pnpm run typecheck`, `pnpm run build:harness`, and `pnpm test` exit 0, except the baseline failures in `evidence/baseline.md`.
- [ ] At most two replays run, each at 13 USD or less. The operator approved the second replay as option A (brief § 48).

## Lessons

- Claim: review pass 1 found that the registry sandbox destroy in the move hints carried `--provider docker`. Evidence: `lifecycle.ts` sends a destroy with an explicit provider past `registeredSandbox`. Outcome: fixed in this PR (US-002 repair 1, 936b0609).
- Claim: review pass 2 found that the `sandbox upgrade` refusal had no registry line and that the image hints listed a partial route. Evidence: `retired-verbs.ts` and `runner.ts` at 8dcae00c. Outcome: fixed in this PR (US-002 repair 2, 67118865).
- Claim: review pass 3 found that `gateway.md` said `agro gateway <hermes|openclaw>` starts the session. Evidence: `gateway.sh:533-538` prints the setup steps and exits 0 without `--attach`. Outcome: fixed in this PR (US-003 repair 1, a9a00a90).
- Claim: review pass 3 found that `tool.md` said `--host` selects the host while a sandbox runs. Evidence: `tool.ts:504` honors `--host` with a reachable sandbox only for a host-only tool. Outcome: fixed in this PR (a9a00a90).
- Claim: review pass 3 found that `tool.md` and `harness.md` said install falls back to the host when no sandbox is reachable. Evidence: `tool.ts:384-390` and `harness.ts:474-482` refuse a non-interactive install without `--host`. Outcome: fixed in this PR (a9a00a90).
- Claim: review pass 3 found that the image hints said `agro update` prints the replace route. Evidence: `self-upgrade.ts:343-358` prints the routes only when the target contract is newer than the node contract. Outcome: fixed in this PR (US-002 repair 3, c8c34374, approved over the round cap in brief § 48.2).
- Claim: the pre-freeze re-review found five more false lines in the reference files. The lines covered root tools, `pi` session flags, the on-demand harness, `t3-mobile enable`, and `workspace list`. Evidence: `tool.ts:568-575`, `gateway.sh:520-524`, `harness.ts:484-487`, `t3-mobile.ts:90-96`, and `host-workspace.ts:110-118`. Outcome: fixed in this PR (US-003 repair 2, e68f5eb4).
- Claim: the pre-freeze re-review found two routes to a new image that skip the host CLI update. The routes are the docker brain route and the registry move. Evidence: `lib/version.ts:19-24` takes the brain image from the CLI version. Outcome: fixed in this PR (8df03350 in US-002 round 3, and 2762fee7 in `docs/lifecycle-commands.md`).
- Claim: the `agro node update` next line for a docker brain goes to destroy and create without `agro update --version <target>` on the host. Evidence: `hands.ts:323-327` and `docs/lifecycle-commands.md:829`. `hands.ts` is outside this PR. Outcome: proposed as an issue to the operator.
- Claim: the review of the fix commits found no finding. Evidence: review of e68f5eb4, 8df03350, and 2762fee7 against the source. Outcome: dropped, because nothing needs a fix.
- Claim: the fixes to the hashed files needed a second paid replay. Evidence: replay 1 cost 12.5743 USD and replay 2 cost 12.1674 USD, each below the 13 USD cap, 24.7417 USD in total (`evidence/replay.md`). Outcome: dropped, because the operator approved the cost. A review pass before the first freeze that checks each sentence in the hashed files against the source avoids a second replay.
- Claim: the guard blocked `node -e` commands and checks that used shell variables for paths. Evidence: four blocks, two in the advisor session and one each in the US-005 and US-004 workers. Outcome: dropped, because each command was rerun with literal values as the guard names.
- Claim: the advisor session ran `cd` into the task worktree three times. The `cd` breaks the rule to keep the session at the harness root. Evidence: the session returned to `/home/sandbox/harness` after each command, and no command ran from the wrong directory. Outcome: dropped, because the slip had no effect. The advisor uses subshells for cwd-bound commands.
- Claim: `bundle-identity` standalone clipboard failed in the full suite. Evidence: port 3500 is busy, as `evidence/baseline.md` records. Outcome: dropped, because the failure is a baseline flake.

# Advisor brief: tiered-nodes Phase 1

Read `brief.md` first after a compaction. Then read the files in § Resume.

## Contract

- Plan: `.agro/tasks/tiered-nodes/prd.md`. Tracker: `.agro/tasks/tiered-nodes/prd.json`.
- Issue: #1752. Draft PR: #1753, `FROM feat/1752-tiered-nodes TO development`, on mifunedev/agro.
- Task checkout: `/home/sandbox/harness/.worktrees/feat/1752-tiered-nodes`, branch `feat/1752-tiered-nodes`. Run every command here.
- Scope: Phase 1 only (US-001 to US-006). Phase 2 (`phase-2-tier-model.md`) is context only. No merge. No release. Do not touch the unrelated PRs #1711, #1712, #1713, #1705, #1672, #1666, #1657.
- Role: you are the advisor. A bounded worker makes every tracked edit. You run each gate yourself. You alone write `prd.json`, `prd.md` `## Lessons`, the PR body, and this file.

## Story state

| Story | State | Commit |
|---|---|---|
| US-001 Probe | accepted; criterion 7 not measured (operator decision) | `efbe9c73` |
| US-002 Pinned, verified hand install | accepted after 1 repair round | `744fbc77` |
| US-003 Staged `agro update` | accepted, round 0 | `bf504e2e` |
| US-004 `agro hands update` | accepted, round 0. The sandbox-routing test fails on a stale hash of `.agro/skills/hands/SKILL.md`. US-005 owns that replay | `c781cb82` |
| US-005 Docs and changelog | accepted, round 0. One replay cost 9.24 USD, and all 17 cases matched. Any later edit to a hashed file needs a new replay inside the same 15 USD cap: 5.76 USD remain | `d3a72a41` |
| US-006 Manual review | accepted, round 0. The worker removed the container. The volume `agro-hand-tiered-nodes-review` stays | `d1e5a46c` |

### Review state

- The review ran on PR #1753 and returned R1 to R8.
- The advisor reopened US-002 (round 2) for R2 and US-003 (round 1) for R4, R5, R6, and F2. Both were accepted again, at `fec947f1` and `37a03e20`. CI passed on `2762e68f`.
- The advisor dropped R3, R7, and R8, with reasons in the `blocked` field of `prd.json`.
- R1 and the docs drift needed a second paid replay over the 15 USD cap. OPERATOR DECISION (relayed by the supervisor): option A. New total replay cap: 21.24 USD (9.24 spent + 12 for the second replay). At most one single-case rerun inside the cap. Over the cap: stop, set `blocked`, report. `prd.json` `reviewNotes` records the decision.
- US-003 reopened (round 2) and US-005 reopened (round 1). One worker ("R1 fix, docs sync, replay") runs three parts: R1 code fix with red-first tests (checkout symlink, npm-global), docs sync, replay in `evidence/replay-2/` with `evidence/replay-2.md`. The worker commits and does not push.
- DONE: US-003 re-accepted at `bf5c11bc` (R1) and `2311280c` (help text). US-005 re-accepted at `0487b673`. Replay 2 cost 9.2968 USD, 17/17 matched, no rerun. Task replay total 18.5412 of 21.24 USD. `reviewed` = `2311280cca2a0c603576a28ba203b70cb2376e6a`. Next: Close (Lessons, PR body, `## Manual review`), push, CI green on the head SHA, `gh pr ready`. No merge.
- (historical) To accept: `git show --stat` each commit (owned paths only, no comments); read the red run; run the gates; confirm `grep -n mifunetu-contract docs/lifecycle-commands.md` shows no trigger text; `jq` sum of `replay-2/R*.json` ≤ 12; sandbox-routing test exit 0. Then write `passes`, `commit`, `notes` with the actual cost, write `reviewed`, extend Lessons with R1-R8 and the replay decision, then Close, push, CI, ready.

### Open findings for the review step

- F1 (decision for the supervisor): the NEEDS-IMAGE next step `agro hands recreate <name>` does not fix the refusal. `recreate` reuses the image of the old container (`docker-provider.ts:886`), so the node contract stays the same. On a brain, `<name>` names a sandbox, not a hand. The text is the approved mock in `prd.md`. A change to the text also changes `docs/lifecycle-commands.md`, a hashed file.
- F2 (small, in scope): the top-level `agro --help` does not list `hands update`. Fix it as a review repair of US-004.
- F3 (plan defect): US-002 criterion 1 names `agro shell <name> -- agro --version`. `agro shell` takes no command on this branch. The US-006 transcript proves the same fact through `docker exec`.
- F4 (gap in the DONE list): the supervisor DONE list asks for `agro update` on a brain. The transcript ran on a hand, because the approved resources hold only the hand. The `/opt/agro` brain case has a unit test only. The published 0.49.0 updater cannot use the staged layout, so `agro hands update` succeeds only after a release ships this code.
- F5 (noise): each run of the branch updater on the hand prints `/etc/agro/sandbox is missing … Upgrade the sandbox image.`

### US-003, accepted

The advisor accepted US-003 at `bf504e2e`. No worker runs. The text below records the design and the acceptance steps for reference.

- Worker facts from the US-003 report:
  - The staged path also runs on `--rollback`.
  - The standalone path refuses `--version`.
  - Rollback keeps `provenance` and reads `integrity` and the contract from the rolled-back version.
  - A dry run checks both contracts, so a dry run also shows NEEDS-IMAGE.
  - The refusal is `agro update: NEEDS-IMAGE: agro <v> needs baselayer contract <n>; this node runs <m>; nothing changed`, then `next (on the host): agro hands recreate <name>`. US-004 parses this text from the hand.
  - The worker kept no record of a failing test run before the implementation. Queue this for Lessons.
- Worker: one general-purpose subagent, described as "US-003 staged agro update". It reported through its task notification and did not push.
- Owned paths: `.agro/cli/src/commands/self-upgrade.ts`, `.agro/cli/src/__tests__/self-upgrade.test.ts`, `.agro/cli/src/lib/install-kind.ts`, `.agro/cli/src/lib/install-set.ts`, `.agro/cli/src/lib/__tests__/install-set.test.ts`, `.agro/cli/src/cli.ts`, `.agro/cli/package.json`, `.devcontainer/Dockerfile`, `.agro/scripts/__tests__/mifunetu-image.test.ts`.
- Criteria: the 16 criteria of US-003 in `prd.json` (15 from `prd.md` plus "Typecheck passes"). The output must match the mocks in `prd.md` exactly.
- Advisor design given to the worker:
  - Resolve all paths from the home directory through an injectable dependency. Never hard-code `/home/sandbox`.
  - Use the staged path when `~/.agro/install-set.json` exists, or the CLI runs from `/opt/agro/`, or `/etc/mifunetu-contract` exists. Otherwise keep the old npm-global and standalone paths.
  - Check the contract first: `npm view @mifune/agro@<v> agro.baselayerContract` (empty means 1). The node contract comes from `/etc/mifunetu-contract` (missing means 1). Refuse with NEEDS-IMAGE before any download. Use `SANDBOX_NAME` for `<name>`, or the literal `<name>` when it is unset.
  - Stage with `npm i --prefix ~/.agro/cli/<v> --save-exact`. Verify with `npm audit signatures` (verified attestation) and the staged `--version`. Swap `current` with one atomic rename. Create `~/.local/bin/agro` when it is missing. Write `install-set.json` through a temp file and a rename. `previous` is null on the first user-space install. Keep only the `version` and `previous` directories.
  - `--rollback` needs a non-null `previous` whose directory exists. `--version` together with `--rollback` is a usage error.
  - `.agro/cli/package.json` gets `"agro": { "baselayerContract": 1 }`. The `mifunetu` stage writes `/etc/mifunetu-contract` with `1`.
- To accept US-003:
  1. Wait for the worker notification.
     - Run `git show --stat <sha>` on the worker commit.
     - Confirm that the commit changes only owned paths.
     - Confirm that the commit adds no explanatory comment.
  2. Run the gates (§ Resume). Expect exit 0 on each.
  3. Run `node .agro/cli/dist/agro.js update --help`. Confirm `--version` and `--rollback`.
  4. Read `self-upgrade.test.ts`. Confirm one case for each criterion, the exact mock text, and a test that asserts no write outside `<home>/.agro` and `<home>/.local/bin`.
  5. If a check fails, set `passes: false`, add 1 to `rounds`, and send a bounded repair. If `rounds` > 2 or a round does not shrink the failure set, set `blocked`.
  6. Write `passes: true`, `commit`, and `notes` (each criterion executed or reasoned).
  7. Commit `prd.json` and `brief.md` with `git add -f`.
  8. Push the task branch.
  9. Update the PR body.
  10. Say "ready to compact" and stop.

### US-004, next

Criteria (verbatim from `prd.md`):

- `agro hands update <hand>` runs `agro update --version <brain version>` on the hand over SSH and prints the old and the new version, as in the mock below.
- A hand that answers NEEDS-IMAGE makes the verb print `agro hands recreate <hand>` as the next step and exit 1.
- If the update on the hand fails, the verb exits 1, prints the hand error, and the hand keeps its old version.
- The verb follows the provider lookup rules of `agro shell <hand>`.
- `HANDS_VERBS` in `.agro/cli/src/command-table.ts` and `.agro/skills/hands/SKILL.md` name `update`.
- `.agro/cli/src/commands/__tests__/hands.test.ts` covers success, NEEDS-IMAGE, failure, and a `--json` caller.
- Typecheck passes (added at conversion).

Owned paths: `.agro/cli/src/commands/hands.ts`, `.agro/cli/src/commands/__tests__/hands.test.ts`, `.agro/cli/src/command-table.ts`, `.agro/skills/hands/SKILL.md`. An edit to `.agro/skills/hands/SKILL.md` changes a sandbox-routing hashed file. US-005 owns the replay (cap 15 USD).

## Invariants

- Do not touch the operator's live `~/.local/bin/agro` symlink (it points to `/home/sandbox/harness/.agro/cli/dist/agro.js`). Do not run `agro update` against the real home of this brain. Do not switch the main checkout `/home/sandbox/harness` off `development`.
- Workers edit files only with the Edit and Write tools. No sed, cat, heredoc, or python splicing of tracked files. Pass this rule to every worker.
- Delete each live resource that you create. Never delete a hand volume. No public tunnel. No cloud provider.
- Do not route around a guard. Use the remedy that the guard names, or set `blocked` and stop. Pass the guard rule to every worker.
- Agents create no GitHub issues. Call the human "operator".
- Remote branch deletion is guard-blocked. Leave it to the operator.

## Decisions

| Decision | Who |
|---|---|
| Phase 1 approved for implementation | operator |
| Step 0 (/grade) skipped: `prd.md` is the approved contract and passes ste-check | advisor |
| Task runs in a worktree: the live CLI points into the main checkout `dist/` | advisor |
| US-001 probe live resources approved (local Docker only) | operator |
| US-001 criterion 7 accepted as NOT MEASURED (option B): the guard refused `curl … \| sh` | operator |
| US-006 pre-approved: one docker hand `tiered-nodes-review` via `agro hands create --provider docker`, local, 0 USD. Run a read-only check first. Destroy the hand after the transcript. Keep its volume | operator |
| `prd.json` records `"issue": 1752`; `branchName` also carries it | supervisor, advisor |
| `install-set.json` `provenance` = `npm view … dist.attestations.provenance.predicateType` | advisor (US-002) |
| US-002 repair round 1: `.agro/scripts/cli-first-install-smoke.sh` joined the US-002 owned paths | advisor |
| Pushes to `.agro/tasks/tiered-nodes` outside the `next.sh` push state accepted as disclosed | operator |

## Plan for US-006 and the DONE items

- The published 0.49.0 package has the old update code. The transcript must run the branch build. Plan: create the hand, then copy the branch bundle `.agro/cli/dist/agro.js` into the hand and run `node <copy> update …` there. Update targets are published versions, for example `--version 0.48.0`, then `--rollback`, then `--version 9.9.9` (a missing version) to show a failed update that keeps the old version.
- NEEDS-IMAGE transcript: no published release declares contract 2. Show the refusal through a real run of the branch CLI with a fake `npm` first on `PATH` that returns `2` for `agro.baselayerContract`. Label the transcript as a fake-npm run. Ask the supervisor if this form is not acceptable.
- The supervisor DONE list says "`agro update` on a brain". Show it on this brain only with a temporary `HOME`, never the real home. If that is not possible, record the gap and ask the supervisor.

## Open deviations and Lessons queue

Copy each item into `prd.md` `## Lessons` at Close. The PR body already holds a draft.

- US-001 criterion 7 is not measured. The guard rule was `analysis.dynamic-shell-source`. Also, `install.sh:59` documents `| bash`, and the criterion says `| sh`. Outcome: dropped (operator decision).
- The advisor pushed `.agro/tasks/tiered-nodes` commits outside the `next.sh` push state. Outcome: dropped (accepted as disclosed).
- US-001 worker disclosures:
  - It pulled anonymously with `DOCKER_CONFIG` set to an empty directory after the credential helper failed. That was not a guard.
  - A guard blocked its read of `~/.docker/config.json`. It did not retry.
  - A guard blocked an `awk` timing form. It used raw `date` stamps instead.
  - A guard blocked an inspect template that exposed environment variables. It narrowed the template.
- US-002 broke `cli-first-install-smoke.sh`. Outcome: fixed in this PR (round 1).
- `install.sh` fails closed against a release with no `agro.js.sha256`. The fnm zip and the Node download that fnm fetches are not checksummed. Outcome: dropped (outside the Phase 1 criteria).
- The US-002 worker removed an `rm -rf` from a scratch command after a guard block. It followed the guard remedy.
- Step 0 skipped. Outcome: dropped.
- The US-003 worker wrote the tests first but kept no record of a failing run. Outcome: dropped (process observation).
- A guard blocked a python heredoc of the US-004 worker. Nothing ran. The worker switched to the Edit tool. Outcome: dropped (disclosed).
- The Stop hook blocked the idle stop at the compaction seam twice. The advisor continued with US-004, because a third block escalates by itself and would cross the communication boundary. Outcome: dropped (disclosed).

## Communication boundary

- Workers report to the advisor only through native worker output.
- The advisor reports in `prd.json`, the PR body, and normal output.
- Neither role sends Herdr messages back to the supervisor. Neither role uses `/escalate`, `/escalate --supervisor`, `AGRO_SUPERVISOR_PANE`, inherited destinations, relays, or Slack. When `next.sh` prints `blocked`, do not run `/escalate`; the brief overrides that step.
- A required decision stays blocked until the supervisor gives direction. The supervisor owns operator escalation.

## Resume

Run these commands in `/home/sandbox/harness/.worktrees/feat/1752-tiered-nodes`:

```bash
bash .agro/skills/delegate/scripts/next.sh --claim
bash .agro/skills/delegate/scripts/next.sh
git log --oneline -8
git status --porcelain
```

Gates (each must exit 0):

```bash
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm test
pnpm run build
bash .agro/skills/ste/scripts/ste-check.sh .agro/tasks/tiered-nodes/prd.md
```

Read these files:

- `.agro/tasks/tiered-nodes/brief.md` (this file)
- `.agro/tasks/tiered-nodes/prd.md` and `.agro/tasks/tiered-nodes/prd.json`
- `.agro/tasks/tiered-nodes/evidence/probe.md` and `.agro/tasks/tiered-nodes/evidence/baseline.md`
- `.agro/skills/delegate/SKILL.md` (§ Waves, § Worker brief, § Acceptance, § Review, § Close)
- `.agro/skills/git/SKILL.md` § Draft PR for a task and § Ready for review
- `gh pr view 1753 --repo mifunedev/agro --json body -q .body` (the draft Lessons)

The PR body source file is `/tmp/claude-1000/s/297812996972/scratchpad/pr-body.md`. If that file is gone, rebuild the body from `gh pr view`.

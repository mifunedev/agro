# Spec: one agro skill replaces /hands

Status: DECIDED. The operator approved the scope and skill decisions 1 to 5 on 2026-12-15 and skill decisions 6 to 8 on 2026-12-17. On 2026-12-17, the operator also accepted ADR #1766 and made decisions D-a to D-f (Operator decisions on 2026-12-17). The work lands inside E10 of `spec-agro.md`. Each citation `file:line` refers to `mifunedev/agro` at `fd4ad46e` (v0.51.2), the pin of `spec-agro.md`. Exception: a citation of `spec-agro*.md` or `brief-agro-skill.md` refers to the file in `.agro/tasks/graduation-walkthrough/` at the same commit as this spec. This spec changes no skill and no CLI code.

## Goal

An agent that runs, chooses, or explains an `agro node`, `agro app`, or `agro domain` command loads one skill: `/agro`. The skill owns the agent guidance for these nouns:

- the node verbs and the profiles `base`, `hand`, and `brain`;
- where work runs: a disposable base for build and test, a hand for the dev server (decision 21);
- `agro node shell`, `agro node exec`, and `agro node fetch`;
- the app and domain verbs, each marked Proposed.

Each other skill that restates a node command points to `/agro`. Each rule has one source.

## Current state

- `/hands` owns host-or-hand selection and the hand verbs (.agro/skills/hands/SKILL.md:3-10). The description lists each `agro hands` verb (SKILL.md:6-7) and routes AGRO validation to `/validate-agro` (SKILL.md:8).
- The `/hands` body has three parts: Shared safety (SKILL.md:16-37), Select a route (SKILL.md:39-72), and Boundaries (SKILL.md:74-82). The file has 82 lines.
- `/hands` has one reference, `references/hands.md`, with 240 lines. Its sections are Choose when, Prerequisites, Execute, Verify, Cleanup, and Failure remedies (references/hands.md:12, 65, 89, 199, 206, 227).
- `/hands` names no profile, no `base`, and no app or domain verb: `git grep -nwE 'profile|base|app|domain' fd4ad46e -- .agro/skills/hands` prints nothing and exits 1. The roles of decision 21 have no skill.
- `/validate-agro` validates AGRO itself (.agro/skills/validate-agro/SKILL.md:4, 19). The skill routes application work and host-or-hand selection to `/hands` (validate-agro/SKILL.md:11-13, 20, 48; validate-agro/references/exedev.md:8).
- `/validate-agro` repeats the `/hands` safety rules (validate-agro/SKILL.md:24-36 against hands/SKILL.md:18-37).
- The validation procedure of `/validate-agro` runs `agro hands` commands: references/providers.md:69, 78, 81, 92, 94, 99-100; references/rationale.md:41, 53; references/validation.md:47, 89, 181, 183, 187; adapters/console.sh:9, 17, 19, 30, 47, 59; checks/agro-rows.sh:56, 96, 99. rationale.md:41, 53, validation.md:89, and agro-rows.sh:56 also pass `--docker-socket`.
- `/validate-agro` names the `hands` skill in references/validation.md:20 and the hands fork credential rule in references/exedev.md:20.
- `/worktrees` restates how `agro hands` finds projects on a brain (.agro/skills/worktrees/SKILL.md:264-266).
- `/delegate` names `agro destroy` and `agro restart` in a worker rule (.agro/skills/delegate/SKILL.md:189-190).
- `/git` quotes `agro harness` in two changelog examples (.agro/skills/git/SKILL.md:130, 136).
- `/t3` owns `agro tool setup t3-mobile` (.agro/skills/t3/SKILL.md:94-127).
- `/agent-browser` installs its own tools with `agro tool install` (.agro/skills/agent-browser/SKILL.md:81, 101).
- `docs/lifecycle-commands.md` links to the `hands` skill (docs/lifecycle-commands.md:25, 695).
- The split of `/sandbox` set the naming rule: "The skill name follows the CLI command that the skill drives" (.agro/tasks/split-sandbox-skill/prd.md:202).
- `.agro/manifest.json` ships `skills/**` to each user project (manifest.json:6). Each skill description costs context in each user session (split-sandbox-skill/prd.md:204).
- `agro update` removes the paths that `retire` lists (manifest.json:19-22; .agro/cli/src/lib/vendor.ts:224-255; .agro/cli/src/commands/update.ts:160).
- Builder rules (.agro/skills/builder/SKILL.md:60-61, 84-85, 99-100; builder/references/skill.md:76-77):
  - Edit the canonical source under `.agro/skills/`.
  - Put the triggers in the frontmatter.
  - Use a lowercase kebab-case name.
  - Keep the description below the listing limit.
  - After a change, run `link-providers.sh --check`.
- The `/hands` test caps the description at 1024 characters and the entrypoint at 120 lines (.agro/scripts/__tests__/hands-skill.test.ts:23, 37).

## Decision

### Options considered

| Option | For | Against |
|---|---|---|
| A. Do nothing. E10 renames the verbs inside `/hands`. | No new path. The routing replay runs once. | After decision 14, the skill name teaches a removed noun. The profiles, the roles, and the app verbs get no skill. `/worktrees` and `/delegate` keep their copies. |
| B. Rename in place to `/node`. | The name matches the CLI noun of decision 6. | `agro app` and `agro domain` are not node verbs (spec-agro-website.md:190-192). "node" also names Node.js, a host prerequisite (AGENTS.md:191). |
| C. Keep the name `/hands` and widen the scope. | No rename. | The name breaks the naming rule (split-sandbox-skill/prd.md:202) after decision 15. A hand is one profile of three. |
| D. A new `/agro` skill replaces `/hands`. | The name follows the binary, and the scope covers three nouns: `node`, `app`, and `domain`. | The bare word "agro" occurs in most tasks in this repository (skill decision 2). The trigger wording must exclude the bare word. |
| E. Fold the guidance into `/validate-agro`. | One skill less. | `/validate-agro` validates AGRO itself, not a user application (validate-agro/SKILL.md:4, 19). The split kept the two apart on purpose. |

### Decisions

In this spec, "decision N" names decision N of `spec-agro.md`, and "skill decision N" names item N below. Status gives the owner of each item.

1. Name (decided): one `/agro` skill (option D) replaces `/hands` inside E10. For nodes, the skill teaches only `agro node` and holds no `agro hands` alias text. Reason: the skill drives the `agro` binary across the nouns `node`, `app`, and `domain`. Option B fails on the app verbs. Option C fails on the naming rule.
2. Trigger (decided): an `agro node`, `agro app`, or `agro domain` command or an AGRO node, not the word AGRO alone. The description says "Do NOT trigger on the word AGRO alone". Reason: the bare word occurs in most tasks in this repository. Measurement: `git grep -liP '(?<![./\w-])agro(?![\w/-])' fd4ad46e -- '.agro/tasks/*/prd.md' | wc -l` prints 95. The pin holds 123 task plans. The pattern matches the word in each case, outside a path or a hyphenated name. Rejected: a trigger on each mention of AGRO, because the skill then loads in most tasks. Skill decision 6 measures the exclusion.
3. Fate of `/hands` (decided): E10 moves the directory with `git mv` to `.agro/skills/agro` (Retirement). After the move, the path `.agro/skills/hands` does not exist, and no pointer skill remains. E10 adds `skills/hands/**` to the `retire` list of `.agro/manifest.json`. Rejected: a `/hands` pointer skill for the alias window. Reasons:
   - Decision 4 keeps `agro hands` as a CLI alias for one release, so that callers of the CLI do not break. Scripts call the CLI. No script calls a skill: `git grep -n 'skills/hands' fd4ad46e -- .agro/scripts .agro/cli/src .agro/hooks .agro/install .devcontainer ':!**/__tests__/**'` prints nothing and exits 1. Only tests read the skill files (inventory).
   - A pointer skill keeps a description in each session of each user project (split-sandbox-skill/prd.md:204), and the pointer competes with `/agro` in routing.
   - During the alias window, the CLI prints the new command on stderr (spec-agro.md:259). The alias end (decision 14) therefore needs no skill edit and no second replay.
4. Relation to `/validate-agro` (decided): the skill keeps its name and its scope. Its duplicated `agro` lines become pointers to `/agro`: its routes and its Shared safety. The two descriptions name each other. Reason: one source for each rule, and the validation procedure stays apart from node guidance. Rejected: option E, because `/validate-agro` validates AGRO itself, not a user application (validate-agro/SKILL.md:4, 19). Rejected: a rename of `/validate-agro`, because its name still states its scope, and a rename adds a second retired path.
5. Replay (decided): the single E10 routing replay covers the change (caps: Routing replay impact and cost). The replay has its own cap of 12 USD, separate from the cap of the trigger eval (D-d). Reason: E10 already re-records the replay for the noun (spec-agro.md:251). Rejected: a separate replay for the skill, because that replay is a second paid run with no new evidence.
6. Trigger eval (decided): one bounded trigger eval for `/agro` runs inside E10 acceptance, after the description is final and before the paid routing replay.
   - Size: the 20 `agro` rows of `fixtures/skill-triggers/cases.json`, 3 times each. After E10, `cases.json` holds 40 rows: 20 `agro` and 20 `validate-agro`. The unchanged runner runs and grades each row (run.mts:18, 79), so it makes 120 calls. The E10 runner is a copy of `run.mts` under `$E10/evidence/trigger-eval/` with three changes: the evidence path `$E10/evidence/trigger-eval` (run.mts:6), a filter of `cases.json` to the rows with `skill` `agro` (run.mts:7-9), and the skill list `['agro']` of the report tables (run.mts:88). The eval makes exactly 60 model calls. Hard cap: 60 calls and 12 USD. No rerun.
   - Method: the method of the split-sandbox eval. Each call is a fresh `claude -p` process with `--no-session-persistence` and the model of the advisor session. The safety flags are `--tools Skill,Read,Glob,Grep`, a `--disallowed-tools` list, `--permission-prompts none`, and `--max-turns 3` (split-sandbox-skill/evidence/trigger-eval/run.mts:10-16, 27, 64; split-sandbox-skill/evidence/trigger-eval.md:11, 18, 21).
   - Trigger rule: a `Skill` tool call with input `agro`. The rule removes one leading `/` (run.mts:54, 59; trigger-eval.md:25).
   - Pass: each should-trigger row has a rate above 0.5. Each near-miss row has a rate below 0.5 (run.mts:83; trigger-eval.md:37). `run.mts grade` writes each row with `pass` and its `calls` to `results.json` (run.mts:79-85). Criterion 8 checks the result.
   - Near-miss rows: the fixture holds 10 positive and 10 near-miss rows for each skill (skill-triggers.test.ts:37-40). At least 3 near-miss rows hold the bare word AGRO, for example "audit the AGRO harness" and "edit AGENTS.md in AGRO". At least 1 is an AGRO validation query. The fixture already holds "Validate a fresh AGRO install on a new exe.dev VM." as the near-miss row `hands-12` (fixtures/skill-triggers/cases.json:80-81).
   - Reason: the static fixture test checks only the schema, the counts, the IDs, the splits, and the required near-miss strings (skill-triggers.test.ts:17-53). Without the eval, the first falsifier has no measurement.
   - Cost: the earlier eval ran 120 calls (split-sandbox-skill/prd.md:123, 282). Its 60 `hands-*` streams sum to 8.50 USD in `total_cost_usd`, about 0.14 USD for each call. All 120 streams sum to 19.35 USD. Measurement: list the streams with `git ls-tree --name-only fd4ad46e .agro/tasks/split-sandbox-skill/evidence/trigger-eval/`. For each `hands-*.jsonl`, run `git show fd4ad46e:<stream>`, take the last `total_cost_usd`, and add the values. The 12 USD cap matches the value of the replay cap (.agro/tasks/tier-model/brief.md:27). The two caps are separate (D-d): the eval cost does not count against the replay cap.
   - A failing row or a reached cap stops E10 before the replay. The worker reports BLOCKED. A second eval needs a new operator decision.
   - Rejected: the static fixture only, because falsifier 1 then has no measurement. Rejected: a 120-call eval over both skills, because it doubles the cost, and the `/validate-agro` description changes only its pointer from `/hands` to `/agro`. The eval runs no `/validate-agro` row. The operator accepted this risk on 2026-12-17 (D-e). Criterion 12 covers the pointers.
7. Fixture names (decided): E10 edits the fixtures before the trigger eval and the replay.
   - Owner `agro-hands` becomes `agro-node` in `cases.json` (lines 12, 17, 22, 27, 47, 52, 57, 82) and `helpers/sandbox-routing.ts:19`. The re-recorded `decisions.json` then names `agro-node` (today lines 48, 76, 104, 120, 220, 254, 272, 369). The edit changes `casesSha256` inside the one replay. Reason: the owner label names the live CLI noun, and the name `agro-hands` names the noun that decisions 6 and 15 retire. Decision 15 states only the refusal of `agro hands` after the alias and names no fixture owner. The rename is a naming choice of this spec, and it rides inside the one replay.
   - Trigger fixture: the skill key `hands` and the row IDs `hands-NN` become `agro` and `agro-NN` (fixtures/skill-triggers/cases.json, for example lines 3 and 5). `skill-triggers.test.ts:9-13` lists `agro` and keys its near-miss strings by `agro`.
   - Rejected: keep the owner `agro-hands`, because the fixture then names a removed noun.
8. Route set (decided): the route table of § Select where work runs keeps two routes, `host` and `hands` (hands-skill.test.ts:49). The route enum stays (helpers/sandbox-routing.ts:18). The `hands` route covers each node: a hand for the dev server and a disposable base for build and test (decision 21). `shell` and `exec` on a base use `docker exec` from the host or a brain (decision 11). Reason: no routing case names a base: `git grep -nw base fd4ad46e -- .agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` prints nothing and exits 1. Rejected: a third route `base`, because it changes the route enum, the oracle of the 17 cases, and the test, and no case needs it. Rejected: the route name `node`, because the route names a place, and the profile `hand` stays.

### Operator decisions on 2026-12-17

- D-a. The operator accepted ADR #1766. The ADR states that `/agro` replaces `/hands` inside E10 with no pointer skill, and that `/agro` triggers on the use of the `agro` CLI, not on the bare word AGRO.
- D-b. Criterion 13: each `agro node` verb that `/agro` names appears in the installed `agro node --help`.
- D-c. E10 depends only on E1 (Sequencing inside E10).
- D-d. The routing replay has its own cap of 12 USD. The trigger eval has a separate cap of 12 USD.
- D-e. The trigger eval runs no `/validate-agro` row. The operator accepts the risk. Criterion 12 covers the pointers.
- D-f. A worker drafts the `/agro` `SKILL.md`, the description, the pointer edits, and the fixture rows on an unmerged branch before E1 merges. No paid eval and no replay runs before E1 merges and the E10 plan exists.

### Tradeoffs

- `/agro` shares the token "agro" with `/validate-agro`. The descriptions separate them: "Validate AGRO itself" against "run, choose, or explain an agro node, agro app, or agro domain command".
- Residual risk: the `/agro` description can take a positive query of `/validate-agro`. The `agro` near-miss validation row measures only the `/agro` side. The eval runs no `/validate-agro` row. The operator accepted this risk on 2026-12-17 (D-e). Criterion 12 covers the `/validate-agro` pointers.

## Scope of the skill

`.agro/skills/agro/SKILL.md` (120 lines or fewer) owns these sections:

| Section | Content | Source today |
|---|---|---|
| Shared safety | Authority before a billable create or fork, no weaker isolation after a refusal, installed help as the authority, bounded monitors, commit before a move. | hands/SKILL.md:18-37; validate-agro/SKILL.md:24-36 |
| Profiles and roles | `base`, `hand`, and `brain`. A hand serves the dev server. A disposable base runs build and test, then `agro node destroy <name> --yes`. A brain holds the socket. | spec-agro.md decisions 1, 11, 21 |
| Select where work runs | The routes `host` and `hands` (skill decision 8). Keep the default order of the host-or-hand route and the rule of one agent for each project on a hand. | hands/SKILL.md:39-72 |
| Reach a node | `agro node shell`, `agro node exec`, and `agro node fetch`. `shell` and `exec` on a base use `docker exec` from the host or a brain. The projects path on a brain. | spec-agro.md decisions 11, 16; worktrees/SKILL.md:264-266 |
| Proposed verbs | `agro app create`, `agro domain add`, and `agro app promote`, each marked Proposed. Run a verb only when `agro <noun> --help` lists it. | spec-agro-website.md:186-198 |
| Boundaries | `/herdr`, `/worktrees`, `/validate-agro`, and the lifecycle docs. | hands/SKILL.md:74-82 |

The skill teaches `agro node shell` and `agro node destroy`, not the top-level `agro shell` and `agro destroy`. Decision 16 keeps the top-level verbs only as aliases for one release.

The reference `references/hands.md` moves with `git mv` to `.agro/skills/agro/references/node.md`. E10 replaces `agro hands` with `agro node` in each step.

Content that stays in its skill:

- `/t3` keeps `agro tool setup t3-mobile`: the T3 phone procedure, not node guidance.
- `/agent-browser` keeps `agro tool install agent-browser` and `agro tool install ffmpeg`: the install of its own tools.
- `/git` keeps its changelog examples: quoted text, not guidance.
- `/ste` keeps its `agro destroy` examples (ste/references/examples.md:233-240; ste/references/rules.md:322-323, 414-444) and its `agro restart` example (ste/SKILL.md:134): style examples, not guidance. `agro restart` is a registry-sandbox verb, not a node verb (docs/lifecycle-commands.md:109-113).
- `/validate-agro` keeps its validation commands in `references/`, `adapters/`, and `checks/`: the validation procedure runs them. E10 renames the noun in each of them, not to a pointer: `agro hands <verb>` becomes `agro node <verb>`, `--docker-socket` becomes `--profile brain` (decision 15; spec-agro.md:259), and `agro shell` becomes `agro node shell` (references/rationale.md:46; decision 16). After the alias end, `agro hands` exits 1 (decision 15), so an unchanged command breaks the validation.
- `/delegate` keeps the `docker stop` and raw `docker compose` rule.

E10 changes these lines to pointers to `/agro`:

| File:line at `fd4ad46e` | Today | After E10 |
|---|---|---|
| validate-agro/SKILL.md:11-13 | "Route application work, a command on a hand, and host-or-hand selection to /hands." | The same routes go to `/agro`. |
| validate-agro/SKILL.md:20 | Link to `/hands`. | Link to `/agro`. |
| validate-agro/SKILL.md:24-36 | Copies of the `/hands` safety rules. | One pointer to `/agro` § Shared safety. The validation-only lines stay. |
| validate-agro/SKILL.md:48 | "use the `hands` route in /hands". | Use a hand through `/agro`. |
| validate-agro/references/exedev.md:8 | Link to `hands/references/hands.md`. | Link to `agro/references/node.md`. |
| validate-agro/references/exedev.md:20 | "the hands fork credential rule". | The fork credential rule of `/agro`. |
| validate-agro/references/validation.md:20 | "the `hands` skill". | The `/agro` skill. |
| worktrees/SKILL.md:264-266 | How `agro hands` resolves `<harness-root>`. | One pointer to `/agro` § Reach a node. |
| delegate/SKILL.md:189-190 | Never run `agro destroy` or `agro restart` in a sandbox. | One pointer to `/agro` § Shared safety for the node verbs. The `docker stop` and `docker compose` part stays. |
| docs/lifecycle-commands.md:25, 695 | Links to the `hands` skill. | Links to the `agro` skill. |

Inventory of the files that name `agro hands` or `agro shell`. Measurement: `git grep -lE 'agro (hands|shell)' fd4ad46e -- . ':!.agro/tasks'` lists 63 files: the 8 skill files above, 18 under `docs/`, 10 under `.agro/scripts/`, 20 under `.agro/cli/src/`, and 7 other files. `git grep -n 'skills/hands' fd4ad46e -- . ':!.agro/tasks'` adds `helpers/sandbox-routing.ts:6-7` and `sandbox-routing.test.ts:32` (Verification).

| Fate | Files |
|---|---|
| E10 noun rename, not pointer work (E10 row, spec-agro.md:251). Only `docs/lifecycle-commands.md` links to the `hands` skill (pointer table). | `AGENTS.md`, `README.md`, the 18 files under `docs/`, `.agro/cli/README.md:26, 41, 48-50, 78` (the package README, shipped through `cli/**`, manifest.json:3), and `.github/ISSUE_TEMPLATE/bug.md:52`. Also `validate-agro/references/validation.md:153`: "a hands HTTP 403" becomes "a node HTTP 403". |
| E10, re-recorded by the one replay | `fixtures/sandbox-routing/decisions.json`. |
| E10, with the skill and the adapter rename (Verification) | `hands-skill.test.ts`, `validate-agro-skill.test.ts`, `remote-sandbox-adapters.test.ts`. |
| E1, with the noun change of the hook | `.agro/hooks/deny-env-dump.sh:32, 82, 347, 351` and its cases `hooks.test.ts:281, 365, 414`. |
| E1, which renames the door text, as for the `agro sandbox` refusal (spec-agro.md:242) | `.agro/scripts/install.sh:67, 303, 304` (line 304 names `agro shell`, decision 16) and `install.test.ts:129, 850`, which check lines 303 and 67, `provision-python.test.ts:64` (provision-python.sh:80). |
| E8, with the banner (spec-agro.md:249) | `.devcontainer/mifunetu/tier-banner.sh:34, 37, 40` and `tier-banner.test.ts:100, 116, 126`. |
| The CLI epic that changes the asserted output: E1 for the noun and the top-level `agro shell` (decision 16); C8 for the console provider tests (spec-agro-console.md:83). E10 checks the end state of its row. | The 20 files under `.agro/cli/src`: 15 tests, for example `__tests__/retired-verbs.test.ts:102-111`, and 5 sources: `commands/hands.ts`, `commands/clipboard.ts`, and `lib/hands/{console,docker,exedev}-provider.ts`. |
| Kept: release history | `CHANGELOG.md`. Each entry records the release that shipped it. |

## Trigger and description text

Draft frontmatter:

```yaml
name: agro
description: |
  Run, choose, or explain an agro node, agro app, or agro domain command:
  the profiles base, hand, and brain, where work runs, and the proposed
  app and domain verbs. TRIGGER when: asked to run, choose, or explain
  one of these commands or an AGRO node; asked where to run a build, a
  test, or a dev server; asked to offload work to a node; asked to list,
  create, fork, recreate, update, pause, resume, destroy, describe,
  check, shell into, exec on, fetch from, or set the lifecycle of a
  node. Do NOT trigger on the word AGRO alone, for example an edit to
  this repository. Do NOT trigger for agro tool, agro harness, agro
  auth, or agro config commands: use installed help or the skill that
  owns the tool, for example /t3 or /agent-browser. For AGRO
  validation, use /validate-agro. For interactive processes, use
  /herdr. For checkout isolation, use /worktrees. For the lifecycle of
  a persistent workspace, use the lifecycle docs.
license: MIT
```

Checks of the draft:

- Name: `agro`, lowercase kebab-case, 4 of 64 characters (builder/references/skill.md:76).
- Length: 924 characters with the final newline, measured with the `awk` command of criterion 2. The test cap is 1024 (hands-skill.test.ts:23), and the listing limit is 1,536 (builder/references/skill.md:77).
- Verbs: each verb of `HANDS_VERBS` (.agro/cli/src/command-table.ts:12) plus `shell`.
- Routes: the phrases that hands-skill.test.ts:24, 27-30 assert stay.
- Exclusions: the bare word AGRO; `agro tool`, `agro harness`, `agro auth`, and `agro config`, routed to installed help or the owner skill (Out of scope); and the lifecycle of a persistent workspace, routed to the lifecycle docs as the `/hands` clause does (hands/SKILL.md:9-10).
- Entrypoint: 120 lines or fewer (hands-skill.test.ts:37; criterion 2).

## Affected surfaces

- **Host and sandbox: applied.** The edits occur in the harness checkout in the sandbox. The skill states where each command runs: `shell` and `exec` on a base run from the host or a brain (decision 11).
- **Lifecycle door: applied.** The skill documents `agro node`, `agro app`, and `agro domain`. The skill changes no verb. Installed help stays the authority (hands/SKILL.md:31-33).
- **Canonical and provider surfaces: applied.** The source is `.agro/skills/agro/`. `.claude/skills` and `.agents/skills` link the whole `.agro/skills` tree (.agro/scripts/link-providers.sh:23-27). `.pi/skills` and `.codex/skills` are retired surfaces, not live links (link-providers.sh:29-32): `--init` moves each one to `<path>.migrated` (link-providers.sh:150-176), and `--check` fails while one exists (link-providers.sh:178-199). Hermes links the tree at `.hermes/skills/agro` (link-providers.sh:34-35), so the skill appears at `.hermes/skills/agro/agro/`. No new link exists.
- **Root and scaffold: applied.** `skills/**` ships to each project (manifest.json:6). The `retire` entry `skills/hands/**` removes `/hands` from a project at `agro update`.
- **Interactive and headless processes: not applicable.** The change adds no process. The skill points a dev server to `/herdr`.
- **Local and remote operation: not applicable.** The change is text. The guidance covers the docker, console, and exe.dev providers and depends on no attached terminal.
- **Parallel operation: applied.** The rule of one agent for each project on a hand moves unchanged (hands/SKILL.md:69). A base for each build and test keeps parallel runs apart.
- **Public documentation: applied.** `docs/lifecycle-commands.md:25` and `:695` link to `/agro`. The agro repo owns the `/docs/agro/*` content (spec-agro-website.md:206).
- **Verification: applied.** E10 updates these tests in `.agro/scripts/__tests__/`:
  - `hands-skill.test.ts` becomes `agro-skill.test.ts`. Lines 8-10, 19-21, 34, 45-46, and 55 name `hands`. Line 25 asserts "offload work to a hand"; the draft says "offload work to a node". The assertions quote `agro hands` text, for example lines 85, 101-102, 113-119, 129-131, 173, 179, and 185.
  - `hands-skill.test.ts` lines 188-191 read `worktrees/SKILL.md` and assert the brain path and `agro hands --help`. The `/worktrees` pointer moves these assertions to the `/agro` text.
  - `validate-agro-skill.test.ts` lines 43, 60, 88, and 106 name `/hands` or the `hands` skill. Lines 138-146 assert `agro hands create`, `pause`, `resume`, and `--docker-socket` in `agro-rows.sh` and `rationale.md`.
  - `remote-sandbox-adapters.test.ts` lines 50-55 and 133-153 stub and assert the `agro hands` calls of `adapters/console.sh`.
  - `skill-triggers.test.ts` and the two `cases.json` fixtures: skill decision 7.
  - `helpers/sandbox-routing.ts` and `decisions.json`: Routing replay impact and cost. `sandbox-routing.test.ts:32` names `hands/references/hands.md`.

## Routing replay impact and cost

- The replay hashes nine instruction files (.agro/scripts/__tests__/helpers/sandbox-routing.ts:5-15; fixtures/sandbox-routing/decisions.json:5-15).
- The two `/hands` files are on the list: `.agro/skills/hands/SKILL.md` and `.agro/skills/hands/references/hands.md`.
- `instructionSha256` is the SHA-256 of a JSON list of path and file-hash pairs (sandbox-routing.ts:44, 47). A rename changes the digest, even with equal bytes.
- The grader compares `instructionFiles`, `instructionSha256`, and `casesSha256` with the recorded values. A mismatch fails with `stale source` (sandbox-routing.ts:79-81).
- The observed test then fails until a new replay (sandbox-routing.test.ts:96-99).
- All nine hashed files change: the two `/hands` files (moved), the pointer files `validate-agro/SKILL.md`, `exedev.md`, and `worktrees/SKILL.md`, the noun-rename files `providers.md`, `rationale.md`, and `validation.md`, and `docs/lifecycle-commands.md` (links and noun rename).
- E10 replaces the two old paths with `.agro/skills/agro/SKILL.md` and `.agro/skills/agro/references/node.md` in the helper list. `cases.json` also changes (skill decision 7).
- Replay caps: 17 cases, `R1` to `R17` (sandbox-routing.ts:20), with one fresh call for each case. The driver starts one `claude -p --no-session-persistence` process for each case (.agro/tasks/tiered-nodes/evidence/replay/replay.mts:42, 55), and each recorded decision has `freshContext` true (tiered-nodes/evidence/replay.md:78-80). Cap: 12 USD (.agro/tasks/tier-model/brief.md:27). This cap is the own cap of the replay, separate from the 12 USD cap of the trigger eval (D-d). The eval cost does not count against it. One run. A second run needs an operator decision.
- Cost basis: the earlier replays cost 9.2444, 9.2968, and 10.1073 USD (.agro/tasks/tiered-nodes/evidence/replay.md:3, replay-2.md:3, and phase-2-replay.md:3).
- Paid runs for the skill: the trigger eval (skill decision 6) and this replay. No other paid run.
- Invalidation rule: a paid run is valid only for the bytes that it measured. An edit to the `/agro` description after the trigger eval invalidates the eval. An edit to a hashed file or to `cases.json` after the replay invalidates the replay. Each invalid run needs a second paid run and therefore an operator decision. The order in Sequencing inside E10 prevents both.

## Retirement

Steps. Skill decision 3 gives the reasons.

- Run `git mv .agro/skills/hands .agro/skills/agro` to keep the history. Then rename `references/hands.md` to `references/node.md`.
- Add `skills/hands/**` to `retire` in `.agro/manifest.json`. `agro update` deletes the old directory in each user project.
- Remove the `skills/hands` link targets in docs and tests (inventory).
- Keep the file name `docs/hands-auto-pause.md`. Reason: the page documents the auto-pause of a console hand, and the profile `hand` stays (decision 8; skill decision 8). Only `docs/README.md:17` links the page (`git grep -n hands-auto-pause fd4ad46e -- . ':!.agro/tasks'`). E10 renames the `agro hands` text in the page and in the link text, as for the other files under `docs/` (inventory). The second grep of criterion 11 checks both files.
- Keep the `/hands` text in old task records under `.agro/tasks/`. They are history.

## Sequencing inside E10

E10 depends only on E1 (D-c; spec-agro.md:251, 254). E1 gives the noun `agro node`. The skill text also describes the work of the other epics in this table. When one of these epics has not merged before E10, the skill marks its flag or column Proposed, as for the app and domain verbs. Installed help stays the authority, and criterion 13 checks the node verbs against it.

| Epic | What the skill describes from it |
|---|---|
| E1 | `agro node` holds `shell`, `exec`, `fetch`, and `destroy`. |
| E2 | `--profile base\|hand\|brain` and `docker exec` on a base. |
| E3 | `--profile brain` runs the workspace and the harness install. |
| E5 | `--spec` with the console sizes. |
| E6 | `list` shows PROFILE and SIZE. |
| E7 | The brain destroy prompt and the host-only refusals. |

E4 and E8 change no skill text that this spec adds. E11 (node user) is not a dependency, because the skill names no login user. The app and domain verbs have no epic (spec-agro-website.md:188), so the skill marks them Proposed.

Draft branch (D-f): a worker drafts the `/agro` `SKILL.md`, the description, the pointer edits, and the fixture rows on an unmerged branch before E1 merges. The paid steps 8 and 9 wait until E1 merges and the E10 plan exists.

Order inside E10:

1. Move `/hands` to `/agro` with `git mv`.
2. Write `SKILL.md` and `references/node.md` with `agro node` and the profiles.
3. Edit the pointer lines in `/validate-agro`, `/worktrees`, and `/delegate`, and the `agro node` rename in the validation commands of `/validate-agro`.
4. Do the noun rename and the links in `docs/lifecycle-commands.md`, then each other E10 rename of the inventory: docs, `AGENTS.md`, `README.md`, `.agro/cli/README.md`, `bug.md`, and `validation.md:153`.
5. Add `skills/hands/**` to `retire`.
6. Update the skill tests, `remote-sandbox-adapters.test.ts`, and the two fixtures (skill decision 7).
7. Run `link-providers.sh --check`, `ste-check.sh`, and the checks of criteria 3, 4, 10, 11, 12, and 13. After this step, the `/agro` description, `cases.json`, and the nine hashed files (Routing replay impact and cost) are final.
8. Run the one trigger eval (skill decision 6).
9. Run the one paid routing replay last (criterion 5).

E10 lands no later than the release that ends the alias (decision 14). After that release, `/hands` would teach a removed noun.

## Acceptance criteria

`$E10` is the folder `.agro/tasks/<slug>/` of the E10 task. The E10 plan sets the slug. The trigger eval writes to `$E10/evidence/trigger-eval/`. The replay writes one `R<N>.json` for each case to `$E10/evidence/replay/`, the layout of tiered-nodes/evidence/replay.md:42-48.

1. `test ! -e .agro/skills/hands` exits 0, and `jq -e '.retire | index("skills/hands/**")' .agro/manifest.json` exits 0.
2. This check of the name, the line count, the description length, and the two required strings exits 0:

   ```bash
   f=.agro/skills/agro/SKILL.md
   d=$(awk '/^description: \|$/{f=1;next} f&&/^(---|[a-z_]+:)/{exit} f{sub(/^  /,"");print}' "$f" | tr '\n' ' ')
   grep -qx 'name: agro' "$f" && [ "$(wc -l < "$f")" -le 120 ] && [ "${#d}" -le 1024 ] \
     && grep -q 'TRIGGER when:' <<<"$d" && grep -q 'Do NOT trigger on the word AGRO alone' <<<"$d"
   ```

3. The named grep prints no line and exits 1:

   ```bash
   git grep -nE 'agro (node|hands|shell|exec|fetch|destroy|app|domain)\b' -- '.agro/skills/*.md' ':!.agro/skills/agro' ':!.agro/skills/validate-agro/references' ':!.agro/skills/ste/references'
   ```

   At `fd4ad46e`, outside `/hands`, the grep finds `delegate/SKILL.md:189` and `worktrees/SKILL.md:264-266`. The grep excludes `validate-agro/references`, because its validation commands run `agro node` after E10. Criterion 4 proves that no `agro hands` stays there.
4. `git grep -n 'agro hands' -- .agro/skills` prints no line and exits 1. At `fd4ad46e`, the grep finds lines in `/hands`, `/worktrees`, and these `/validate-agro` files: `adapters/console.sh`, `checks/agro-rows.sh`, `references/providers.md`, `references/rationale.md`, and `references/validation.md`.
5. `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0 with the re-recorded `decisions.json`. Its `instructionFiles` names `.agro/skills/agro/SKILL.md`. The replay cost check `jq -s -e 'map(.total_cost_usd) | add <= 12' "$E10"/evidence/replay/R*.json` exits 0 (the sum of tiered-nodes/evidence/replay.md:48). The check reads only the replay records: the replay cap is separate from the eval cap (D-d).
6. `bash .agro/scripts/link-providers.sh --check` exits 0, and `test -f .claude/skills/agro/SKILL.md && test -f .agents/skills/agro/SKILL.md` exits 0.
7. `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md` exits 0.
8. The trigger eval record and these two checks exit 0:

   ```bash
   e="$E10"/evidence
   test -f "$e/trigger-eval.md"
   jq -e 'length == 20 and all(.[]; .skill == "agro" and .pass == true) and ([.[].calls[]] | length) == 60' "$e/trigger-eval/results.json"
   jq -s -e '[.[] | select(.type == "result") | .total_cost_usd] | add <= 12' "$e"/trigger-eval/agro-*.jsonl
   ```

9. `pnpm exec vitest run .agro/scripts/__tests__/agro-skill.test.ts .agro/scripts/__tests__/validate-agro-skill.test.ts .agro/scripts/__tests__/skill-triggers.test.ts .agro/scripts/__tests__/remote-sandbox-adapters.test.ts` exits 0.
10. `git grep -n -- '--docker-socket' -- .agro/skills` prints no line and exits 1. At `fd4ad46e`, the grep finds the four `/validate-agro` lines of Current state.
11. Each of the three greps prints no line and exits 1, and the `jq` check exits 0:

    ```bash
    git grep -n 'skills/hands' -- docs AGENTS.md README.md .agro/scripts .agro/cli/README.md
    git grep -n 'agro hands' -- docs AGENTS.md README.md .agro/cli/README.md .github
    git grep -n 'agro-hands' -- .agro/scripts/__tests__/fixtures/sandbox-routing .agro/scripts/__tests__/helpers
    jq -e '[.[] | select(.skill == "agro" and .should_trigger == false and (.query | test("AGRO")) and (.query | test("agro (node|app|domain)") | not))] | length >= 3' .agro/scripts/__tests__/fixtures/skill-triggers/cases.json
    ```

    The first grep proves the link removal and leaves out `.agro/manifest.json`, which holds the retire entry. The second grep proves the docs rename. `CHANGELOG.md` stays outside it (inventory). The third grep proves the owner rename (skill decision 7). It leaves out the Docker network `agro-hands` of `tier-banner.test.ts:77, 94-96`, which no spec renames. The `jq` check proves at least 3 bare-word near-miss rows (skill decision 6).
12. This check of the `/validate-agro` pointers exits 0:

    ```bash
    f=.agro/skills/validate-agro/SKILL.md
    ! grep -qE '/hands|before billable create or fork|weaker isolation after a refusal|Installed help remains the authority|bounded harness completion monitoring' "$f" \
      && sed -n '/^description:/,/^license:/p' "$f" | grep -qE '(^|[ (])/agro([ .,)]|$)' \
      && sed -n '/^## Shared safety/,/^## Select/p' "$f" | grep -qF '](../agro/SKILL.md'
    ```

    The first grep proves that the routes and the copied safety rules are gone. The second check proves that the description routes to `/agro`. The third check proves that Shared safety links to `/agro`. At `fd4ad46e`, the check exits 1: the first grep finds validate-agro/SKILL.md:13, 20, 25, 27, 31, 32, and 48.
13. This check of the node verbs against installed help exits 0 (D-b):

    ```bash
    (
      set -e
      h=$(agro node --help)
      v=$(grep -ohE 'agro node [a-z][a-z-]*' .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md | cut -d' ' -f3 | sort -u)
      test -n "$v"
      for x in $v; do
        grep -qE "^[[:space:]]*(agro node )?$x([[:space:]]|$)" <<<"$h" || { echo "missing: agro node $x"; exit 1; }
      done
    )
    ```

    The two skill files write `agro node` only before a verb. Prose names "a node verb" instead. The check reads each `agro node <word>` in the two files as a verb. Each verb must start a line of `agro node --help`, with or without the prefix `agro node`. The check fails when `agro node --help` exits non-zero, when the two files name no verb, or when the help lists no line for a verb. At `fd4ad46e`, the check exits 1: the CLI has no noun `node`, and `agro node --help` prints `agro: unknown command "node"` and exits 1 (.agro/cli/src/cli.ts:1463-1466). The check cannot pass before E1 merges.

## Validation and falsifier

Validation: criteria 1 to 13 hold each outcome. The trigger eval (skill decision 6) and the routing replay (Routing replay impact and cost) each run once.

Falsifier: the decisions are wrong if one of these results occurs.

- The trigger eval loads `/agro` on a bare-word near-miss row at a rate of 0.5 or more. The trigger wording then fails, and the skill needs a narrower description.
- The replay routes a host, hand, or base case to a wrong owner after the merge of `/hands` into `/agro`. The wider scope then confuses the route choice.
- An E10 worker cannot keep `SKILL.md` at 120 lines with the six sections. The scope then needs a second reference file, or the Proposed verbs move to a reference.

## Open decisions for the operator

None. The operator decided each skill decision: 1 to 5 on 2026-12-15 and 6 to 8 on 2026-12-17. The operator also decided each item D-a to D-f on 2026-12-17 (Operator decisions on 2026-12-17). No choice stays open.

## Out of scope

- The implementation of the skill, the tests, and the manifest entry. E10 owns them.
- A CLI change. The CLI epics own the verbs and flags. E10 depends only on E1 (D-c).
- The CLI work for `agro app` and `agro domain` (spec-agro-website.md Open items 1 to 3).
- A rename of `/validate-agro`.
- The console docs and tests of C8 (spec-agro-console.md:83). C8 runs with E10 and adds no skill text.
- `agro tool`, `agro harness`, `agro auth`, and `agro config` guidance. The skills that own each tool keep it.
- The hook `.agro/hooks/deny-env-dump.sh` and the other E1 and E8 rows of the inventory.

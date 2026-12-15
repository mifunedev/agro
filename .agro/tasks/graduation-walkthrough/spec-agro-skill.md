# Spec: one agro skill replaces /hands

Status: PROPOSAL. The operator approved the scope on 2026-12-15. The work lands inside E10 of `spec-agro.md`. Each citation `file:line` refers to `mifunedev/agro` at `fd4ad46e` (v0.51.2), the pin of `spec-agro.md`. This spec changes no skill and no CLI code.

## Goal

An agent that runs, chooses, or explains an `agro` command loads one skill: `/agro`. The skill owns the agent guidance for the CLI:

- the node verbs and the profiles `base`, `hand`, and `brain`;
- where work runs: a disposable base for build and test, a hand for the dev server (decision 21);
- `agro node shell`, `agro node exec`, and `agro node fetch`;
- the app and domain verbs, each marked Proposed.

Each other skill that restates an `agro` command points to `/agro`. Each rule has one source.

## Current state

- `/hands` owns host-or-hand selection and the hand verbs (.agro/skills/hands/SKILL.md:3-10). The description lists each `agro hands` verb (SKILL.md:6-7) and routes AGRO validation to `/validate-agro` (SKILL.md:8).
- The `/hands` body has three parts: Shared safety (SKILL.md:16-37), Select a route (SKILL.md:39-72), and Boundaries (SKILL.md:74-82). The file has 82 lines.
- `/hands` has one reference, `references/hands.md`, with 240 lines. Its sections are Choose when, Prerequisites, Execute, Verify, Cleanup, and Failure remedies (references/hands.md:12, 65, 89, 199, 206, 227).
- `/hands` names no profile, no `base`, and no app or domain verb. The roles of decision 21 have no skill.
- `/validate-agro` validates AGRO itself (.agro/skills/validate-agro/SKILL.md:4, 19). The skill routes application work and host-or-hand selection to `/hands` (validate-agro/SKILL.md:11-13, 20, 48; validate-agro/references/exedev.md:8).
- `/validate-agro` repeats the `/hands` safety rules (validate-agro/SKILL.md:24-36 against hands/SKILL.md:18-37).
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
| D. A new `/agro` skill replaces `/hands`. | The name follows the binary, and the scope covers three nouns: `node`, `app`, and `domain`. | The bare word "agro" occurs in nearly every task in this repository. The trigger wording must exclude the bare word. |
| E. Fold the guidance into `/validate-agro`. | One skill less. | `/validate-agro` validates AGRO itself, not a user application (validate-agro/SKILL.md:4, 19). The split kept the two apart on purpose. |

### Recommendation

- Name: `/agro` (option D). The skill drives the `agro` binary across the nouns `node`, `app`, and `domain`. Option B fails on the app verbs. Option C fails on the naming rule.
- Trigger: running, choosing, or explaining an `agro` command or an AGRO node. The description says "Do NOT trigger on the word AGRO alone". Near-miss rows in the trigger fixture hold the bare word (Validation and falsifier).
- Fate of `/hands`: delete the skill in E10, with no pointer skill. Add `skills/hands/**` to the `retire` list of `.agro/manifest.json`.
  - Decision 14 gives `agro hands` one release because scripts call the CLI. No script calls a skill.
  - A pointer skill keeps a description in each session of each user project (split-sandbox-skill/prd.md:204), and the pointer competes with `/agro` in routing.
  - `/agro` teaches only `agro node`. During the alias window, the CLI prints the new command on stderr (spec-agro.md:259). The alias end (decision 14) therefore needs no skill edit and no second replay.
- Relation to `/validate-agro`: keep its name and its scope. Its routes and its Shared safety point to `/agro`. The two descriptions name each other.

### Tradeoffs

- `/agro` shares the token "agro" with `/validate-agro`. The descriptions separate them: "Validate AGRO itself" against "run, choose, or explain an agro command".
- A rename moves two files that the routing replay hashes. E10 already re-records the replay, so the rename adds no paid run.
- Option B would keep the CLI noun and the skill name equal. Option D keeps one skill for the app verbs and needs no second skill when they ship.

## Scope of the skill

`.agro/skills/agro/SKILL.md` (120 lines or fewer) owns these sections:

| Section | Content | Source today |
|---|---|---|
| Shared safety | Authority before a billable create or fork, no weaker isolation after a refusal, installed help as the authority, bounded monitors, commit before a move. | hands/SKILL.md:16-37; validate-agro/SKILL.md:22-36 |
| Profiles and roles | `base`, `hand`, and `brain`. A hand serves the dev server. A disposable base runs build and test, then `agro node destroy <name> --yes`. A brain holds the socket. | spec-agro.md decisions 1, 11, 21 |
| Select where work runs | The host, a base, or a hand. Keep the default order of the host-or-hand route and the rule of one agent for each project on a hand. | hands/SKILL.md:39-72 |
| Reach a node | `agro node shell`, `agro node exec`, and `agro node fetch`. `shell` and `exec` on a base use `docker exec` from the host or a brain. The projects path on a brain. | spec-agro.md decisions 11, 16; worktrees/SKILL.md:264-266 |
| Proposed verbs | `agro app create`, `agro domain add`, and `agro app promote`, each marked Proposed. Run a verb only when `agro <noun> --help` lists it. | spec-agro-website.md:186-198 |
| Boundaries | `/herdr`, `/worktrees`, `/validate-agro`, and the lifecycle docs. | hands/SKILL.md:74-82 |

The reference `references/hands.md` moves with `git mv` to `.agro/skills/agro/references/node.md`. E10 replaces `agro hands` with `agro node` in each step.

Content that stays in its skill:

- `/t3` keeps `agro tool setup t3-mobile`: the T3 phone procedure, not node guidance.
- `/agent-browser` keeps `agro tool install agent-browser` and `agro tool install ffmpeg`: the install of its own tools.
- `/git` keeps its changelog examples: quoted text, not guidance.
- `/ste` keeps its `agro destroy` examples: style examples, not guidance.
- `/validate-agro` keeps `references/` and `adapters/`: the validation procedure runs those exact commands.
- `/delegate` keeps the `docker stop` and raw `docker compose` rule.

E10 changes these lines to pointers to `/agro`:

| File:line at `fd4ad46e` | Today | After E10 |
|---|---|---|
| validate-agro/SKILL.md:11-13 | "Route application work, a command on a hand, and host-or-hand selection to /hands." | The same routes go to `/agro`. |
| validate-agro/SKILL.md:20 | Link to `/hands`. | Link to `/agro`. |
| validate-agro/SKILL.md:24-36 | Copies of the `/hands` safety rules. | One pointer to `/agro` § Shared safety. The validation-only lines stay. |
| validate-agro/SKILL.md:48 | "use the `hands` route in /hands". | Use a hand through `/agro`. |
| validate-agro/references/exedev.md:8 | Link to `hands/references/hands.md`. | Link to `agro/references/node.md`. |
| worktrees/SKILL.md:264-266 | How `agro hands` resolves `<harness-root>`. | One pointer to `/agro` § Reach a node. |
| delegate/SKILL.md:189-190 | Never run `agro destroy` or `agro restart` in a sandbox. | One pointer to `/agro` § Shared safety for the node verbs. The `docker stop` and `docker compose` part stays. |
| docs/lifecycle-commands.md:25, 695 | Links to the `hands` skill. | Links to the `agro` skill. |

## Trigger and description text

Draft frontmatter, within the builder limits:

```yaml
name: agro
description: |
  Run, choose, or explain an agro CLI command: the node verbs and the
  profiles base, hand, and brain, where work runs, agro node shell, exec,
  and fetch, and the proposed app and domain verbs. TRIGGER when: asked to
  run, choose, or explain an agro command or an AGRO node; asked where to
  run a build, a test, or a dev server; asked to offload work to a node;
  asked to list, create, fork, recreate, update, pause, resume, destroy,
  describe, check, shell into, exec on, fetch from, or set the lifecycle
  of a node; or asked about agro app or agro domain. Do NOT trigger on
  the word AGRO alone, for example an edit to this repository. For AGRO
  validation, use /validate-agro. For interactive processes, use /herdr.
  For checkout isolation, use /worktrees.
license: MIT
```

The description holds each verb of `HANDS_VERBS` (.agro/cli/src/command-table.ts:12) plus `shell`. The description has fewer than 1024 characters.

## Affected surfaces

- **Host and sandbox: applied.** The edits occur in the harness checkout in the sandbox. The skill states where each command runs: `shell` and `exec` on a base run from the host or a brain (decision 11).
- **Lifecycle door: applied.** The skill documents `agro node`, `agro app`, and `agro domain`. The skill changes no verb. Installed help stays the authority (hands/SKILL.md:31-33).
- **Canonical and provider surfaces: applied.** The source is `.agro/skills/agro/`. `.claude/skills` and `.agents/skills` link the whole `.agro/skills` tree (.agro/scripts/link-providers.sh:23-27). `.pi/skills` and `.codex/skills` link `.agents/skills` (link-providers.sh:29-32). Hermes links the tree at `.hermes/skills/agro` (link-providers.sh:34-35), so the skill appears at `.hermes/skills/agro/agro/`. No new link exists.
- **Root and scaffold: applied.** `skills/**` ships to each project (manifest.json:6). The `retire` entry `skills/hands/**` removes `/hands` from a project at `agro update`.
- **Interactive and headless processes: not applicable.** The change adds no process. The skill points a dev server to `/herdr`.
- **Local and remote operation: not applicable.** The change is text. The guidance covers the docker, console, and exe.dev providers and depends on no attached terminal.
- **Parallel operation: applied.** The rule of one agent for each project on a hand moves unchanged (hands/SKILL.md:69). A base for each build and test keeps parallel runs apart.
- **Public documentation: applied.** `docs/lifecycle-commands.md:25` and `:695` link to `/agro`. The website rebuild picks up `/docs/agro/*` after the release (spec-agro-website.md:206).
- **Verification: applied.** E10 updates these tests:
  - `.agro/scripts/__tests__/hands-skill.test.ts` becomes `agro-skill.test.ts` (lines 8-10, 21, 34, 55 name `hands`).
  - `validate-agro-skill.test.ts` lines 43, 60, and 88 name `/hands`.
  - `skill-triggers.test.ts` lines 9-12 list the skills, and `fixtures/skill-triggers/cases.json` holds 20 rows for each skill.
  - `helpers/sandbox-routing.ts` lines 5-15 list the hashed files, and `sandbox-routing.test.ts` line 32 names `hands/references/hands.md`.

## Routing replay impact and cost

- The replay hashes nine instruction files (.agro/scripts/__tests__/helpers/sandbox-routing.ts:5-15; fixtures/sandbox-routing/decisions.json:5-15).
- The two `/hands` files are on the list: `.agro/skills/hands/SKILL.md` and `.agro/skills/hands/references/hands.md`.
- `instructionSha256` is the SHA-256 of a JSON list of path and file-hash pairs (sandbox-routing.ts:44, 47). A rename changes the digest, even with equal bytes.
- The grader compares `instructionFiles`, `instructionSha256`, and `casesSha256` with the recorded values. A mismatch fails with `stale source` (sandbox-routing.ts:79-81).
- The observed test then fails until a new replay (sandbox-routing.test.ts:96-99).
- Six of the nine hashed files change:
  - the two `/hands` files (moved and rewritten);
  - `validate-agro/SKILL.md` and `validate-agro/references/exedev.md` (pointers);
  - `worktrees/SKILL.md` (pointer);
  - `docs/lifecycle-commands.md` (links).
- E10 already changes the `/hands` files and the docs for the noun (spec-agro.md:251).
- E10 replaces the two old paths with `.agro/skills/agro/SKILL.md` and `.agro/skills/agro/references/node.md` in the helper list.
- `cases.json` keeps its routes `hands` and owners `agro-hands` unless E10 renames them. A rename there also changes `casesSha256` and stays inside the same replay.
- Cost: no extra run. The one E10 replay covers the skill. The last replay had a cap of 12 USD per run and at most two runs (.agro/tasks/tier-model/brief.md:27).
- Condition: every hashed file is final before the replay. A later edit to one hashed file forces a second paid run.

## Retirement

- `git mv .agro/skills/hands .agro/skills/agro` keeps the history. Then rename `references/hands.md` to `references/node.md`.
- Add `skills/hands/**` to `retire` in `.agro/manifest.json`. `agro update` deletes the old directory in each user project.
- Remove the `skills/hands` link targets in docs and tests. No `/hands` pointer skill exists after E10.
- `/agro` names no `agro hands` alias. The alias end (decision 14) needs no skill change.
- Old task records under `.agro/tasks/` keep their `/hands` text. They are history.

## Sequencing inside E10

E10 depends on E1 to E8 (spec-agro.md:251, 254). The skill text needs these epics:

| Epic | What the skill needs from it |
|---|---|
| E1 | `agro node` holds `shell`, `exec`, `fetch`, and `destroy`. |
| E2 | `--profile base\|hand\|brain` and `docker exec` on a base. |
| E3 | `--profile brain` runs the workspace and the harness install. |
| E5 | `--spec` with the console sizes. |
| E6 | `list` shows PROFILE and SIZE. |
| E7 | The brain destroy prompt and the host-only refusals. |

E4 and E8 change no skill text that this spec adds. E11 (node user) is not a dependency, because the skill names no login user. The app and domain verbs have no epic (spec-agro-website.md:188), so the skill marks them Proposed.

Order inside E10:

1. Move `/hands` to `/agro` with `git mv`.
2. Write `SKILL.md` and `references/node.md` with `agro node` and the profiles.
3. Edit the pointer lines in `/validate-agro`, `/worktrees`, and `/delegate`, and the links in `docs/lifecycle-commands.md`.
4. Add `skills/hands/**` to `retire`.
5. Update the skill tests and the trigger fixture.
6. Run `link-providers.sh --check`, `ste-check.sh`, and the named grep.
7. Run the one paid routing replay last.

E10 lands no later than the release that ends the alias (decision 14). After that release, `/hands` would teach a removed noun.

## Acceptance criteria

1. `test ! -e .agro/skills/hands` exits 0, and `jq -e '.retire | index("skills/hands/**")' .agro/manifest.json` exits 0.
2. `.agro/skills/agro/SKILL.md` has `name: agro`, has 120 lines or fewer, and has a description with `TRIGGER when:` and `Do NOT trigger on the word AGRO alone`. The description has 1024 characters or fewer.
3. The named grep prints no line and exits 1:

   ```bash
   git grep -nE 'agro (node|hands|shell|exec|fetch|destroy|app|domain)\b' -- '.agro/skills/*.md' ':!.agro/skills/agro' ':!.agro/skills/validate-agro/references' ':!.agro/skills/ste/references'
   ```

   At `fd4ad46e`, outside `/hands`, the grep finds `delegate/SKILL.md:189` and `worktrees/SKILL.md:264-266`.
4. `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0 with the re-recorded `decisions.json`. Its `instructionFiles` names `.agro/skills/agro/SKILL.md`.
5. `bash .agro/scripts/link-providers.sh --check` exits 0, and `test -f .claude/skills/agro/SKILL.md && test -f .agents/skills/agro/SKILL.md` exits 0.
6. `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md` exits 0.

## Validation and falsifier

Validation:

- The static trigger fixture holds 20 rows for `agro`: 10 positive and 10 near-miss (skill-triggers.test.ts:37-40). At least 3 near-miss rows hold the bare word "AGRO", for example "audit the AGRO harness" and "edit AGENTS.md in AGRO".
- The routing replay re-records once and passes (criterion 4).
- The named grep proves one source for each rule (criterion 3).

Falsifier: the recommendation is wrong if one of these results occurs.

- A trigger eval loads `/agro` on a bare-word near-miss row. The trigger wording then fails, and the skill needs a narrower description.
- The replay routes a host, hand, or base case to a wrong owner after the merge of `/hands` into `/agro`. The wider scope then confuses the route choice.
- An E10 worker cannot keep `SKILL.md` at 120 lines with the six sections. The scope then needs a second reference file, or the Proposed verbs move to a reference.

## Open decisions for the operator

- Trigger eval cost: the split of `/sandbox` ran a trigger eval with 120 model calls (split-sandbox-skill/prd.md:282). The sources set no budget for a trigger eval in E10. Without the eval, the first falsifier has no measurement. Approve one trigger eval for `/agro`, or accept the static fixture only.

## Out of scope

- The implementation of the skill, the tests, and the manifest entry. E10 owns them.
- A CLI change. The CLI verbs come from E1 to E8.
- The CLI work for `agro app` and `agro domain` (spec-agro-website.md Open items 1 to 3).
- A rename of `/validate-agro`.
- The console docs and tests of C8 (spec-agro-console.md:83). C8 runs with E10 and adds no skill text.
- `agro tool`, `agro harness`, `agro auth`, and `agro config` guidance. The skills that own each tool keep it.

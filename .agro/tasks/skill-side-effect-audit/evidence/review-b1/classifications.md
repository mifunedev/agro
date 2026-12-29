# Review B1: side-effect classifications

HEAD: `131150ff`. Base for comparison: `207934a3`. Method: read only. No skill or script ran.
All classifications were fixed before `gate.md` was read.
Paths are relative to the repository root. `S/` means `.agro/skills/`.

## skill-builder

- **Classification:** none
- **Direct side effects:** none
- **Effects through another skill:** none counted; see ambiguity
- **Mode:** automatic
- **Verdict:** conforms
- **Closest candidate:** `S/skill-builder/SKILL.md:246`, "run `git add -N <new-file>` for each untracked file". The same run undoes it at line 247 ("Undo with `git reset -q -- <new-file>`"), so the rule excludes it. Other candidates: the skill edits are task content; the baseline copy (line 113) is a scratch file; `link-providers.sh --check` (line 245) checks only; a test case with side effects uses "disposable state" (line 292).
- **Ambiguity:** "ask for a recording through `/agent-browser`" (`S/skill-builder/SKILL.md:309-310`). Reading 1: the skill requests a recording and does not run the named skill, so nothing counts. Reading 2: the skill runs `/agent-browser`, and the call reaches its preflight, which can install a machine-wide tool (`S/agent-browser/SKILL.md:81`, `agro tool install agent-browser --yes`). Reading 2 changes the result to `side effect`. This review uses reading 1, because the text says "ask for".

## compact-handoff

- **Classification:** none
- **Direct side effects:** none
- **Effects through another skill:** none
- **Mode:** automatic (the flag was removed; the body is unchanged from the base)
- **Verdict:** conforms
- **Closest candidate:** `S/compact-handoff/SKILL.md:93`, "/compact <compaction instruction>". The skill prints this command for the operator. Line 18 says "Execute neither. Change no files, run no tools that mutate state, and dispatch no workers."
- **Ambiguity:** none

## behavioral-training

- **Classification:** side effect
- **Direct side effects:**
  1. `S/behavioral-training/SKILL.md:113-114`: "If the operator asks for the write, run `publish` again with `--apply`." Writes datasets, items, and scores to Langfuse (`S/behavioral-training/scripts/lib/publish.mjs:356,360,370`).
  2. `S/behavioral-training/SKILL.md:115`: "Remove a test publication with `--retract --apply`." Deletes items and scores (`publish.mjs:396`).
  3. `S/behavioral-training/SKILL.md:121-122`: "Propose one `AGENTS.md`, skill, or workflow change on a separate branch and pull request."
  4. `S/behavioral-training/SKILL.md:49`: "`agro secret set LANGFUSE_PUBLIC_KEY`" (prerequisite; writes the root `.env`).
- **Effects through another skill:** none
- **Mode:** flagged
- **Verdict:** conforms
- **Places that start the skill or do its steps:** none for an agent. `S/rsi/SKILL.md:14` names it as the owner of another task. `docs/integrations/langfuse.md:335-385` is the operator guide.
- **Lost steps:** none; only the flag changed.
- **Ambiguity:** none

## explainer-video

- **Classification:** side effect
- **Direct side effects:**
  1. `S/explainer-video/SKILL.md:187-188`: "Put review notes, check results, and disclosures in the PR body." The rule counts an instruction to put text in a PR as a step. This is the only clear direct effect.
- **Effects through another skill:** `S/explainer-video/SKILL.md:237-238` (optional): "with `/agent-browser` and grade extracted keyframes against those screenshots in `/grade`." The call can reach commits in `/grade` (`S/grade/SKILL.md:138-140`). The `/grade` push and `gh pr edit` (`S/grade/SKILL.md:357-359`) apply only to a PR artifact, so this call does not reach them.
- **Not counted:** the `/tmp/<slug>` files, the virtual environment, and the frames deletion (same run); `edge-tts` synthesis (line 82; the skill stores nothing in the service).
- **Mode:** flagged
- **Verdict:** conforms
- **Places that start the skill or do its steps:** none
- **Lost steps:** none; only the flag changed.
- **Ambiguity:** none. The result rests on one sentence. If that sentence goes, the optional `/grade` call decides the result.

## release

- **Classification:** side effect
- **Direct side effects:**
  1. `S/release/SKILL.md:167`: `git push "${REMOTE}" "${SHA}:refs/heads/${TARGET}"`. The push starts the npm, GHCR, and GitHub Release publication (line 163-164).
  2. `S/release/SKILL.md:88`: "Push the branch." (pre-release path)
- **Effects through another skill:** none
- **Mode:** flagged
- **Verdict:** conforms
- **Places that start the skill or do its steps:** pointers only. `S/git/SKILL.md:280`: "See `/release` for the fast-forward promotion, monitoring, and verification procedure." `docs/contributing.md:107-108` names the file as the owner of the procedure. `S/improve/SKILL.md:95` puts it out of scope.
- **Lost steps:** none; only the flag changed.
- **Ambiguity:** none

## rsi

- **Classification:** side effect
- **Direct side effects:**
  1. `S/rsi/SKILL.md:340`: "Put the loop table from the ledger in the PR `Verification` section."
  2. `S/rsi/SKILL.md:342`: "Put the `REVIEW` lines in the PR `## Manual review` section."
  3. `S/rsi/SKILL.md:286-287`: "discard every uncommitted change with `bash .agro/scripts/git-maintenance.sh reset-hard HEAD`". A resume can discard changes that this run did not create.
  4. `S/rsi/SKILL.md:320`: "create `rsi/<branch-slug>` from the current head in an isolated worktree." The branch stays after the run.
  5. `S/rsi/SKILL.md:164`: "Create the worker branch `rsi/<run-slug>-loop-<k>`"; line 253 deletes it.
- **Effects through another skill:** the CREATE and REMOVE procedures of `/worktrees` (lines 165-166, 248-249, 303-311). `/prd` and `/git` on the PR path are operator actions or handoffs (lines 329, 334).
- **Mode:** flagged
- **Verdict:** conforms
- **Places that start the skill or do its steps:** none. `S/grade/SKILL.md:14,445` names it as an owner. `S/state-machines/SKILL.md:316` names a future gate, not a step.
- **Lost steps:** none. Lines 319 and 336 changed "Run `/rsi`" to "The operator runs `/rsi`".
- **Ambiguity:** none

## supervisor

- **Classification:** side effect
- **Direct side effects:**
  1. `S/supervisor/SKILL.md:245`: `herdr pane run w7:p4 "env -u AGRO_SUPERVISOR_PANE claude --dangerously-skip-permissions"` (starts an unattended agent).
  2. `S/supervisor/SKILL.md:224`: `herdr tab create --workspace w7 --cwd "<harness root>"` (shared Herdr state).
  3. `S/supervisor/SKILL.md:373`: `herdr agent send w6:p7 "$(cat /tmp/brief.txt)"` (input to another session; line 584 also sends `/compact`).
  4. `S/supervisor/SKILL.md:663-664`: "Run safe Tier-1 reclaim (regenerable build caches and stale `/tmp` caches older than 24 hours)" (deletes files that this run did not create).
- **Effects through another skill:** `S/supervisor/SKILL.md:614` runs `.agro/skills/escalate/scripts/escalate.sh`, which posts to Slack. The advisor workflow (lines 348-366) goes into a brief for another session.
- **Mode:** flagged
- **Verdict:** conforms
- **Places that start the skill or do its steps:** no agent start found. `S/delegate/SKILL.md:189-190`, `S/herdr/SKILL.md:120-121`, and `AGENTS.md:126` link to a rule section; the root block there only prints a path. `S/recover/SKILL.md:14,187` and `S/council/SKILL.md:145` name it as an owner.
- **Lost steps:** none; only the flag changed.
- **Ambiguity:** none

## validate-agro

- **Classification:** side effect
- **Direct side effects:**
  1. `S/validate-agro/references/validation.md:63`: `setsid nohup bash "$SKILL/scripts/run.sh" exedev > run.out 2>&1 < /dev/null &`. The driver creates and destroys a billable VM (`S/validate-agro/scripts/run.sh:24`, `S/validate-agro/scripts/lib.sh:86`, `S/validate-agro/adapters/exedev.sh:3,5`).
  2. `S/validate-agro/references/exedev.md:29`: `ssh exe.dev new --json --name <name> --tag <task-tag>`.
  3. `S/validate-agro/references/exedev.md:81`: `ssh exe.dev rm <name>`.
  4. `S/validate-agro/references/validation.md:99`: `bash $SKILL/scripts/restart-test.sh exedev sync` (restarts a VM).
  5. `S/validate-agro/references/providers.md:100`: `agro node destroy --provider console <id> --yes`.
- **Effects through another skill:** none. `/agro` § Shared safety (`S/validate-agro/SKILL.md:25`) holds rules only.
- **Mode:** flagged
- **Verdict:** conforms
- **Places that start the skill or do its steps:** `S/agro/SKILL.md:14-15,137` ("For AGRO validation, use `/validate-agro`") is a handoff: `/agro` ends there. `docs/lifecycle-commands.md:28-29` links to the skill for readers.
- **Lost steps:** none; only the flag changed.
- **Ambiguity:** none

## Defects

1. **Stale trigger cases (low).** `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json:143-148` and the other positive `validate-agro` rows expect `"should_trigger": true`. `.agro/scripts/__tests__/skill-triggers.test.ts:9` and its count checks require 10 of them. The model cannot select a flagged skill, and `S/skill-builder/SKILL.md:255-256` says to skip the trigger test for one. The test checks only the fixture shape, so it still passes.
2. **Two readings in the rule's own skill (low).** `S/skill-builder/SKILL.md:309-310`, "ask for a recording through `/agent-browser`"; see the skill-builder section.
3. **Reclaim step without an owner (low).** `S/supervisor/SKILL.md:663` tells the agent to run "Tier-1 reclaim". The tier 1 procedure is now in the flagged `S/health-check-reclaim/SKILL.md:47`, which the supervisor cannot start. The text names neither the skill nor an operator action. The base already had the supervisor text; the split made the owner manual-only.
4. **Contradiction in rsi, also in the base (low).** `S/rsi/SKILL.md:360` says "Never push", but `S/rsi/SKILL.md:340-342` puts text in the PR. The text does not say who does these steps.
5. **Commas in `allowed-tools`, also in the base (low).** `S/explainer-video/SKILL.md:12` and `S/supervisor/SKILL.md:16` use commas. `S/skill-builder/SKILL.md:159` says "No commas".

## Recheck at aa667746

Input: `git diff 131150ff aa667746 -- .agro/skills` and the changed sections. Read only.
The other five skills of this review have no change in that range.

| Name | Classification | Mode | Verdict | Best citation |
|---|---|---|---|---|
| skill-builder | none | automatic | conforms | Closest candidate is unchanged: `S/skill-builder/SKILL.md:246`, undone at line 247 |
| rsi | side effect | flagged | conforms | `S/rsi/SKILL.md:343`, "Put the loop table from the ledger in the PR `Verification` section." |
| supervisor | side effect | flagged | conforms | `S/supervisor/SKILL.md:245`, the bypass-mode launch; `:616`, the Slack escalation |

- **skill-builder:** `:125-128` now defers to § Side-effect rule. No rule is lost: the handoff rule stays at `:66-67` and the reach rule at `:64-65`.
- **rsi:** `:333-338` keeps the operator approval and adds a stop before `/rsi`. No agent starts `/rsi`.
- **supervisor:** `:357-361` and `:677-682` move `prd.json` after the operator approval. This adds a gate and agrees with `/delegate` § Set up the task. The cache removal (`:665-666`) is still a side effect.

### Status of the first defects

1. Stale trigger cases: fixed. The fixture holds no `validate-agro` row.
2. "ask for a recording through `/agent-browser`" (`S/skill-builder/SKILL.md:309-310`): open, unchanged.
3. Reclaim step without an owner: fixed. `S/supervisor/SKILL.md:665-666` states its own step and does not use the "Tier-1" term.
4. rsi "Never push" contradiction: open and wider; see below.
5. Commas in `allowed-tools`: open, unchanged.

### New defects

- **Contradiction in rsi (low).** `S/rsi/SKILL.md:335-336` says "The agent does the steps of that section. The steps open the issue, create `task/<N>-<branch-slug>`, and open the draft PR." The section also pushes (`S/git/SKILL.md:319`). `S/rsi/SKILL.md:363` says "Never push, never open a PR, and never create an issue." The base text named the `/git` procedure as the actor; the new text names the agent. The limit needs a scope, for example "During the loops". The steps run before the operator types `/rsi`, so the intent is clear, but the text does not say so.

- **Missing step on the rsi PR path (low).** Only `/delegate` § Set up the task step 2 (`S/delegate/SKILL.md`, "Write the PR number to `pr` in `prd.json`") writes `pr`. `S/rsi/SKILL.md:337` forbids `/delegate`, and neither `/rsi` nor `/git` § Draft PR for a task writes `pr`. `/git` § Ready for review (`S/git/SKILL.md:340-342`) runs `next.sh`, which prints `blocked prd.json has no pr` (`S/delegate/scripts/next.sh:108`).

No lost gate. No instruction for an agent to start a flagged skill or to do its steps.

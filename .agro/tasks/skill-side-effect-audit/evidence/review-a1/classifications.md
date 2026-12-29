# Classifications: review-a1

HEAD: 131150fffc76617faed09379e8925defad25b032. Method: files read only; no skill or script run.
Paths are relative to the execution directory. `S/` means `.agro/skills/`.
The classification of each skill was decided before `gate.md` was read.

## skill-builder

- Side-effect steps: none.
- Effects through another skill: none. `S/skill-builder/SKILL.md:309` asks for a recording through `/agent-browser` only if the evidence covers browser interaction.
- Classification: none
- Mode: automatic
- Verdict: conforms
- Callers of a flagged skill: not applicable (not flagged, no split).
- Ambiguity: none for this skill. See defect D2 for the rule text.
- Closest candidate: `S/skill-builder/SKILL.md:246` "run `git add -N <new-file>` for each untracked file". Line 247 undoes the change with `git reset -q -- <new-file>`, so it is "a local change that the same run undoes". Second candidate: `S/skill-builder/SKILL.md:113` copies the skill to a `mktemp -d` directory, a scratch file. Skill edits are task project files. A test case with side effects uses disposable state (`:292`). `references/skill.md:110` says "`skill-builder` publishes nothing".

## compact-handoff

- Side-effect steps: none.
- Effects through another skill: none.
- Classification: none
- Mode: automatic (the flag was removed; no other text changed against 207934a3)
- Verdict: conforms
- Callers of a flagged skill: not applicable.
- Ambiguity: none
- Closest candidate: `S/compact-handoff/SKILL.md:93` "/compact <compaction instruction>". The skill prints the command for the operator to paste. Line 18 says "Produce two prompts. Execute neither. Change no files".

## behavioral-training

- Direct side-effect steps:
  1. `S/behavioral-training/SKILL.md:113-114` "If the operator asks for the write, run `publish` again with `--apply`" (writes to a data store).
  2. `S/behavioral-training/SKILL.md:115` "Remove a test publication with `--retract --apply`" (deletes from a data store; `scripts/lib/publish.mjs:396` calls `deleteScore` or `deleteItem`).
  3. `S/behavioral-training/SKILL.md:121-122` "Propose one `AGENTS.md`, skill, or workflow change on a separate branch and pull request" (new branch and PR).
- Effects through another skill: none.
- Classification: side effect
- Mode: flagged
- Verdict: conforms
- Places that start it or do its steps by link: none in skills, hooks, scripts, or `AGENTS.md`. `docs/integrations/langfuse.md:337-385` is an operator guide that shows the same stage commands; its command list has the publish dry run without `--apply`.
- Lost steps: none. The diff adds only the flag.
- Ambiguity: none. The operator condition on step 1 is a confirmation step, which the rule says does not change the result.

## explainer-video

- Direct side-effect steps:
  1. `S/explainer-video/SKILL.md:187-188` "Put review notes, check results, and disclosures in the PR body." (ruling 3: text in a PR is a step).
- Not counted: `edge-tts` synthesis (`:82`, a request to a service that stores nothing), the `/tmp/<slug>` files, and the `rmtree` of the frames directory (`scripts/render-canvas.py:200`), which are scratch files.
- Effects through another skill: the optional benchmark at `:235-238` runs `/agent-browser` and `/grade`. Not needed for the result, not analyzed further.
- Classification: side effect
- Mode: flagged
- Verdict: conforms
- Places that start it or do its steps by link: none.
- Lost steps: none. The diff adds only the flag.
- Ambiguity: none after ruling 3. The whole classification rests on this one sentence. Without it, the direct steps give `none`.

## release

- Direct side-effect steps:
  1. `S/release/SKILL.md:167` `git push "${REMOTE}" "${SHA}:refs/heads/${TARGET}"` (push to the release branch; it triggers publication).
  2. `S/release/SKILL.md:88` "Push the branch." (pre-release on an experiment branch).
- Effects through another skill: none. The push triggers the release workflow (`:163-164`).
- Classification: side effect
- Mode: flagged
- Verdict: conforms
- Places that name it: `S/git/SKILL.md:280` "See `/release` for the fast-forward promotion" (handoff); `S/improve/SKILL.md:95` (out of scope statement); `docs/contributing.md:107-108` (names the owner by file path, for contributors). None starts it.
- Lost steps: none. The diff adds only the flag.
- Ambiguity: none

## rsi

- Direct side-effect steps:
  1. `S/rsi/SKILL.md:164` "Create the worker branch `rsi/<run-slug>-loop-<k>`" (new branch).
  2. `S/rsi/SKILL.md:287` "`bash .agro/scripts/git-maintenance.sh reset-hard HEAD`" (discards uncommitted work; on resume, a different run can have made the changes).
  3. `S/rsi/SKILL.md:340` "Put the loop table from the ledger in the PR `Verification` section."
  4. `S/rsi/SKILL.md:342` "Put the `REVIEW` lines in the PR `## Manual review` section."
  5. `S/rsi/SKILL.md:306` "`bash .agro/scripts/git-maintenance.sh branch-delete rsi/<run-slug>-loop-<k>`" (deletes a branch from an earlier run).
- Effects through another skill: `/worktrees` CREATE and REMOVE add and remove worktrees (`:164-166`, `:248-249`).
- Classification: side effect
- Mode: flagged
- Verdict: conforms
- Places that name it: `S/grade/SKILL.md:14` and `:445` (routing), `S/improve/SKILL.md:11` (routing), `S/state-machines/SKILL.md:316` (a future condition). None starts it.
- Lost steps: none. The diff changes two "Run `/rsi`" steps to "The operator runs `/rsi`", which agrees with the flag.
- Ambiguity: none

## supervisor

- Direct side-effect steps:
  1. `S/supervisor/SKILL.md:245` `herdr pane run w7:p4 "env -u AGRO_SUPERVISOR_PANE claude --dangerously-skip-permissions"` (starts an unattended agent).
  2. `S/supervisor/SKILL.md:224` `herdr tab create --workspace w7 ...` (changes shared Herdr state).
  3. `S/supervisor/SKILL.md:373` `herdr agent send w6:p7 "$(cat /tmp/brief.txt)"` (directs another session).
  4. `S/supervisor/SKILL.md:663` "Run safe Tier-1 reclaim (regenerable build caches and stale `/tmp` caches older than 24 hours)" (deletes files that the run did not create).
- Effects through another skill: `S/supervisor/SKILL.md:614` runs `S/escalate/scripts/escalate.sh`, which posts to the operator channel.
- Classification: side effect
- Mode: flagged
- Verdict: conforms
- Places that name it: `S/recover/SKILL.md:14` and `:187`, `S/council/SKILL.md:145` (routing or handoff). `S/delegate/SKILL.md:189-190`, `S/herdr/SKILL.md:120-121`, and `AGENTS.md:126` link to § Harness folder and operator rules. The linked part gives naming and start-folder rules and a read-only root block; `S/delegate/SKILL.md:191-192` limits the start-folder rule to the supervisor and its advisors. None starts the skill.
- Lost steps: none. The diff adds only the flag.
- Ambiguity: none

## validate-agro

- Direct side-effect steps:
  1. `S/validate-agro/references/validation.md:63` `setsid nohup bash "$SKILL/scripts/run.sh" exedev > run.out 2>&1 < /dev/null &`. Line 22 says the driver "creates one VM, runs one check in the VM, and destroys the VM" (billable third-party resource).
  2. `S/validate-agro/references/exedev.md:29` `ssh exe.dev new --json --name <name> --tag <task-tag>`.
  3. `S/validate-agro/references/exedev.md:81` `ssh exe.dev rm <name>`.
  4. `S/validate-agro/references/providers.md:100` `agro node destroy --provider console <id> --yes`.
- Effects through another skill: none. `S/validate-agro/SKILL.md:25` applies the safety rules of `/agro` only.
- Classification: side effect
- Mode: flagged
- Verdict: conforms
- Places that name it: `S/agro/SKILL.md:15` and `:137` (handoff), `docs/lifecycle-commands.md:28-29` (a link to the owner). None starts it.
- Lost steps: none. The diff adds only the flag.
- Ambiguity: none. The driver destroys its own VM, but a VM on a provider is not "a local change that the same run undoes".

## Defects

- D1 (low): `S/supervisor/SKILL.md:663` tells the supervisor to run "Tier-1 reclaim" of build caches. Tier 1 is an action of the flagged `S/health-check-reclaim/SKILL.md:38`, which says "Manual-only". The text names no owner and gives no link. An agent can do a flagged step by other means. The sentence is older than this change; the split made the conflict.
- D2 (low): `S/skill-builder/SKILL.md:78` says "The only exception is `escalate`". Lines 86-87 also say "If another skill or an unattended workflow must start the skill, keep it automatic". Line 72 names both, so the text is workable, but "only exception" admits the reading that a called skill with a side effect must be flagged. No result in this list changes.
- D3 (low): `.agro/tasks/skill-side-effect-audit/gate.md` has stale line citations. It cites `delegate/SKILL.md:174` for the supervisor link; the link is at `:189-190`. It cites `supervisor/SKILL.md:347` and `:351` for `spec` and `/grade`; they are at `:348` and `:352`. It cites `explainer-video/SKILL.md:237` for `/grade`; it is at `:238`.

## Recheck at aa667746

Input: `git diff 131150ff aa667746 -- .agro/skills`. Files read only. Citations are at aa667746.

| Skill | Classification | Mode | Verdict | Basis |
|---|---|---|---|---|
| skill-builder | none | automatic | conforms | Only the contract bullet changed (`:125-128`). It now refers to § Side-effect rule, which still holds the handoff and called-part rulings (`:64-67`). |
| rsi | side effect | flagged | conforms | `:164` creates a branch, `:287` runs `reset-hard`, `:343` and `:345` put text in the PR. |
| supervisor | side effect | flagged | conforms | `:245` launches an agent, `:616` posts through `escalate.sh`, `:665` removes caches. |

No changed text in these skills tells an agent to start a flagged skill. `rsi:337-338` says that no
worker can start `/rsi` and that the agent stops until the operator types it.

### Status of the first defects

- D1: resolved. `S/supervisor/SKILL.md:665` no longer names "Tier-1 reclaim". It still tells the supervisor to remove build caches, now as its own step in a flagged skill.
- D2: unchanged (`S/skill-builder/SKILL.md:78` against `:86-87`).
- D3: not rechecked.

### New defects

- N1 (medium, lost step): the `/rsi` PR path never writes `pr` to `prd.json`. `S/rsi/SKILL.md:333-338` runs only `/git` § Draft PR for a task and forbids `/delegate`. That `/git` section does not write `pr`. The only step that writes it is `S/delegate/SKILL.md:138`. After `US-001` passes, `S/delegate/scripts/next.sh:108` prints "blocked prd.json has no pr", so `/git` § Ready for review cannot get the `push` state. From reading; not run.
- N2 (low, contradiction): `S/rsi/SKILL.md:333-338` gives a plan approval that does not start `/delegate`. `S/delegate/SKILL.md:16-19` says that an approval authorizes the full run and that its section is "the only copy of the approval scope". `S/prd/SKILL.md:235-236` says that after approval the owner is `/delegate <slug>`. Steps 2 and 3 occur before the operator types `/rsi`, and `rsi` is manual-only, so the agent does not have this exception loaded. If the operator says only "approved", the agent follows `/prd` to `/delegate`, and a worker gets a story that it cannot do. No text in `/prd` or `/delegate` names the exception.

# Skill side-effect audit

Status: **complete**. The operator approved four rulings, and the branch applies the changes that
gate G permits (`gate.md`). The final result is first. The audit of the base follows it unchanged,
apart from this status text.

## Final result

Two independent reviewers classified each changed skill at `131150ff`. The 18 pairs agree.
Records: `evidence/review-a1/`, `review-b1/`, `review-a2/`, `review-b2/`.
After the `/simplify` and `/code-review` repairs, the same reviewers checked the changed text again
at `aa667746`. No classification, mode, or verdict changed. They found small text gaps, and the next
commit repairs them.
The second `/code-review` led to three more repair commits, `acecc247`, `0c1a142b`, and `69344c90`.
They change audit, audit-apply, recover-execute, and delegate. The advisor read each diff: no
classification, mode, or verdict changes. The two reviewers did not run again for these commits.

| Skill | Classification | Mode | Verdict |
|---|---|---|---|
| skill-builder, compact-handoff, architect, audit, health-check, recover, prd | none | automatic | conforms |
| behavioral-training, explainer-video, release, rsi, supervisor, validate-agro | side effect | manual-only | conforms |
| audit-apply, health-check-reclaim, recover-execute (new) | side effect | manual-only | conforms |
| delegate, git | side effect | automatic | deferred |

The branch does not change the mode of the other skills:

| Skill | Verdict |
|---|---|
| ci-status, council, improve, state-machines, ste, t3, typesafe-ai | conforms (rulings 1 and 3 decide council, improve, state-machines, and typesafe-ai) |
| escalate | the recorded exception |
| agent-browser, agro, cloudflared, grade, herdr, langfuse, spec, worktrees | deferred |

Total: 34 skills. 23 conform, 1 is the exception, 10 are deferred. The 10 deferred skills still
break the rule. `gate.md` gives the reason for each one.

Rulings: (1) count only the effects that the call reaches, and do not count a handoff; (2) an
instruction to put text in an issue or a PR is a step; (3) a request that stores nothing is not a
post to a service; (4) escalate stays automatic. The rule text is in `skill-builder/SKILL.md`.

Correction: the base audit says that no caller runs spec. `supervisor/SKILL.md` runs it in the
default advisor workflow, so spec is deferred.

Repairs from the review: the supervisor cleanup step no longer uses the tier name of
`/health-check-reclaim`; the `scope-preflight.sh` notice names the correct steps; the trigger
fixture no longer expects the model to select validate-agro.

# Audit of the base

Verdicts marked `*` were provisional until the rulings.

Source: `development` at 8d22bc70. The skills in the working tree equal that commit.
Paths are relative to `.agro/skills/`. Rule: `skill-builder/SKILL.md:50-67`, `:111-113`.
"Current" is the value of `disable-model-invocation`; "unset" means that the field is absent.

## D1. Verdicts

| Skill | Current | Side-effect steps (or closest candidate) | Classification | Verdict |
|---|---|---|---|---|
| agent-browser | unset | `agent-browser/SKILL.md:151` appends to `/etc/hosts` with sudo; `:81` installs the tool; `agent-browser/references/dashboard.md:56` starts a public tunnel | side effect | should be manual-only |
| agro | unset | `agro/SKILL.md:54` destroys a node; `:82` pushes to a node remote; `agro/references/node.md:112` creates a node | side effect | should be manual-only |
| architect * | unset | `architect/SKILL.md:111` puts the brief in an issue body or comment | side effect | should be manual-only |
| audit | unset | `audit/references/pr.md:13` writes a proof comment; `audit/references/prs.md:20` closes PRs; `audit/SKILL.md:102-103` gates GitHub writes; `audit/references/drift.md:40` fetches remote refs | side effect | should be manual-only |
| behavioral-training | unset | `behavioral-training/SKILL.md:112` publishes to Langfuse; `:114` retracts a publication; `:120-121` branch and PR | side effect | should be manual-only |
| ci-status | unset | Closest: `ci-status/SKILL.md:50` watches PR checks; a read-only command | none | conforms |
| cloudflared | unset | `cloudflared/scripts/run.sh:89` opens a public tunnel; `:87` kills a tmux session; `cloudflared/SKILL.md:105` routes DNS | side effect | should be manual-only |
| compact-handoff | true | Closest: `compact-handoff/SKILL.md:19` "Execute neither. Change no files"; prints text only | none | should load automatically |
| council * | unset | Closest: `council/SKILL.md:63` local run records; `:65` forbids external change | none | conforms |
| delegate | unset | `delegate/SKILL.md:69` pushes; `:74` runs `gh pr ready`; `:273` edits the PR; `:274` removes worktrees and branches | side effect | should be manual-only |
| escalate | unset | `escalate/scripts/escalate.sh:390` posts to the webhook; `:336` sends text to a Herdr pane | side effect | should be manual-only |
| explainer-video * | unset | `explainer-video/SKILL.md:186-187` puts notes in the PR body; `:236-237` runs `/agent-browser` and `/grade` (optional) | side effect | should be manual-only |
| git | unset | `git/SKILL.md:293` opens an issue; `:309` creates a branch; `:317` pushes; `:327` opens a PR; `:383` deletes a branch | side effect | should be manual-only |
| grade | unset | `grade/SKILL.md:357` pushes the fix commit; `:359` runs `gh pr edit` | side effect | should be manual-only |
| health-check | unset | `health-check/SKILL.md:182` prunes the shared Docker build cache; `:140` removes containers; `:142` removes volumes | side effect | should be manual-only |
| herdr | unset | `herdr/SKILL.md:101` submits a command in another pane; `:124` starts an agent; `:134` opens a workspace | side effect | should be manual-only |
| improve * | unset | Closest: `improve/SKILL.md:42` passes a brief to `/council` | none | conforms |
| langfuse | unset | `langfuse/references/prompt-migration.md:66` creates prompts; `langfuse/references/judge-calibration.md:18` creates an evaluator; `langfuse/references/skill-feedback.md:28` submits feedback | side effect | should be manual-only |
| prd | unset | `prd/SKILL.md:238` opens the issue; `:240` runs the branch, push, and draft PR steps (`git/SKILL.md:309`, `:317`, `:327`); `:241` runs `/delegate` | side effect | should be manual-only |
| recover | unset | `recover/SKILL.md:201` closes a tab; `:191` starts an agent; `:197` sends a prompt | side effect | should be manual-only |
| release | unset | `release/SKILL.md:166` pushes to the release branch; `:87` pushes a pre-release branch | side effect | should be manual-only |
| rsi | unset | `rsi/SKILL.md:163` creates a branch; `:252` deletes a branch; `:286` discards uncommitted changes | side effect | should be manual-only |
| skill-builder * | unset | Closest: `skill-builder/SKILL.md:231-232` `git add -N`, undone in the same step; `:294-295` asks for a recording through `/agent-browser` | none | conforms |
| spec | unset | `spec/SKILL.md:65` creates a repository; `:114` pushes; `spec/references/serve.md:123` opens a public tunnel | side effect | should be manual-only |
| state-machines * | unset | `state-machines/SKILL.md:264` hands an unattended run to `/escalate` | side effect | should be manual-only |
| ste | unset | Closest: `ste/SKILL.md:114` fixes the task file; the checker writes no file (`:209`) | none | conforms |
| supervisor | unset | `supervisor/SKILL.md:244` starts an agent; `:372` sends text to a pane; `:613` runs the escalation script | side effect | should be manual-only |
| t3 | true | `t3/scripts/t3-code.sh:270` starts a persistent server; `t3/SKILL.md:99` publishes on the tailnet | side effect | conforms |
| typesafe-ai * | unset | Closest: `typesafe-ai/SKILL.md:32` live key check, one POST at `.agro/scripts/typesafe.mjs:212` | none | conforms |
| validate-agro | unset | `validate-agro/scripts/run.sh:24` creates a provider VM; `validate-agro/adapters/exedev.sh:5` removes a VM; `validate-agro/references/exedev.md:14` adds an SSH key | side effect | should be manual-only |
| worktrees | unset | `worktrees/SKILL.md:156` creates a branch; `:238` deletes a branch; `:284` deletes a project clone | side effect | should be manual-only |

Counts: 7 conform, 23 should be manual-only, 1 should load automatically. Total 31.

## D2. Recommendations for the 24 nonconforming skills

Effect of the flag in Claude Code (https://code.claude.com/docs/en/skills): the description leaves
the context, the model cannot start the skill, the skill is not preloaded into subagents, and a
session-scoped scheduled task cannot run it. An operator can still type `/name`. The page does not
say whether a skill can start a flagged skill, or whether the model can read its file. So a caller
that says "run `/x`" is at risk. A caller that runs a script by path still works.
"Callers" come from a search of tracked skills, hooks, scripts, CLI code, and `AGENTS.md` files.

### Flag (11)

| Skill | Reason | What breaks |
|---|---|---|
| behavioral-training | Data-store writes. An operator starts each analysis. | No caller runs it. |
| cloudflared | It exposes a port to the public. | `agent-browser/references/dashboard.md:56` and `t3/SKILL.md:132` name the skill. `spec/references/serve.md:123` runs the script by path and still works. |
| delegate | Its approval scope includes push and `gh pr ready`. | `prd/SKILL.md:241` runs it after approval in chat: the operator must type `/delegate <slug>`. `council/SKILL.md:57`, `grade/SKILL.md:347`, and `rsi/SKILL.md:190` use its worker rules by file link: say "read the file" there. Advisor briefs that say "through /delegate" need the same wording. |
| explainer-video * | No caller needs automatic loading. | No caller runs it. If the PR-body line is not a step, keep it automatic. |
| grade | Commits, pushes, and PR edits. | `supervisor/SKILL.md:351` and `explainer-video/SKILL.md:237` run it. An advisor must receive `/grade` as typed input. |
| release | It starts a public release. This is the clearest case. | No caller runs it. `git/SKILL.md:280` only points to it. |
| rsi | It creates branches and discards changes. | No caller runs it. |
| spec | It creates a repository, pushes, and shares pages. | No caller runs it. |
| supervisor | It starts agents with permission prompts off. | No caller runs it. `delegate/SKILL.md:174`, `herdr/SKILL.md:120`, and `AGENTS.md:126` link to a section by path. |
| validate-agro | It creates billable VMs. | `agro/SKILL.md:137` only routes to it. |
| state-machines * | See the split alternative below. | No caller runs it. The flag loses automatic use for bug analysis. |

For state-machines, a smaller remedy exists: change `:264` to name the operator as the owner of
the ruling. The skill then has no side effect and stays automatic. Prefer this remedy.

### Split into an automatic advice skill and a manual action skill (11)

| Skill | Automatic part | Manual part | What breaks if the whole skill is flagged |
|---|---|---|---|
| agent-browser | Open, snapshot, screenshot, diagnose | Install, `/etc/hosts` edit, dashboard tunnel, sign-in | The UI gate at `audit/references/implementation.md:152` and `:160`, and evidence capture at `spec/references/evidence.md:18`, also in unattended runs |
| agro | Shared safety, profiles, "Select where work runs" | Create, destroy, push to a node, gateway | Agents lose the choice of where work runs. `delegate/SKILL.md:191` and `worktrees/SKILL.md:264` link by path |
| architect * | The brief | The issue write at `:111` | The model no longer offers a brief before `/prd`. Smaller remedy: make `:111` only propose the record |
| audit | Report-only targets, without the `drift` fetch | `pr --proof` and the `prs` actions | `git/SKILL.md:197` and `state-machines/SKILL.md:263` run it |
| git | Titles, branch names, PR bodies, changelog, guard rules | Issue, branch, push, PR, cleanup | `git/SKILL.md:15` says to always load it. `prd/SKILL.md:238-240` and `delegate/SKILL.md:372` run its steps. Agents would commit without the conventions |
| health-check | Snapshot, sizing, verdict | Reclaim tiers 1 to 4 | `audit/references/full.md:15` runs it with `--dry-run` |
| herdr | List, read, wait, health check | Send, run, start, close, open | `supervisor/SKILL.md:283` sends agents to it for each other pane command |
| langfuse | Queries and docs lookup | Prompt, evaluator, score, and feedback writes | Trace lookups need a typed command. `behavioral-training/SKILL.md:13` routes to it |
| prd | Sections 1 to 6: write the plan | Section 7: move it to `/delegate` | `delegate/SKILL.md:106` runs it. Plan requests in plain words no longer load it |
| recover | Locate the session and emit the bundle | "Optional: execute recovery in Herdr" | Dropped-session requests in plain words no longer load it |
| worktrees | DECIDE, DETECT BASE, LIST, STALE AUDIT | CREATE, ISOLATE, REMOVE, PROJECT CLONE | `delegate/SKILL.md:146` runs DECIDE before each dispatch, also in unattended runs. `git/SKILL.md:296` and `rsi/SKILL.md:165` run it |

After a split, callers that need the action part have the same limit as callers of a flagged
skill. Point them to a file or a script by path, or record that the operator starts the action.

### Keep automatic as a recorded exception (1)

**escalate.** The rule gives `side effect`: it posts to a service. The evidence for an exception:

- Its description targets unattended sessions. No operator is present to type `/escalate`, so a
  manual-only `/escalate` cannot do its one job.
- `delegate/SKILL.md:76` and `:259` run it when a task is blocked, and
  `agent-browser/references/auth.md:140` runs it when sign-in fails.
- The flag does not break everything. The Stop hook runs the script by path
  (`.agro/hooks/task-next-stop.sh:89-90`), `supervisor/SKILL.md:613` does too, and
  `agro escalate` stays available as a command.
- What is lost: an unattended session outside `/delegate` no longer learns that the channel
  exists, so its blocker can go unseen.

The rule text permits no exception ("Nothing else changes this result",
`skill-builder/SKILL.md:63`). The operator must record this one.

### Remove the flag (1)

**compact-handoff.** It has no side effect, so the rule says not to set the field. Nothing breaks:
no skill runs it, and `/compact-handoff` still works. The cost is one more description in the
context of each session. If the operator set the flag to avoid that cost, record an exception.

## Rule ambiguities

**A1. "through another skill that it runs. Read the called skill to find its effects"**
(`skill-builder/SKILL.md:111-112`). The trigger for BLOCKED. Two questions are open: does a caller
inherit each effect of the called skill, or only the effects that its own call reaches? And is a
handoff to a skill a run of that skill?

| Skill | Effects that the call reaches, handoff is not a run | Each effect of the called skill, handoff is a run |
|---|---|---|
| council | none | side effect (`/delegate` pushes) |
| improve | none | side effect (through `/council`) |
| skill-builder | none | side effect (`/agent-browser` edits `/etc/hosts`) |
| state-machines | none | side effect (`/escalate` posts) |

A1 decides these four results. It also supplies the second ground for explainer-video. The table
in D1 uses "effects that the call reaches" and counts the unattended `/escalate` handoff as a run,
as both reviewers did. Recommended ruling: count only the effects that the call reaches, and do
not count a handoff. This ruling moves state-machines to `conforms`.

**A2. "a step"** (`:50`, `:112-113`). Is a sentence about where text belongs a step? It decides
architect (`:111`) and is the direct ground for explainer-video (`:186-187`). Recommended ruling:
an imperative that names an external destination is a step.

**A3. "a post to a service"** (`:53`). Does a POST that stores nothing known count? It decides
typesafe-ai. Recommended ruling: no, because the test is a change of state.

**Gap.** The rule has no case for a skill that must act when no operator is present (escalate).

## Method

- Four reviewers gave each skill two independent classifications: `r1a/`, `r1b/`, `r2a/`, `r2b/`. Their brief is `reviewer-brief.md`.
  All reviewers were the same model family, so shared bias is possible.
- The 31 pairs agree. No third classification was necessary.
- Two differences exist inside agreed results. For explainer-video, r1a used the PR-body line and
  r2a used the `/agent-browser` call. For skill-builder, neither reviewer flagged A1; the advisor
  added it.
- The advisor printed and read each line cited in D1 and in the reviewer files. All match.
- A guard blocked the final citation check of r1a. r1a stopped and did not retry. The advisor
  check covers those lines.
- `/audit skills` was not run. It scores freshness, usage, links, and format, not side effects.
- Reviewers searched, but did not fully read, some secondary references of langfuse,
  state-machines, validate-agro, and herdr. Of these, only state-machines could change.

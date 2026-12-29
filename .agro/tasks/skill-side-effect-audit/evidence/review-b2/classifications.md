# Classifications: review-b2

Paths are relative to the execution directory. Skill paths start at `.agro/skills/`.
Baseline for lost steps: `207934a3`.

## architect

- **Side-effect steps**: none.
- **Direct effects**: none. **Reached effects**: none. `architect/SKILL.md:37` permits `/delegate` only for "parallel" and "independent source reads" (lines 37-38). The rule counts only the part that the call reaches.
- **Classification**: none
- **Mode**: automatic
- **Verdict**: conforms
- **Closest candidate**: `architect/SKILL.md:111` "This skill writes no issue and no comment. Propose the record". The text of the record goes to the operator or the implementation owner (`:113`), so the step is a handoff.
- **Split check**: the baseline step "Put the architect brief in the issue body or an issue comment." is now a proposal. No other step is lost.
- **Ambiguity**: `architect/SKILL.md:37` "Use `/delegate` only for bounded, self-contained fan-out". Reading 1: use only the dispatch rules for reads, so none. Reading 2: start the full `/delegate` procedure, which reaches a push and a PR. The words "independent source reads" support reading 1.

## audit

- **Side-effect steps**: none.
- **Direct effects**: none. The routes read Git and GitHub, print a report, and write files only in a temp directory that the same run makes (`audit/scripts/audit-run.sh:128`) and removes (`audit/scripts/audit-run.sh:133`).
- **Reached effects**: none. `audit/references/full.md:15` composes `/health-check "target" --dry-run`, which is read-only. The `/ci-status` fallback of `audit/references/implementation.md:119` only reads.
- **Classification**: none
- **Mode**: automatic
- **Verdict**: conforms
- **Closest candidate**: `audit/SKILL.md:106-110`, the table of `/audit-apply` commands. The operator types each command, so it is a handoff. The PR body edit in `audit/references/reviewer-evidence-doc.md:35` belongs to the caller (`:27-30`).
- **Split check**: each GitHub write of the baseline is in `/audit-apply`. The `git fetch` of the drift route is now a recommended command (`audit/references/drift.md:54`, `:148`), not a step.
- **Ambiguity**: `audit/SKILL.md:101` "the single audit log" (also `:61` "exactly one locked terminal append"). Reading 1: a persistent shared log, which can count as a side effect. Reading 2: one printed line. `audit/scripts/audit-run.sh:191-192` prints to stderr and writes no log, so the result is none.

## audit-apply

- **Side-effect steps**:
  1. `audit-apply/SKILL.md:71` "5. Write to GitHub."
  2. `audit-apply/SKILL.md:76` "`--proof` is the sole focused write"
  3. `audit-apply/SKILL.md:83` "`close`: close touches only targets older than `--close-stale-days`."
  4. `audit-apply/SKILL.md:82` "`labels`: label application skips absent labels without creating them."
  5. `audit-apply/SKILL.md:90` "Issue create/update/comment/label operations require all of"
- **Direct effects**: all five. **Reached effects**: none, because `/audit` only reads.
- **Classification**: side effect
- **Mode**: flagged
- **Verdict**: conforms
- **Places that start it or do its steps by link**: none. `audit/SKILL.md:108-110`, `audit/references/pr.md:13`, `audit/references/prs.md:19`, and `audit/references/external-proposal-audit.md:5` tell the operator to type the command.
- **Lost steps**: none. The previews, `freshPreAction`, the marker, the duplicate check, the close limit, and the ban on `gh pr ready` are present.
- **Ambiguity**: none

## health-check

- **Side-effect steps**: none.
- **Direct effects**: none. **Reached effects**: none.
- **Classification**: none
- **Mode**: automatic
- **Verdict**: conforms
- **Closest candidate**: `health-check/SKILL.md:175` "Propose the kill to the user with the process name, RSS, and estimated RAM freed — do not auto-kill." It is a proposal. The snapshots under `mktemp -d` (`:40`) are scratch files. The `docker` commands only read.
- **Split check**: the tier-1 prune and the tier 2-4 removals are in `/health-check-reclaim`. No step is lost. One script message is stale (defect 1).
- **Ambiguity**: none

## health-check-reclaim

- **Side-effect steps**:
  1. `health-check-reclaim/SKILL.md:53` "docker builder prune -f"
  2. `health-check-reclaim/SKILL.md:69` "Run the removal only on explicit approval."
  3. `health-check-reclaim/SKILL.md:39` "Remove **exited/abandoned** containers (`docker rm <id>`) + their images"
  4. `health-check-reclaim/SKILL.md:40` "Dangling images (`docker image prune -f`)"
  5. `health-check-reclaim/SKILL.md:41` "Orphaned volumes (`docker volume prune` / named `docker volume rm`)"
- **Direct effects**: all five. **Reached effects**: none, because steps 1, 2, and 4 of `/health-check` only read.
- **Classification**: side effect
- **Mode**: flagged
- **Verdict**: conforms
- **Places that start it or do its steps by link**: none. `health-check/SKILL.md:19`, `:209`, and `:240` name the operator as the person who types the command. See observation A for a tier-1 reclaim instruction without a link.
- **Lost steps**: none. The ladder, the gates, the before/after check, and `--dry-run` are present.
- **Ambiguity**: none

## recover

- **Side-effect steps**: none.
- **Direct effects**: none. **Reached effects**: none.
- **Classification**: none
- **Mode**: automatic
- **Verdict**: conforms
- **Closest candidate**: `recover/SKILL.md:176` "If the operator asks to execute the recovery in Herdr, emit the bundle, tell the operator to type `/recover-execute`" (lines 176-177), then stop. It is a handoff. The resume command and the prompt are printed text.
- **Split check**: the eight Herdr steps are in `/recover-execute` with the same commands. No step is lost.
- **Ambiguity**: none

## recover-execute

- **Side-effect steps**:
  1. `recover-execute/SKILL.md:50` "Close the old dropped tab with `herdr tab close <old-tab>`."
  2. `recover-execute/SKILL.md:40` "`herdr pane run <new-pane> '<resume-cmd>'`"
  3. `recover-execute/SKILL.md:46` "`herdr agent send <new-pane> '<prompt>'`"
  4. `recover-execute/SKILL.md:36` "`herdr tab create --workspace <ws> --cwd <cwd> --label <label>-2 --no-focus`"
  5. `recover-execute/SKILL.md:52` "`herdr tab rename <new-tab> <label>`"
- **Direct effects**: all five. **Reached effects**: none, because steps 1 to 5 of `/recover` only read.
- **Classification**: side effect
- **Mode**: flagged
- **Verdict**: conforms
- **Places that start it or do its steps by link**: none. `recover/SKILL.md:177` tells the operator to type it. `recover/SKILL.md:185` is a table link that says "The operator types the command."
- **Lost steps**: none. The new text adds stop conditions.
- **Ambiguity**: none

## prd

- **Side-effect steps**: none.
- **Direct effects**: none. **Reached effects**: none. The skill reads `/ste` and runs its local checker.
- **Classification**: none
- **Mode**: automatic
- **Verdict**: conforms
- **Closest candidate**: `prd/SKILL.md:215`, the heredoc that writes `.agro/tasks/<slug>/prd.md`. The plan is a project file of the task. The second candidate, `prd/SKILL.md:236` "approval, the owner is `/delegate <slug>`", is a handoff after "and stop" (`:234`).
- **Split check**: baseline section 7 (issue, conversion, branch, draft PR) is in `delegate/SKILL.md:122-133`. The approval condition moved with it. No step is lost.
- **Ambiguity**: none

## delegate

- **Side-effect steps**:
  1. `delegate/SKILL.md:69` "Push the task branch"
  2. `delegate/SKILL.md:74` "Run `gh pr ready` (`/git` § Ready for review)"
  3. `delegate/SKILL.md:130` "1. Open the issue."
  4. `delegate/SKILL.md:289` "remove the worktrees and worker branches of the wave" (lines 289-290)
  5. `delegate/SKILL.md:76` "Run `/escalate` one time"
- **Direct effects**: push, `gh pr ready`, PR body edits, worktree and branch removal.
- **Reached effects**: the issue, the branch, the first push, and the draft PR through `/git` § Draft PR for a task (`delegate/SKILL.md:130`, `:132`); a post through `/escalate` (`:76`); a worktree through `/worktrees`.
- **Classification**: side effect
- **Mode**: automatic
- **Verdict**: deferred (`gate.md:54`)
- **Flagged skills that it starts**: none. `delegate/SKILL.md:189-190` links to a rule section of `/supervisor`, not to its procedure.
- **Split check**: § Set up the task holds each step of baseline `/prd` section 7.
- **Ambiguity**: none

## git

- **Side-effect steps**:
  1. `git/SKILL.md:318` "git push -u origin <prefix>/<N>-<slug>"
  2. `git/SKILL.md:294` "gh issue create --title"
  3. `git/SKILL.md:328` "gh pr create --draft --base $BASE"
  4. `git/SKILL.md:310` "git checkout -b <prefix>/<N>-<slug> $BASE"
  5. `git/SKILL.md:383` "Delete the local task branch:"
- **Direct effects**: all five. **Reached effects**: a worktree through `/worktrees` (`git/SKILL.md:297`).
- **Classification**: side effect
- **Mode**: automatic
- **Verdict**: deferred (`gate.md:72`)
- **Flagged skills that it starts**: none. `git/SKILL.md:280` "See `/release` for" is information.
- **Split check**: only the pointer from `/prd` § 7 to `/delegate` § Set up the task changed.
- **Ambiguity**: none

## Defects

1. `health-check/scripts/scope-preflight.sh:107`: "steps 2 and 5 and the tier 1-4 reclaim ladder are SKIPPED here". `/health-check` has no ladder now, and `health-check/SKILL.md:55` skips steps 2, 4, and 5. The skill tells the agent to show this line to the user.
2. `audit/SKILL.md:61`, `:98`, `:101` and `audit/references/full.md:21`: the text names a locked append and an audit log. `audit/scripts/audit-run.sh:191-192` only prints to stderr. The text is older than this task, but it is the only phrase in `/audit` that can change its classification.
3. `gate.md:54` and `gate.md:72`: the evidence says that `/prd` runs `/delegate` and `/git`. The split made `/prd` stop at a handoff (`prd/SKILL.md:234-236`). Both deferrals still have other evidence in the same rows: the supervisor briefs for `/delegate`, and `/delegate` for `/git`.

## Observations, not defects of the classification

- A. `supervisor/SKILL.md:663` "Run safe Tier-1 reclaim (regenerable build caches and stale `/tmp`" tells an agent to do a step like tier 1 of `/health-check-reclaim`. It has no skill name and no link, and `/supervisor` is itself flagged.
- B. `audit-apply/SKILL.md:94-95` accepts `--confirm` in the typed command as the confirmation. With `--confirm` in the first command, the operator does not see the preview before the write. The baseline had the same flag contract.

## Recheck at aa667746

Input: `git diff 131150ff aa667746 -- .agro/skills`. The sections above describe 131150ff; their line numbers can differ now.

| Skill | Classification | Mode | Verdict | Reason |
|---|---|---|---|---|
| audit | none | automatic | conforms | The new drift step reads the time of `FETCH_HEAD` with `stat`. Each route still gives the operator a command and stops. |
| audit-apply | side effect | flagged | conforms | "5. Write to GitHub." The general rule still requires a preview and a confirmation for each write. |
| health-check | none | automatic | conforms | The skill gives the `kill` command to the operator: "This skill does not run the command." |
| health-check-reclaim | side effect | flagged | conforms | `docker builder prune -f`. The confirmation of tiers 2-4 is unchanged. |
| recover-execute | side effect | flagged | conforms | `herdr tab close <old-tab>`. The stop conditions remain, and a closed old tab has its own path. |
| delegate | side effect | automatic | deferred | Push, PR, and issue steps. The approval condition remains in § Set up the task. |
| git | side effect | automatic | deferred | `git push -u origin`, `gh issue create`. Only the text around the steps changed. |

No changed text tells an agent to start a flagged skill or to do its steps.

### New defect

1. Minor, lost gate: `delegate/SKILL.md` § Set up the task, item "Branch", says "if the task branch exists locally or on `origin`, check out that branch", and "Start at the first missing step". The check for uncommitted tracked changes is inside step 2 of `git/SKILL.md` § Draft PR for a task. When the branch exists, step 2 is complete, so the agent can skip the check and carry operator changes to the task branch. It does not change the classification.

### Earlier findings

- Defect 1 (`scope-preflight.sh`): fixed.
- Defect 2 (audit log text in `audit/SKILL.md` and `audit/references/full.md`): open. The script still only prints to stderr.
- Defect 3 (`gate.md` evidence): fixed by the section "Notes after the splits".
- Observation A (`/supervisor` tier-1 reclaim): the tier name is gone. The text still asks for the removal of build caches, in a skill that is itself flagged.
- Observation B (`--confirm` before the preview): reduced. A typed `--confirm` now counts only when the operator saw the recommendation. The operator can still miss the result of the fresh duplicate check, for example an update in place of a create, before the write.

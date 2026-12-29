# Classifications: review-a2

Method: static read at commit 131150ff. No skill and no script ran. Paths are relative to the
execution directory. `S` means `.agro/skills`. The classification of each skill was fixed before
the read of `gate.md`. The compare base is 207934a3.

## architect

- **Direct side effects**: none.
- **Reached side effects**: none. `/delegate` is limited to parallel source reads.
- **Classification**: `none`
- **Mode**: `automatic`
- **Verdict**: `conforms`
- **Split**: the write step of the base ("Put the architect brief in the issue body or an issue
  comment.") is now a proposal. `S/architect/SKILL.md:111` "This skill writes no issue and no
  comment." No other step was lost.
- **Ambiguity**: `S/architect/SKILL.md:37` "Use `/delegate` only for bounded, self-contained
  fan-out". Reading 1: only a dispatch of read-only workers, thus `none`. Reading 2: the
  `/delegate` procedure, which opens an issue and pushes, thus `side effect`. Lines 37 to 39 limit
  the use to "independent source reads", and the rule counts only the reached part. Reading 1 is
  the better one, but `/delegate` names no read-only part.
- **Closest candidate**: `S/architect/SKILL.md:112` "and give the brief as the text for the issue
  body or an issue comment." The operator or the implementation owner writes the issue, so this is
  a handoff.

## audit

- **Direct side effects**: none.
- **Reached side effects**: none. `/ci-status` only reads. `/health-check --dry-run` only reads.
- **Classification**: `none`
- **Mode**: `automatic`
- **Verdict**: `conforms`
- **Split**: the GitHub writes went to `/audit-apply`. Three routes and the dispatcher name it, and
  each tells the operator to type the command: `S/audit/SKILL.md:103`,
  `S/audit/references/pr.md:13`, `S/audit/references/prs.md:19`,
  `S/audit/references/external-proposal-audit.md:5`. No write rule was lost. The fetch steps of
  `drift.md` became recommendations to the operator.
- **Ambiguity**: `none`. `S/audit/SKILL.md:101` "the single audit log" suggests a persistent
  append, but `S/audit/scripts/audit-run.sh:191` prints the record to stderr only.
- **Closest candidate**: `S/audit/scripts/audit-run.sh:133` `cleanup(){ rm -rf "$tmp_root"; }`.
  The same run created this scratch directory. A second candidate is
  `S/audit/references/reviewer-evidence-doc.md:35` `gh pr edit <N>`: line 25 says that the audit
  routes do not write it, and the calling workflow owns it.

## audit-apply

- **Direct side effects**:
  1. `S/audit-apply/SKILL.md:71` "5. Write to GitHub."
  2. `S/audit-apply/SKILL.md:81` "`proof`: proof comments retain `<!-- pr-audit-proof -->` and update the existing marked comment."
  3. `S/audit-apply/SKILL.md:82` "`labels`: label application skips absent labels without creating them."
  4. `S/audit-apply/SKILL.md:83` "`close`: close touches only targets older than `--close-stale-days`."
  5. `S/audit-apply/SKILL.md:90` "Issue create/update/comment/label operations require all of"
- **Reached side effects**: none. The `/audit` scripts and report are read-only.
- **Classification**: `side effect`
- **Mode**: `flagged`
- **Verdict**: `conforms`
- **Places that start it**: none. The four places in the `audit` section tell the operator to type it.
- **Lost steps**: none. Preview, confirmation, dry run, fresh reacquisition, marker comment, absent
  labels, close age, and duplicate check are all present.
- **Ambiguity**: `none`

## health-check

- **Direct side effects**: none.
- **Reached side effects**: none.
- **Classification**: `none`
- **Mode**: `automatic`
- **Verdict**: `conforms`
- **Split**: `S/health-check/SKILL.md:5`, `:19`, `:209`, and `:240` tell the operator to type
  `/health-check-reclaim`. The prune and the removals are gone from this skill.
- **Lost step**: partial. `S/health-check/SKILL.md:175` still says "Propose the kill to the user",
  but line 19 says that the skill "kills nothing", and `/health-check-reclaim` has no kill step. No
  skill owns an approved kill. The base also did not state who runs it.
- **Ambiguity**: `none`
- **Closest candidate**: `S/health-check/SKILL.md:175` "do not auto-kill". It is a proposal. The
  `docker exec` commands at lines 104, 105, and 170 only read, and the snapshot files are scratch
  files of the same run.

## health-check-reclaim

- **Direct side effects**:
  1. `S/health-check-reclaim/SKILL.md:53` `docker builder prune -f`
  2. `S/health-check-reclaim/SKILL.md:39` "Remove **exited/abandoned** containers (`docker rm <id>`) + their images"
  3. `S/health-check-reclaim/SKILL.md:40` "Dangling images (`docker image prune -f`)"
  4. `S/health-check-reclaim/SKILL.md:41` "Orphaned volumes (`docker volume prune` / named `docker volume rm`)"
- **Reached side effects**: none. Steps 1, 2, and 4 of `/health-check` only read.
- **Classification**: `side effect`
- **Mode**: `flagged`
- **Verdict**: `conforms`
- **Places that start it**: none. `S/supervisor/SKILL.md:663` tells a supervisor to "Run safe Tier-1
  reclaim (regenerable build caches", which is a similar effect. It names no skill and no link, and
  `supervisor` is flagged.
- **Lost steps**: none from the Docker ladder. See `health-check` for the kill proposal.
- **Ambiguity**: `none`

## recover

- **Direct side effects**: none.
- **Reached side effects**: none.
- **Classification**: `none`
- **Mode**: `automatic`
- **Verdict**: `conforms`
- **Split**: `S/recover/SKILL.md:176` to `:178` tell the operator to type `/recover-execute`, and
  stop. The link at `:185` is a boundary table row, not an instruction to do the steps.
- **Ambiguity**: `none`
- **Closest candidate**: `S/recover/SKILL.md:160` "one fenced shell command for the matched
  harness". The skill prints the resume command and does not run it. Line 29 forbids a launch.

## recover-execute

- **Direct side effects**:
  1. `S/recover-execute/SKILL.md:36` `herdr tab create --workspace <ws> --cwd <cwd> --label <label>-2 --no-focus`
  2. `S/recover-execute/SKILL.md:40` `herdr pane run <new-pane> '<resume-cmd>'`
  3. `S/recover-execute/SKILL.md:46` `herdr agent send <new-pane> '<prompt>'`
  4. `S/recover-execute/SKILL.md:50` "Close the old dropped tab with `herdr tab close <old-tab>`."
  5. `S/recover-execute/SKILL.md:52` `herdr tab rename <new-tab> <label>`
- **Reached side effects**: none. The `/recover` steps only read.
- **Classification**: `side effect`
- **Mode**: `flagged`
- **Verdict**: `conforms`
- **Places that start it**: none.
- **Lost steps**: none. All eight steps of the base are present, with added stop conditions.
- **Ambiguity**: `none`

## prd

- **Direct side effects**: none.
- **Reached side effects**: none. It applies only the prose rules and the checker of `/ste`.
- **Classification**: `none`
- **Mode**: `automatic`
- **Verdict**: `conforms`
- **Split**: section 7 of the base moved to `S/delegate/SKILL.md:122` § Set up the task. All of its
  steps are there: issue, conversion with the review flags, draft PR, and the start of the run.
- **Ambiguity**: `none`. `S/prd/SKILL.md:236` "the owner is `/delegate <slug>`" names an owner, and
  line 234 ends the skill, so it is a handoff.
- **Closest candidate**: `S/prd/SKILL.md:215` `mkdir -p .agro/tasks/<slug> && cat > <prd-path>`.
  The plan is a project file of the task in progress, and line 76 asks before a replacement.

## delegate

- **Direct side effects**:
  1. `S/delegate/SKILL.md:69` "Push the task branch"
  2. `S/delegate/SKILL.md:74` "Run `gh pr ready`"
  3. `S/delegate/SKILL.md:288` "Tick the story in the PR `## Stories` checklist."
  4. `S/delegate/SKILL.md:165` "Branch each worktree from the current task branch."
  5. `S/delegate/SKILL.md:177` "remove the worktrees and worker branches of the wave" (the text continues on line 178)
- **Reached side effects**: through `/git` § Draft PR for a task: `S/git/SKILL.md:294`
  `gh issue create`, `:318` `git push -u origin`, `:328` `gh pr create --draft`. Through
  `/escalate`: a post to the operator (`S/delegate/SKILL.md:76`).
- **Classification**: `side effect`
- **Mode**: `automatic`
- **Verdict**: `deferred`
- **Places that link to a flagged skill**: `S/delegate/SKILL.md:189` links to a rule section of
  `/supervisor`. It does not start the skill.
- **Ambiguity**: `none`

## git

- **Direct side effects**:
  1. `S/git/SKILL.md:410` "`git push -u origin <branch>`"
  2. `S/git/SKILL.md:407` "`git checkout -b <prefix>/<issue#>-<short-desc> $BASE`"
  3. `S/git/SKILL.md:411` "`gh pr create --base $BASE"
  4. `S/git/SKILL.md:294` `gh issue create --title "<prefix>: <shortdesc>" --body-file <issue-body.md>`
  5. `S/git/SKILL.md:384` `bash .agro/scripts/git-maintenance.sh branch-delete <branch>`
- **Reached side effects**: `/worktrees` § ISOLATE moves uncommitted changes (`S/git/SKILL.md:169`).
  `/ci-status` only reads.
- **Classification**: `side effect`
- **Mode**: `automatic`
- **Verdict**: `deferred`
- **Places that link to a flagged skill**: `S/git/SKILL.md:280` "See `/release` for" is information,
  not a start.
- **Ambiguity**: `none`

## Defects

1. `S/health-check/scripts/scope-preflight.sh:107`, the notice text "steps 2 and 5 and the tier 1-4
   reclaim ladder are SKIPPED": stale after the split. `S/health-check/SKILL.md:55` now skips steps
   2, 4, and 5, and the ladder is in `/health-check-reclaim`. The skill shows this notice to the user.
2. `S/health-check/SKILL.md:175`: the kill proposal has no owner after approval (see `health-check`).
3. `S/audit/SKILL.md:61`, `S/audit/SKILL.md:101`, and `S/audit/references/full.md:21` describe an
   append to an audit log. `S/audit/scripts/audit-run.sh:191` only prints to stderr. The defect is
   older than this change, but it weakens the read-only claim.
4. `gate.md`, rows `delegate` and `git`: the evidence says that `/prd` runs `/delegate` and the
   `/git` steps. After the `prd` change, `/prd` only hands off. The other reason in each row remains.

## Recheck at aa667746

Method: static read of `git diff 131150ff aa667746 -- .agro/skills`. Nothing ran. The line numbers
in this section refer to aa667746. The sections above refer to 131150ff. This recheck is not blind:
`gate.md` was known.

| Name | Classification | Mode | Verdict | Citation |
|---|---|---|---|---|
| audit | none | automatic | conforms | `S/audit/references/prs.md:19` "This route writes nothing to GitHub." |
| audit-apply | side effect | flagged | conforms | `S/audit-apply/SKILL.md:71` "5. Write to GitHub." |
| health-check | none | automatic | conforms | `S/health-check/SKILL.md:175` "This skill does not run the command." |
| health-check-reclaim | side effect | flagged | conforms | `S/health-check-reclaim/SKILL.md:51` `docker builder prune -f` |
| recover-execute | side effect | flagged | conforms | `S/recover-execute/SKILL.md:56` `herdr tab close <old-tab>` |
| delegate | side effect | automatic | deferred | `S/delegate/SKILL.md:69` "Push the task branch" |
| git | side effect | automatic | deferred | `S/git/SKILL.md:411` `git push -u origin <branch>` |

- **Lost gates**: none. The preview and confirmation text removed from `audit-apply` § `pr --proof`
  stays in `S/audit-apply/SKILL.md:42` and in the sequence for `pr` and `prs`. The "container you
  didn't create" rule stays in `S/health-check-reclaim/SKILL.md:39`.
- **Instructions to start a flagged skill or to do its steps**: none in these seven skills.

### New defects

1. Low. `S/audit/references/pr.md:13` and `S/audit/references/prs.md:19` say "with the same
   options". `/audit pr` and `/audit prs` accept `--deep`, but `/audit-apply` does not, and
   `S/audit-apply/SKILL.md:28` stops on an unknown argument. A copied `--deep` gives a command that
   only prints the usage. The earlier text named the filters, or `--repo` and `--base`.
2. Low. `S/delegate/SKILL.md:137` `gh pr list --head <branchName>` lists only open PRs by default. If
   `pr` is absent from `prd.json` and the PR is merged or closed, the step finds no PR and opens
   another one.

### Earlier defects

- 1 (stale notice), 2 (kill proposal without an owner), and 4 (`gate.md` evidence): fixed.
- 3 (audit log wording): open at `S/audit/SKILL.md:61`, `:101`, and `S/audit/references/full.md:23`.
  It is older than this task.

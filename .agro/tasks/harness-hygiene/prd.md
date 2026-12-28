# PRD: Harness hygiene fixes

## Summary

Three small fixes to the harness, in one PR. The operator approved this scope.

- The worker brief of `/delegate` points to the guard rule in `AGENTS.md` and gains a rule for the choice of sample tasks.
- The Antigravity statusline test asserts the executable bits, so it passes under umask 002.
- `/git` states how to keep a stacked PR open when its base branch is deleted.

## Evidence

- Guard workarounds: the Lessons of #1876 record a Write-tool save after a denial on an environment-file task. The operator reports two more cases in #1878: a Write-tool save of blocked prose, and a trimmed rerun of an `rm -rf` command. #1878 had no Lessons section at planning time.
- `AGENTS.md` § Ways to hurt yourself already owns the guard rule. It does not name a trimmed rerun.
- Git records only the executable bit (`100755`). The umask of the checkout sets the other bits, so umask 002 gives `0775` and umask 022 gives `0755`. The Dockerfile and the entrypoint install the script with an explicit mode `0755`.
- The timeline of #1876 shows `base_ref_deleted` at 08:14:56Z and `closed` at 08:14:57Z, after the merge of #1874 at 08:14:54Z.

## User Stories

### US-001: Point the worker brief to the guard rule

As an advisor, I want the worker brief to carry the guard rules so that no supervisor pastes them by hand.

- [x] `AGENTS.md` § Ways to hurt yourself names a trimmed rerun as a violation
- [x] The worker brief points to that rule and does not restate it
- [x] The worker brief tells the advisor and the worker to choose sample and scratch tasks that touch no secret, environment, or recursive-delete cleanup path
- [x] `bash .agro/scripts/link-providers.sh --check` exits 0

### US-002: Assert the executable bits of the statusline script

As a developer, I want the statusline test to pass under each umask so that the local test gate is truthful.

- [x] The test fails before the fix with mode 0775, and passes after the fix in the same checkout
- [x] The test still fails when the script has no executable bit

### US-003: State the retarget step for stacked PRs in /git

As an advisor, I want `/git` to state the retarget step so that a stacked PR stays open after its parent merges.

- [x] `/git` § Stacked PRs tells the reader to retarget the stacked PR to the trunk before the base branch is deleted, and no text says that GitHub does the retarget
- [x] `CHANGELOG.md` has one new line

## Non-goals

- No edit in `.agro/skills/skill-builder` or `.agro/skills/builder`.
- No change to the PR title form.

## Scope change

The supervisor withdrew the PR title item (E7(b)). `/git` mandates the `FROM <source-branch> TO <target-branch>` form, so the titles of #1874 and #1876 were correct. This task does not change the title form or its copies.

## Lessons

- **The supervisor misread the title convention.** Evidence: the first contract asked to fix the source of the `FROM <head> TO <base>` titles, but `/git` § PR Titles mandates that form. #1874 and #1876 were correct. Outcome: dropped. The supervisor withdrew E7(b) before any source edit, and this PR changes no title rule.
- **`/git` said that GitHub retargets a stacked PR.** Evidence: the timeline of #1876 shows `base_ref_deleted` at 08:14:56Z and `closed` at 08:14:57Z. Outcome: fixed in this PR.
- **Code review: an empty list is weak proof that no stacked PR remains.** Evidence: a mistyped branch name also gives an empty `gh pr list --base` result. Outcome: fixed in this PR (`da2327ea`). The procedure now runs the list before and after the retarget.
- **Two copies of the guard rule had drifted.** Evidence: the worker brief named stdin, `docker exec`, and base64, and `AGENTS.md` did not. Neither named a trimmed rerun. Outcome: fixed in this PR. `AGENTS.md` holds the list, and the brief points to it.
- **`/rsi` and `/supervisor` keep their own copy of the guard rule.** Evidence: `/simplify`, `.agro/skills/rsi/SKILL.md:182` and `.agro/skills/supervisor/SKILL.md:311`. Outcome: dropped, because both files are outside the approved scope.
- **A file mode test must assert only what Git records.** Evidence: Git stores `100755`, and the checkout umask sets the group and other write bits. Outcome: fixed in this PR.
- **Slack gateway and supervisor tests leak processes.** Evidence: each leak is a `tail | sed | grep` pipeline with parent PID 1. The leaks filled most of the cap of 1024 PIDs, and one run with 8 workers hung at 926 PIDs. The advisor stopped only the pipelines of this worktree. Outcome: dropped from this PR, because a separate advisor fixes the script on `bug/1883-slack-watcher-leak`.
- **PID starvation was not the whole cause of the local test failures.** Evidence: a run with 12 workers failed 5 tests at a PID peak of 549. A run with 4 workers passed all tests at a peak of 607 (`evidence/gates.md`). The sandbox has a quota of 4 CPUs, and `nproc` reports 32. CPU oversubscription by the advisor is the likely cause. Outcome: dropped, because it is tooling friction. Use `pnpm test --maxWorkers=4` in this sandbox.
- **One slack-lock test has a race.** Evidence: `slack-lock.test.ts:410` waits for `meta` and then expects at once that `msg-bridge.lock` is absent. It failed only under load. Outcome: dropped, because it is a test flake outside the scope.
- **Parallel test shards in one checkout fail.** Evidence: three `vitest --shard` runs each ran the global build, and the setup build aborted with `SIGABRT`. Outcome: dropped, because it is tooling friction. One capped vitest process is the working form.
- **The public record of the guard workarounds is not complete.** Evidence: the Lessons of #1876 and #1878 each record a save with the Write tool after a denial. A search of the #1878 body found no trimmed `rm -rf` rerun, which the contract cites. Outcome: dropped, because the rule covers each case.
- **No guard denial and no workaround occurred in this task.** Evidence: the worker report and the advisor session. Outcome: dropped, because there is nothing to fix.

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

- [ ] `AGENTS.md` § Ways to hurt yourself names a trimmed rerun as a violation
- [ ] The worker brief points to that rule and does not restate it
- [ ] The worker brief tells the advisor and the worker to choose sample and scratch tasks that touch no secret, environment, or recursive-delete cleanup path
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0

### US-002: Assert the executable bits of the statusline script

As a developer, I want the statusline test to pass under each umask so that the local test gate is truthful.

- [ ] The test fails before the fix with mode 0775, and passes after the fix in the same checkout
- [ ] The test still fails when the script has no executable bit

### US-003: State the retarget step for stacked PRs in /git

As an advisor, I want `/git` to state the retarget step so that a stacked PR stays open after its parent merges.

- [ ] `/git` § Stacked PRs tells the reader to retarget the stacked PR to the trunk before the base branch is deleted, and no text says that GitHub does the retarget
- [ ] `CHANGELOG.md` has one new line

## Non-goals

- No edit in `.agro/skills/skill-builder` or `.agro/skills/builder`.
- No change to the PR title form.

## Scope change

The supervisor withdrew the PR title item (E7(b)). `/git` mandates the `FROM <source-branch> TO <target-branch>` form, so the titles of #1874 and #1876 were correct. This task does not change the title form or its copies.

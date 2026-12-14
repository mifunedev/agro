# Brief: baselayer-locale

State: CLOSE. Both stories pass. CI green on `dc45a199` (the upgrade smoke job passed on a rerun after an npm `ETARGET` registry gap). The second `/code-review` pass found nothing; `reviewed` is `dc45a199`. Lessons are written. Next: PR body, ready, merge, release 0.51.1.

- Issue #1760. Draft PR #1761. Branch `bug/1760-baselayer-locale` in worktree `/home/sandbox/harness/.worktrees/bug/1760-baselayer-locale`. Run `bash .agro/skills/delegate/scripts/next.sh --claim` in that worktree after compaction.
- The fix is in `.devcontainer/mifunetu/zshrc` only. The Dockerfile does not change, and the baselayer stays agro-free.
  - `_locale_ok` checks a name one time at shell start: `LC_ALL=$1 locale` writes nothing to stderr when the node supports the name.
  - An empty or unsupported `LANG` becomes `C.UTF-8`. An unsupported `LC_ALL` becomes `C.UTF-8`. An unsupported `LC_*` category value is unset.
  - An empty or `xterm` `TERM` becomes `xterm-256color`.
- Commits: US-001 `c905669f` (round 0), `591ef334` (round 1, supervisor direction), `89e879c8` (round 2, review finding: macOS `LC_CTYPE=UTF-8`). US-002 accepted with the live transcript `evidence/manual-review.md` (force-added).
- Tests: `pnpm exec vitest run .agro/scripts/__tests__/mifunetu-image.test.ts`, 100 passed. Baseline full suite green. CI on `acd24583` green (Harness, Sandbox Boot Guard).
- ssh path: external, with reasoned evidence (supervisor direction C). The operator confirms it live in the post-release walkthrough. Record this under "Where it diverged".
- No `ltm` resource remains (checked after each of 3 builds).
- Next steps:
  1. `/ci-status` on the pushed head.
  2. A second `/code-review 1761` pass on the repaired head. Write `reviewed` when the pass leaves no finding.
  3. Close: `## Lessons` in `prd.md` and the PR evidence sections, then `manual-review-check.sh`, then `gh pr ready`.
  4. Squash-merge, then release 0.51.1 per `.agro/skills/release/SKILL.md`: a release PR bumps `package.json`, `.agro/cli/package.json`, and `.agro/cli/package-lock.json` and dates the CHANGELOG section; push the `development` SHA to `main`.
  5. Verify npm latest and the GHCR `mifunetu:0.51.1` and `agro:0.51.1` digests from the API.
- Lessons to record:
  - Review finding: an unsupported `LC_*` value (macOS `LC_CTYPE=UTF-8`) was fixed in this PR (`89e879c8`).
  - The earlier finding "no AcceptEnv" was incomplete: Debian `sshd_config` has `AcceptEnv LANG LC_*`. The unsupported-locale rule was fixed in this PR.
  - Herdr 0.7.4 sets the pane `TERM` itself. In a pane, `LANG` is the value that the fix changes.
  - `brief.md` and `evidence/` are gitignored. Force-add them.
- Guard events:
  - Taken remedy: `analysis.unsupported-heredoc` denied a python stdin edit of `prd.md`. The advisor used the Edit tool, which is the remedy that the guard names, so the edit is not a violation.
  - Disclosed: `analysis.strict-unparseable` denied a compound logging command. The advisor ran simple commands.
  - Disclosed: the secret-exposure guard denied a `/proc/<pid>/environ` read. The advisor did not retry it.
  - Disclosed: the secret-exposure guard denied the throwaway ssh key creation. The advisor did not retry it, and the check became external.

# Brief: baselayer-shell

State: SEAM. US-001 and US-002 pass. No worker runs. No `ltm` resource remains.

- Issue #1763. Draft PR #1764. Branch `bug/1763-baselayer-shell` in worktree `/home/sandbox/harness/.worktrees/bug/1763-baselayer-shell`. Run `bash .agro/skills/delegate/scripts/next.sh --claim` in that worktree after compaction.
- Root cause: `docker exec` sets no `SHELL`. Herdr 0.7.4 starts each pane with `$SHELL` and falls back to `/bin/sh`.
- Fix (US-001, `d9ebca91`): `ENV SHELL=/bin/zsh` in the `mifunetu` stage after the `useradd` block. Static tests in `mifunetu-image.test.ts` (105 passed). CHANGELOG `### Fixed` links #1763. hadolint: only the pre-existing SC2016 info.
- Live proof (US-002, `evidence/manual-review.md`, force-added): `SHELL=/bin/zsh` in `zsh -l`, `bash`, and `sh` exec sessions; `-e SHELL=/bin/bash` kept; the Herdr pane runs `zsh` with the `mifunetu` prompt (0.51.1: `sh`, bare `$`).
- Operator direction: before Close, run `/simplify` and then `/code-review` on this PR. The `/simplify` scope includes the 0.51.1 locale and TERM block in `.devcontainer/mifunetu/zshrc`. Keep only what a live check shows a shell still needs. Record each removal and its reason under "What was built" and in Lessons.
- Live need check (evidence section 3): each rule of the block changes a live result, so no rule is removed.
  - No `LANG`: zsh POSIX, `${#é}` = 2.
  - Unsupported `LANG`: the same.
  - Unsupported `LC_ALL` or `LC_CTYPE`: `locale charmap` = ANSI.
  - Unsupported `LC_TIME` or `LC_MESSAGES`: `ls -b` prints `caf\303\251`, because glibc `setlocale(LC_ALL, "")` fails.
  - `TERM=xterm`: 8 colors, and the prompt `%F{244}` is dropped. Herdr sets the pane `TERM` itself, so the rule matters outside Herdr.
- Next steps:
  1. `/simplify` on the PR diff plus the zshrc block. A code-shape change needs a rebuild and the section 3 checks again.
  2. `/code-review 1764`. Repair through a worker. Write `reviewed`.
  3. `/ci-status`. Close: Lessons, PR body (manual review shape), `manual-review-check.sh`, `gh pr ready`.
  4. Squash-merge. Release 0.51.2: a release PR bumps the version sites and dates the CHANGELOG; push the `development` SHA to `main`; watch `release.yml`.
  5. Verify npm latest, the GitHub Release, and the GHCR digests from the job log. `gh` has no `read:packages` scope. The secret-exposure guard denies a registry request with a token header, so do not retry it.
- Lessons to record:
  - The worker's python stdin edit was denied (`analysis.unsupported-heredoc`). The worker used the Edit tool, which is the named remedy.
  - A Herdr client with no terminal size gives a 4-column pane. Use `stty cols 160 rows 40` inside `script -qec`.
  - bash sets `SHELL` from passwd when the variable is empty. zsh and sh do not.
  - The 0.51.1 block stays after the `/simplify` live check. Each rule changes a live result.

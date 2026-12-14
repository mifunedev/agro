# Brief: baselayer-locale

State: BLOCKED (see `blocked` in `prd.json`).

- Issue #1760. Draft PR #1761. Branch `bug/1760-baselayer-locale` in worktree `.worktrees/bug/1760-baselayer-locale`.
- US-001 accepted at `c905669f`: `.devcontainer/mifunetu/zshrc` sets `LANG=C.UTF-8` when `LANG` is empty, and `TERM=xterm-256color` when `TERM` is empty or `xterm`. Static tests and a CHANGELOG `### Fixed` entry are in place. `pnpm exec vitest run .agro/scripts/__tests__/mifunetu-image.test.ts`: 92 passed.
- US-002 live review: docker exec, Herdr pane, and user-override checks PASS against a local build. The 0.51.0 image reproduces the defect. Evidence is in `evidence/manual-review.md`, which is gitignored and local only.
- Blocker: the secret-exposure guard denies the throwaway ssh key pair that the ssh-path check needs. The decision options are in `blocked`.
- All `ltm` containers and images are removed, and no `ltm` volume was created.
- Not started: push of the local commits, CI, `/code-review`, Close, merge, and the 0.51.1 release.
- Guard events: (1) `analysis.unsupported-heredoc` denied a python stdin edit of `prd.md`. The advisor restructured the change as plain Edit-tool edits. (2) `analysis.strict-unparseable` denied a compound evidence-logging command, and the advisor ran simple commands. (3) The secret-exposure guard denied a `/proc/<pid>/environ` read, and the advisor did not retry it. (4) The ssh key block, above.

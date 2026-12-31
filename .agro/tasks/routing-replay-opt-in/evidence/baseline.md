# Baseline (#1902)

The advisor ran the baseline in the task worktree at the plan commit, on top of `87f3c325`.

- `pnpm run typecheck`: exit 0.
- `pnpm test`: exit 1. The run had 7 failures, 5575 passes, and 13 skips.

The 7 failures are all in `.agro/scripts/__tests__/herdr-default.test.ts`, in the group `Pi clipboard defaults in the canonical zshrc`:

- `exports the default to children in an interactive Herdr pane`
- `leaves the variable unset in a noninteractive Herdr shell`
- `leaves the variable unset without a nonempty pane marker` (2 cases)
- `preserves an explicit value` (3 cases)

Cause: the host has no `zsh`. Each failure reports `spawnSync zsh ENOENT`. CI installs `zsh`.

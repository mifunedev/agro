# Baseline

The advisor ran the baseline on the host, in the task worktree, at `ac4e692c` (base `e196871759a5846aca6291076331ea6db152b7c6`).

| Command | Exit | Result |
|---|---|---|
| `pnpm exec vitest run` | 1 | 127 files pass. 1 file fails. 4003 tests pass, 7 fail, 9 skip. |
| `pnpm typecheck` | 0 | `tsc --noEmit` reports no error. |

## Failing tests

The host has no `zsh` binary. The 7 failures are in `.agro/scripts/__tests__/herdr-default.test.ts`, and each failure asserts that `zsh` runs:

- exports the default to children in an interactive Herdr pane
- preserves an explicit value <0>
- preserves an explicit value <1>
- preserves an explicit value <>
- leaves the variable unset without a nonempty pane marker: {}
- leaves the variable unset without a nonempty pane marker: {"HERDR_PANE_ID":""}
- leaves the variable unset in a noninteractive Herdr shell

No story of this task touches that file.

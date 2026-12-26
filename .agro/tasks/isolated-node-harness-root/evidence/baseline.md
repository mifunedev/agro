# Baseline

Commit: `8ead8ba7`, the head of `origin/development`. Location: the task worktree on the VM brain.

| Command | Exit status |
|---|---|
| `pnpm run typecheck` | 0 |
| `pnpm run build` | 0 |
| `pnpm run test` | 1 |

`pnpm run test` reports `7 failed | 5494 passed | 14 skipped (5515)`. Each failure is in
`.agro/scripts/__tests__/herdr-default.test.ts`, in the suite
`Pi clipboard defaults in the canonical zshrc`:

- `exports the default to children in an interactive Herdr pane`
- `leaves the variable unset in a noninteractive Herdr shell`
- `leaves the variable unset without a nonempty pane marker: {"HERDR_PANE_ID":""}`
- `leaves the variable unset without a nonempty pane marker: {}`
- `preserves an explicit value <0>`
- `preserves an explicit value <1>`
- `preserves an explicit value <>`

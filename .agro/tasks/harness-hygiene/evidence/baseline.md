# Baseline at 9b3f288c

Location: sandbox, task worktree, umask 002.

| Command | Exit status |
|---|---|
| `pnpm run lint` | 0 |
| `pnpm run typecheck` | 0 |
| `pnpm run build` | 0 |
| `pnpm test` | 1 (1 failed, 5807 passed, 8 skipped) |
| `bash .agro/scripts/link-providers.sh --check` | 0 |

Failing test: `antigravity-statusline.test.ts` > "exists with mode 0755 and passes bash -n".
`AssertionError: expected 509 to be 493`. 509 is mode 0775, and 493 is mode 0755.

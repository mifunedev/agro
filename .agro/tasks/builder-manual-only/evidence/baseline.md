# Repository gates before the first edit

Commit: `4c2b9148`, the plan commit of `bug/1877-builder-manual-only`. Location: the task worktree, in the sandbox. No commit of the branch had changed `builder` at this point.

| Command | Exit | Result |
| --- | ---: | --- |
| `pnpm run lint` | 0 | pass |
| `pnpm run typecheck` | 0 | pass |
| `pnpm run test` | 1 | 5807 passed, 8 skipped, 1 failed |
| `pnpm run build` | 0 | pass |
| `bash .agro/scripts/link-providers.sh --check` | 0 | pass |

Baseline failure: `.agro/scripts/__tests__/antigravity-statusline.test.ts` > `exists with mode 0755 and passes bash -n`. The sandbox umask causes this known failure.

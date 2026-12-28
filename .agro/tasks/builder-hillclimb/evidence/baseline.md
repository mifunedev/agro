# Repository gates before the first edit

Commit: the plan commit of `task/1875-builder-hillclimb`. Location: the task worktree, in the sandbox.

| Command | Exit | Result |
| --- | ---: | --- |
| `pnpm run test` | 1 | 5807 passed, 8 skipped, 1 failed |
| `pnpm run typecheck` | 0 | pass |
| `pnpm run build` | 0 | pass |

Baseline failure: `.agro/scripts/__tests__/antigravity-statusline.test.ts` > `exists with mode 0755 and passes bash -n`. The test compares the file mode in the checkout, and the sandbox umask sets the mode at checkout.

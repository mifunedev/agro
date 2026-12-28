# Gates

The advisor ran these gates in the sandbox, in the worktree of this branch, on 2026-12-28. The logs are not in the repository. A worker compared this record with the logs. The logs hold the output and the test counts. Of the exit statuses, the logs hold only the status of test run 1. The advisor reported the others.

## Results on this branch

| Gate | Command | Exit status | Result |
| --- | --- | ---: | --- |
| Lint | `pnpm run lint` | 0 | The script prints `No root lint configured`. This gate checks nothing. |
| Typecheck | `pnpm run typecheck` | 0 | `tsc --noEmit` reports no error. |
| Build | `pnpm run build` | 0 | The build writes `dist/agro.js`, 598.0kb. |
| Link check | `bash .agro/scripts/link-providers.sh --check` | 0 | `Providers OK` |
| Tests, run 1 | `pnpm exec vitest run --maxWorkers=4` | **1** | 5807 passed, 1 failed, 8 skipped. 158 of 159 files passed. |
| Tests, run 2 | `pnpm exec vitest run --maxWorkers=4` | 0 | 5808 passed, 8 skipped. 159 of 159 files passed. |

The two test runs were full runs, one after the other. Run 1 was at `186c5402`. Commit `a8d66c45` landed during run 2. That commit changes task records only.

## The failure in run 1

- File: `.agro/scripts/__tests__/slack-lock.test.ts`, line 410.
- Test: `records supervisor PID in slack.owner.lock and releases it on SIGINT`.
- Assertion: `msg-bridge.lock` must not exist. The file existed: `expected true to be false`.

After run 1, the advisor ran this file alone three times. Each run had 28 passed tests and exit status 0. Run 2 also passed.

The failure is intermittent. The branch did not cause it, because the branch has no diff against `386ce8c0` outside the task folder:

```text
$ git diff --stat 386ce8c0 HEAD -- . ':!.agro/tasks/skill-builder-eval'
(no output)
exit status: 0
```

The root cause of the failure is not known.

## Baseline at `386ce8c0`

| Gate | Exit status |
| --- | ---: |
| Lint | 0 |
| Typecheck | 0 |
| Build | 0 |
| Link check | 0 |
| Tests | no valid result |

**The test suite has no valid local baseline.** Three attempts crashed at the process limit of the container.

The build status is from a rerun. The first build attempt had exit status 2. At that time, the advisor ran four gates in parallel, and the runs caused an install collision.

## Limit

US-005 requires that each failure is also in the baseline. The local baseline cannot show this for the `slack-lock.test.ts` failure. The evidence that the branch did not cause the failure is the empty diff, the three passed reruns, and the passed run 2.

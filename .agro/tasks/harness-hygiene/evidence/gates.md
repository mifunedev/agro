# Gates

Location: sandbox, task worktree, script mode 0775. CPU quota: 4 CPUs (`cpu.max` 400000 100000), `nproc` 32.

| Head | Workers | PID peak | `pnpm test` | Failing files |
|---|---|---|---|---|
| `9b3f288c` (baseline) | default | not measured | exit 1, 1 failed | antigravity-statusline |
| `969e05c9` | 12 | not measured | exit 1, 3 failed | install, remote-sandbox-adapters, slack-lock |
| `969e05c9` | 8 | 926 seen | stopped by the advisor, hung | not complete |
| `55d5c017` (merged head) | 6 | 997 | exit 1, 1 failed | slack-lock |
| `55d5c017` | 4 | not measured | killed by the session restart | not complete |
| `55d5c017` | 12 | 549 | exit 1, 5 failed | install, remote-sandbox-adapters, slack-lock (2), slack-wizard |
| `6c5f1a60` (`55d5c017` plus task files) | 4 | 607 | exit 0, 5808 passed, 8 skipped | none |

At `55d5c017`, build, lint, typecheck, and the link check exit 0. `antigravity-statusline.test.ts` passes 10 of 10.
The four failing files pass alone with 2 workers: 139 of 139. This branch changes none of them and none of the scripts they test.
The failures are 5000 ms timeouts, and one check in slack-lock that reads the bridge lock just after the supervisor writes its `meta` file.

## Contention record for the passing run

| Sample | PIDs | Load | Other vitest suites |
|---|---|---|---|
| Before, 14:53:00 | 390 | 3.11 | none |
| During, 16 samples at 5 s intervals | peak 607 | not summarized | none in any sample |
| After, 14:54:22 | 566 | 6.05 | one, in `bug/1883-slack-watcher-leak` |

The `max` count in `pids.events` stayed at 489, so no fork hit the PID cap during the run.
The CPU quota throttled 780 of 819 periods, also with 4 workers.

## Conclusion

- The failure with 12 workers had a PID peak of 549, below the peak of 607 in the passing run. PID starvation did not cause it.
- The runs with 12 workers oversubscribed a quota of 4 CPUs. The run with 4 workers passed. This supports CPU oversubscription as the cause.
- The failed runs have no samples of other suites during the run. Contention from another advisor stays possible for them.

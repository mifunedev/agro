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

At `55d5c017`, build, lint, typecheck, and the link check exit 0. `antigravity-statusline.test.ts` passes 10 of 10.
The four failing files pass alone with 2 workers: 139 of 139. This branch changes none of them and none of the scripts they test.
The failures are 5000 ms timeouts, and one check in slack-lock that reads the bridge lock just after the supervisor writes its `meta` file.
PID starvation does not explain the last run. CPU oversubscription is the likely cause. No complete run with 4 workers exists yet.

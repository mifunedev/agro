# Brief: slack-watcher-leak

Worktree: `/home/mifune/harness/.worktrees/bug/1883-slack-watcher-leak`. Branch: `bug/1883-slack-watcher-leak`. Issue: #1883. PR: #1884, draft. Do not merge.

## State

- Remote head: `250ddfc6`. CI is green on that commit.
- US-001 is accepted at `3bc52d1e`. The commits of US-002 are `699f09f3` and `250ddfc6`. US-002 stays open until the operator clears `blocked` in `prd.json`.
- `f42a0309` merges `origin/development`.
- The advisor ran the new test file on three older scripts. It exits 1 on each: `386ce8c0` (5 failed), `3bc52d1e` (4 failed), `699f09f3` (3 failed). The worker ran it on the fixed script: exit 0, 6 passed.
- The advisor ran build, typecheck, lint, link check, and shellcheck on `250ddfc6`. Each exits 0. The root `lint` script checks nothing.
- The full suite on `250ddfc6`: 1 failed, 5813 passed, 8 skipped. The failure is in `slack-lock.test.ts`. `blocked` gives the detail.
- The third `/code-review` pass on `250ddfc6` returned three findings. `/simplify` ran on `699f09f3`.

## Next steps

1. Get the direction for `blocked`. Then clear `blocked`.
2. Send the repair for the third review pass to the worker (see below).
3. Accept US-002 in `prd.json`. Write `reviewed`.
4. Write `## Lessons` in `prd.md`. Fill the PR body with a D1 to D3 evidence map. Run `manual-review-check.sh` on the body.
5. Push, wait for green CI, then run `gh pr ready 1884`.

## Third review pass

- Chat text that quotes the full error can restart the bridge in a loop with `--continue` or `--session`. Open: decision 2 in `blocked`.
- `cap_log` can empty the log when `tail` fails, because the pipeline returns only the `sed` status. Accepted. Write the `tail` output to the temporary file and check its status before `sed` runs. Add a test.
- A clean quit that logs the stale error during shutdown restarts the bridge. Proposed: no change. The second pass required a restart after a self exit with status 0, and the supervisor cannot separate the two cases. The operator can stop the gateway with its stop command.

## Limits

- Three advisors and Herdr share the PID limit. Run no stress runs. Run a test that forks only when `/sys/fs/cgroup/pids.current` is below 600.
- Do not run `next.sh --claim`. Its Stop hook can escalate to the supervisor, and the task forbids that.
- Do not touch the live gateway or tmux sessions. Send no Herdr message and no `/escalate`.

## Content for Lessons

- The old cleanup killed the subshell before `pkill -P`, so the children had no parent to match. Fixed in this PR.
- Pi 1.11.0 sets its title to `pi` and exits 0 on SIGTERM, so the stale-ctx restart never worked. Fixed in this PR.
- A working restart exposed three defects: log cap replay, a match on chat text, and a self exit with status 0. Fixed in this PR.
- Residual: a chat message that quotes `This extension ctx is stale after session` restarts the bridge.
- Residual: each heartbeat stop can leave one `sleep` for up to `GATEWAY_HEARTBEAT_INTERVAL` seconds.
- The shared `poll` helper needs edits in two test files outside the scope. Dropped.
- Guard denial 1: the secret-exposure guard denied the advisor's tracker update, a Python script on stdin. The operator authorized the Edit tool for that update only.
- Guard denial 2: CC Safety Net denied the worker's `git restore --source=386ce8c0 --worktree`. The worker then used the temporary script path that its brief allowed. The guard did not name that path as a remedy.
- An advisor stress run reached the shared PID limit for about one minute. The advisor stopped its own processes.
- No run used a real pi or the live gateway.

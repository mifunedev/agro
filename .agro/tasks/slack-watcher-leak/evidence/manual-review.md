# Manual review: Slack watcher leak

Prerequisites: a Linux checkout of this branch with `pnpm install` complete. Each step runs in the sandbox, local, from the repository root.

Each supervisor in these steps uses a stub `pi` and a stub `pkill`. The steps send no signal to a live Slack gateway.

The stub `pi` copies two properties of pi 1.11.0. It sets `process.title` to `pi`, which erases its command line in `/proc`. It exits with status 0 on SIGTERM. For `-f`, the stub `pkill` signals the stub `pi` only if that command line matches the pattern.

## A. The development script fails

Commit `386ce8c0` is the base of this branch.

1. Save the script from commit `386ce8c0` to a temporary file:

   ```bash
   OLD_SCRIPT=$(mktemp)
   git show 386ce8c0:.devcontainer/client-slack-supervise.sh > "$OLD_SCRIPT"
   ```

   Exit status: 0. The command prints no output.

2. Run the test against that file:

   ```bash
   SLACK_SUPERVISOR_SCRIPT="$OLD_SCRIPT" pnpm exec vitest run .agro/scripts/__tests__/slack-supervise-watcher.test.ts --reporter=verbose
   ```

   Trimmed output:

   ```text
   × keeps one watcher across bridge restarts and none after SIGTERM 10724ms
     → expected [ Array(12) ] to deeply equal [ 'grep', 'sed', 'tail' ]
   × leaves no watcher after a clean bridge exit 10189ms
     → expected [ 'grep', 'sed', 'tail' ] to deeply equal []
   × restarts the bridge after one stale-ctx line and still stops on a later clean exit 10158ms
     → bridge launches: expected [ 3284071 ] to have a length of 2 but got 1
   × restarts the bridge when it exits 0 right after the stale-ctx line 10156ms
     → bridge launches: expected [ 3284869 ] to have a length of 2 but got 1
   × ignores chat text that mentions a stale ctx and still acts on the real error 10358ms
     → bridge launches: expected [ 3286190, 3286269 ] to have a length of 3 but got 2
   ✓ ignores an old stale-ctx line that the log cap replays 3140ms
   Tests  5 failed | 1 passed (6)
   ```

   Exit status: 1. The 12 processes are four `tail`, four `sed`, and four `grep` processes after three restarts. The log cap case passes because this script does not restart the bridge on one stale line. The process IDs change on each run.

3. Delete the temporary file:

   ```bash
   rm "$OLD_SCRIPT"
   ```

## B. The first fix does not restart the bridge

Commit `3bc52d1e` stops the watcher leak, but its `pkill -f` pattern does not match the bridge process.

1. Save the script from commit `3bc52d1e` to a temporary file:

   ```bash
   OLD_SCRIPT=$(mktemp)
   git show 3bc52d1e:.devcontainer/client-slack-supervise.sh > "$OLD_SCRIPT"
   ```

   Exit status: 0. The command prints no output.

2. Run the test against that file:

   ```bash
   SLACK_SUPERVISOR_SCRIPT="$OLD_SCRIPT" pnpm exec vitest run .agro/scripts/__tests__/slack-supervise-watcher.test.ts --reporter=verbose
   ```

   Trimmed output:

   ```text
   ✓ keeps one watcher across bridge restarts and none after SIGTERM 1725ms
   ✓ leaves no watcher after a clean bridge exit 1115ms
   × restarts the bridge after one stale-ctx line and still stops on a later clean exit 10156ms
     → bridge launches: expected [ 3277267 ] to have a length of 2 but got 1
   × restarts the bridge when it exits 0 right after the stale-ctx line 10097ms
     → bridge launches: expected [ 3277783 ] to have a length of 2 but got 1
   × ignores chat text that mentions a stale ctx and still acts on the real error 10360ms
     → bridge launches: expected [ 3278430, 3278461 ] to have a length of 3 but got 2
   × ignores an old stale-ctx line that the log cap replays 10146ms
     → the watcher read the capped log: expected false to be true // Object.is equality
   Tests  4 failed | 2 passed (6)
   ```

   Exit status: 1. The process IDs change on each run.

3. Delete the temporary file:

   ```bash
   rm "$OLD_SCRIPT"
   ```

## C. The second fix restarts the bridge on false matches

Commit `699f09f3` restarts the bridge on a real error. It also restarts the bridge on chat text and on an old line that the log cap replays. It stops when the bridge exits 0 right after the error.

1. Save the script from commit `699f09f3` to a temporary file:

   ```bash
   OLD_SCRIPT=$(mktemp)
   git show 699f09f3:.devcontainer/client-slack-supervise.sh > "$OLD_SCRIPT"
   ```

   Exit status: 0. The command prints no output.

2. Run the test against that file:

   ```bash
   SLACK_SUPERVISOR_SCRIPT="$OLD_SCRIPT" pnpm exec vitest run .agro/scripts/__tests__/slack-supervise-watcher.test.ts --reporter=verbose
   ```

   Trimmed output:

   ```text
   ✓ keeps one watcher across bridge restarts and none after SIGTERM 4440ms
   ✓ leaves no watcher after a clean bridge exit 1098ms
   ✓ restarts the bridge after one stale-ctx line and still stops on a later clean exit 2218ms
   × restarts the bridge when it exits 0 right after the stale-ctx line 10113ms
     → bridge launches: expected [ 3273529 ] to have a length of 2 but got 1
   × ignores chat text that mentions a stale ctx and still acts on the real error 1238ms
     → restarts caused by chat text: expected 1 to be +0 // Object.is equality
   × ignores an old stale-ctx line that the log cap replays 13280ms
     → expected { launches: 2, status: null } to deeply equal { launches: 1, status: +0 }
   Tests  3 failed | 3 passed (6)
   ```

   Exit status: 1. The process ID changes on each run.

3. Delete the temporary file:

   ```bash
   rm "$OLD_SCRIPT"
   ```

## D. The fixed script passes

1. Run the test against the script of this branch:

   ```bash
   pnpm exec vitest run .agro/scripts/__tests__/slack-supervise-watcher.test.ts --reporter=verbose
   ```

   Trimmed output:

   ```text
   ✓ keeps one watcher across bridge restarts and none after SIGTERM 4475ms
   ✓ leaves no watcher after a clean bridge exit 1110ms
   ✓ restarts the bridge after one stale-ctx line and still stops on a later clean exit 2237ms
   ✓ restarts the bridge when it exits 0 right after the stale-ctx line 1227ms
   ✓ ignores chat text that mentions a stale ctx and still acts on the real error 2341ms
   ✓ ignores an old stale-ctx line that the log cap replays 4048ms
   Tests  6 passed (6)
   ```

   Exit status: 0. Three consecutive runs gave the same result.

## E. Failure path: a live owner holds the Slack lock

1. Start the supervisor while the current shell owns the lock:

   ```bash
   REVIEW_DIR=$(mktemp -d)
   mkdir -p "$REVIEW_DIR/bin" "$REVIEW_DIR/home/.pi/gateway/slack.owner.lock"
   printf '#!/bin/sh\nexit 0\n' | tee "$REVIEW_DIR/bin/pi" >"$REVIEW_DIR/bin/pkill"
   chmod +x "$REVIEW_DIR/bin/pi" "$REVIEW_DIR/bin/pkill"
   printf 'mode=foreground\npid=%s\nowner=review\nstarted_at=2026-01-01T00:00:00Z\n' "$$" >"$REVIEW_DIR/home/.pi/gateway/slack.owner.lock/meta"
   PATH="$REVIEW_DIR/bin:$PATH" HOME="$REVIEW_DIR/home" HARNESS="$PWD" LOG="$REVIEW_DIR/supervisor.log" \
     bash .devcontainer/client-slack-supervise.sh
   echo "exit $?"
   ls "$REVIEW_DIR/supervisor.log"
   rm -rf "$REVIEW_DIR"
   ```

   Output:

   ```text
   [gateway] Slack is already running (mode=foreground pid=3302961 owner=review started_at=2026-01-01T00:00:00Z)
   exit 1
   ls: cannot access '/tmp/tmp.IceRr0GwiN/supervisor.log': No such file or directory
   ```

   Exit status of the supervisor: 1. The absent log shows that the supervisor started no bridge and no watcher. The process ID and the temporary path change on each run. The last command deletes the temporary directory.

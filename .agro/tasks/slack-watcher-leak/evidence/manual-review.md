# Manual review: Slack watcher leak

Prerequisites: a Linux checkout of this branch with `pnpm install` complete. Each step runs in the sandbox, local, from the repository root.

Each supervisor in these steps uses a stub `pi` and a stub `pkill`. The steps send no signal to a live Slack gateway.

The stub `pi` copies two properties of pi 1.11.0. It sets `process.title` to `pi`, which erases its command line in `/proc`. It exits with status 0 on SIGTERM. For `-f`, the stub `pkill` signals the stub `pi` only if that command line matches the pattern.

## A. The development script fails

Commit `386ce8c0` is the script before this fix.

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
   × keeps one watcher across bridge restarts and none after SIGTERM 10770ms
     → expected [ Array(12) ] to have a length of 3 but got 12
   × leaves no watcher after a clean bridge exit 10214ms
     → expected [ 'grep', 'sed', 'tail' ] to deeply equal []
   × restarts the bridge after one stale-ctx error and still stops on a later clean exit 10160ms
     → bridge launches: expected [ 3717344 ] to have a length of 2 but got 1
   × restarts the bridge when it exits 0 right after the stale-ctx error 10163ms
     → bridge launches: expected [ 3717986 ] to have a length of 2 but got 1
   ✓ ignores chat text in the log that quotes the full stale-ctx error 219ms
   × empties the stderr log above the limit and still acts on a later stale-ctx error 10202ms
     → stderr log size: expected undefined to be +0 // Object.is equality
   Tests  5 failed | 1 passed (6)
   ```

   Exit status: 1. The 12 processes are four `tail`, four `sed`, and four `grep` processes after three restarts. The chat case passes because this script does not restart the bridge on the quoted error. The stderr log case fails because this script has no separate stderr log. The process IDs change on each run.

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
   ✓ keeps one watcher across bridge restarts and none after SIGTERM 1648ms
   ✓ leaves no watcher after a clean bridge exit 1079ms
   × restarts the bridge after one stale-ctx error and still stops on a later clean exit 10161ms
     → bridge launches: expected [ 3719508 ] to have a length of 2 but got 1
   × restarts the bridge when it exits 0 right after the stale-ctx error 10114ms
     → bridge launches: expected [ 3719967 ] to have a length of 2 but got 1
   ✓ ignores chat text in the log that quotes the full stale-ctx error 175ms
   × empties the stderr log above the limit and still acts on a later stale-ctx error 10192ms
     → stderr log size: expected undefined to be +0 // Object.is equality
   Tests  3 failed | 3 passed (6)
   ```

   Exit status: 1. The chat case passes, but this script also does not restart the bridge on the real error. The stderr log case fails because this script has no separate stderr log. The process IDs change on each run.

3. Delete the temporary file:

   ```bash
   rm "$OLD_SCRIPT"
   ```

## C. The second fix stops after an immediate exit

Commit `699f09f3` restarts the bridge on a real error. It stops when the bridge exits 0 right after the error. It also detects a stale error in chat text.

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
   ✓ keeps one watcher across bridge restarts and none after SIGTERM 4463ms
   ✓ leaves no watcher after a clean bridge exit 1097ms
   ✓ restarts the bridge after one stale-ctx error and still stops on a later clean exit 2214ms
   × restarts the bridge when it exits 0 right after the stale-ctx error 10069ms
     → bridge launches: expected [ 3721661 ] to have a length of 2 but got 1
   × ignores chat text in the log that quotes the full stale-ctx error 10110ms
     → expected { detections: 1, launches: 1, …(1) } to deeply equal { detections: +0, launches: 1, …(1) }
   × empties the stderr log above the limit and still acts on a later stale-ctx error 10187ms
     → stderr log size: expected undefined to be +0 // Object.is equality
   Tests  3 failed | 3 passed (6)
   ```

   Exit status: 1. The stderr log case fails because this script has no separate stderr log. The process ID changes on each run.

3. Delete the temporary file:

   ```bash
   rm "$OLD_SCRIPT"
   ```

## D. The third fix restarts the bridge on quoted chat text

Commit `250ddfc6` reads the same log that receives the chat text. A chat message that quotes the full error restarts the bridge.

1. Save the script from commit `250ddfc6` to a temporary file:

   ```bash
   OLD_SCRIPT=$(mktemp)
   git show 250ddfc6:.devcontainer/client-slack-supervise.sh > "$OLD_SCRIPT"
   ```

   Exit status: 0. The command prints no output.

2. Run the test against that file:

   ```bash
   SLACK_SUPERVISOR_SCRIPT="$OLD_SCRIPT" pnpm exec vitest run .agro/scripts/__tests__/slack-supervise-watcher.test.ts --reporter=verbose
   ```

   Trimmed output:

   ```text
   ✓ keeps one watcher across bridge restarts and none after SIGTERM 4467ms
   ✓ leaves no watcher after a clean bridge exit 1098ms
   ✓ restarts the bridge after one stale-ctx error and still stops on a later clean exit 2214ms
   ✓ restarts the bridge when it exits 0 right after the stale-ctx error 1231ms
   × ignores chat text in the log that quotes the full stale-ctx error 10166ms
     → expected { detections: 1, launches: 2, …(1) } to deeply equal { detections: +0, launches: 1, …(1) }
   × empties the stderr log above the limit and still acts on a later stale-ctx error 10189ms
     → stderr log size: expected undefined to be +0 // Object.is equality
   Tests  2 failed | 4 passed (6)
   ```

   Exit status: 1. The stderr log case fails because this script has no separate stderr log.

3. Delete the temporary file:

   ```bash
   rm "$OLD_SCRIPT"
   ```

## E. The fixed script passes

The watcher reads only the stderr of `pi`, from `$LOG.stderr`. The watcher copies that stderr to `$LOG` until it finds the error. `$LOG` can miss the stderr that the bridge writes after the error.

1. Run the test against the script of this branch:

   ```bash
   pnpm exec vitest run .agro/scripts/__tests__/slack-supervise-watcher.test.ts --reporter=verbose
   ```

   Trimmed output:

   ```text
   ✓ keeps one watcher across bridge restarts and none after SIGTERM 4446ms
   ✓ leaves no watcher after a clean bridge exit 1095ms
   ✓ restarts the bridge after one stale-ctx error and still stops on a later clean exit 2214ms
   ✓ restarts the bridge when it exits 0 right after the stale-ctx error 1225ms
   ✓ ignores chat text in the log that quotes the full stale-ctx error 1123ms
   ✓ empties the stderr log above the limit and still acts on a later stale-ctx error 3240ms
   Tests  6 passed (6)
   ```

   Exit status: 0.

## F. Failure path: a live owner holds the Slack lock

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
   [gateway] Slack is already running (mode=foreground pid=3729731 owner=review started_at=2026-01-01T00:00:00Z)
   exit 1
   ls: cannot access '/tmp/tmp.WTpYaVKGqZ/supervisor.log': No such file or directory
   ```

   Exit status of the supervisor: 1. The absent log shows that the supervisor started no bridge and no watcher. The process ID and the temporary path change on each run. The last command deletes the temporary directory.

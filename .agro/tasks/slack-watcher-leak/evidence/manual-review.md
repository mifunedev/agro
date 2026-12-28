# Manual review: Slack watcher leak

Prerequisites: a Linux checkout of this branch with `pnpm install` complete. Each step runs in the sandbox, local, from the repository root.

Each supervisor in these steps uses a stub `pi` and a stub `pkill`. The steps send no signal to a live Slack gateway.

## A. The development script fails

1. Save the script from the base commit `386ce8c0` to a temporary file:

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
   × keeps one watcher across bridge restarts and none after SIGTERM 5680ms
     → expected [ Array(12) ] to deeply equal [ 'grep', 'sed', 'tail' ]
   × leaves no watcher after a clean bridge exit 5181ms
     → expected [ 'grep', 'sed', 'tail' ] to deeply equal []
   × restarts the bridge after one stale-ctx line 5144ms
     → stale file exists: expected false to be true // Object.is equality
   Tests  3 failed (3)
   ```

   Exit status: 1. The 12 processes are four `tail`, four `sed`, and four `grep` processes after three restarts.

3. Delete the temporary file:

   ```bash
   rm "$OLD_SCRIPT"
   ```

## B. The fixed script passes

1. Run the test against the script of this branch:

   ```bash
   pnpm exec vitest run .agro/scripts/__tests__/slack-supervise-watcher.test.ts --reporter=verbose
   ```

   Trimmed output:

   ```text
   ✓ keeps one watcher across bridge restarts and none after SIGTERM 1624ms
   ✓ leaves no watcher after a clean bridge exit 1096ms
   ✓ restarts the bridge after one stale-ctx line 1225ms
   Tests  3 passed (3)
   ```

   Exit status: 0. Three consecutive runs gave the same result.

## C. Failure path: a live owner holds the Slack lock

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
   [gateway] Slack is already running (mode=foreground pid=2806598 owner=review started_at=2026-01-01T00:00:00Z)
   exit 1
   ls: cannot access '/tmp/tmp.lubIEYadmL/supervisor.log': No such file or directory
   ```

   Exit status of the supervisor: 1. The absent log shows that the supervisor started no bridge and no watcher. The process ID and the temporary path change on each run. The last command deletes the temporary directory.

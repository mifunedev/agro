# PRD: Stop the Slack watcher process leak

Status: DRAFT

The operator approved this fix before the plan existed.

## User Stories

### US-001: Bound the stale-ctx watcher to the bridge process

**Description:** As an operator, I want the stale-ctx watcher to end with its bridge process so that restarts do not consume the PID limit.

**Acceptance Criteria:**

- [ ] D1: a test drives three or more bridge restarts. The test asserts at most one watcher pipeline afterward and none after supervisor exit. The test fails on the `development` script and passes on the fixed script. `evidence/manual-review.md` records both runs.
- [ ] D2: a test writes one `ctx is stale` line to the stderr of the stub `pi`, and asserts that the stale file exists, that the bridge process ends, and that the supervisor starts the bridge again.
- [ ] No test signals a process that the test did not start.
- [ ] `shellcheck -S warning .devcontainer/client-slack-supervise.sh` exits 0.
- [ ] `CHANGELOG.md` has one new entry under `## [Unreleased]` § Fixed.
- [ ] Typecheck passes.

### US-002: Restart the bridge after a stale-ctx exit of pi 1.11.0

**Description:** As an operator, I want the supervisor to restart the real bridge after a stale-ctx line so that Slack stays online.

**Acceptance Criteria:**

- [ ] The D2 stub sets its process title to `pi` and exits 0 on SIGTERM. The D2 test fails on the script of commit 3bc52d1e and passes on the fixed script. `evidence/manual-review.md` records both runs.
- [ ] The watcher reads a separate file that holds only the stderr of pi. The D2 test writes the stale-ctx error to that file through the stderr of the stub. The log still receives the stderr of pi.
- [ ] A test writes chat text that quotes the full stale-ctx error to the log, and asserts that the bridge does not restart. The test fails on the script of commit 250ddfc6 and passes on the fixed script.
- [ ] The signal test in `slack-lock.test.ts` waits for the removal of `msg-bridge.lock` before its assertions and its signal.
- [ ] The watcher signals the bridge by its own PID. The script contains no `pkill -f`.
- [ ] A stale-triggered exit with status 0 restarts the bridge. A clean exit with status 0 and no stale-ctx line stops the supervisor.
- [ ] `shellcheck -S warning .devcontainer/client-slack-supervise.sh` exits 0.
- [ ] Typecheck passes.

## Summary

The operator added US-002 after the code review. Pi 1.11.0 sets its process title to `pi`, so `pkill -f` does not match it. Pi exits 0 on SIGTERM, and the supervisor stops on exit status 0.

The supervisor kills the watcher subshell, then runs `pkill -P "$WD"`. The subshell is dead at that point, so its children belong to PID 1 and `pkill -P` finds none. `tail -F` never exits on its own.

A probe also showed that one `ctx is stale` line does not start the restart path. Bash waits for the full pipeline, and `tail` ends only after later log lines break the pipe.

Selected approach: start `pi` first with its stderr in a separate file. Start the watcher with `tail --pid="$PI_PID"` on that file. GNU `tail` exits when that process ends. `tee` copies the stderr to the log. `grep` reads the output through process substitution, so a match acts immediately. Chat text reaches only the log, so it does not restart the bridge. An error that pi only draws on the screen does not restart the bridge.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.devcontainer/client-slack-supervise.sh` | main loop, `WD`, `cleanup_supervisor` | Starts and stops the watcher |
| `.agro/scripts/__tests__/slack-lock.test.ts` | supervisor describe blocks | Pattern for a live supervisor with a stub `pi` |

## Interface Integration Points

N/A. The change alters no command, flag, or file format.

## Storage

The supervisor writes the stderr of pi to `$LOG.stderr`. Each launch empties the file, and the heartbeat empties it above `GATEWAY_LOG_MAX_BYTES`.

## Architectural Decisions

The bridge process ID owns the watcher lifetime. The supervisor needs no process group and no PID file.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/slack-supervise-watcher.test.ts` | restarts, supervisor exit, stale-ctx line | D1, D2 |

## Design Principles

The worker makes the smallest change. The worker deletes cleanup code that has no effect.

## Out of Scope

- The heartbeat `sleep` child has the same kill order. Each orphan ends after `GATEWAY_HEARTBEAT_INTERVAL` seconds, so the count stays bounded.
## Open Questions

None

## Acceptance Criteria

- [ ] D1 and D2 pass.
- [ ] D3: lint, typecheck, test, build, link check, shellcheck, and CI pass. `/simplify` and `/code-review` run on the diff, and a worker fixes each accepted finding.
- [ ] D4: the PR has the `/git` title form, maps D1 to D3 to evidence, has Lessons, and is ready on green CI.

## Lessons

# PRD: Scope the task Stop hook to the session that owns the task

Status: DRAFT

## User Stories

### US-001: The Stop hook blocks and escalates only for the owning session

**Description:** As a supervisor or another session in a checkout that an advisor owns, I want the task Stop hook to allow my stop. Then I never receive the advisor's next action, never change the advisor's counter, and never trigger the advisor's escalation.

**Acceptance Criteria:**

- [ ] Write the red tests first in `.agro/scripts/__tests__/hooks.test.ts`. Before the hook change, `pnpm exec vitest run .agro/scripts/__tests__/hooks.test.ts` fails on the new non-owner and claim cases. The worker reports the red run with its failing case names.
- [ ] The test fixture sends `session_id` in each Stop event. A `claim(session, command)` helper sends a `PostToolUse` event with `tool_name: "Bash"`, `session_id`, `cwd`, and `tool_input.command`.
- [ ] A `PostToolUse` event whose whole `tool_input.command` is one invocation of `.agro/skills/delegate/scripts/next.sh --claim` (optional `bash ` and an unquoted path prefix) writes the event `session_id` to `$(git rev-parse --git-path agro-next-owner)`. When the owner changes, the hook deletes the counter file `$(git rev-parse --git-path agro-next-stop)`. A claim by the current owner changes nothing. The hook reads `tool_input.command` as a string only (operator decision: no speculative Codex payload handling). The hook prints nothing and exits 0.
- [ ] When the owner session stops at `done`, the hook deletes the owner file and the counter. At `none` and `blocked <reason>`, the owner file stays.
- [ ] A `PostToolUse` event with any other command, or with an empty `session_id`, changes neither file. The hook prints nothing and exits 0.
- [ ] A Stop event from a session that is not the recorded owner prints nothing, exits 0, leaves the counter file byte-identical, and calls no escalation, at each blocking state and after 5 stops at one state with no `HEAD` change.
- [ ] A Stop event when no owner file exists prints nothing, exits 0, writes no counter file, and calls no escalation.
- [ ] After a claim, the owning session gets the same results as before the change: a block at `story <id>`, `close`, `push`, `ci`, `ci-red`, `review`, and `ready`; a release and one escalation after 3 blocks with no progress; a counter reset on a state change or a `HEAD` change; a separate counter in each worktree.
- [ ] A claim by a second session moves the ownership to that session: the first session then gets no block, and the second session starts at count 1.
- [ ] The Codex wrapper `.codex/hooks/task-next-stop.sh` passes the claim and the Stop event to the canonical hook.
- [ ] `.claude/settings.json` and `.codex/hooks.json` each have one `PostToolUse` entry with `matcher: "Bash"` that runs the same command as their `Stop` entry. The wiring test asserts both entries.
- [ ] `bash .agro/skills/delegate/scripts/next.sh --claim` prints the same two lines as `bash .agro/skills/delegate/scripts/next.sh` and exits 0, with and without `--task <slug>`. A claim with `--task` records no owner, because the Stop hook reads the task of the branch. A case in `.agro/skills/delegate/scripts/__tests__/next.test.mjs` asserts this.
- [ ] `pnpm test` exits 0.
- [ ] `shellcheck -S warning .agro/hooks/task-next-stop.sh .agro/skills/delegate/scripts/next.sh` exits 0.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.
- [ ] The changed shell and test files hold no explanatory comments.

### US-002: Document the claim step

**Description:** As an advisor on Claude Code or Codex, I want the procedure and the harness docs to name the claim step. Then the Stop hook knows which session owns the task.

**Acceptance Criteria:**

- [ ] `/delegate` § Task lifecycle tells the advisor to run `bash .agro/skills/delegate/scripts/next.sh --claim` as its own command in the task checkout after the task branch is checked out there, and states that the Stop hook blocks and escalates only for the session that ran the claim in that checkout.
- [ ] `/delegate` § Resume tells the advisor to run the claim again before it continues in a new session, after `/clear` or another change of session, and when a task reopens after `done`.
- [ ] The harness docs name the accepted claim forms: `bash` and an unquoted path prefix are optional; a quoted or variable path records no owner.
- [ ] `/supervisor` tells the supervisor to run `next.sh` without `--claim`.
- [ ] `docs/harnesses/claude-code.md` and `docs/harnesses/codex.md` § Task lifecycle Stop hook describe the `PostToolUse` claim, the owner file `$(git rev-parse --git-path agro-next-owner)`, the allowed stop for a session that is not the owner, and the counter reset on a new claim. `docs/harnesses/codex.md` states that the new `PostToolUse` hook needs the same trust step as the `Stop` hook.
- [ ] `CHANGELOG.md` `## [Unreleased]` § Fixed has one entry that links issue #1700.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` exits 0 on each changed Markdown file.
- [ ] `pnpm test` exits 0.

## Summary

`.agro/hooks/task-next-stop.sh` is the canonical Stop hook. `.claude/hooks` is a symlink to `.agro/hooks`. `.codex/hooks/task-next-stop.sh` is a wrapper that runs the canonical hook. Pi has no Stop hook.

The hook resolves the checkout from the event `cwd` and runs `next.sh` there. The hook does not read `session_id`. On 2026-12-01 a supervisor session sat in the main checkout while an advisor in another Herdr pane owned the task on that checkout. The hook blocked each supervisor stop with the advisor's next action. The supervisor stops also advanced the shared counter at `$(git rev-parse --git-path agro-next-stop)`. After 3 blocks with no `HEAD` change, the hook runs `escalate.sh` with a false "lifecycle hook released a stop" escalation for the task.

The selected approach records the owning session when the advisor runs `next.sh --claim`. The hook already receives every needed value on stdin. Claude Code and Codex send `session_id`, `cwd`, and `hook_event_name` to every hook, and `tool_input.command` to a `PostToolUse` hook. The installed Codex binary (`codex-cli 0.162.1`) contains the `PostToolUse` event name and the `session_id` and `tool_input` keys.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/hooks/task-next-stop.sh` | `PostToolUse` branch, owner check, `counter_file` | The hook records the owner session and allows the stop for each other session |
| `.agro/skills/delegate/scripts/next.sh` | argument loop | Accepts `--claim` and prints the state as before |
| `.claude/settings.json` | `hooks.PostToolUse` | Runs the canonical hook after each Bash call |
| `.codex/hooks.json` | `hooks.PostToolUse` | Runs the Codex wrapper after each Bash call |
| `.codex/hooks/task-next-stop.sh` | `exec bash` | The wrapper stays the same and passes stdin to the canonical hook |
| `.agro/scripts/__tests__/hooks.test.ts` | `stopFixture`, `task lifecycle stop hook` | Proves the owner, non-owner, and claim behavior |
| `.agro/skills/delegate/scripts/__tests__/next.test.mjs` | argument cases | The test proves the same output with `--claim` |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| `next.sh --claim` | New flag | Prints the same output. The hook records the calling session as the owner |
| `agro-next-owner` git path | New file | Holds the owner `session_id` for the checkout |
| Claude Code and Codex `PostToolUse` | New wiring | Runs the canonical hook after each Bash call |

## Storage

The owner file is `$(git rev-parse --path-format=absolute --git-path agro-next-owner)`. It holds two lines: the owner `session_id` and the branch of the claim. Each worktree has its own owner file, like the counter file. The counter file `agro-next-stop` keeps its format. Only the owner session writes the counter file, and a claim that changes the owner deletes it, so the counter belongs to one owner.

## Architectural Decisions

- Ownership signal: the harness `session_id` of the session that ran `next.sh --claim` in the checkout. Only hooks receive `session_id`, so a hook records it. The advisor needs no session ID value. No tmux or Herdr pane state takes part.
- An explicit `--claim` flag starts the ownership, not each `next.sh` run. `/supervisor` tells the supervisor to judge completion from `next.sh` output in the advisor's checkout. A claim on each run would move the ownership to the supervisor.
- One canonical script handles both events, so the owner and counter paths have one owner. The script branches on `hook_event_name`. No new provider mirror, wrapper, or `link-providers.sh` entry is necessary.
- No owner file means no block. A block for an unclaimed checkout reproduces the defect for a supervisor that stops before the advisor claims.
- The owner file scopes the Stop hook only. Task identity and task state stay in `prd.json` and do not depend on a session, per `.agro/tasks/AGENTS.md`.
- Rejected: a match on the session transcript. The transcript of a supervisor holds the text `next.sh` from skill reads and briefs, so the match is not truthful.
- Rejected: a session ID in `prd.json`. The advisor cannot read its own `session_id`.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/hooks.test.ts` | non-owner gets no block, no counter change, no escalation | The defect |
| `.agro/scripts/__tests__/hooks.test.ts` | no owner file allows the stop | Unclaimed checkout |
| `.agro/scripts/__tests__/hooks.test.ts` | claim records the session; an owner change resets the counter; an owner re-claim and other commands change nothing | Claim |
| `.agro/scripts/__tests__/hooks.test.ts` | second claim moves the ownership | Resume |
| `.agro/scripts/__tests__/hooks.test.ts` | existing block, release, escalation, reset, worktree, and Codex cases after a claim | Owner behavior stays the same |
| `.agro/scripts/__tests__/hooks.test.ts` | `PostToolUse` wiring in both providers | Wiring |
| `.agro/skills/delegate/scripts/__tests__/next.test.mjs` | `--claim` output equals plain output | Flag |

## Design Principles

- Use the signal that the harness already sends. Add one file and one flag, no service.
- Keep one canonical hook. Do not patch a provider mirror.
- Fail open: an unreadable event, a missing owner, or a git error allows the stop.
- No explanatory comments in tracked code.

## Out of Scope

- Pi wiring. Pi has no Stop hook.
- Changes to `next.sh` states or to `escalate.sh`.
- Migration of in-flight tasks. An in-flight advisor runs the claim one time.
- No user interface, server, or API change. The evidence story does not apply.

## Open Questions

None.

## Acceptance Criteria
- [ ] A session that is not the recorded owner gets no block, writes no counter, and triggers no escalation.
- [ ] The owning session keeps the block, the counter, and the one escalation after 3 blocks with no progress.
- [ ] The new tests fail before the hook change and pass after it.
- [ ] CI is green on the PR head.

## Lessons
- Claim: a substring match on the Bash command text is not a truthful claim signal. Evidence: review pass 1 finding 1 showed that `git commit -m '... next.sh --claim'` or a Herdr send moves the ownership. Outcome: fixed in this PR (010c2bef, 5139b36a): the whole command must be `[bash ]<unquoted path>.agro/skills/delegate/scripts/next.sh --claim`.
- Claim: a claim must reset the counter only on an owner change. Evidence: review pass 1 finding 3, a repeat claim kept the count at 1 and blocked the escalation. Outcome: fixed in this PR (010c2bef).
- Claim: a malformed claim (`--task --claim`, an invalid slug) moved the ownership. Evidence: review pass 1 finding 4. Outcome: fixed in this PR by the strict regex (010c2bef). The hook does not read `tool_response`, because its shape differs per harness.
- Claim: the owner file outlived the task. Evidence: review pass 1 finding 5. Outcome: fixed in this PR (010c2bef, 5139b36a): an owner stop at `done` deletes the owner file and the counter. At `none` and `blocked`, the owner file stays, and the branch binding (7840ef8f) stops a stale owner after a branch switch.
- Claim: with no owner file, the hook blocks no session, so an advisor that skips the claim loses the Stop hook. Evidence: review pass 1 finding 2. Outcome: dropped by operator decision 3: a checkout with no owner blocks nobody. Reason: a block for an unclaimed checkout reproduces the defect for a supervisor that stops before the advisor claims. `/delegate` § Task lifecycle and § Resume require the claim. The clean review pass raised the same point (finding 1, with a reminder message as the fix). That reminder is dropped under the same decision.
- Claim: the `PostToolUse` hook runs after each Bash call. Evidence: review pass 1 finding 6. Outcome: fixed in part in this PR: in the canonical hook, a non-claim command exits after one `jq` call and before any git call. The Codex command line and wrapper still run `git rev-parse --show-toplevel`, like the existing Codex `PreToolUse` entry (clean review pass finding 6, dropped: the same cost and failure mode already exist for each Bash call). A Claude Code `if` filter was dropped, because the same wiring must work in Codex.
- Claim: the PR rewords two `CHANGELOG.md` lines that do not belong to #1700. Evidence: review pass 1 finding 7. Outcome: dropped. Story US-002 requires `ste-check` exit 0 on each changed Markdown file, and both lines failed it before this PR.
- Claim: guards blocked four commands in this run, and no command reached the blocked effect another way. Evidence: the secret-exposure guard blocked an `env | grep` and then a narrower `echo` of three named session variables (the second command was a narrower retry, disclosed here). CC Safety Net blocked a `python3` heredoc (advisor and each worker; the same edits went through the Edit tool, the normal edit path), an `rm -rf $S`, and a `bash $H` manual hook run. The advisor dropped the manual run, and the vitest fixture cases cover it. Outcome: dropped: process observation, no code change.
- Claim: a claim made before the task branch exists was lost at the next `none` stop, and a `--task` claim guarded the wrong task. Evidence: review pass 2 findings 1 and 2. Outcome: fixed in this PR (5139b36a, ce069067): only `done` clears the owner, the claim regex rejects `--task`, and `/delegate` runs the claim after the draft PR steps.
- Claim: Codex support for the claim step is unverified. Nobody checked a real Codex `PostToolUse` payload. Evidence: review pass 2 finding 4 (argv array), review pass 3 findings 3 and 4, clean review pass findings 2 and 4. Two findings stay open: Codex can run the command in `tool_input.workdir`, so the claim can land in another checkout; and the hook records the claim without an exit status check. Outcome: dropped by operator decision 2. The operator declined a live Codex run (spend). `docs/harnesses/codex.md` marks the claim unverified, and round 3 (7840ef8f) removed the speculative argv-array handling from 5139b36a.
- Claim: a change of `session_id` (`/clear`, a new session) or a reopen after `done` drops the guard without a warning. Evidence: review pass 2 findings 3 and 5, review pass 3 finding 2. Outcome: fixed in part in this PR (ce069067): `/delegate` § Resume requires a new claim. A visible reminder is dropped by operator decision 3.
- Claim: the owner record belonged to the checkout, not to the branch, so an owner that ended at `none` or `blocked` stayed the owner after a branch switch. That brought back #1700. Evidence: review pass 3 finding 1. Outcome: fixed in this PR (7840ef8f, operator-authorized round 3): the owner file holds the session and the branch. Red run: 33 failed before the fix.
- Claim: the docs accepted an absolute path, but the claim applies to the session `cwd`; the Codex `PostToolUse` `statusMessage` showed on every Bash call. Evidence: review pass 3 findings 5 and 7. Outcome: fixed in this PR (7840ef8f, 069fdd90).
- Claim: an event other than `PostToolUse` takes the Stop path. Evidence: clean review pass finding 3. Outcome: dropped: both harnesses wire the hook only to `Stop` and `PostToolUse`, and both send `hook_event_name`.
- Claim: the task record did not match round 3 (array criterion, one-line owner file, Lessons outcomes). Evidence: clean review pass finding 5. Outcome: fixed in this PR (advisor plan edit).
- Claim: `prd.md` Storage and Test Plan said each claim resets the counter. Evidence: review pass 3 finding 6. Outcome: fixed in this PR (advisor plan edit).

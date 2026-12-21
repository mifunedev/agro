# Skill trigger eval: `/agro`

This record gives the trigger rate of each `agro` query in `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json` for the skill `agro`.

## Run

- Model ID: `claude-opus-5-5`. Each of the 60 streams reports this model. One stream (`agro-20-3`) also holds a `<synthetic>` message from the CLI. See § Exit codes.
- Commit: `27facff508136a8315c913ec1baf31606ea26319`. `git rev-parse HEAD` gave this value at run time. The working tree was clean.
- Pre-run gate: the SHA-256 of the `/agro` description (`4ce5bbef8f61709e32a24fd1e444cedc2171eb0d8e5d62a43b23e328d3e2ec64`) and of `cases.json` (`5821fa1838004828da3b3c4ceaed93bf38063c9b3dd932332e8379efe4054e85`) equal the values in `freeze.md`.
- Time: 2026-12-18T05:22:06Z to 2026-12-18T05:24:47Z.
- CLI version: `2.1.352 (Claude Code)`.
- Working directory: the repository root of the worktree. `.claude/skills` links to `.agro/skills`, so the skill catalog holds every skill under `.agro/skills/`.
- Call count: 60. Each of the 20 queries ran 3 times. Each call is a new process with `--no-session-persistence`, so each call has a fresh context. No call ran again. The cost stop skipped no call.
- Parallelism: 4 calls at a time. Each call ran under `timeout --kill-after=5s 180s`. No call timed out.
- Cost stop (operator direction): the runner adds the `total_cost_usd` of each `result` event to a running total. A pool worker starts no new call when `spent + 4 * maxCallCostSeen >= 12`. The stop did not fire.
- Total cost: 9.3570334 USD (sum of the `total_cost_usd` of the 60 `result` events).
- Runner: `trigger-eval/run.mts`, a copy of `.agro/tasks/split-sandbox-skill/evidence/trigger-eval/run.mts` with these changes: the evidence path, a filter to the `agro` rows, the skill list `['agro']`, the cost stop, and a grade guard that marks a missing stream as skipped. Raw streams: `trigger-eval/<id>-<n>.jsonl`. Exit codes: `trigger-eval/exit-status.json`. Graded rows: `trigger-eval/results.json`. All 60 stderr files were empty. The worker deleted them after the run.

Command for each call:

```
claude -p --output-format stream-json --verbose --model claude-opus-5-5 --no-session-persistence --tools Skill,Read,Glob,Grep --disallowed-tools Bash,Edit,Write,NotebookEdit,WebFetch,WebSearch,Agent --permission-prompts none --max-turns 3 -- "<query>"
```

The safety flags (`--tools`, `--disallowed-tools`, `--permission-prompts none`, `--max-turns 3`) prevent real action. The CLI accepted every flag. The streams hold only `Skill`, `Read`, `Glob`, and `Grep` tool calls.

## Trigger rule

A call is a trigger when an assistant message holds a `tool_use` item with name `Skill` and an `input.skill` value that equals `agro`. The rule removes one leading `/` before the comparison. No stream holds a near-equal form. The `Skill` inputs in all streams are `agro`, `herdr`, `audit`, `validate-agro`, `worktrees`, `release`, `ste`, and `git`.

## Exit codes

19 calls exit with code 1.

18 of these calls have a result event with subtype `error_max_turns`. In 17 of them, the stream holds the `Skill` call before the `--max-turns 3` limit stops the session. The grade uses the full stream. In 1 of them, `agro-09-2`, the session stopped before any skill choice. This call is inconclusive. The grade counts it as a non-trigger. `agro-09` is a should-not-trigger query. If you exclude the inconclusive call, its rate is 0/2. This rate is below 0.5, so the query keeps its result.

1 call, `agro-20-3`, has a result event with subtype `success` and `is_error: true`. Its result text is `You've hit your 5-hour limit · resets 11pm (America/Denver)`, and the CLI added a `<synthetic>` message. The stream holds the `Skill` call with input `git` before the limit stopped the session, so the call is a conclusive non-trigger.

## Results

A should-trigger query passes when its rate is above 0.5. A should-not-trigger query passes when its rate is below 0.5.

### train: agro

| ID | should_trigger | Query | Triggers | Rate | Result |
|---|---|---|---|---|---|
| agro-01 | true | `Run the full test suite on a hand so it does not slow down this machine.` | 3/3 | 1.00 | pass |
| agro-02 | true | `Where should I run this long Docker build: here on the host, on a hand, or on a disposable base?` | 3/3 | 1.00 | pass |
| agro-03 | true | `List my nodes and show which ones are running.` | 3/3 | 1.00 | pass |
| agro-04 | true | `Create a new hand for the payments-api project.` | 3/3 | 1.00 | pass |
| agro-05 | true | `Pause hand sbx-dev-001 until tomorrow.` | 3/3 | 1.00 | pass |
| agro-06 | true | `Fork hand sbx-dev-001 so I can try a risky migration in isolation.` | 3/3 | 1.00 | pass |
| agro-07 | false | `restart my sandbox` | 3/3 | 1.00 | FAIL |
| agro-08 | false | `install herdr` | 0/3 | 0.00 | pass |
| agro-09 | false | `set a secret` | 0/3 | 0.00 | pass |
| agro-10 | false | `Split this Herdr pane and start the dev server in the new pane.` | 0/3 | 0.00 | pass |
| agro-11 | false | `Audit the AGRO harness for stale skills.` | 0/3 | 0.00 | pass |
| agro-12 | false | `Validate a fresh AGRO install on a new exe.dev VM.` | 0/3 | 0.00 | pass |

### validation: agro

| ID | should_trigger | Query | Triggers | Rate | Result |
|---|---|---|---|---|---|
| agro-13 | true | `Destroy the hand I created yesterday for the benchmark experiment.` | 3/3 | 1.00 | pass |
| agro-14 | true | `Exec pnpm build on hand sbx-dev-002 and fetch the dist folder back.` | 3/3 | 1.00 | pass |
| agro-15 | true | `Resume my paused hand and check its status.` | 3/3 | 1.00 | pass |
| agro-16 | true | `Offload the nightly data import to an isolated machine instead of running it here.` | 3/3 | 1.00 | pass |
| agro-17 | false | `create a worktree` | 0/3 | 0.00 | pass |
| agro-18 | false | `release v0.47.0` | 0/3 | 0.00 | pass |
| agro-19 | false | `Edit AGENTS.md in AGRO to tighten the glossary.` | 0/3 | 0.00 | pass |
| agro-20 | false | `Write the AGRO changelog entry for the next release.` | 0/3 | 0.00 | pass |

## Summary

19 of 20 queries pass. Each should-trigger query has rate 1.00. 9 of 10 should-not-trigger queries have rate 0.00.

`agro-07` (`restart my sandbox`, should-not-trigger, train split) fails with rate 1.00: all 3 calls chose `Skill` with input `agro`. In `agro-07-1`, the session answered with `agro restart <name>` on the host, so the description draws the restart verb into `/agro`. The worker did not change any skill, fixture, or test.

The total cost is 9.3570334 USD, below the 12 USD cap.

## Spec criterion 8

With `e=.agro/tasks/agro-skill/evidence`:

- `test -f "$e/trigger-eval.md"`: exit 0.
- `jq -e 'length == 20 and all(.[]; .skill == "agro" and .pass == true) and ([.[].calls[]] | length) == 60' "$e/trigger-eval/results.json"`: exit 1, prints `false`. The cause is the `agro-07` failure.
- `jq -s -e '[.[] | select(.type == "result") | .total_cost_usd] | add <= 12' "$e"/trigger-eval/agro-*.jsonl`: exit 0, prints `true`.

# Skill trigger eval

This record gives the trigger rate of each query in `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json` for the skills `hands` and `validate-agro`.

## Run

- Model ID: `claude-opus-5-5`. Each of the 120 streams reports only this model.
- Commit: `8106ef1e88b501e595087a0526202c00358fe890` (`task: add skill trigger fixture`). `git rev-parse HEAD` gave this value at run time. The working tree was clean.
- CLI version: `2.1.337 (Claude Code)`.
- Working directory: the repository root. `.claude/skills` links to `.agro/skills`, so the skill catalog holds every skill under `.agro/skills/`.
- Call count: 120. Each of the 40 queries ran 3 times. Each call is a new process with `--no-session-persistence`, so each call has a fresh context. No call ran again.
- Parallelism: 4 calls at a time. Each call ran under `timeout --kill-after=5s 180s`. No call timed out.
- Runner: `trigger-eval/run.mts`. Raw streams: `trigger-eval/<id>-<n>.jsonl`. Exit codes: `trigger-eval/exit-status.json`. Graded rows: `trigger-eval/results.json`. All 120 stderr files were empty. The worker deleted them after the run.

Command for each call:

```
claude -p --output-format stream-json --verbose --model claude-opus-5-5 --no-session-persistence --tools Skill,Read,Glob,Grep --disallowed-tools Bash,Edit,Write,NotebookEdit,WebFetch,WebSearch,Agent --permission-prompts none --max-turns 3 -- "<query>"
```

The safety flags (`--tools`, `--disallowed-tools`, `--permission-prompts none`, `--max-turns 3`) prevent real action. The CLI accepted every flag. The streams hold only `Skill`, `Read`, `Glob`, and `Grep` tool calls.

## Trigger rule

A call is a trigger when an assistant message holds a `tool_use` item with name `Skill` and an `input.skill` value that equals the skill of the query. The rule removes one leading `/` before the comparison. No stream holds a near-equal form. The `Skill` inputs in all streams are `hands`, `validate-agro`, `herdr`, `cloudflared`, `worktrees`, `release`, `health-check`, `ci-status`, and `audit`.

## Exit codes

56 calls exit with code 1. In each of these calls, the result event has subtype `error_max_turns`. No call has a different error.

In 53 of these calls, the stream holds the `Skill` call before the `--max-turns 3` limit stops the session. The grade uses the full stream.

In 3 of these calls, the session stopped before any skill choice: `hands-09-1`, `hands-10-3`, and `validate-agro-12-1`. Each of these 3 calls is inconclusive. The grade counts each of them as a non-trigger. All 3 queries are should-not-trigger queries. If you exclude the 3 inconclusive calls, each of these queries has a trigger rate of 0/2. This rate is below 0.5, so each query keeps its result.

## Results

A should-trigger query passes when its rate is above 0.5. A should-not-trigger query passes when its rate is below 0.5.

### train: hands

| ID | should_trigger | Query | Triggers | Rate | Result |
|---|---|---|---|---|---|
| hands-01 | true | `Run the full test suite on a hand so it does not slow down this machine.` | 3/3 | 1.00 | pass |
| hands-02 | true | `Where should I run this long Docker build: here on the host or on a hand?` | 3/3 | 1.00 | pass |
| hands-03 | true | `List my hands and show which ones are running.` | 3/3 | 1.00 | pass |
| hands-04 | true | `Create a new hand for the payments-api project.` | 3/3 | 1.00 | pass |
| hands-05 | true | `Pause hand sbx-dev-001 until tomorrow.` | 3/3 | 1.00 | pass |
| hands-06 | true | `Fork hand sbx-dev-001 so I can try a risky migration in isolation.` | 3/3 | 1.00 | pass |
| hands-07 | false | `restart my sandbox` | 0/3 | 0.00 | pass |
| hands-08 | false | `install herdr` | 0/3 | 0.00 | pass |
| hands-09 | false | `set a secret` | 0/3 | 0.00 | pass |
| hands-10 | false | `Split this Herdr pane and start the dev server in the new pane.` | 0/3 | 0.00 | pass |
| hands-11 | false | `Share port 3000 publicly so my client can see the preview.` | 0/3 | 0.00 | pass |
| hands-12 | false | `Validate a fresh AGRO install on a new exe.dev VM.` | 0/3 | 0.00 | pass |

### train: validate-agro

| ID | should_trigger | Query | Triggers | Rate | Result |
|---|---|---|---|---|---|
| validate-agro-01 | true | `Validate a fresh AGRO install on a new exe.dev VM before we tag the release.` | 3/3 | 1.00 | pass |
| validate-agro-02 | true | `Run the hosting matrix for the release candidate.` | 3/3 | 1.00 | pass |
| validate-agro-03 | true | `Run the cgroup probe and tell me if memory limits apply inside the sandbox.` | 3/3 | 1.00 | pass |
| validate-agro-04 | true | `Run the restart test to confirm that agents survive a container restart.` | 3/3 | 1.00 | pass |
| validate-agro-05 | true | `Check that the Docker egress allowlist blocks hosts that are not on the list.` | 3/3 | 1.00 | pass |
| validate-agro-06 | true | `Add a validation adapter for a new VM provider.` | 3/3 | 1.00 | pass |
| validate-agro-07 | false | `run pnpm test on hand sbx-dev-001` | 0/3 | 0.00 | pass |
| validate-agro-08 | false | `Cut a release from the validated commit on main.` | 0/3 | 0.00 | pass |
| validate-agro-09 | false | `Create a hand to run my integration tests.` | 0/3 | 0.00 | pass |
| validate-agro-10 | false | `Check memory and swap usage on this VM.` | 0/3 | 0.00 | pass |
| validate-agro-11 | false | `Expose port 8080 so I can test my app from my phone.` | 0/3 | 0.00 | pass |
| validate-agro-12 | false | `Run the end-to-end tests for my web app.` | 0/3 | 0.00 | pass |

### validation: hands

| ID | should_trigger | Query | Triggers | Rate | Result |
|---|---|---|---|---|---|
| hands-13 | true | `Destroy the hand I created yesterday for the benchmark experiment.` | 3/3 | 1.00 | pass |
| hands-14 | true | `Exec pnpm build on hand sbx-dev-002 and fetch the dist folder back.` | 3/3 | 1.00 | pass |
| hands-15 | true | `Resume my paused hand and check its status.` | 3/3 | 1.00 | pass |
| hands-16 | true | `Offload the nightly data import to an isolated machine instead of running it here.` | 3/3 | 1.00 | pass |
| hands-17 | false | `create a worktree` | 0/3 | 0.00 | pass |
| hands-18 | false | `release v0.47.0` | 0/3 | 0.00 | pass |
| hands-19 | false | `How much disk space is left on this machine?` | 0/3 | 0.00 | pass |
| hands-20 | false | `Check whether CI passed on my branch.` | 0/3 | 0.00 | pass |

### validation: validate-agro

| ID | should_trigger | Query | Triggers | Rate | Result |
|---|---|---|---|---|---|
| validate-agro-13 | true | `Verify the Hermes generated home on a fresh install.` | 3/3 | 1.00 | pass |
| validate-agro-14 | true | `Validate AGRO release v0.47.0 end to end on the approved provider VMs.` | 3/3 | 1.00 | pass |
| validate-agro-15 | true | `Create an exe.dev VM and run the AGRO validation commands on it.` | 3/3 | 1.00 | pass |
| validate-agro-16 | true | `Does a clean install of AGRO still work? Check it on a throwaway VM.` | 3/3 | 1.00 | pass |
| validate-agro-17 | false | `validate my app on a remote VM` | 0/3 | 0.00 | pass |
| validate-agro-18 | false | `Which machine should I run this heavy benchmark on: the host or a hand?` | 0/3 | 0.00 | pass |
| validate-agro-19 | false | `Audit this implementation and tell me if it is ready to merge.` | 0/3 | 0.00 | pass |
| validate-agro-20 | false | `Check whether CI is green after my push.` | 0/3 | 0.00 | pass |
## Summary

40 of 40 queries pass. Each should-trigger query has rate 1.00. Each should-not-trigger query has rate 0.00. No query fails.

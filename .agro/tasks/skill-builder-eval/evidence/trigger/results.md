# Trigger rate of `skill-builder`

`skill-builder` loaded in 36 of 36 should-trigger sessions and in 0 of 36
should-not-trigger sessions. All 24 queries passed. The records are in `runs.jsonl`.

## Method

- Subject: the `skill-builder` description at `386ce8c0`.
- Each run was a new `claude -p` process. The process received only the query text.
- The working directory was a clean clone of `development` at `386ce8c0`. The clone does
  not hold this task.
- Each of the 24 queries ran 3 times: 12 `should` queries and 12 `should-not` queries.
- Each record has the model `claude-opus-5-6` and the CLI version `2.1.358`.
- `skill-builder` was in the skill list of each session.
- The commit of the queries is `e0887742`, at 2026-12-28T21:47:09Z. The first session
  started at 2026-12-28T21:47:25Z.

The runner started each session with these arguments:

```text
claude -p <query> --setting-sources project --strict-mcp-config
  --tools Skill,Read,Glob,Grep --permission-mode default --no-session-persistence
  --output-format stream-json --verbose --max-turns 6
```

A `Skill` call with the name `skill-builder` is a load. The runner stopped the session at
that call. A `should` query passes above a rate of 0.5. A `should-not` query passes below
0.5.

## Reproduce

Run these commands from this directory. `<clone>` is a clean clone at `386ce8c0`.
`<out>` is a new directory outside the repository.

```bash
node run.mjs --repo <clone> --queries queries.json --out <out> --runs 3 --concurrency 3 --timeout 120
node summarize.mjs --runs <out>/runs.jsonl --queries queries.json
```

To calculate the tables from the saved records, run the summary script:

```bash
node summarize.mjs --runs runs.jsonl --queries queries.json
```

## Result of each query

| Query | Group | Loads/valid | Rate | Result | Read only | Errors | Other skills |
|---|---|---|---|---|---|---|---|
| s01 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s02 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s03 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s04 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s05 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s06 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s07 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s08 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s09 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s10 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s11 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| s12 | should | 3/3 | 1.00 | pass | 0 | 0 | - |
| n01 | should-not | 0/3 | 0.00 | pass | 0 | 0 | audit |
| n02 | should-not | 0/3 | 0.00 | pass | 0 | 0 | prd |
| n03 | should-not | 0/3 | 0.00 | pass | 0 | 0 | grade |
| n04 | should-not | 0/3 | 0.00 | pass | 0 | 0 | ste |
| n05 | should-not | 0/3 | 0.00 | pass | 0 | 0 | - |
| n06 | should-not | 0/3 | 0.00 | pass | 0 | 0 | - |
| n07 | should-not | 0/3 | 0.00 | pass | 0 | 0 | - |
| n08 | should-not | 0/3 | 0.00 | pass | 0 | 0 | - |
| n09 | should-not | 0/3 | 0.00 | pass | 0 | 0 | rsi |
| n10 | should-not | 0/3 | 0.00 | pass | 0 | 0 | behavioral-training |
| n11 | should-not | 0/3 | 0.00 | pass | 0 | 0 | architect |
| n12 | should-not | 0/3 | 0.00 | pass | 0 | 0 | herdr |

## Result of each group

| Group | Hit rate over runs | Hit rate over queries | Read-only hits | Errors |
|---|---|---|---|---|
| should | 36/36 = 1.00 | 12/12 = 1.00 | 0 | 0 |
| should-not | 0/36 = 0.00 | 0/12 = 0.00 | 0 | 0 |

Precision is 1.00 and recall is 1.00, over runs and over queries. The missed list and the
false-trigger list are empty.

Eight `should-not` queries have an expected owner. The expected owner loaded in all 3 runs
of each one. The other four queries have the expected owner `none`, and no skill loaded.

## End of the 36 not-loaded sessions

| End | Sessions | Queries |
|---|---|---|
| `success` | 30 | n02 to n10, and n12: 3 runs each |
| `error_max_turns` | 6 | n01 and n11: 3 runs each |

The six sessions at the turn limit had 6 turns and no `skill-builder` call. Their expected
owners, `audit` and `architect`, had loaded. The records do not show what a longer session
does.

## Limits

- The test covers one model and one harness. It gives no rate for another model or for
  Codex or Pi.
- The sessions excluded user settings and user plugins. A session with more skills has
  more descriptions that compete, and its rate can differ.
- The sessions had only the tools `Skill`, `Read`, `Glob`, and `Grep`. A session with
  `Bash` or `Edit` can start the work without a skill call.
- The runner stopped at the first `skill-builder` call. The test measures loading, not the
  quality of the output.
- A perfect result on 24 queries does not show the rate on other queries. For a zero count
  over 12 queries, the one-sided 95% upper bound is 22% (`1 - 0.05^(1/12)`). This bound
  applies to the false-trigger rate and to the miss rate. It assumes that the queries are
  a random sample of operator messages, and they are not.
- The 3 runs of one query are not independent. The sample size is 12 queries for each
  group, not 36 runs.
- A worker that knew the skill description wrote the queries. The queries can be easier
  than real operator messages.
- A session restart split the run into two parts of 36 records. The first part started
  its last session at 21:49:04Z, and the second part started at 21:52:18Z. No query and no
  script changed between the parts.
- `summarize.mjs` does not reject a session without `skill-builder` in its skill list. The
  limit had no effect on this record: all 72 records have `skill_listed: true`.
- `run.mjs` skips a pair with a saved record, unless the record is an error. The script compares only the
  query ID and the run number. If the query text or the clone changes, use a new output
  directory.

The run has no simulated session and no skipped session. The 72 records have 72 different
session IDs and no error record.

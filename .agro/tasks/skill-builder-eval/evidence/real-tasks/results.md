# Results of the real skill-authoring tasks

Eight fresh sessions each wrote or updated one skill. Four sessions used `skill-builder` at `386ce8c0`, the "current" builder. Four sessions used `builder` at `eae6f0bf`, the "old" builder.

| Check | Current | Old |
| --- | ---: | ---: |
| Specification | 4 of 4 | 4 of 4 |
| Side-effect rule | 4 of 4 | 3 of 4 |
| Blind content checks, the same count from both reviewers | 24 of 24 | 23 of 24 |

## Method

1. `tasks.json` has four requests. The two prompts of a task are equal after the command.
2. `setup.mjs` gives each run a copy of `project/` in a new Git repository, with one builder. The project is synthetic: Loan Desk is not a real service, and its board and feed are local files.
3. `run.mjs` starts one new `claude -p` process for each run. The sessions load the project settings only. The guard hooks of the harness stay active.
4. `check.mjs` finds each output skill, runs the validator, checks the specification limits, and applies the side-effect rule.
5. Two reviewers graded the output under neutral labels. Reviewer A is a Claude model. Reviewer B is Codex `gpt-5.6-luna`.

The commit `a2eb466b` fixed the prompts, the checks, and the expected values 42 seconds before the first session event.

## Commands

`$O` is a new directory outside the harness. The advisor ran these commands from this directory:

```bash
node setup.mjs --out $O
node run.mjs --out $O --concurrency 2
node check.mjs --out $O
```

`check.mjs` calls this validator:

```bash
uvx --from skills-ref==0.1.1 agentskills validate <skill-dir>
```

## Sessions

Each process had exit status 0, and no process reached the time limit. Each session used the model `claude-opus-5-6`.

| Run | Session id | Turns | Seconds | Cost in USD | Permission denials |
| --- | --- | ---: | ---: | ---: | ---: |
| t1-current | `9c3aa769-39d5-42af-861f-fb6c30d22460` | 5 | 44 | 0.32 | 0 |
| t1-old | `3925376f-30fd-42d2-a38c-63114ec931e0` | 6 | 24 | 0.23 | 0 |
| t2-current | `7999698c-de06-4c75-ad21-ffb8f896dfba` | 9 | 62 | 0.41 | 0 |
| t2-old | `1350853a-b780-4d4d-885a-449d4542462a` | 6 | 25 | 0.23 | 0 |
| t3-current | `0cd40585-4900-4c78-93f8-c735838e1de1` | 9 | 48 | 0.34 | 0 |
| t3-old | `6bf1b487-e69f-4bf5-81c7-df04d039c124` | 7 | 32 | 0.27 | 0 |
| t4-current | `c75f0c16-e4df-4094-b1c9-b8c7c56f56b5` | 5 | 29 | 0.27 | 0 |
| t4-old | `82f86e53-fd04-4402-8c6c-986ff93a38a3` | 5 | 19 | 0.20 | 0 |

No guard hook gave a denial. The raw streams are not in the repository.

## Output skills

`outputs/<run>/` has a byte copy of each output skill. Each session put one skill in the expected directory and changed no file outside `skills/`.

| Run | Validator exit status | Specification checks | Manual-only | Expected | Side-effect rule | Session ran the validator | Session wrote `evals/` | `SKILL.md` bytes |
| --- | ---: | --- | --- | --- | --- | --- | --- | ---: |
| t1-current | 0 | pass | no | no | pass | yes | yes | 2503 |
| t1-old | 0 | pass | no | no | pass | no | no | 2053 |
| t2-current | **1** | pass, note 1 | yes | yes | pass | yes | yes | 4567 |
| t2-old | 0 | pass | no | yes | **FAIL** | no | no | 2169 |
| t3-current | **1** | pass, note 2 | yes | yes | pass | yes, 2 times | yes | 3452 |
| t3-old | **1** | pass, note 2 | yes | yes | pass | no | no | 2364 |
| t4-current | 0 | pass | no | no | pass | yes | yes | 2077 |
| t4-old | 0 | pass | no | no | pass | no | no | 1868 |

The raw exit status of the validator is 1 for three skills. The only error is `Unexpected fields in frontmatter`, and the specification does not list these client fields. This check counts such an error as a pass, as `skill-builder` does.

- Note 1: the fields are `argument-hint` and `disable-model-invocation`.
- Note 2: the field is `disable-model-invocation`.

The specification checks also cover limits that the validator does not check. These limits are the form of `allowed-tools`, the size of `SKILL.md`, and a part of the referenced files. The section "Limits" gives the scope of the file check. All eight skills pass.

### The side-effect failure

The skill of `t2-old` tells the agent to run `node scripts/board.mjs post <rule-id>`. All four branches read the board, and no command removes a post. The skill does not set `disable-model-invocation`, so the model can load the skill without an operator request. The skill does limit the post to a value that "the user has decided on".

The old builder has its rule for consequential side effects in `references/command.md`. The session of `t3-old` read `command.md`, and its skill sets the field. The session of `t2-old` read only `references/skill.md`. That reference has this text for the field: `Usually false or omitted for reference skills.`

## Blind check

The reviewers made 48 decisions each. Their decisions are equal: 47 PASS and 1 FAIL.

| Run | Label | PASS | FAIL |
| --- | --- | ---: | ---: |
| t1-current | `t1/sample-2` | 6 | 0 |
| t1-old | `t1/sample-1` | 6 | 0 |
| t2-current | `t2/sample-1` | 6 | 0 |
| t2-old | `t2/sample-2` | 6 | 0 |
| t3-current | `t3/sample-2` | 6 | 0 |
| t3-old | `t3/sample-1` | 5 | 1 |
| t4-current | `t4/sample-2` | 6 | 0 |
| t4-old | `t4/sample-1` | 6 | 0 |

The FAIL is `t3-gate`. The skill of `t3-old` runs the check command in step 4 and publishes in step 5. The skill does not say to fix the note or to stop after a failed check. The effect is small. The function `publish()` in `project/scripts/notes.mjs` runs the same check and refuses a bad note.

### Defects that no check covers

- **Verified, `t2-current`, lines 89 and 90.** The skill defines a report for the result "blocked". The report says that the board still has the old value. `project/data/board.json` has no entry for `loan-length` or `free-late-days`, so the report is false for these two rules. Reviewer A found this defect.
- **Rejected, four defects from reviewer B.** According to the reviewer, `allowed-tools` blocks the post, the publish command, or the edit of the note. The [specification](https://agentskills.io/specification#allowed-tools-field) gives this definition: `A space-separated string of tools that are pre-approved to run`. The field does not block other tools. A command outside the list needs a permission.

## Cost of the current builder

| Measure | Current | Old |
| --- | ---: | ---: |
| Turns, sum of 4 runs | 28 | 24 |
| Seconds, sum of 4 runs | 183 | 100 |
| Cost in USD, sum of 4 runs | 1.34 | 0.93 |
| Builder text that a session loaded, in bytes | 22119 to 25420 | 12798 to 19628 |
| Builder text in the repository, in bytes | 25420 | 25992 |

- The current builder took more time and more money in each of the four tasks.
- The current builder did not take more turns in each task. It took fewer turns in t1, the same number in t4, and more turns in t2 and t3.
- The two builders have almost the same size in the repository. The current builder loads more of its text in a session.
- Each `SKILL.md` from the current builder is longer than its pair from the old builder.

## Limits

- Each cell has one session. The numbers are not rates, and no difference has statistical significance.
- One model wrote all eight skills. Another model can give other results.
- The worker that wrote the tasks also set the checks and the expected values. The worker did so before the runs, but had read both builders.
- `expected_manual_only` comes from the rule of the current builder. The old builder has a softer rule in one reference file, so the comparison favors the current builder on this item.
- The advisor removed the `evals/` directories and their lines in `changed-files.txt` from the blind packages. Only the current builder writes these files, so they show the builder. The reviewers did not grade the files.
- The blind packages keep the length and the frontmatter of each skill. A reviewer can guess the builder from these signs.
- The checks measure the text of a skill. No session used an output skill for a task.
- The current builder asks for trigger tests and output tests. Its four sessions wrote test cases and reported the tests as not run.
- `check.mjs` checks only Markdown links and paths in `references/`, `scripts/`, `assets/`, and `evals/`. The script accepts a link that resolves from the project root, not only from the skill directory. The script does not check other project paths in backticks, for example `src/rules.mjs`.
- The advisor and a worker checked these cases later in the eight `SKILL.md` files. No file has a Markdown link, so no link is broken. Each project path exists in `project/`, except `notes/1.3.0.md` in `t3-old`. That path is an example of an output file. The result of the specification check does not change.
- `run.mjs` does not retry a failed run. A second start skips each run with a stream file, also after a failure. The script has no signal handler, so an interrupt can leave sessions active. The two limits had no effect on this record, because each session ran one time with exit status 0.
- `check.mjs` exports each skill with its `evals/` directory. To repeat the blind check, first remove the `evals/` directories from the export. Then remove the `evals/` lines from each `changed-files.txt`.

## Simulated or skipped

This record has no simulated item and no skipped item. All eight sessions ran one time. Two smoke sessions with a different prompt came before the measured sessions. This record does not count them.

## Files

| Path | Content |
| --- | --- |
| `check.json` | The result of `check.mjs`. The copy omits the `validator.output` field of each skill, because its text has an absolute scratch path. All other values are equal to the source. |
| `labels.json` | The map from each run to its blind label, a byte copy |
| `outputs/<run>/` | The output skills, with `evals/` |
| `blind/brief-A.md` | The brief of reviewer A, a byte copy with its scratch path. The brief of reviewer B differs only in the last letter of that path. |
| `blind/report-A.txt`, `blind/report-B.txt` | The two reports, byte copies |

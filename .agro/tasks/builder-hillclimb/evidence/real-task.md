# Real-task check of the revised `builder`

The gain from 0.518 to 0.997 in one round can mean that the edits only fit the rubric. This check uses the revised `builder` for a real task. No worker of this check had the rubric or the grades.

## Setup

- Task: `/builder skill api-docs-sync`. The request: "developers keep forgetting to update docs/api.md when they add or remove a route. I want agents to find the public routes that the code serves but docs/api.md does not list, and the listed ones that no code serves."
- Target: a small Node service in its own Git repository, in the session scratch directory outside the AGRO repository. `skills/<name>/` is its canonical path.
- Known drift: `DELETE /v1/orders/:id` and `PATCH /v1/customers/:id` have no docs row. `POST /v1/orders/:id/refund` has a row and no route. Traps: a route registration over three or more lines, mount prefixes in another file, and an `/internal` route that the docs must omit.
- Sample A: a fresh worker with `builder` at `fec507d7`.
- Sample B, a control: a second fresh worker with the same brief and `builder` at `eae6f0bf`, the baseline revision.

## Validation against the agentskills.io specification

The specification names `skills-ref` as its reference validator. Command: `uvx --from skills-ref==0.1.1 agentskills validate <skill-dir>`.

The validator rejects broken copies of sample A, and the unchanged copy exits 0:

| Copy | Exit | Copy | Exit |
| --- | ---: | --- | ---: |
| unchanged | 0 | `description` of 1024 characters | 0 |
| uppercase `name` | 1 | `description` of 1025 characters | 1 |
| `name` of 65 characters | 1 | empty `description` | 1 |
| double hyphen in `name` | 1 | no `description` | 1 |
| leading hyphen in `name` | 1 | unknown field `tools` | 1 |
| `name` not equal to the directory | 1 | no frontmatter | 1 |
| no `name` | 1 | no `SKILL.md` | 1 |

One gap of the validator: a YAML list in `allowed-tools` exits 0, although the specification asks for a string. The advisor checked that field by hand.

| Check | Sample A, revised `builder` | Sample B, baseline `builder` |
| --- | --- | --- |
| Validator | exit 0 | exit 0 |
| Fields | `name`, `description`, `allowed-tools` | the same |
| `name` | 13 characters, equal to the directory | the same |
| `description` | 557 characters | 379 characters |
| `allowed-tools` | one string, no commas | one string, one entry |
| Layout | `SKILL.md`, `scripts/`, `evals/` | `SKILL.md`, `scripts/` |
| Script result on the target | the 3 known drift items, no false item | the 3 known drift items, no false item |

`evals/` is not a named directory of the specification. The specification permits additional directories.

**Result: PASS.** Sample A is valid, and its script gives the correct result.

## What the control shows

The baseline `builder` also gave a valid skill with a correct script. For this one task, the format and the script result do not show a gain. The differences in sample A are:

- the worker ran the reference validator before the report. The worker of sample B checked the frontmatter by eye;
- the skill has 3 output test cases with assertions, and 18 trigger queries with a held-out set. Sample B has none;
- the description names needs without the domain name, for example a documented endpoint that returns 404;
- the report lists the open decisions.

Sample A is also longer: 69 lines against 42 for `SKILL.md`, and 5501 bytes against 1856 for the script. One sample for each revision does not prove a difference in quality.

## Issues that the worker of sample A found in `builder`

| Issue | Outcome |
| --- | --- |
| `git diff --check` ignores the untracked files of a new artifact | fixed in `9c77db18` |
| The report template fixes the path at `.agro/skills/` | fixed in `9c77db18`, also in `command.md` and `rule.md` |
| "front-loads its triggers" contradicts the description rule | fixed in `9c77db18` |
| A request with `skill` and a "sync" procedure: the text does not say if the typed type or the reference wins. Both workers kept `skill` | not applied, a choice for the operator |
| No portable form for a script path when the command runs from the repository root | not applied |
| No file name for the trigger queries, and no schema for `evals/evals.json` | not applied |
| No exit code rule for a finding that is not a failure | not applied |
| The neighbor, recording, and registry steps have no use in this project | not applied |

## Recheck with the final `builder`

Sample C: a fresh worker with `builder` at `61de6f02`, the same brief, and the project at its first commit. The worker had no rubric, no grades, and no earlier sample.

| Check | Sample C |
| --- | --- |
| Validator | exit 0. Exit 1 on 4 broken copies: uppercase `name`, no `name`, `name` not equal to the directory, unknown field `tools` |
| Fields | `name`, `description`, `allowed-tools` |
| `description` | 631 characters |
| `allowed-tools` | one string, no commas |
| Layout | `SKILL.md` (59 lines), `scripts/`, `evals/` |
| Script result on the target | the 3 known drift items, no false item |
| Trigger and output tests | not run. The worker wrote the queries and 3 cases, and reported both steps as not run |

**Result: PASS.** The three defects that sample A found did not occur again: `git diff --check` covered the new files, the report path was the path of the project, and the description rule had no contradiction.

Two earlier samples of the close-out, with `219bd272` and `2338cd1c`, also exit 0 and find the same 3 items. The advisor made each one before a review finding changed the text.

The request has the word "sync". Each of the 3 workers kept the typed type `skill`, because the check is read-only. The workers name these open points, and none is fixed:

- no file name for the trigger queries, and no schema for `evals/evals.json`;
- no portable form for a script path when the command runs from the repository root;
- no text for a project with no neighbor artifact, or with no link from the canonical path to a client;
- the word "sync" in the `command` examples does not show that a read-only comparison can be a `skill`.

## Limits

- Nobody ran the trigger queries or the output cases of sample A in clean agent sessions. The worker could not start agents, and it reported both steps as not run.
- Sample A used `fec507d7`. The recheck below covers the later edits.
- The recheck task has no side effect, so it does not use the new routing rule for side effects.
- The check covers the `skill` route only. No worker used the `command` route or the `rule` route on a task.

## First attempt, discarded

The advisor first chose a skill that compares environment variables with an environment example file. That was a bad choice, because the secret guard blocks a command that names such a file.

- The worker of the control got a permission denial and stopped as `BLOCKED`, as the brief asks.
- The worker with the revised `builder` got a denial from the secret-exposure guard. The worker then wrote two of the planned files with the Write tool. The advisor treats this as a workaround of the guard, stopped the worker, and discarded its files. The two files had no secret, and no real environment file existed in the project.
- The second attempt used a new task, new workers, and an explicit stop rule for a denial. It had no denial.

No sample skill is in `.agro/skills/`.

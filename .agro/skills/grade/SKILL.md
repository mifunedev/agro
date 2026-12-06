---
name: grade
description: |
  Grade one artifact for completeness against a frozen weighted rubric with a
  council of 10 independent graders, then improve the artifact in measured
  rounds until the mean score converges.
  TRIGGER when: /grade is invoked; asked to grade, score, or rate an artifact
  (a spec page, a PRD, a doc, a PR) for completeness; asked to build a
  completeness rubric; asked to run grading rounds or a grading council and
  improve an artifact until the score converges.
  Do NOT trigger for a decision between options with distinct lenses (use
  /council), for measured loops against a metric command and a holdout (use
  /rsi), for a pass/fail promotability or integrity verdict (use /audit), for
  writing the artifact itself (use /spec or /prd), or for code correctness
  review (use /code-review).
argument-hint: "<artifact-path-or-PR> [--rubric <path>] [--rounds <max>]"
---

# Grade

Measure the completeness of one artifact with a frozen rubric and a council of
graders. Improve the artifact in rounds until the mean score stops moving.

Arguments received: `$ARGUMENTS`

## Rules

1. Commit the rubric before the baseline round. Freeze the rubric. A changed
   rubric starts a new baseline at round 0.
2. The advisor is the active session. The advisor builds the rubric,
   dispatches graders, runs `stats.mjs`, writes `grades.md`, chooses each fix,
   and decides each stop.
3. The advisor never grades the artifact and never edits the artifact.
4. A grader is a read-only bounded worker. Dispatch graders with the mechanics
   of [`/delegate`](../delegate/SKILL.md). Do not copy its dispatch schema.
5. Never simulate graders in the advisor context. If independent worker
   contexts are unavailable, stop with `BLOCKED`.
6. A grader report is a claim. Check the report before you record it.
7. Create no follow-up issue. List each operator decision in the output.

## 0. Read the inputs

| Input | Value |
| --- | --- |
| `<artifact-path-or-PR>` | A repository path, or a PR number. Required. |
| `--rubric <path>` | Optional. An existing rubric. Use it as the frozen rubric and skip step 1. |
| `--rounds <max>` | Optional. A hard cap on improvement rounds after the baseline. Default: 3. |

If `$ARGUMENTS` is empty, print this line and stop:

```text
Usage: /grade <artifact-path-or-PR> [--rubric <path>] [--rounds <max>]
```

Write `rubric.md` and `grades.md` beside the artifact. For a PR or a task
artifact, write the two files in `.agro/tasks/<slug>/`. The root `.gitignore`
ignores task files, so stage each file in that folder with `git add -f`.

## 1. Build the rubric

Load [`references/rubric-template.md`](references/rubric-template.md) before
you write `rubric.md`. Fill each placeholder in the template.

1. Name the artifact and its purpose.
2. If the artifact makes claims about code, name the evidence base at a full
   commit SHA.
3. Write 6 to 12 criteria. Each weight is a multiple of 0.01. The weights sum
   to 1.00.
4. Give each criterion a 1, a 0.5, and a 0 anchor. Each anchor names a feature
   that a grader can observe and check in the artifact.
5. If the artifact makes current-state claims, add one criterion for
   grounding and citations.
6. Add one criterion for open operator decisions.
7. Commit `rubric.md` before the baseline round.

## 2. Grade a round

A council is 10 graders. Dispatch the council in two batches of 5. The batch
size matches the cap of 5 workers per wave in `/delegate`.

1. Fix the artifact revision: a path and a commit SHA, or a PR number and a
   head SHA.
2. Give each grader the same brief: the frozen rubric, the artifact at the
   fixed revision, and the grader output format from the rubric.
3. Keep these items out of the brief: lenses, personas, earlier round scores,
   peer results, and the advisor opinion.
4. Give each grader a fresh context in each round.
5. Dispatch batch 1, then batch 2.
6. Each grader returns a score for each criterion, the total, and its top
   gaps.

### Score rules

- A criterion score is any value from 0 to 1, with at most 3 decimals.
- The anchors are reference points. A grader interpolates between anchors,
  for example 0.725.
- The total is the sum of weight × criterion score, from 0 to 1, with at most
  3 decimals.
- A grader scores only what the artifact states. A grader gives no credit for
  unstated intent.
- A grader orders gaps by weight × missing score, highest first.

### Check each report

1. Spot-check each citation error that a grader names.
2. If a total is an outlier, read the per-criterion reasons for that total.
3. If a report breaks the output format, reject the report. Dispatch one
   replacement grader. If the replacement report also fails, stop with
   `BLOCKED`.

## 3. Record the round

Run [`scripts/stats.mjs`](scripts/stats.mjs) on the 10 grader totals. For
round 1 and later, add `--prev` with the mean of the previous round:

```bash
node .agro/skills/grade/scripts/stats.mjs [--prev <mean>] <score> <score> [...]
```

The script prints `n`, `mean`, `min`, `max`, and `sd` to 3 decimals. The `sd`
value is the population standard deviation of the round. With `--prev`, the
script also prints `delta` and `decision`. The decision is `stop` when
`delta <= sd`, and `continue` otherwise. The script exits 2 on invalid input.

Record round 0, the baseline round, before any edit. Append one section to
`grades.md` for each round:

```markdown
## Round <k>

Revision: <path@sha or PR #<n>@<head-sha>>
Edits since round <k-1>: <summary, or "none (baseline)">

| Grader | Total |
| --- | --- |
| g1 | <0.000> |
| ... | ... |
| g10 | <0.000> |

<stats.mjs output>

Top gaps: <criterion — gap, ordered by weight × missing score and by the count of graders that name it first>
Decision: <continue | stop: STOP-CONVERGED | STOP-OPERATOR | BLOCKED — reason>
```

## 4. Improve and re-grade

1. Choose the gaps with the highest weight × missing score. Prefer the gaps
   that two or more graders name first.
2. Dispatch one bounded worker through `/delegate` for the fix round. The
   worker edits the artifact on the owner checkout or branch of the artifact.
3. Grade the new revision with the same rubric and the same council shape.
4. Record the round with `--prev`.
5. Apply the stop rule.

Stop when one of these conditions holds:

- `stats.mjs` prints `decision: stop`.
- The remaining top gaps need an operator decision.
- The round count reaches the `--rounds` cap. Stop with `STOP-OPERATOR`.
  Name the cap and the remaining top gaps.

## Outcomes

| Outcome | When |
| --- | --- |
| `STOP-CONVERGED` | `delta <= sd` in the last round. |
| `STOP-OPERATOR` | The remaining top gaps need an operator decision, or the run reached the `--rounds` cap. List each gap. |
| `BLOCKED` | An input is missing, independent worker contexts are unavailable, or a check fails twice. |

Report the outcome, the final mean, the round count, and the path of
`grades.md`.

## Boundaries

| Owner | Responsibility |
| --- | --- |
| `/grade` | A numeric completeness score from identical grader briefs against a rubric. |
| [`/council`](../council/SKILL.md) | A decision between options with distinct lenses. Numeric scores do not replace evidence there. |
| [`/rsi`](../rsi/SKILL.md) | Measured loops against an external metric command and a holdout. |
| [`/audit`](../audit/SKILL.md) | Pass/fail promotability and integrity verdicts. |
| [`/spec`](../spec/SKILL.md), [`/prd`](../prd/SKILL.md) | Authoring of the artifact. |
| [`/delegate`](../delegate/SKILL.md) | Worker dispatch mechanics and acceptance records. |

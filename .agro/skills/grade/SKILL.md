---
name: grade
description: |
  Grade one artifact for completeness against a frozen weighted rubric with a
  council of independent graders, then improve the artifact in measured
  rounds until the mean score converges. The default council is 3
  independent graders in 1 batch, set by --workers and --batches.
  TRIGGER when: /grade is invoked; asked to grade, score, or rate an artifact
  (a spec page, a PRD, a doc, a PR) for completeness; asked to build a
  completeness rubric; asked to run grading rounds or a grading council and
  improve an artifact until the score converges.
  Do NOT trigger for a decision between options with distinct lenses (use
  /council), for measured loops against a metric command and a holdout (use
  /rsi), for a pass/fail promotability or integrity verdict (use /audit), for
  writing the artifact itself (use /spec or /prd), or for code correctness
  review (use /code-review).
argument-hint: "<artifact-path-or-PR> [--rubric <path>] [--workers <n>] [--batches <n>] [--rounds <n>] [--persona]"
---

# Grade

Measure the completeness of one artifact with a frozen rubric and a council of
graders. Improve the artifact in rounds until the mean score stops moving.

Arguments received: `$ARGUMENTS`

## Rules

1. Commit the rubric before the baseline round. Freeze each rubric version.
2. A rubric change creates a new rubric version. A change of the
   `--persona` mapping in `personas.md` is a rubric change (§ 2). Version 1
   is `rubric.md`, or the file that `--rubric` names. Never edit or overwrite
   a frozen rubric file. Write each later version `<n>` to `rubric-v<n>.md`
   in the grading directory as a copy of the previous version with the change
   and a new version line. Re-grade the original baseline revision with the new version before any other round under that
   version. Name that round `Round 0-v<n>`. Later rounds keep their numbers.
3. Label every round in `grades.md` with its rubric version. Never compute a
   delta across rubric versions. The stop rule needs two consecutive rounds
   under one rubric version.
4. If the score scale or the rubric changes during an open round, stop every
   grader of that round. Record the discarded dispatch in `grades.md` (§ 3).
   Then dispatch the round again. If the rubric changed, follow Rule 2 first.
5. The advisor is the active session. The advisor builds the rubric,
   dispatches graders, runs the scripts, writes `grades.md`, chooses each fix,
   and decides each stop. `/grade` runs inline in the active session.
6. The advisor never grades the artifact and never edits the artifact.
7. A grader is a bounded worker under the worker rules of
   [`/delegate`](../delegate/SKILL.md). A grader reads and never writes. A
   grader returns only its report. A grader is not a `prd.json` story. The
   advisor starts each grader with the harness worker tool, for example the
   Claude Code Agent tool or a Pi subagent, in one fresh context.
8. Never simulate graders in the advisor context. If independent worker
   contexts are unavailable, stop with `BLOCKED`. A forked subagent cannot
   start subagents, so a forked subagent cannot dispatch graders. A forked
   run stops with `BLOCKED`.
9. A grader report is a claim. Check each report (§ 2) and verify each
   finding (§ 4) before you use the report or the finding.
10. Create no follow-up issue. List each operator decision in the output.

## 0. Read the inputs

| Input | Value |
| --- | --- |
| `<artifact-path-or-PR>` | A repository path, or a PR number. Required. |
| `--rubric <path>` | Optional. An existing rubric. Use it as rubric version 1 and skip step 1. Never edit this file (Rule 2). |
| `--workers <n>` | Optional. The number of graders in each batch, an integer from 1 to 5. A batch is one `/delegate` wave, and 5 is the wave cap of `/delegate`. Default: 3. |
| `--batches <n>` | Optional. The number of batches in each round. Default: 1. |
| `--rounds <n>` | Optional. A hard cap on improvement rounds after the baseline, counted for each rubric version. No default. |
| `--persona` | Optional. Takes no value. Off by default. Gives each grader slot one persona (§ 2). |

The council size N is `--workers` × `--batches`. `stats.mjs` needs 2 scores
or more. Print the usage line below and stop when one of these conditions holds:

- `$ARGUMENTS` is empty.
- `--workers` is not an integer from 1 to 5.
- `--batches` is not a positive integer.
- `--rounds` is given and is not a positive integer.
- N is less than 2.

```text
Usage: /grade <artifact-path-or-PR> [--rubric <path>] [--workers <n>] [--batches <n>] [--rounds <n>] [--persona]
```

If `--rounds` is absent, the run loops until `STOP-CONVERGED`,
`STOP-OPERATOR`, or `BLOCKED`. A new rubric version from an operator scope
change resets the `--rounds` count only with operator consent.

One round costs N grader contexts plus one context for each replacement
grader. The cost of a run scales with N × rounds.

Write `rubric.md` without `--rubric`, each `rubric-v<n>.md`, `grades.md`, the
`reports/` folder, and with `--persona`
also `personas.md`, in one grading directory. Every write of a grading run
happens on the advisor's task branch:

- For a repository path outside a task folder, use the directory of the
  artifact.
- For a task artifact, use `.agro/tasks/<slug>/`. The `<slug>` is the task
  slug.
- For a PR, use `.agro/tasks/<slug>/`. The `<slug>` is the slug of the task
  that owns the PR, or `pr-<number>` when no task owns the PR.
- If that directory is not on the advisor's task branch, use
  `.agro/tasks/<slug>/` of the advisor's task.

The root `.gitignore` ignores task files. Stage each file in a task folder
with `git add -f`.

## 1. Build the rubric

Load [`references/rubric-template.md`](references/rubric-template.md) before
you write `rubric.md`. Fill each placeholder in the template.

1. Name the artifact and its purpose.
2. If the artifact makes claims about code, name the evidence base at a full
   commit SHA.
3. Write 6 to 15 criteria. Each weight is a multiple of 0.01. The weights sum
   to 1.00.
4. Give each criterion a 1, a 0.5, and a 0 anchor. Each anchor names a feature
   that a grader can observe and check in the artifact.
5. If the artifact makes current-state claims, add one criterion for
   grounding and citations.
6. Add one criterion for open operator decisions.
7. If people read the artifact, decide whether to add the optional concision
   criterion from the template.
8. Write the rubric version line. For version 2 and later, write the change
   from the previous version in `rubric-v<n>.md` (Rule 2).
9. Commit the rubric file before the baseline round of that version.

## 2. Grade a round

A council is N graders. Dispatch the council in `--batches` batches of
`--workers` graders. A batch is one `/delegate` wave, so `--workers` stays at
5 or less.

1. Pin the artifact revision: a path and a full commit SHA, or a PR number
   with its base SHA and its head SHA. Pin the rubric file of the current version at the
   commit SHA of that version. If the
   artifact is on the advisor's task branch, pin it there. Commit an
   uncommitted or gitignored artifact first with `git add -f`. Otherwise,
   commit a copy in the grading directory with `git add -f`, pin that SHA,
   and record the source path and the source SHA, or "uncommitted", in `grades.md`.
   Never commit on a branch that another agent owns (root `AGENTS.md`,
   non-negotiable 4). A commit of the artifact or of a copy is not an edit
   of the artifact (Rule 6). Each later round pins the accepted revision on
   the advisor's task branch. In a copy run, each later round pins the
   grading copy as the fix worker left it, at the accepted fix commit. The
   advisor never refreshes the copy from the source during the run.
2. For a PR, copy the live PR body to `pr-body.md` in the grading directory,
   commit it before the round, and pin that commit.
3. The read rule: a grader uses only
   `git show`, `git ls-tree`, `git grep`, and, for a PR artifact only, `git diff <base-sha>...<head-sha>`.
   A grader runs these commands only at four SHAs: the artifact SHA (for a
   PR, the base SHA and the head SHA), the rubric SHA, the grading-directory
   SHA (for `pr-body.md` or a grading copy), and the evidence-base SHA. A
   grader never reads a working tree. A grader reads the artifact and the
   rubric file with `git show <sha>:<path>`. For a PR, read the diff only
   with `git diff <base-sha>...<head-sha>`, and read
   `git show <sha>:<dir>/pr-body.md` at the grading-directory SHA. To check a command citation, a grader can also use
   these commands on the artifact path and the evidence-base paths, never
   on another path of the grading directory. A grader never reads `grades.md`, `reports/`,
   or `personas.md`.
4. The pinned reads let a fix worker edit the branch while graders grade the
   previous revision.
5. Give each grader the same brief: the rubric version and its SHA, the
   artifact paths and their SHA, the evidence base, the read rule, and the
   grader output format from the rubric. With `--persona`, the brief also
   names the persona of that grader slot only.
6. Keep these items out of the brief: lenses, personas, earlier round scores,
   peer results, and the advisor opinion. `--persona` is the one exception,
   and only for personas.
7. With `--persona`, map each grader slot `G1` to `G<N>` to one persona.
   Choose each persona to get the best scoring evidence for the artifact and
   the rubric, for example a skeptical implementer, an operator who must
   decide, or a citation auditor. A persona changes only what the grader
   examines. Every persona scores with the same frozen rubric, the same
   anchors, and the same output format. The score rules apply. Write the
   mapping to `personas.md` in the grading directory and commit it before the
   baseline round. Graders never read `personas.md` (item 3). The mapping stays fixed
   for all rounds of one rubric version. A mapping change is a rubric change
   (Rule 2): commit the new `personas.md`, write `rubric-v<n>.md` as a copy
   of the previous version with a new version line that names the mapping
   change, and re-grade the baseline as
   `Round 0-v<n>`. A replacement grader `R<k>-G<j>b` keeps the persona of slot `G<j>`.
8. Give each grader a fresh context in each round.
9. Name the graders `R<k>-G1` to `R<k>-G<N>` for round `<k>`. Let w be the
   value of `--workers`. Batch 1 holds `G1` to `G<w>`. Batch b holds
   `G((b−1)×w+1)` to `G(b×w)`. Dispatch the batches in order.
10. Each grader returns a score for each criterion, the total, its top gaps,
    and its citation errors.
11. Save each report byte for byte to `reports/r<k>/<grader>.txt` in the
    directory of `grades.md`. One exception applies: the advisor restores the
    harness escapes `&lt;`, `&gt;`, and `&amp;` to `<`, `>`, and `&`.
    `reports.mjs` reads only the numbers after `grader:`, `score:`, and
    `C<n>:`, so `reports.mjs` accepts either form.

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

1. Run [`scripts/reports.mjs`](scripts/reports.mjs) on the rubric and the
   reports of the round:

   ```bash
   node .agro/skills/grade/scripts/reports.mjs <rubric file> reports/r<k>/*.txt
   ```

2. Read the result. The script does these steps:
   - It reads the weights from the criteria table of the rubric.
   - It recomputes Σ weight × criterion score for each report and rounds the
     result half up to 3 decimals.
   - It prints one line for each report: `ok`, or `reject:` with the reason.
   - It rejects a report when the stated total differs from the computed
     total by more than 0.002.
   - It rejects a report on a format error: a missing, duplicate, or unknown
     criterion, a duplicate `grader:` or `score:` line, or a score outside
     0–1 or with more than 3 decimals.
   - It prints `mean C<k>` for each criterion and a `totals` line over the
     accepted reports.
   - It exits 0 when every report passes, 1 when a report fails, and 2 on
     invalid input.
3. For each failed report, move the report to `reports/r<k>/rejected/`.
   Dispatch one replacement grader with the same brief and a fresh context.
   Name the replacement `R<k>-G<j>b`. If the replacement report also fails,
   stop with `BLOCKED`.
4. Run `reports.mjs` again on `reports/r<k>/*.txt` after each replacement,
   before `stats.mjs`.
5. If the council has 3 graders or more, find the outliers. With 2 graders,
   skip this item. `reports.mjs` and item 6 still apply. An outlier is a
   total more than 0.050 from the median total of the round. Read the per-criterion reasons of each outlier.
   Reject the outlier only if its reasons break the rubric. Then dispatch one
   replacement under item 3. A replacement report that passes `reports.mjs`
   stands, also as an outlier. The outlier rule applies with `--persona`.
   A persona focus alone does not break the rubric.
6. Reasons break the rubric when they score a feature that no anchor names,
   give credit for unstated intent, or misread the artifact at the artifact
   SHA.
7. Spot-check each citation error that a grader names, in the evidence base
   at the evidence-base SHA. A confirmed citation error becomes a verified finding
   for the fix brief. Record a false citation error as a rejected finding.
8. A rejected report is a report that failed `reports.mjs` or a rejected
   outlier. Verify the findings of each rejected report. Keep each verified
   finding for the fix brief. Discard only the score of the rejected report.

## 3. Record the round

Run [`scripts/stats.mjs`](scripts/stats.mjs) on the `totals` line of
`reports.mjs`. For a round after the first round of a rubric version, add
`--prev-scores` with the totals of the previous round under the same
version:

```bash
node .agro/skills/grade/scripts/stats.mjs [--prev-scores <s>,<s>,...] <score> <score> [...]
```

The script prints `n`, `mean`, `min`, `max`, and `sd` to 3 decimals. The `sd`
value is the sample standard deviation (n − 1) of the round. With
`--prev-scores`, the script also prints these values:

- `mean_prev` and `sd_prev`: the mean and the sample standard deviation of
  the previous round.
- `spread`: the larger value of `sd_prev` and `sd`.
- `delta`: `mean` − `mean_prev`. The script rounds both means half up to 3
  decimals before the subtraction.
- `decision`: `stop` when `delta <= spread`, `continue` otherwise. The script
  compares the rounded 3-decimal values.

Each list needs 2 scores or more. The script exits 2 on invalid input.

Example: previous totals 0.880, 0.905, 0.871; current totals 0.901, 0.915,
0.894. The script prints `mean: 0.903`, `sd: 0.011`, `mean_prev: 0.885`,
`sd_prev: 0.018`, `spread: 0.018`, `delta: 0.018`, and `decision: stop`. The
delta equals the spread, so the run stops. A small council gives a noisy
`sd`, so the stop decision can change by chance. Personas widen the spread between graders.
A wider spread loosens the stop rule, so `delta <= spread` holds sooner.

Record round 0, the baseline round, before any edit. Append one section to
`grades.md` for each round:

```markdown
## Round <k> (rubric v<n>)

Artifact: <path@sha, or PR #<n>@<base-sha>...<head-sha>>. Rubric: v<n> at `<sha>`.
Personas: <G1 <persona> · ... · G<N> <persona> from `personas.md` at `<sha>`, or "none">
Edits since the previous round: <summary, or "none (baseline)", or "none (baseline re-grade under v<n>)">
Graders so far: <cumulative count of the run, replacement graders included>

| Grader | Batch | Total |
| --- | --- | ---: |
| R<k>-G1 | 1 | <0.000> |
| ... | ... | ... |
| R<k>-G<N> | <batch> | <0.000> |

<stats.mjs output>

Arithmetic check: <reports.mjs result: all ok, or each rejected report and its replacement>
Mean per criterion: C1 <0.000> · ... · C<m> <0.000>
First-gap counts: <C<j> <count>/<N>, ...>
Top gaps: <C<j> (weight × (1 − mean) = <0.000>), ordered highest first>
Verified findings: <finding — source location, or "none">
Rejected findings: <finding — reason, or "none">
Decision: <continue | stop: STOP-CONVERGED | STOP-OPERATOR | BLOCKED — reason>
```

When a change stops an open round (Rule 4), append this note:

```markdown
## Discarded dispatch — round <k> (rubric v<n>)

Change: <scale or rubric change, and its commit SHA>.
Graders stopped: <grader IDs>. Reports received before the stop: <count, or "none">.
Action: dispatched round <k> again under <rubric v<n'>>. No discarded score enters a statistic.
```

## 4. Improve and re-grade

1. If the council has more than one batch, draft the fix brief from the
   first batch while the later batches run. Amend the brief with the
   verified findings of each later batch. Dispatch the fix only after every
   batch and every replacement grader report.
2. Choose the fix targets from the per-criterion means of `reports.mjs`.
   Order the criteria by weight × (1 − mean). Prefer the criteria that most
   graders name as their first gap.
3. Verify each finding in the evidence base before the finding enters a fix
   brief. Record each rejected finding and its reason in `grades.md`.
4. Complete the fix brief. Give the rubric version, the target criteria, and the
   verified findings with their source locations.
5. In the fix brief, tell the worker to verify each finding at the source.
   The worker skips a false finding and reports it with the reason.
6. In the fix brief, ask for precision edits. A verified finding can need
   added text, for example a new section, or added citations or details for
   a gap. Name each such gap and the reason in the `Growth allowed:` line, or
   write "none". Tell the worker to report `wc -w` of the artifact before and
   after the fix.
7. Record the fix brief in `grades.md` in a `Fix brief, round <k>` block.
   Round `<k>` grades the revision of the fix. Append the block after the
   section of round `<k−1>`.
8. Dispatch one bounded fix worker under the worker rules of
   [`/delegate`](../delegate/SKILL.md). A fix round is not a `prd.json`
   story, the same as a grader (Rule 7), so the fix brief carries the
   dispatch fields of `/delegate`: the read scope (the artifact, the rubric,
   and the evidence base), the owned write path (the artifact if the
   advisor's task branch holds it, the grading copy otherwise, or
   `pr-body.md` for a PR), the deliverable (one commit on the advisor's
   task branch with `git add -f`; never push), and the verification (the
   brief targets, the word counts, and `ste-check` when the artifact is
   prose under [`/ste`](../ste/SKILL.md)). The worker never edits another
   checkout. For a PR, after the advisor accepts the fix (item 10), the
   advisor pushes the accepted fix commit to the advisor's task branch
   before the re-grade, then publishes the body with
   `gh pr edit <n> --body-file <dir>/pr-body.md`. Never push to a PR branch
   that another agent owns. The push and the publication are not an
   advisor edit of the artifact (Rule 6).
9. Compare the word counts of the worker. The count after the fix must not
   be more than the count before, unless the brief allows growth for a named
   gap. Growth beyond the named gaps returns the fix to the worker.
10. Inspect the fix of the worker before the re-grade. The advisor
    accepts the fix only when each check passes:
    - The commit is on the advisor's task branch.
    - The commit changes only the artifact or its grading copy, or only
      `pr-body.md` for a PR.
    - Each change maps to a target of the brief or to a verified finding.
    - The commit adds no contradiction.

    If a check fails, return the fix to the worker. Inspection and acceptance
    are not an advisor edit (Rule 6). Item 9 or item 10 returns a fix to the
    same worker as a bounded repair. If the advisor returns the fix of one
    round more than 2 times, stop with `BLOCKED`.
11. Complete the `Result` and `Words` lines of the block. Record each finding
    that the worker skips as a rejected finding in `grades.md`.
12. Grade the new revision with the same rubric version and the same council
    shape.
13. Record the round with `--prev-scores`. Apply the stop rule.

Use this template for the fix brief block:

```markdown
Fix brief, round <k>: rubric v<n>. Targets: <C<j>, ...>.
Verified findings: <finding — source location, ...>.
Owned write path: <artifact path, grading copy path, or `<dir>/pr-body.md` for a PR>.
Growth allowed: <each gap that needs added text and why, or "none">.
Result: <done targets; each skipped finding and its reason>.
Words: <before> → <after>. ste-check exit: <0, or "not applicable">.
```

Stop when one of these conditions holds:

- `stats.mjs` prints `decision: stop`. Stop with `STOP-CONVERGED`.
- The remaining top gaps need an operator decision. Stop with
  `STOP-OPERATOR`. A gap needs an operator decision when its fix needs a
  choice that the operator method, the rubric, and the contract of the
  artifact do not settle.
- If the operator sets `--rounds`, the improvement rounds under the current
  rubric version reach the `--rounds` cap. Stop with `STOP-OPERATOR`. Name
  the cap and the remaining top gaps.

### Correctness channel

Fix each verified defect, also after `STOP-CONVERGED`. A defect is a false
claim, a contradiction, or a security hole.

1. If the fix of a defect needs an operator choice, add the defect to the
   operator decisions list. Do not fix it.
2. Dispatch one correctness-only fix worker with the fix brief rules above.
3. If `--rounds` is absent, or if the `--rounds` cap allows one more round,
   grade the fix in one more round under the same rubric version. After
   `STOP-CONVERGED`, that round records its scores only. The run keeps
   `STOP-CONVERGED` and never restarts the improvement loop, whatever
   `stats.mjs` prints. If the cap leaves no round, record the fix in
   `grades.md` as an ungraded post-final edit:

```markdown
## Post-final edit (ungraded)

Revision: <sha>. Defect: <verified defect and its source location>.
Reason for no graded round: <reason>.
```

## Outcomes

| Outcome | When |
| --- | --- |
| `STOP-CONVERGED` | `delta <= spread` in the last round, under one rubric version. A later correctness fix keeps this outcome. `grades.md` records the graded round or the ungraded post-final edit. |
| `STOP-OPERATOR` | The remaining top gaps need an operator decision, or the operator set `--rounds` and the run reached the `--rounds` cap. Without `--rounds`, only the first condition applies. List each gap. |
| `BLOCKED` | An input is missing, or independent worker contexts are unavailable. The run is in a forked subagent. A replacement report fails, or a fix returned more than 2 times. |

Report the outcome, the final mean, the rubric version, the round count, and
the path of `grades.md`. For a grading copy, report the improved copy path,
and list the transfer of its changes to the source as an operator decision.

## Boundaries

| Owner | Responsibility |
| --- | --- |
| `/grade` | A numeric completeness score against one rubric, from identical grader briefs by default, or from fixed personas with `--persona`. |
| [`/council`](../council/SKILL.md) | A decision between options with distinct lenses. Numeric scores do not replace evidence there. Personas in `/grade` score one artifact and do not choose between options. |
| [`/rsi`](../rsi/SKILL.md) | Measured loops against an external metric command and a holdout. |
| [`/audit`](../audit/SKILL.md) | Pass/fail promotability and integrity verdicts. A request to audit or classify a PR goes to `/audit`. A request to score the completeness of a PR goes to `/grade`. |
| [`/spec`](../spec/SKILL.md), [`/prd`](../prd/SKILL.md) | Authoring of the artifact. |
| `/code-review` | Correctness review of a code diff. |
| [`/delegate`](../delegate/SKILL.md) | Worker rules for graders and the fix worker. |

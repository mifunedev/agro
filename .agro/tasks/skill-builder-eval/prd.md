# PRD: Rubric v2 and behavior tests for `skill-builder`

Status: APPROVED by the operator, through the task brief. Issue: #1881. Branch: `task/1881-skill-builder-eval`. Base: `development` at `386ce8c0`.

## User Stories

### US-001: Freeze rubric v2

**Description:** As an operator, I want a rubric that five reviewers accept so that a score separates good skills from defective ones.

**Acceptance Criteria:**

- [x] `rubric-v2.md` has 6 to 15 criteria, the weights sum to 1.00, and `reports.mjs` can read the criteria table.
- [x] Each criterion cites a page of agentskills.io or has the label "Repository criterion".
- [x] No criterion measures only a rule route or a command route.
- [x] The rubric has C7 with anchors, a criterion for the side-effect rule, and at least one criterion for contradictions, broken own rules, and test isolation.
- [x] No text of the rubric names a graded revision or quotes a known defect.
- [x] `consensus.md` records each round of 5 reviewers. No criterion of the frozen rubric has 3 or more objections of 5 in the last round.
- [x] `rubric.md` of `builder-rubric` has no change.

### US-002: Record the baseline and the discrimination check

**Description:** As an operator, I want five scores for each of two revisions so that I know that version 2 separates them.

**Acceptance Criteria:**

- [x] `grades.md` records 5 accepted reports for `skill-builder` at `386ce8c0` and 5 for `builder` at `08aa84c1`. `reports.mjs` exits 0 for each round.
- [x] The mean of `08aa84c1` is lower than the mean of `386ce8c0` by more than the spread.
- [x] `grades.md` gives the gap of each criterion, and the gap without the side-effect criterion.
- [x] `grades.md` records the probe round for `8fd6665f`, also when the probe shows no gap.
- [x] At least one grader of each round is from another model family.

### US-003: Measure the trigger rate

**Description:** As an operator, I want the hit rate in fresh sessions so that I know when agents load `skill-builder`.

**Acceptance Criteria:**

- [x] The commit of at least 10 should-trigger and 10 should-not-trigger queries is older than the first measured session.
- [x] Each measured session is a new `claude -p` process with no task context.
- [x] `evidence/trigger/results.md` records the hit rate of each query and of each group.

### US-004: Run real skill-authoring tasks with two builders

**Description:** As an operator, I want the same tasks done with the current and the old builder so that I can compare real output.

**Acceptance Criteria:**

- [x] Four tasks run with `skill-builder` at `386ce8c0` and with `builder` at `eae6f0bf`. Each run is a fresh session in its own project copy.
- [x] `evidence/real-tasks/results.md` records the validator exit status, the specification checks, and the side-effect rule result of each output skill.
- [x] The tasks use no secret, environment, or cleanup path.

### US-005: Record the gates and the manual review

**Description:** As an operator, I want the gate results and a reviewer transcript so that I can check the evidence.

**Acceptance Criteria:**

- [x] `evidence/gates.md` records lint, typecheck, test, build, and the link check. Each failure is also in the baseline.
- [x] `evidence/manual-review.md` has a command transcript with exit statuses.

## Summary

Rubric v1 gave 1.000 to `builder` at `219bd272`, `2338cd1c`, and `61de6f02`. Code review then found defects in each one. `builder` at `08aa84c1` has the same text as at `61de6f02`. Version 1 has no item for a conflict between two rules of the skill, and it measures routes that no longer exist.

This task writes version 2, freezes it by consensus, and tests it against a known-defective revision. The task also tests the behavior of the skill, because a text score does not show what an agent does.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/skill-builder/` | all text | The graded subject. This task does not edit it. |
| `.agro/tasks/builder-rubric/rubric.md` | rubric v1 | The source of version 2. This task does not edit it. |
| `.agro/skills/grade/scripts/reports.mjs` | report check | Recomputes each total. |
| `.agro/skills/grade/scripts/stats.mjs` | statistics | Gives the mean and the standard deviation. |

## Interface Integration Points

N/A. The task adds records and evidence scripts. The task changes no user surface.

## Storage

Task files in `.agro/tasks/skill-builder-eval/`.

## Architectural Decisions

The advisor fixed these decisions before the first grader ran.

1. **Gate revision.** The defective revision is `builder` at `08aa84c1`. Version 1 gave this text a mean of 1.000 with 10 graders, so the comparison with version 1 is direct.
2. **Gate rule.** Version 2 passes when `mean(386ce8c0) - mean(08aa84c1)` is more than the spread. The spread is the larger sample standard deviation of the two rounds, as in `stats.mjs`. `grades.md` also reports whether the two score ranges overlap.
3. **Limit of the gate.** `08aa84c1` is older than the side-effect rule, so part of the gap comes from that criterion by design. `grades.md` therefore also reports the gap without that criterion.
4. **Hard probe.** One more round of 5 grades `8fd6665f`. That revision differs from the current one in about 14 lines and breaks its own side-effect rule. The probe is not part of the gate, and the PR reports its result in the same table as the gate.
5. **Blind graders.** The brief gives a path and a SHA. The brief does not say which revision is current, older, or defective.
6. **Council shape.** Each round has 4 Claude graders and 1 Codex grader in slot G5, so each round has the same model mix.
7. **Majority.** A majority objection is 3 or more of 5 reviewers. After round 3, a criterion with a majority objection leaves the rubric, and its weight goes to the other criteria in proportion.
8. **Basis of the side-effect criterion.** The approved task brief names the section "Side-effect rule" of `.agro/skills/skill-builder/SKILL.md` as the basis. The operator decision in `.agro/tasks/builder-manual-only/prd.md` covers new skills only. The items on a definition, an edit, and callers come from the section, so these items favor a subject with the section.
9. **Three gaps.** `grades.md` reports the gap with the side-effect criterion, without it, and with only its three items on new skills. The gate rule of decision 2 does not change. If the gate passes only with the full criterion, the PR says so and does not claim general discrimination.
10. **Both criteria fail in round 3.** The supervisor gave this direction before the round 3 votes. If C17 and C18 both keep a majority objection, one binary criterion with weight 0.22 replaces both. Five reviewers vote one more time, on that criterion only. If the merged criterion keeps a majority objection, the advisor sets `blocked`. If only one of the two fails, item 7 applies.
11. **C17 is gone.** In round 3, only C17 kept a majority objection, so the supervisor direction and item 7 removed it. US-001 asks for at least one criterion for the defect classes. C18 covers broken own rules, and C19 covers test isolation. No criterion scores a contradiction between two passages, and the PR states this gap. The gate on `08aa84c1` does not measure that class.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `reports/r0-v2/`, `reports/d1/`, `reports/p1/` | 5 reports each | Rubric discrimination |
| `evidence/trigger/` | 20 queries, 3 sessions each | Trigger rate |
| `evidence/real-tasks/` | 4 tasks, 2 builders | Output quality |

## Design Principles

- Evidence comes from real sessions. A simulated or skipped item has a label.
- A rubric that names a known defect proves nothing. Version 2 names defect classes only.

## Out of Scope

- An edit of `skill-builder` or of rubric v1. The PR lists proposed fixes only.
- `.agro/skills/delegate`, `.agro/skills/git`, and `CHANGELOG.md`. Another session edits these files. This task has no runtime effect and no changelog entry.

## Communication and safety limits

- No session of this task sends a Herdr or Slack message, and no session runs `/escalate`. The state is in `prd.json` and the PR body.
- The advisor does not run `next.sh --claim`, because the Stop hook of a claimed session can run `/escalate`.
- Nested sessions load the project settings only. The guard hooks stay active, and the Herdr hook of the user settings does not run.
- No session works around a guard.

## Open Questions

None.

## Acceptance Criteria

- [x] D1: the freeze commit of `rubric-v2.md` has sources and a consensus record.
- [x] D2: `grades.md` has the baseline and the discrimination check, and the defective revision scores lower by more than the spread.
- [x] D3: `evidence/` has the trigger-rate and real-task results, and each simulated or skipped item has a label.
- [ ] D4: the PR maps D1 to D3 to evidence, with Lessons and proposed fixes, and is ready on green CI. The operator merges.

## Lessons

- **A reviewer read a forbidden file.** In council round 1, reviewer G1 printed the sections "Decisions" and "Lessons" of `.agro/tasks/builder-manual-only/prd.md` before its vote. The brief forbade other task folders. G1 disclosed the read. The advisor rejected the report before it saw the votes of G2 and G3, and a fresh reviewer, G1b, replaced G1 with the same brief. The votes of G1 do not count. Its findings were input for draft 2. The rubric names that file as a source, and the name can invite the read. Outcome: fixed in this PR. Later briefs forbid each `prd.md` file.
- **A tool list can break a message boundary.** The first runner of the real tasks left some tools active in the nested sessions. The tools send messages and notifications, and set schedules. The worker found the fault before a measured session. Outcome: fixed in this PR. The runner blocks the tools.
- **Rubric v2 separates by two criteria only.** The gap on `08aa84c1` comes from the side-effect rule (C16) and broken own rules (C18). Without both criteria, no gap remains. The other criteria are near the maximum for all three revisions. A score near 1 on them shows no quality difference. Outcome: dropped, because the frozen rubric cannot change. `grades.md` states the limit.
- **Contradictions have no score.** Reviewers rejected C17 in all three rounds, mostly because a pair of passages can permit two readings. A code review must still look for contradictions. Outcome: dropped, because no wording won the council in three rounds.
- **The hard probe is fragile.** `8fd6665f` scores 0.042 lower, with a spread of 0.020. One Codex finding in that round breaks the rubric text. Without that finding, the gap is 0.033 and the spread is 0.040. Outcome: dropped, because the probe is not part of the gate. `grades.md` states the limit.
- **A small spread is not accuracy.** Four of five graders are one model, and they often give equal totals. The Codex grader missed defects that all four Claude graders found. Outcome: dropped, because the task fixed the council shape. `grades.md` states the limit.
- **Draft examples can quote the subject.** The advisor wrote two C18 examples near the text of a graded skill. The worker reported the examples before round 3 and wrote neutral ones. Outcome: fixed in this PR.
- **Guard and permission denials.** The secret-exposure guard denied a `jq` read of settings by the advisor. The guard also denied a list of environment variable names by a worker. The two sessions dropped the commands and read no value. The permission system declined one optional comparison by the rubric worker. As a result, `consensus.md` does not confirm the cited line numbers. CC Safety Net blocked a dynamic shell command of grader C-G3, and the grader used the plain commands that the guard named. Outcome: dropped. Each session obeyed the guard.
- **Worker rule lapses.** The rubric worker made some prose edits with scripts, `sed`, and one heredoc. The brief asked for the Write or Edit tool. No guard blocked these edits. Outcome: dropped, because the advisor reviewed each diff.
- **Parallel gates broke the first baseline.** The advisor ran four gates at the same time. The runs caused an install collision and reached the process limit. The runs possibly disturbed the tests of another session. Later runs used one suite with four workers. Outcome: fixed in this PR. `evidence/gates.md` has a valid baseline.
- **The test suite leaks processes.** Each full run leaves `tail` processes from the Slack tests. The advisor stopped only processes from the process groups of its own runs. Outcome: dropped, because another session has a branch for issue #1883 on this leak.
- **The tracker was not claimed.** `next.sh --claim` did not run, because the Stop hook of a claimed session can run `/escalate`. Outcome: dropped, because the communication boundary forbids the escalation.
- **One lock test is intermittent.** `.agro/scripts/__tests__/slack-lock.test.ts` failed in one of two full runs of the branch and in both full runs of the base. Outcome: dropped, because the failure is older than this task.
- **The code review found seven faults in the evidence scripts.** Two examples are no retry of a failed run and a narrow path check. The advisor checked the saved records, and no recorded result changes. Outcome: dropped. The scripts stay as the record. The result files state the limits.

# Advisor brief: finish and grade spec-agro-skill.md

Status: done. The advisor resumed on 2026-12-17 and finished the run: `STOP-CONVERGED` at round 2 (mean 0.900), round 3 at 0.919, commit `5ea6c50b`. The close-out follows `brief-agro-skill-closeout.md`. Date: 2026-12-15. The supervisor wrote this brief for an advisor session that starts at `/home/sandbox/harness`.

## 1. Contract

- Artifact: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md` on branch `task/grade-sandbox-spec`, worktree `/home/sandbox/harness/.worktrees/task/grade-sandbox-spec`, commit `e9ad7e47`.
- Related specs in the same folder: `spec-agro.md` (E10, decisions 4, 6, 14, 15, 21), `spec-agro-website.md` (Open items), `spec-agro-console.md` (C8).
- Evidence base: the harness repository at `fd4ad46e9d261e67677c35f9644dbb305d2db107`. The spec cites this SHA.

## 2. Route

1. Apply the operator-approved recommendations to the spec. The operator approved these on 2026-12-15:
   - One `/agro` skill replaces `/hands` inside E10. The skill teaches only `agro node`.
   - The trigger is the use of an `agro` command or node. The trigger is not the word AGRO alone.
   - E10 deletes `/hands` with no pointer skill and adds `skills/hands/**` to the manifest retire list.
   - `/validate-agro` keeps its name and scope. Its duplicated agro lines become pointers to `/agro`.
   - The single E10 routing replay covers the change.
2. Settle the one open decision of the spec: the trigger eval. Make a recommendation from the sources. Record the recommendation as a decision, and remove the item from the open decisions. The supervisor recommends one bounded trigger eval inside E10 acceptance. The eval has a stated call cap and a negative case for the bare word AGRO. Use the supervisor recommendation unless the sources show a better option. Report the choice and the reason.
3. Improve the spec for the best result: correct citations, complete acceptance criteria, clear scope, and no contradiction with `spec-agro.md`. Keep the spec in Simplified Technical English. Run `bash .agro/skills/ste/scripts/ste-check.sh` on it to exit 0.
4. Run `/grade` on the spec with `--rounds 3 --workers 5 --persona`. Put `rubric.md`, `personas.md`, `grades.md`, and `reports/` in `.agro/tasks/graduation-walkthrough/skill-grade/`. Choose personas for a skill spec. Examples: skill author, routing and eval engineer, operator who must decide, implementer, citation auditor.
5. Graders read only pinned SHAs with `git show`, `git ls-tree`, and `git grep`. A grader never reads a working tree.
6. Fix workers own only `spec-agro-skill.md` and the E10 row of `spec-agro.md`. Each fix lands as one commit on `task/grade-sandbox-spec`. Do not push.
7. After each accepted fix, copy the changed spec files byte for byte to `/home/sandbox/harness/.agro/tasks/graduation-walkthrough/` and run `cmp`.

## 3. Definition of done

- D1: The spec records the approved recommendations and the trigger-eval decision. The open decisions list holds only items that the sources do not settle.
- D2: `skill-grade/grades.md` records a baseline round and each improvement round under one rubric version.
- D3: The run ends in `STOP-CONVERGED`, `STOP-OPERATOR`, or `BLOCKED`. Your final output names the outcome, the final mean, the rubric version, the round count, and the path of `grades.md`.
- D4: `ste-check` exits 0 on the final spec. The main-checkout copies match the worktree copies.
- D5: Each change is committed on `task/grade-sandbox-spec`. Nothing is pushed.

## 4. Escalation triggers

- A fix needs a change to a skill file, CLI code, or a spec other than the owned paths.
- A gap needs an operator decision that the sources do not settle.
- A criterion fails twice.
- A guard blocks an action.

## 5. Criteria already met

- The spec exists at `e9ad7e47` (2797 words). `ste-check` exits 0 on it.
- The E10 row of `spec-agro.md` names the skill and points at the spec.
- The plan page in `ryaneggz/pages` has story E10-S3 for the skill.

## 6. Facts not in a file

- The operator may keep VS Code open. A stale editor buffer reverted one file once. After each fix round, run `cmp` on each edited file against the committed version.
- Do not edit `projects/ryaneggz/pages`. The supervisor updates the plan page after the grade.
- Grader findings take priority over earlier wording choices.

## 7. Role

You are the advisor. Assign every tracked edit to a bounded worker through /delegate. Keep goal interpretation, verification, and acceptance. Run each gate command yourself.

You and your workers must not send Herdr messages back to the supervisor. Do not use direct sends, /escalate --supervisor, AGRO_SUPERVISOR_PANE, other inherited destinations, or relays. Do not invoke /escalate to notify this supervisor. Do not bypass the supervisor through Slack. Workers report to you through native worker output only. Report progress, blockers, and decisions in prd.json, the PR body, and your normal output. Required decisions remain blocked until supervisor direction. The supervisor owns operator escalation.

## 8. Guard rule

Pass this rule to every worker.

Do not route around a guard. Do not encode, split, pipe, or relocate text, commands, or secret reads to get past a hook. This covers scripts on stdin, docker exec, remote exec, and base64. Use only the remedy that the guard names, or set blocked with the need and stop. Disclose any earlier workaround in your report and in Lessons.

## 9. Boundaries

- Call the human "operator".
- Never read or write `.config/` or `settings.local.json`. Never dump the environment.
- Never stop, destroy, recreate, or move `agro-sbx-local`, `local`, or `agro-sbx-grad`. Never touch the volume `agro-sbx-local_workspace`.
- No public tunnel. Push nothing. Open no issue. Create no follow-up issue.
- Workers edit with Edit and Write only. No `sed`, `python`, or heredoc edits. No `pkill -f`.
- Run dev servers in Herdr, never in an attached shell.

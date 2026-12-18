# Advisor brief: close out spec-agro-skill.md

Status: ready. Date: 2026-12-17. The advisor wrote this brief as its carry-forward across a compaction. Do not start the next scope until the supervisor directs it.

## 1. Contract paths

All paths are on branch `task/grade-sandbox-spec`, worktree `/home/sandbox/harness/.worktrees/task/grade-sandbox-spec`. The main-checkout copies are in `/home/sandbox/harness/.agro/tasks/graduation-walkthrough/`.

- Spec: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md`.
- Parent spec: `.agro/tasks/graduation-walkthrough/spec-agro.md`.
- Grade record: `.agro/tasks/graduation-walkthrough/skill-grade/grades.md`. The folder also holds `rubric.md`, `personas.md`, and `reports/r0` to `reports/r3`.
- First brief: `.agro/tasks/graduation-walkthrough/brief-agro-skill.md`.
- Evidence base: `mifunedev/agro` at `fd4ad46e9d261e67677c35f9644dbb305d2db107`.

## 2. Current state and next scope

Current state:

- The close-out is done: task branch `0df9264a`, pages `817150a`. The next scope is the pass for the operator decisions D-a to D-f (§ 4).
- The grade run ended in `STOP-CONVERGED` at round 2. The mean was 0.900. Delta 0.022 was below spread 0.025.
- Round 3 recorded scores only, after the correctness fix. The mean was 0.919.
- Rubric v1. Rounds: the baseline and rounds 1 to 3. Graders: 20.
- An ungraded post-final edit (`1f5fe0ac`) fixed defects D5 and D6.
- The last commit is `5ea6c50b`. Nothing is pushed.
- `ste-check` exits 0 on the spec. The main-checkout copies of both specs match the worktree.

Next scope (step 1 close-out). Do not run the close-out until the supervisor directs the start. Use one bounded worker pass:

1. In `spec-agro.md`, add the owner `.agro/hooks/deny-env-dump.sh` and the owner `.agro/scripts/install.sh` to the E1 row. Add the owner `.devcontainer/mifunetu/tier-banner.sh` to the E8 row.
2. In `spec-agro-skill.md`, close the three grade gaps:
   - Add a binary criterion that proves the `/validate-agro` "Shared safety" lines and route lines become pointers to `/agro` (validate-agro/SKILL.md:11-13, 20, 24-36, 48).
   - State the fate of the file name `docs/hands-auto-pause.md`.
   - Cite or label as a proposal "the bare word AGRO occurs in nearly every task" and "no script calls a skill".
3. Apply the free-tier decision (§ 4) in the same worker pass:
   - In `spec-agro-website.md:76`, the replacement command for `posts/run-agro-on-mifune-console.md:147` is `agro node create demo --provider console --spec n4`. The command has no `--free-tier` flag and no confirm precondition.
   - In `brief.md:60`, remove the `--free-tier` open item.
   - In `plan.ts:290-296`, remove `--free-tier` from the want, from the evidence line, and from the hold "Confirm --free-tier stays a console flag".
4. Update plan story E10-S3 in `projects/ryaneggz/pages/agro-website-hero/src/data/plan.ts` to the 11 acceptance criteria of the spec. Regenerate the page with `pnpm plan:html`. `pnpm plan:html --check` must exit 0.
5. Push `ryaneggz/pages` `main` and `task/grade-sandbox-spec`. The operator approved both pushes.
6. Stop.

Out of scope: the edits to ADR #1766 and the step 3 advisors. The step 3 agro-console check no longer includes `--free-tier`.

After each accepted fix, copy each changed spec file to the main checkout and run `cmp`.

## 3. Invariants

- The advisor assigns each tracked edit to a bounded worker. The advisor keeps interpretation, verification, and acceptance, and runs each gate command.
- Workers edit with Edit and Write only. No `sed`, `python`, or heredoc edits. No `pkill -f`.
- Each fix lands as one commit on `task/grade-sandbox-spec` with `git add -f`.
- Keep each spec in Simplified Technical English. `bash .agro/skills/ste/scripts/ste-check.sh <file>` exits 0.
- Call the human "operator".
- Never read or write `.config/` or `settings.local.json`. Never dump the environment.
- Never stop, destroy, recreate, or move `agro-sbx-local`, `local`, or `agro-sbx-grad`. Never touch the volume `agro-sbx-local_workspace`.
- No public tunnel. Open no issue. Create no follow-up issue.
- Push only the two pushes of § 2 step 5.
- Run dev servers in Herdr, never in an attached shell.
- Guard rule: do not route around a guard. Do not encode, split, pipe, or relocate text, commands, or secret reads to get past a hook. This rule covers scripts on stdin, `docker exec`, remote exec, and base64. Use only the remedy that the guard names, or set blocked with the need and stop. Pass this rule to every worker.
- The operator can keep VS Code open. After each fix, run `cmp` on each edited file against the committed version.

## 4. Decisions since the start

- Skill decisions 1 to 5: approved by the operator on 2026-12-15. One `/agro` skill replaces `/hands` inside E10 and teaches only `agro node`. The trigger is an `agro` command or node, not the word AGRO alone. E10 removes `/hands` with no pointer skill and adds `skills/hands/**` to `retire`. `/validate-agro` keeps its name and scope, and its duplicated lines become pointers. The one E10 routing replay covers the change.
- Skill decision 6: approved by the operator on 2026-12-17. One bounded trigger eval runs inside E10 acceptance: the 20 `agro` rows, 3 times each, 60 calls, a cap of 12 USD, no rerun. The eval runs after the description is final and before the paid replay.
- Skill decision 7: approved by the operator on 2026-12-17. The replay owner `agro-hands` becomes `agro-node`. The trigger-fixture key `hands` becomes `agro`.
- Skill decision 8: approved by the operator on 2026-12-17. The route table keeps two routes: `host` and `hands`.
- Free tier: decided by the operator on 2026-12-17. No `--free-tier` flag. The free tier stays automatic. CHANGELOG #1623 removed the flag from `agro node create`, and the CLI falls back to `n4` on HTTP 402.
- D-a: decided by the operator on 2026-12-17. The operator accepted ADR #1766. `/agro` replaces `/hands` inside E10 with no pointer skill. `/agro` triggers on the use of the `agro` CLI, not on the bare word AGRO.
- D-b: decided by the operator on 2026-12-17. Criterion 13 of `spec-agro-skill.md`: each `agro node` verb that `/agro` names appears in the installed `agro node --help`.
- D-c: decided by the operator on 2026-12-17. E10 depends only on E1, not on E1 to E8.
- D-d: decided by the operator on 2026-12-17. The routing replay has its own cap of 12 USD, separate from the cap of 12 USD of the trigger eval.
- D-e: decided by the operator on 2026-12-17. The trigger eval runs no `/validate-agro` row. The operator accepts the risk. Criterion 12 covers the pointers.
- D-f: decided by the operator on 2026-12-17. A worker drafts the `/agro` `SKILL.md`, the description, the pointer edits, and the fixture rows on an unmerged branch before E1 merges. No paid eval and no replay runs before E1 merges and the E10 plan exists.
- Grade decisions by the advisor: rubric v1 with 10 criteria, 5 personas, and the rejected findings that `grades.md` records.

## 5. Open deviations

- The spec text still says that the operator did not decide skill decisions 6 to 8. The operator approved them on 2026-12-17. The close-out worker updates the Status line and the decisions to match.
- Fix rounds 1 and 2 grew the spec beyond the first growth lines of the fix briefs. The advisor accepted the growth because each addition maps to a brief target. `grades.md` records each case.
- The advisor, not a worker, wrote the grade records (`rubric.md`, `personas.md`, `grades.md`, `reports/`), this brief, and the status line of `brief-agro-skill.md`. The `/grade` skill gives the grade records to the advisor. One append to `grades.md` used `printf`.
- The post-final edit `1f5fe0ac` has no graded round, because the `--rounds 3` cap was reached.

## 6. Communication boundary

You and your workers must not send Herdr messages back to the supervisor. Do not use direct sends, `/escalate --supervisor`, `AGRO_SUPERVISOR_PANE`, other inherited destinations, or relays. Do not invoke `/escalate` to notify the supervisor. Do not bypass the supervisor through Slack. Workers report to the advisor only through native worker output. Report progress, blockers, and decisions in the grade record, the PR body, and the normal output. A required decision stays blocked until the supervisor directs it. The supervisor owns operator escalation.

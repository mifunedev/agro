# Advisor brief — hand-shell-provider-list

Supervisor: the operator's root session. Advisor tab: `advisor-hand-shell`, started at `/home/sandbox/harness`.

## Start condition

Do not start until the operator approves `prd.md`. Until then, `prd.md` is a draft. Approval is an explicit operator statement that the supervisor relays.

## Contract

1. The contract is `.agro/tasks/hand-shell-provider-list/prd.md`. Sections `## User Stories` and `## Acceptance Criteria` hold every criterion.
2. The route is `.agro/tasks/hand-shell-provider-list/prd.json`, stories US-001 through US-007. Create it from `prd.md` with `.agro/skills/prd/references/tracker.md` after the issue opens.
3. The evidence matrix IDs `[A1]` to `[D1]` in the story criteria are the operator's acceptance rows.

## Definition of done

1. Each story has `passes: true` in `prd.json`, and `notes` records each criterion with its command and exit status.
2. `pnpm test` at the repository root exits 0.
3. `npm --prefix .agro/cli run typecheck` exits 0.
4. The PR body lists each matrix ID with its evidence and one outcome.
5. The PR `## Manual review` section holds the US-007 transcript.
6. `prd.md` `## Lessons` is not empty.
7. `/ci-status` reports `PASS` on the head commit, and the PR is ready for review.

## Pipeline

Run the steps in this order:

1. Open the issue and the draft PR as `/prd` § 7 and `.agro/skills/git/SKILL.md` § Draft PR for a task describe.
2. Rename the local branch `task/hand-shell-provider-list` to `feat/<N>-hand-shell-provider-list`. Keep its commits.
3. Run `/delegate hand-shell-provider-list`.
4. Run `/simplify` on the task diff.
5. Run `/code-review` on the task diff. Fix each verified finding through a bounded worker.
6. Write `## Lessons` in `prd.md` and fill the PR evidence sections (the retro).
7. Push. Mark the PR ready only after `/ci-status` reports `PASS`.

## Facts that no file states

- The brain `agro-sbx-local` has a Docker socket. US-007 runs there.
- Nothing is pushed yet. The local branch holds the plan, the rubric, and the grade record.
- `rubric.md`, `grades.md`, and `reports/` belong to the grade run. Do not edit them.
- On exe.dev hands, the SSH user comes from exe.dev. The `[A1]` user and home check applies to docker and console hands.

## Criteria already met

- `prd.md` passes `ste-check.sh`.
- The grade run scored `prd.md` against `rubric.md`. `grades.md` records each round.

## Escalation triggers

Set `blocked` in `prd.json`, state the need, and stop when one of these occurs:

1. A prerequisite fails, for example Docker is not reachable for US-007.
2. A decision falls outside `prd.md`.
3. A criterion fails two times.

## Role

You are the advisor. Assign every tracked edit to a bounded worker through
/delegate. Keep goal interpretation, verification, and acceptance. Run each
gate command yourself.

You and your workers must not send Herdr messages back to the supervisor.
Do not use direct sends, /escalate --supervisor, AGRO_SUPERVISOR_PANE,
other inherited destinations, or relays. Do not invoke /escalate to notify
this supervisor. Do not bypass the supervisor through Slack.
Workers report to you through native worker output only. Report progress,
blockers, and decisions in prd.json, the PR body, and your normal output.
Required decisions remain blocked until supervisor direction. The supervisor
owns operator escalation.

Pass this communication boundary to every worker.

## Guard rule

Do not route around a guard. Do not encode, split, pipe, or relocate text,
commands, or secret reads to get past a hook. This covers scripts on stdin,
docker exec, remote exec, and base64. Use only the remedy that the guard
names, or set blocked with the need and stop. Disclose any earlier
workaround in your report and in Lessons.

Pass this guard rule to every worker.

# Advisor brief: grade the node lifecycle scroll section (W8a)

Status: ready for handoff. Date: 2026-12-15. The supervisor wrote this brief for an advisor session that starts at `/home/sandbox/harness`.

## 1. Contract

- Spec: `.agro/tasks/graduation-walkthrough/spec-agro-website.md`, section `#### Node lifecycle scroll section (W8a)`, the W8 row of `## Epics`, and the W8a line of `## Verification`.
- Artifact: the scroll section below the hero in `projects/ryaneggz/pages/agro-website-hero/`, branch `agro-website-hero`, PR https://github.com/ryaneggz/pages/pull/135. The section is `src/components/NodeStory.tsx`, `src/data/nodeStory.ts`, `src/lib/story.ts`, and the shared stage code that these files use.
- Read `README.md` (focus rules, motion, open decisions) and `HISTORY.md` (one row for each version) in that folder.
- Upstream decisions: `.agro/tasks/graduation-walkthrough/spec-agro.md` decisions 6, 21, and 22.

## 2. Route

1. Run `/grade` on the scroll section with these flags: `--rounds 3 --workers 5 --persona`. These flags are the same as the hero grade.
2. Write a new rubric for the scroll section. The hero rubric does not apply. Put `rubric.md`, `personas.md`, `grades.md`, and `reports/` in `agro-website-hero/fold-grade/`. Commit each file on branch `agro-website-hero` before the round that uses it.
3. Choose expert design personas for the scroll section. Examples: motion designer, brand and visual designer, product and UX designer, accessibility designer, front-end design engineer.
4. Include desktop and mobile criteria in the rubric. Desktop viewports: 1280x720, 1366x768, 1440x900, 1920x1080. Mobile viewports: 390x844, 430x932, 768x1024.
5. Before each round, capture agent-browser screenshots of each step at each viewport into `evidence/fold-r<k>/` and commit them. Capture the reduced-motion state at one desktop and one mobile viewport.
6. Graders read only pinned SHAs with `git show`, `git ls-tree`, and `git grep`. A grader never reads a working tree.
7. Fix workers own only `projects/ryaneggz/pages/agro-website-hero/`. Each fix lands as one commit on `agro-website-hero`. Push each accepted fix commit to `origin agro-website-hero`. Do not merge PR #135.
8. Add one `HISTORY.md` row for each accepted fix commit.

9. Grade the blend of two sources (operator direction, 2026-12-15). The best result fits the visual language of `mifunedev/website` and keeps the content and behavior of the mock. Add a rubric criterion for this fit. Use the `mifunedev/website` clone at `projects/mifunedev/website` as an evidence base. Run `git fetch` in that clone. Do not pull, branch, or edit the clone. Pin the `origin/master` SHA. Graders read the website at the pinned SHA with `git show`, `git ls-tree`, and `git grep` only.
10. Fixes stay in the mock. Do not port to `mifunedev/website`.

Reference: the hero grade record is `.agro/tasks/graduation-walkthrough/hero-grade/grades.md` on branch `task/grade-sandbox-spec` (STOP-CONVERGED, mean 0.898, rubric v1). Use it as a shape example only.

## 3. Definition of done

- D1: `fold-grade/grades.md` records a baseline round and each improvement round under one rubric version. Each round names the desktop and mobile evidence it graded.
- D2: The run ends in `STOP-CONVERGED`, `STOP-OPERATOR`, or `BLOCKED`. Your final output names the outcome, the final mean, the rubric version, the round count, and the path of `grades.md`.
- D3: After each fix round, `pnpm build` exits 0 and `pnpm exec vitest run` passes in `agro-website-hero/`. Record the test count in `grades.md`.
- D4: After each fix round, `curl -s -o /dev/null -w '%{http_code}' http://localhost:3500` prints `200`.
- D5: Each fix commit is on branch `agro-website-hero` and is pushed. PR #135 stays a draft and unmerged.
- D6: The hero above the fold does not change, except for a shared fix that the scroll section needs. Name each shared fix in `grades.md`.

## 4. Escalation triggers

- A fix needs a spec change. Do not edit a spec. Record the proposed change in your output and stop that fix.
- A top gap needs an operator decision that the spec, the mock README, and the rubric do not settle.
- A council of 3 members (`/council`) reaches no consensus on a new runtime dependency. With consensus, the new dependency is allowed. Record the Council Brief in `grades.md`.
- A criterion fails twice.
- A guard blocks an action.

## 5. Criteria already met

- The mock passes `pnpm build` and 4285 tests (`pnpm exec vitest run`) at commit `4303eb7`.
- The scroll section shows 8 steps in this order: create hand, throw the base away, pause, fork, resume, app create, domain add, app promote. Steps 6 to 8 carry a Proposed tag.
- The hero grade converged at 0.898. The operator accepted the desktop diagram and the compact mobile diagram.

## 6. Facts not in a file

- A Vite dev server in Herdr tab `dev-terminal-mock` (pane `wB:pB`) serves this folder on port 3500 for the operator. Do not stop or restart it. Vite reloads the edits.
- The operator may keep VS Code open on this folder. A stale editor buffer reverted one file once. After each fix round, run `cmp` on each edited file against the committed version.
- Grader findings take priority over earlier design choices.
- Fixed design decisions: the command names, the step order, the Proposed tags, the `docker exec` edge label, and the product name Mifune Console. A grader finding that conflicts with one of these is an escalation, not a fix.
- The operator's browser may be about 1230 CSS px wide. Include that width in one spot check.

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
- No public tunnel. Push only branch `agro-website-hero`. Open no issue. Create no follow-up issue.
- Workers edit with Edit and Write only. No `sed`, `python`, or heredoc edits. No `pkill -f`.
- Run dev servers in Herdr, never in an attached shell.

# Advisor brief: website hero terminal and node lifecycle section (W8, W8a)

Status: ready for handoff. Date: 2026-12-15. The supervisor wrote this brief for an advisor session that starts at `/home/sandbox/harness`.

## 1. Contract

- Spec: `.agro/tasks/graduation-walkthrough/spec-agro-website.md`, sections `### Hero terminal (W8)` and the node lifecycle scroll section (W8a), the W8 row of `## Epics`, `## Verification`, and `## Open items`.
- Source of truth for the design: the mock in `projects/ryaneggz/pages/agro-website-hero/`. PR https://github.com/ryaneggz/pages/pull/135 is merged to `ryaneggz/pages` `main` (merge `7751e8f`). The later commit `0887247` sets the hero session to 45.0 s. Read `README.md` (focus rules, motion, open decisions 1 to 32) and `HISTORY.md` (one commit per version) in that folder.
- Upstream decisions: `.agro/tasks/graduation-walkthrough/spec-agro.md` decisions 6 (noun `agro node`, machine names `agro-<profile>[-<n>]`), 21 (hand = dev environment, base = disposable build and test), and 22 (docker node user `mifunetu`; console nodes keep `sandbox`). ADR: https://github.com/mifunedev/agro/issues/1766 (Accepted 2026-12-17).
- Target repository: `mifunedev/website`. The clone is `projects/mifunedev/website`. It is 43 commits behind `origin/master`. Pull before you branch.

The operator approved the mock, and the spec W8 and W8a text now matches it (README decisions 10 and 29). Where the spec and the mock differ, the mock wins. Record each difference in the PR body.

### Approved recommendations

The operator approved the mock README recommendations on 2026-12-15. Apply these at the port:

- Decision 1: replace each placeholder output line, timing, and size with lines from real release transcripts. Then set `PLACEHOLDER_OUTPUT` to `false`.
- Decision 2: adopt the same `@fontsource` mono font (JetBrains Mono) on the website.
- Decision 22: fill the fork `ssh host:` line from a release transcript, together with decision 1.
- Decision 28: use the website `ConsoleStartButton` and icons. Change the website graphic from `agro hands` to `agro node`.
- Decision 31: check that the docs links `/docs/agro/intro` and `/docs/console/nodes#brain-and-hands` resolve on the website.

The operator approved each other README recommendation ("accept") as written. The spec `## Open items` lists the operator decisions that stay open.

## 2. Route

1. Write `prd.md` for a task in `projects/mifunedev/website` with `/prd`. Port the mock as stories: session engine and data, desktop diagram, compact mobile diagram, scroll section (W8a), and the evidence story.
2. Get operator approval of the plan through the supervisor, then run `/delegate`.
3. Open a draft PR on a `feat/` branch of `mifunedev/website`. Do not merge.

## 3. Definition of done

- D1: The hero renders the mock's session in the website stack. `pnpm build` and the site test command exit 0. Record both commands and exit codes in the PR body under D1.
- D2: The ported unit tests (session, focus, stage, layout, palette, story) pass in the website repo. Record the count under D2.
- D3: At every width from 1024 px up, the desktop diagram matches `evidence/iter-13/hero-1440x900-final.png` and `evidence/iter-14/hero-1440x900-end.png` of the mock. Below 1024 px, the compact diagram matches `evidence/iter-14/hero-390x844-*.png`. Attach agent-browser screenshots at 1024x700, 1230x760, 1366x768, 1440x900, 1920x1080, 390x844, and 768x1024 under D3.
- D4: The session plays once and shows Replay at the end. Reduced motion plays without animation and does not loop. Record a screenshot of the end state under D4.
- D5: The scroll section shows 8 steps in this order: create hand, throw the base away, pause, fork, resume, app create, domain add, app promote. Steps 6 to 8 carry a Proposed tag. Record screenshots under D5.
- D6: The placeholder-output notice shows, because no AGRO release ships `agro node` yet (W8 depends on E1). The PR stays a draft.
- D7: Each added runtime dependency has a `/council` consensus of 3 members that it is the best decision. `motion` is the mock's only runtime dependency beyond React. Name each added dependency, its reason, and its Council Brief under D7.

## 4. Escalation triggers

- A spec decision conflicts with the mock, and the mock README does not settle it.
- A council of 3 members (`/council`) reaches no consensus on a new runtime dependency. A new runtime dependency is allowed without escalation when the council reaches consensus that it is the best decision (operator decision, 2026-12-15). Record the Council Brief in the PR body under D7.
- A criterion fails twice.
- A guard blocks an action.

## 5. Criteria already met

- The mock passes `pnpm build` and 4407 tests (`pnpm exec vitest run`) in `projects/ryaneggz/pages/agro-website-hero/`.
- Five design graders scored the mock 0.898 under rubric v1 (STOP-CONVERGED). The record is `.agro/tasks/graduation-walkthrough/hero-grade/grades.md` on branch `task/grade-sandbox-spec`.
- The specs and ADR #1766 already use `agro node`, `agro-<profile>` names, the `mifunetu` user on docker nodes, and `agro app create <app> --node <node> --port <port>`.

## 6. Facts not in a file

- The operator views the mock on port 3500. A Vite dev server in Herdr tab `dev-terminal-mock` (pane `wB:pB`) serves `projects/ryaneggz/pages/agro-website-hero`. Do not stop it. Use another port for the website dev server, and check that the port is free first.
- The operator's browser may be narrower than 1440 px, for example about 1230 CSS px at 125% scaling. Test that width.
- The operator may keep VS Code open on these folders. A stale editor buffer reverted one file once. After each edit round, compare the edited files against a copy.
- Open operator item: confirm the `TLS certificate issued` output line.
- Closed item: does a console VM use the `mifunetu` image? No. Console nodes keep the agro-node VM image and the user sandbox. A console image change is a separate effort (council, 2026-12-17).
- The old folder `.agro/tasks/graduation-walkthrough/spec-agro-website-terminal/` and its `src.old/` are superseded. Do not edit them.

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
- No public tunnel. Push only the `feat/` branch. Open no issue. Create no follow-up issue.
- Run dev servers in Herdr, never in an attached shell.

# Completeness rubric — workflow alignment of a skill

Subject: one skill folder `.agro/skills/<name>/` in `mifunedev/agro` per score. One grader scores each skill of the round separately.
Evidence base: `mifunedev/agro` at commit `5d1a897776b73a249d681719f4d1c5d7f75fe165` (development).

Rubric version: 1.

Purpose: decide whether a skill aligns with the default workflows of AGRO. The sources of the default workflow are `.agro/skills/supervisor/SKILL.md` § Default advisor workflow, `AGENTS.md`, `.agro/skills/delegate/SKILL.md`, and `.agro/skills/git/SKILL.md`. No earlier scope exists in `ryaneggz/pages` (`evidence/scope.md`).

## Cutoff

- A mean score of 0.500 or more gives the verdict **keep**. A mean score below 0.500 gives the verdict **remove**.
- A mean from 0.450 to 0.549 is **close**. The advisor marks it for the operator. The verdict does not change.
- A pair follows its source half: `audit` decides for `audit-apply`, and `health-check` decides for `health-check-reclaim`. An action half below the cutoff with a source half above it gives a finding, not a removal.
- A keep-list skill never gets the verdict remove. A mean below 0.500 gives a repair or a recorded finding.

The keep list: spec, supervisor, delegate, git, worktrees, agro, agent-browser, prd, recover, recover-execute, council, compact-handoff, grade, herdr, ste, skill-builder, rsi, improve, escalate, release.

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. Interpolate between them by how much of the next anchor the artifact meets.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. A caller, a use, or a replacement counts only when the evidence base or the grading directory shows it. Check a caller line with `git show` before you count it. A boundary note such as "do not use this skill for X" is not a call.
4. Score what the evidence shows. Do not credit intent, quality of prose, or future value.
5. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | --- |
| C1 | Role in the default workflow | 0.20 |
| C2 | Dependence of other kept surfaces | 0.15 |
| C3 | Recent use | 0.15 |
| C4 | Unique coverage | 0.15 |
| C5 | Fit with what AGRO is | 0.15 |
| C6 | Size in proportion to use | 0.10 |
| C7 | Correct current-state claims | 0.05 |
| C8 | Side-effect mode and open operator decisions | 0.05 |

## Anchors

### C1 — Role in the default workflow (0.20)

- **1:** § Default advisor workflow, or a step that each standard task does in `/delegate`, `/git`, `/prd`, or `/spec`, starts the skill or sends the agent to the skill. The skills that start and hold an advisor session (`supervisor`, `herdr`) also meet this anchor.
- **0.5:** Only a conditional step of these sources, or a rule in `AGENTS.md`, sends the agent to the skill.
- **0:** None of these sources sends an agent to the skill.

### C2 — Dependence of other kept surfaces (0.15)

A kept surface is a keep-list skill, a script, the CLI, a hook, a CI job, or a public doc. The tests of the skill and the registry lists do not count. A caller that is itself a candidate counts half.

- **1:** At least one kept surface tells the reader to run the skill or its files, and that instruction fails without the skill.
- **0.5:** Kept surfaces only point to the skill, or the failed instruction has an equal replacement in one line.
- **0:** No kept surface names the skill.

### C3 — Recent use (0.15)

Use the first table of `evidence/usage.md`. Uses = Skill tool + typed + script run.

- **1:** 5 uses or more.
- **0.5:** 1 to 4 uses, or 10 reads or more with no other use. A skill whose first commit is 2026-12-15 or later also starts at 0.5, because it had no time to collect uses.
- **0:** No use and fewer than 10 reads, for a skill older than 2026-12-15.

### C4 — Unique coverage (0.15)

A replacement is a kept skill, a built-in command of the coding harness (`/code-review`, `/simplify`, `/security-review`), the help of an installed CLI, a script, or a public doc.

- **1:** No replacement covers the main procedure of the skill.
- **0.5:** A replacement covers about half of the main procedure.
- **0:** A replacement covers the main procedure.

### C5 — Fit with what AGRO is (0.15)

`AGENTS.md` § What AGRO is: a portable home for coding agents, with an isolated runtime and a control plane for identity, task procedures, and checks.

- **1:** The skill operates the control plane or the node, or it is a task procedure for most tasks.
- **0.5:** The skill is a general engineering method that some tasks on a node can use.
- **0:** The skill documents a third-party product, or it serves one content or application domain with no AGRO-specific step.

### C6 — Size in proportion to use (0.10)

Use the lines of the folder in `evidence/callers.md`, plus the lines of tests that exist only for the skill, and the uses from C3.

- **1:** 300 lines or less, or 5 uses or more with 3000 lines or less.
- **0.5:** 301 to 1000 lines with fewer than 5 uses.
- **0:** More than 2000 lines with fewer than 5 uses.

### C7 — Correct current-state claims (0.05)

Sample 3 claims of `SKILL.md` about a file, a command, or another skill.

- **1:** All 3 claims match the evidence base.
- **0.5:** 1 claim is wrong or stale.
- **0:** 2 claims or more are wrong or stale.

### C8 — Side-effect mode and open operator decisions (0.05)

Use `.agro/skills/skill-builder/SKILL.md` § Side-effect rule and `.agro/tasks/skill-side-effect-audit/audit.md`.

- **1:** The mode of the skill obeys the rule, and the skill leaves no open operator decision.
- **0.5:** The mode breaks the rule, and a record defers it with a reason.
- **0:** The mode breaks the rule, and no record explains it.

## Grader output format

Write one block for each skill. Start each block with a line `=== <skill>`.

grader: <id>
score: <0.000–1.000>
C1: <0.000–1.000> — <one-line reason>
...
C8: <0.000–1.000> — <one-line reason>
top_gaps:
1. <criterion> — <gap>
2. <criterion> — <gap>
3. <criterion> — <gap>
citation_errors: <file:line claims checked and found wrong, or none>

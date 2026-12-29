# Completeness rubric — fold of validate-agro into /agro

Subject: the options `separate` and `fold` in `.agro/tasks/skill-prune/fold-options.md`. One grader scores both options.
Evidence base: `mifunedev/agro` at commit `5d1a897776b73a249d681719f4d1c5d7f75fe165` (development).

Rubric version: 1.

## Decision rule

The fold wins only when its mean is more than the mean of `separate` plus the larger sample standard deviation of the two options. In each other case, `validate-agro` stays separate, because a fold must earn its edit.

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. Interpolate between them by how much of the next anchor the artifact meets.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. Check each fact in `fold-options.md` that you use at `5d1a8977`.
4. Score what the option states. Do not credit intent that the option does not state.
5. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | --- |
| C1 | Validation stays out of automatic loading | 0.30 |
| C2 | One source and simple model | 0.20 |
| C3 | Callers and safety stay intact | 0.15 |
| C4 | Automatic use of /agro stays intact | 0.10 |
| C5 | Cost of the change | 0.10 |
| C6 | The operator can find and start validation | 0.10 |
| C7 | Open operator decisions | 0.05 |

## Anchors

### C1 — Validation stays out of automatic loading (0.30)

- **1:** A mechanism refuses each automatic start, and no link lets an agent reach the steps.
- **0.5:** A mechanism refuses the Skill tool, but a file link reaches the steps.
- **0:** Only text in an automatic skill keeps an agent from the steps.

### C2 — One source and simple model (0.20)

- **1:** Fewer skills and files result, and no rule or pointer exists twice.
- **0.5:** The number of skills or files stays, and pointers replace copies.
- **0:** The option adds files, copies, or a second meaning to one skill name.

### C3 — Callers and safety stay intact (0.15)

- **1:** Each caller, doc, CI path, and test resolves after the option, and the billable guard applies.
- **0.5:** The option lists the callers but leaves one unresolved or unproved.
- **0:** The option breaks a caller or loses the billable guard.

### C4 — Automatic use of /agro stays intact (0.10)

- **1:** The description, the size limit, and the routing of `/agro` do not change.
- **0.5:** `/agro` changes, and a test or a replay proves the routing again.
- **0:** `/agro` exceeds a limit, or its routing changes with no proof.

### C5 — Cost of the change (0.10)

- **1:** No edit and no paid run.
- **0.5:** A small edit, or one paid run.
- **0:** An edit of more than 10 files and one paid run or more.

### C6 — The operator can find and start validation (0.10)

- **1:** One typed command starts validation, and the skill list or the docs name it.
- **0.5:** One typed command starts it, but only the text of another skill names it.
- **0:** The operator must know a file path.

### C7 — Open operator decisions (0.05)

- **1:** The option leaves no open decision.
- **0.5:** The option leaves one open decision and names it.
- **0:** The option leaves an open decision and does not name it.

## Grader output format

Write one block for each option. Start each block with a line `=== <option>`.

grader: <id>
score: <0.000–1.000>
C1: <0.000–1.000> — <one-line reason>
...
C7: <0.000–1.000> — <one-line reason>
top_gaps:
1. <criterion> — <gap>
2. <criterion> — <gap>
3. <criterion> — <gap>
citation_errors: <file:line claims checked and found wrong, or none>

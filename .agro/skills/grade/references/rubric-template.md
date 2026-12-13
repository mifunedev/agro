# Rubric template

Copy the block below to `rubric.md`. Replace each `<...>` placeholder. Keep the
"How to score" rules and the grader output format byte for byte, except for
the placeholders.

## Construction rules

- Write 6 to 15 criteria.
- Make each weight a multiple of 0.01. The weights sum to 1.00.
- Give each criterion a 1, a 0.5, and a 0 anchor.
- Write each anchor as a feature that a grader can observe in the artifact.
  A grader must be able to verify the feature.
- Ground each anchor in the purpose of the artifact and in its evidence base.
- If the artifact makes current-state claims, add one criterion for grounding
  and citations.
- Add one criterion for open operator decisions.
- If people read the artifact, decide whether to add the optional concision
  criterion below. The criterion keeps fix rounds from adding length for
  score.
- Freeze each rubric version before its baseline round.
- A rubric change creates a new rubric version. Write the new version number
  and the change from the previous version. Re-grade the original baseline
  revision with the new version. Never compare scores across rubric versions.

## Template

```markdown
# Completeness rubric — <artifact title>

Subject: `<artifact path>` in `<repository>`, or PR #<number>.
Evidence base: `<repository>` at commit `<full commit SHA>` (<branch>).

Rubric version: <n>.
Change from version <n-1>: <criteria added, removed, or reweighted, and the reason; delete this line for version 1>.
Grader personas: G1 <persona> · ... · G<N> <persona>. <Delete this line when `--persona` is off.>

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. Interpolate between them by how much of the next anchor the artifact meets.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. A "grounded" claim about current behavior cites `<repository>` at `<short SHA>` with a file and line range, and the cited lines support the claim. A measured claim (a count, a size, a cost, or a timing) can cite the reproducible command that produces the measurement in place of a file and line range only when a grader can check the command: the command is a read-only `git` command at `<short SHA>` (for example `git show`, `git log`, `git ls-tree`, or `git grep`), which a grader can run, or the artifact cites the committed output of the command at `<short SHA>` with a file and line range. A command citation that a grader cannot check is not grounded. A claim with no such citation counts as grounded only when the artifact labels it a proposal.
4. Score what the artifact says. Do not credit intent that the artifact does not state.
5. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | --- |
| C1 | Scope, goals and non-goals | <0.00> |
| C2 | Current-state claims grounded at `<short SHA>` | <0.00> |
| C3 | <criterion> | <0.00> |
| ... | ... | ... |
| C<n> | Open operator decisions | <0.00> |

## Anchors

### C1 — Scope, goals and non-goals (<weight>)

- **1:** The artifact states the goal, the in-scope surfaces, and explicit non-goals or exclusions.
- **0.5:** Goal and scope are stated, but non-goals are absent or only implied.
- **0:** Scope must be inferred from scattered text.

### C2 — Current-state claims grounded at `<short SHA>` (<weight>)

Sample every "today", "current" or "already" claim.

- **1:** Every current-state claim that a design decision depends on has a `<short SHA>` file:line citation, or a checkable command citation for a measured claim (rule 3), and a spot check of at least 5 citations finds them accurate.
- **0.5:** Most such claims cite sources, but at least one decision-bearing claim is uncited, or one citation is wrong, stale or does not support its claim.
- **0:** Current-state claims are mostly uncited, or two or more citations are wrong.

### C<j> — Concision and readability (<weight>) — optional

- **1:** Each section carries information that no other section repeats. A reader finds each decision in one place.
- **0.5:** Some sections repeat facts or pad the text, but a reader still finds each decision.
- **0:** Repetition or length hides decisions, or two sections state one fact in conflicting ways.

### C<k> — <criterion> (<weight>)

- **1:** <observable feature of a complete artifact>
- **0.5:** <observable feature of a partial artifact>
- **0:** <observable feature of an absent or unusable section>

## Grader output format

grader: <id>
score: <0.000–1.000>
C1: <0.000–1.000> — <one-line reason>
...
C<n>: <0.000–1.000> — <one-line reason>
top_gaps:
1. <criterion> — <gap>
2. <criterion> — <gap>
3. <criterion> — <gap>
citation_errors: <file:line claims checked and found wrong, or none>
```

Delete criterion C2 and scoring rule 3 when the artifact makes no claim about
code. Delete the optional concision criterion when you do not use it. If you
keep the concision criterion, add its row to the criteria table. Renumber the
remaining criteria and rules.

Keep one criteria table row of the form `| C<k> | <name> | <weight> |` for
each criterion. `scripts/reports.mjs` reads the weights from these rows.

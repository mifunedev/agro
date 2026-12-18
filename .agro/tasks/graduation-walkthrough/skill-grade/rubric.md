# Completeness rubric — one agro skill replaces /hands

Subject: `.agro/tasks/graduation-walkthrough/spec-agro-skill.md` in `mifunedev/agro`. Related specs at the same artifact commit: `spec-agro.md` (decisions 4, 6, 14, 15, 16, 21 and the E10 row), `spec-agro-website.md` (Open items), and `spec-agro-console.md` (C8), all in `.agro/tasks/graduation-walkthrough/`.
Purpose: the input for the E10 implementer of the `/agro` skill and for the operator who accepts the skill design. The spec changes no skill and no CLI code.
Evidence base: `mifunedev/agro` at commit `fd4ad46e9d261e67677c35f9644dbb305d2db107` (development, v0.51.2).

Rubric version: 1.

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. Interpolate between them by how much of the next anchor the artifact meets.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. A "grounded" claim about current behavior cites `mifunedev/agro` at `fd4ad46e` with a file and line range, and the cited lines support the claim. A measured claim (a count, a size, a cost, or a timing) can cite the reproducible command that produces the measurement in place of a file and line range only when a grader can check the command: the command uses only `git show`, `git ls-tree`, `git grep`, and, for a PR artifact only, `git diff <base-sha>...<head-sha>`, at `fd4ad46e`, which a grader can run, or the artifact cites the committed output of the command at `fd4ad46e` with a file and line range. A command citation that a grader cannot check is not grounded. A claim with no such citation counts as grounded only when the artifact labels it a proposal.
4. Score what the artifact says. Do not credit intent that the artifact does not state.
5. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | --- |
| C1 | Scope, goals and non-goals | 0.08 |
| C2 | Current-state claims grounded at `fd4ad46e` | 0.16 |
| C3 | Decision clarity | 0.12 |
| C4 | Skill name, trigger, and description text | 0.12 |
| C5 | One source for each rule and the blast radius | 0.12 |
| C6 | Acceptance criteria and verification | 0.12 |
| C7 | Paid runs, cost, and sequencing | 0.09 |
| C8 | Consistency with the related specs | 0.08 |
| C9 | Concision and readability | 0.04 |
| C10 | Open operator decisions | 0.07 |

## Anchors

### C1 — Scope, goals and non-goals (0.08)

- **1:** The artifact states the goal of the skill, the sections the skill owns, the content that stays in other skills, and explicit non-goals or exclusions.
- **0.5:** Goal and scope are stated, but non-goals are absent or only implied, or the split between `/agro` and a neighbor skill must be inferred.
- **0:** Scope must be inferred from scattered text.

### C2 — Current-state claims grounded at `fd4ad46e` (0.16)

Sample every "today", "current", "at `fd4ad46e`", or "already" claim, every line number, and every count.

- **1:** Every current-state claim that a design decision depends on has a `fd4ad46e` file:line citation, or a checkable command citation for a measured claim (rule 3), and a spot check of at least 5 citations finds them accurate.
- **0.5:** Most such claims cite sources, but at least one decision-bearing claim is uncited, or one citation is wrong, stale or does not support its claim.
- **0:** Current-state claims are mostly uncited, or two or more citations are wrong.

### C3 — Decision clarity (0.12)

- **1:** Each decision appears in exactly one place, is labeled decided or open, states the chosen option, gives a one-line reason, and names at least one rejected alternative with the reason. No decision contradicts another decision or an example in the artifact.
- **0.5:** Decisions are labeled, but at least one lacks a reason or a rejected alternative, appears in two places with different wording, or conflicts with an example.
- **0:** A reader cannot tell which choices are decided and which are open.

### C4 — Skill name, trigger, and description text (0.12)

- **1:** The artifact gives the skill name with its reason, draft frontmatter, and the trigger rule. The draft states what triggers the skill and what does not, including the bare word AGRO, and names the neighbor skills that own adjacent requests. The artifact checks the draft against each cited builder and test limit (name form, description length, entrypoint lines, verb coverage).
- **0.5:** The name and a draft description exist, but the exclusion of the bare word, a neighbor route, or a check against a cited limit is missing.
- **0:** No draft description, or the trigger rule must be inferred.

### C5 — One source for each rule and the blast radius (0.12)

- **1:** The artifact lists every file at `fd4ad46e` that names `/hands`, `skills/hands`, or restates an `agro` node command outside `/hands`, and gives each file its fate: a pointer to `/agro`, a noun rename, a move, a deletion, or kept with a reason. A grader who runs `git grep` at `fd4ad46e` finds no affected skill, doc, test, fixture, or manifest file that the artifact omits.
- **0.5:** The main pointer edits are listed, but at least one affected file, or the fate of one file, is missing or wrong.
- **0:** No inventory of affected files.

### C6 — Acceptance criteria and verification (0.12)

- **1:** Each acceptance criterion is binary and runnable: a command with its expected exit status or output. Together the criteria prove the deletion of `/hands`, the retire entry, the skill limits, one source for each rule, the provider links, the STE check, the trigger eval, and the routing replay. The artifact names each test and fixture file that E10 changes, with the lines.
- **0.5:** Criteria exist, but at least one is not binary or runnable, or a decided outcome has no criterion, or a changed test file is not named.
- **0:** Acceptance criteria are absent or are prose goals.

### C7 — Paid runs, cost, and sequencing (0.09)

- **1:** The artifact names each paid run that E10 needs, gives each a call cap and a cost cap with a grounded cost basis, states what invalidates a run and forces a second paid run, and orders the E10 steps so that no hashed or measured file changes after its paid run. It names the epics that the skill text depends on.
- **0.5:** The paid runs and an order are stated, but a cap, the cost basis, or the invalidation rule is missing for one run.
- **0:** Cost and order are absent.

### C8 — Consistency with the related specs (0.08)

- **1:** The artifact agrees with `spec-agro.md` on the noun, the alias window and its end, the refusal after the alias, the top-level verbs, the roles, and the E10 row. It agrees with `spec-agro-website.md` on the status of the app and domain verbs and with `spec-agro-console.md` on C8. Each citation of a related spec points at a line that supports the claim.
- **0.5:** The specs mostly agree, but one value or reference differs, or one citation of a related spec is wrong.
- **0:** The artifact contradicts a decision of a related spec.

### C9 — Concision and readability (0.04)

- **1:** Each section carries information that no other section repeats. A reader finds each decision in one place.
- **0.5:** Some sections repeat facts or pad the text, but a reader still finds each decision.
- **0:** Repetition or length hides decisions, or two sections state one fact in conflicting ways.

### C10 — Open operator decisions (0.07)

- **1:** The artifact lists in one place only the choices that the sources do not settle, each with the options, a recommendation, and the work that it blocks, or it states that none remain and why. No other section leaves a choice unsettled.
- **0.5:** Open items are listed, but at least one lacks options, a recommendation, or the work that it blocks, or one settled item stays on the list, or another section leaves a choice open.
- **0:** Open items are scattered or unstated.

## Grader output format

grader: <id>
score: <0.000–1.000>
C1: <0.000–1.000> — <one-line reason>
C2: <0.000–1.000> — <one-line reason>
C3: <0.000–1.000> — <one-line reason>
C4: <0.000–1.000> — <one-line reason>
C5: <0.000–1.000> — <one-line reason>
C6: <0.000–1.000> — <one-line reason>
C7: <0.000–1.000> — <one-line reason>
C8: <0.000–1.000> — <one-line reason>
C9: <0.000–1.000> — <one-line reason>
C10: <0.000–1.000> — <one-line reason>
top_gaps:
1. <criterion> — <gap>
2. <criterion> — <gap>
3. <criterion> — <gap>
citation_errors: <file:line claims checked and found wrong, or none>

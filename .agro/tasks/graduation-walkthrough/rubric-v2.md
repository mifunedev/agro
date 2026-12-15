# Completeness rubric — sandbox noun and profiles specs (docker and console)

Subject: `.agro/tasks/graduation-walkthrough/spec-agro.md` and `.agro/tasks/graduation-walkthrough/spec-agro-console.md` in `mifunedev/agro`, graded as one artifact set.
Purpose: the input for `/architect` and the ADR that supersedes the naming and verb parts of ADR #1756. The reader is the ADR author.
Evidence base: `mifunedev/agro` at commit `fd4ad46e9d261e67677c35f9644dbb305d2db107` (development, v0.51.2).

Rubric version: 2.
Change from version 1: the evidence-base line names the correct full commit SHA. Version 1 named a wrong full SHA and was never graded.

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
| C2 | Current-state claims grounded at `fd4ad46e` | 0.15 |
| C3 | Decision clarity | 0.12 |
| C4 | Current-to-spec delta as epics | 0.12 |
| C5 | Safety boundaries | 0.12 |
| C6 | Cross-spec consistency | 0.11 |
| C7 | Migration path | 0.10 |
| C8 | ADR readiness | 0.08 |
| C9 | Concision and readability | 0.05 |
| C10 | Open operator decisions | 0.07 |

## Anchors

### C1 — Scope, goals and non-goals (0.08)

- **1:** The artifact set states the goal, the in-scope surfaces (verbs, flags, profiles, providers, console API, docs), and explicit non-goals or exclusions.
- **0.5:** Goal and scope are stated, but non-goals are absent or only implied.
- **0:** Scope must be inferred from scattered text.

### C2 — Current-state claims grounded at `fd4ad46e` (0.15)

Sample every "today", "current", "now", or "already" claim, and every "Current state" cell of the epic tables.

- **1:** Every current-state claim that a design decision depends on has a `fd4ad46e` file:line citation, or a checkable command citation for a measured claim (rule 3), and a spot check of at least 5 citations finds them accurate.
- **0.5:** Most such claims cite sources, but at least one decision-bearing claim is uncited, or one citation is wrong, stale or does not support its claim.
- **0:** Current-state claims are mostly uncited, or two or more citations are wrong.

### C3 — Decision clarity (0.12)

- **1:** Each decision appears in exactly one place, is labeled decided or open, states the chosen option, and gives a one-line reason. No decision contradicts another decision or an example in the artifact set.
- **0.5:** Decisions are labeled, but at least one lacks a reason, appears in two places with different wording, or conflicts with an example.
- **0:** A reader cannot tell which choices are decided and which are open.

### C4 — Current-to-spec delta as epics (0.12)

- **1:** Every change between the current CLI and the spec appears in exactly one epic. Each epic states the current state, the spec state, and its dependencies, and the artifact set gives an execution order. A grader finds no spec feature without an epic.
- **0.5:** Epics exist with current and spec states, but at least one spec feature has no epic, or dependencies or order are missing for some epics.
- **0:** No epic map, or the epics restate the spec without the current state.

### C5 — Safety boundaries (0.12)

- **1:** The artifact set names every privilege boundary that the profiles change: the docker socket as host root, which profile gets it, who may create or destroy a brain on each provider, operator versus brain authority, and the credential caveat. Each boundary names its enforcement point (a refusal, a prompt, or a token rule) and its failure behavior.
- **0.5:** The main boundaries appear, but at least one privilege-raising path (for example `recreate` to `brain`, or `exec` on a `base` node through `docker exec`) has no stated rule or enforcement point.
- **0:** Safety boundaries are absent or contradict each other.

### C6 — Cross-spec consistency (0.11)

- **1:** Both specs agree on profile names, defaults, size scale, flag scopes, epic numbering, and decisions. Each known conflict between them or with current behavior is flagged with the decision that resolves it.
- **0.5:** The specs mostly agree, but at least one value differs between them, or one known conflict is not flagged.
- **0:** The specs contradict each other on a profile, a default, or a decision.

### C7 — Migration path (0.10)

- **1:** The artifact set states how each existing user and node moves: the `agro hands` alias window and its end, the 0.51.0 refusal text update, existing docker hands and brains created by `agro hands create`, registry sandboxes, the console profile rename window, and existing console nodes. No user path ends in an unexplained failure.
- **0.5:** The alias window and the refusal text are stated, but at least one existing population (nodes, console profiles, scripts) has no stated path.
- **0:** Migration is absent.

### C8 — ADR readiness (0.08)

- **1:** For each decision, the artifact set names the part of ADR #1756 that it supersedes, at least one rejected alternative with the reason, and the main consequence.
- **0.5:** Supersession is stated in general terms, or rejected alternatives appear for only some decisions.
- **0:** An ADR author must reconstruct supersession and alternatives from elsewhere.

### C9 — Concision and readability (0.05)

- **1:** Each section carries information that no other section repeats. A reader finds each decision in one place.
- **0.5:** Some sections repeat facts or pad the text, but a reader still finds each decision.
- **0:** Repetition or length hides decisions, or two sections state one fact in conflicting ways.

### C10 — Open operator decisions (0.07)

- **1:** Every unresolved choice and every fact to confirm is listed in one place, with the options, a recommendation, and the epics that it blocks.
- **0.5:** Open items are listed, but at least one lacks options, a recommendation, or the epics that it blocks.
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

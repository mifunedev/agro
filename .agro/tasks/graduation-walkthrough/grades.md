# Grades — sandbox noun and profiles specs

Artifact set: `spec-agro.md` and `spec-agro-console.md` in this folder, on branch `task/grade-sandbox-spec`.
Source: `.agro/tasks/graduation-walkthrough/` in the main checkout (gitignored, uncommitted), copied at the start of the run.
Council: 3 graders × 1 batch. Rounds cap: 3 (the operator raised it from 2 after round 0). Personas: none.

## Rubric versions

- v1 (`rubric.md`): never graded. Its evidence-base line named a wrong full SHA.
- v2 (`rubric-v2.md`): v1 with the correct full SHA `fd4ad46e9d261e67677c35f9644dbb305d2db107`.

## Round 0 (rubric v2)

Artifact: `spec-agro.md` and `spec-agro-console.md` @ `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`. Rubric: v2 at `b4bbfecff0c32dfe4a23fe4ad00d7defc25239fa`.
Personas: none
Edits since the previous round: none (baseline)
Graders so far: 3

| Grader | Batch | Total |
| --- | --- | ---: |
| R0-G1 | 1 | 0.489 |
| R0-G2 | 1 | 0.464 |
| R0-G3 | 1 | 0.491 |

n: 3 · mean: 0.481 · min: 0.464 · max: 0.491 · sd: 0.015

Arithmetic check: all ok. No outlier: the median is 0.489, and each total is within 0.050 of it.
Mean per criterion: C1 0.717 · C2 0.200 · C3 0.450 · C4 0.717 · C5 0.533 · C6 0.683 · C7 0.433 · C8 0.183 · C9 0.617 · C10 0.367
First-gap counts: C2 3/3
Top gaps: C2 (0.120), C3 (0.066), C8 (0.065), C7 (0.057), C5 (0.056), C10 (0.044), C6 (0.035), C4 (0.034), C1 (0.023), C9 (0.019)
Verified findings:
- `--memory` and `--cpus` "stay as docker-only overrides", but `agro hands create` has no such flags at fd4ad46e — `.agro/cli/src/commands/hands.ts:217`, `:808-819`; `.agro/cli/src/lib/hands/docker-provider.ts:831`.
- exe.dev refuses `--operator` today, so "`--profile brain` needs `--operator` on exe.dev" is an unflagged change — `docs/lifecycle-commands.md:738-739`.
- Console decision 1 is "decided" while "Facts to confirm" leaves the `agro` mapping open — `spec-agro-console.md`, Decisions item 1 and both fact lists.
- `spec-agro-console.md` lists facts to confirm twice, with different text — lines 86 and 112.
- The console spec presents sizes as decided and does not flag the docker scale conflict that `spec-agro.md` flags.
- The rule "hand → brain only from the host or the brain that created it" has no epic and no enforcement point.
Rejected findings:
- "The banner tiers `sandbox`, `hand`, `brain` are unsupported" (R0-G2): false. `.devcontainer/mifunetu/tier-banner.sh:26`, `:33`, `:36` at fd4ad46e set the three tiers. R0-G3 confirmed the same lines.
Decision: continue

Fix brief, round 1: rubric v2. Targets: C2, C3, C8, C7, C5, C10, C6, C9.
Verified findings: the six verified findings of round 0.
Owned write path: `spec-agro.md` and `spec-agro-console.md` in this folder.
Growth allowed: C2 citations; new "ADR inputs" (C8), "Migration" (C7), and consolidated "Open decisions" (C10) sections; C5 enforcement points.
Result: commit `e9f040b7`. All six verified findings done, none skipped. Decision 6 (the noun) and the one-line reasons add text outside the growth list; accepted because each maps to target C3. The worker dropped two uncitable claims ("about seven meanings", "about 10 USD") and marked the creator check a PROPOSAL, because `agro.hand.owner` is a random value, not the creating brain (`docker-provider.ts:684`, `:846`).
Words: 2284 → 2938 (spec-agro.md 1197 → 1991, spec-agro-console.md 1087 → 947). ste-check exit: 0 on both files.

# Completeness rubric — `/grade` skill

Subject: the `/grade` skill in `mifunedev/agro` PR #1737 (`skill/1736-grade-skill`), pinned at one commit SHA per round. The artifact is these files at the pinned SHA:

- `.agro/skills/grade/SKILL.md`
- `.agro/skills/grade/references/rubric-template.md`
- every file under `.agro/skills/grade/scripts/`, tests included
- the `CHANGELOG.md` line for the `grade` skill
- the PR body: `.agro/tasks/grade-skill/pr-body.md` at the SHA that `grades.md` names for the round

Rubric version: 1.

Evidence base:

- `mifunedev/agro` at the pinned SHA: sibling skills (`.agro/skills/council/`, `rsi/`, `audit/`, `spec/`, `prd/`, `delegate/`, `ste/`), `AGENTS.md`, `vitest.config.ts`, `.agro/scripts/link-providers.sh`.
- `ryaneggz/pages` at commit `8918a1e074f6bb15bc95b2b9029a69a731efaa7b`: `mifune-http-aliases/grade-lessons.md` (lessons L1–L12), `grade-skill-brief.md` (changes E1–E12), `rubric.md` and `grades.md` (a live run record).
- The operator method contract. It wins over a lesson when the two conflict:
  1. Build the rubric before any grading: weighted criteria, weights sum to 1.00, 0 / 0.5 / 1 anchors.
  2. Scores are 0 to 1 with at most 3 decimals, per criterion and in total. Artifact score = weighted sum.
  3. A council of 10 independent graders in two batches of 5. Each grader returns per-criterion scores, the total, and top gaps.
  4. Each round records every grader score, mean, min, max and standard deviation to 3 decimals. A baseline round comes before any edit.
  5. Fix the gaps with the highest weight × missing score, re-grade with the same rubric and council shape, and stop when the mean gain is no more than the spread between graders or the remaining gaps need an operator decision.

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. Interpolate between them by how much of the next anchor the artifact meets.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. A claim in the artifact about repository behavior or a run result is grounded when a grader can confirm it at the pinned SHA or in the evidence base. An unconfirmable claim gets no credit.
4. Score what the artifact says. Do not credit intent that the artifact does not state.
5. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | ---: |
| C1 | Trigger and boundary clarity | 0.10 |
| C2 | Procedure completeness and executability | 0.18 |
| C3 | `stats.mjs` correctness against its documented rule | 0.14 |
| C4 | Fidelity to the lessons in `grade-lessons.md` | 0.18 |
| C5 | Fidelity to the operator method contract | 0.08 |
| C6 | Test coverage | 0.10 |
| C7 | STE and repository conventions | 0.08 |
| C8 | PR body accuracy and verification evidence | 0.09 |
| C9 | Open operator decisions | 0.05 |

## Anchors

### C1 — Trigger and boundary clarity (0.10)

- **1:** The frontmatter `description` has `TRIGGER when:` and `Do NOT trigger` clauses. Each neighbour (`/council`, `/rsi`, `/audit`, `/spec`, `/prd`) has a stated boundary, and the stated boundary agrees with that neighbour's own `SKILL.md` description at the pinned SHA. A boundary table in the body agrees with the description.
- **0.5:** Both clauses exist, but one neighbour is missing, or one boundary is vague or contradicts the neighbour's own description.
- **0:** No trigger clauses, or the boundary must be inferred.

### C2 — Procedure completeness and executability (0.18)

- **1:** An agent can run the skill end to end from `SKILL.md` alone: inputs and defaults, where `rubric.md` and `grades.md` live, how graders are dispatched and pinned, the exact grader brief contents, the report checks, the `grades.md` round shape, the fix step, every stop condition, and every outcome. No step needs an unstated decision.
- **0.5:** The main path is runnable, but at least two steps need an unstated decision (for example a mid-round rubric change, report rejection details, or fix-worker brief contents).
- **0:** The procedure has a missing or contradictory step on the main path.

### C3 — `stats.mjs` correctness against its documented rule (0.14)

Read the script and run it on your own inputs where you can (extract the pinned file to a private scratch directory first).

- **1:** Every value the script prints (mean, min, max, standard deviation, delta, spread, decision, and any arithmetic check) matches a hand computation to 3 decimals on at least 2 inputs. The statistic and the decision rule in the code match the text of `SKILL.md` exactly. Invalid input exits 2 with a message.
- **0.5:** Output is correct for normal input, but one printed value or the decision rule differs from `SKILL.md`, or one edge case (boundary equality, rounding, input validation) is wrong.
- **0:** A printed statistic or the decision is wrong for normal input.

### C4 — Fidelity to the lessons in `grade-lessons.md` (0.18)

Check each of L1–L11 against the skill files. L12 records mechanics that worked; check that the skill keeps them.

- **1:** Each of L1–L11 is encoded in the named skill file, or the PR body declines it with a reason under "Where it diverged". L12 mechanics are kept.
- **0.5:** About half of L1–L11 are encoded or declined with a reason; the rest are silent omissions.
- **0:** Few or none of L1–L11 are encoded or declined.

### C5 — Fidelity to the operator method contract (0.08)

- **1:** Each of the 5 contract items above is encoded in `SKILL.md` with no contradiction. Where a lesson conflicts with the contract, the contract wins and the PR body names the conflict.
- **0.5:** One contract item is missing, weakened, or contradicted.
- **0:** Two or more contract items are missing or contradicted.

### C6 — Test coverage (0.10)

- **1:** The tests under `.agro/skills/grade/scripts/__tests__/` cover every printed value, both decisions including boundary equality, the spread rule, every input rejection path with exit 2, and every other script mode (for example an arithmetic check). The tests run from the vitest include pattern in `vitest.config.ts`.
- **0.5:** The tests cover the main statistics and one decision, but miss a mode, the boundary, or the rejection paths.
- **0:** No tests, or the tests are outside the include pattern.

### C7 — STE and repository conventions (0.08)

- **1:** The prose files follow STE (short active sentences, one term per concept, no hedges). Only canonical `.agro/` paths change, with no provider-mirror edit. No explanatory comments in tracked code. The `CHANGELOG.md` line is under `## [Unreleased]`, 250 characters or less, and links issue #1736. Links between skill files resolve.
- **0.5:** One convention is broken (for example a long or passive passage, a broken relative link, or a changelog format slip).
- **0:** Two or more conventions are broken.

### C8 — PR body accuracy and verification evidence (0.09)

- **1:** The PR body states the method, the boundary, the divergences with reasons, the verification commands with their output, what remains unverified, and Lessons. Every claim that a grader checks at the pinned SHA is true.
- **0.5:** The sections exist, but one claim is false or stale against the pinned SHA, or one required section is thin.
- **0:** The body is missing required sections or has two or more false claims.

### C9 — Open operator decisions (0.05)

- **1:** The PR body lists each choice that the advisor made and that the operator must confirm (for example the spread statistic and the round cap), each with the chosen default and the alternative.
- **0.5:** Some open decisions are listed, but one decision that the skill makes is presented as settled without operator direction.
- **0:** No open-decisions list.

## Grader output format

grader: <id>
score: <0.000–1.000>
C1: <0.000–1.000> — <one-line reason>
...
C9: <0.000–1.000> — <one-line reason>
top_gaps:
1. <criterion> — <gap>
2. <criterion> — <gap>
3. <criterion> — <gap>
citation_errors: <claims checked and found wrong, or none>

# Grades: the `builder` skill

Command shape: `/grade .agro/skills/builder --rubric .agro/tasks/builder-rubric/rubric.md --workers 5 --batches 2`.

In this file, `SKILL.md` and `references/` are paths in `.agro/skills/builder/`. All line numbers are at `eae6f0bf`.

## Round 0 (rubric v1)

Artifact: `.agro/skills/builder@eae6f0bfa56fa1ed787b462b053cfc0350108f19`. Rubric: v1 at `d611b9506b27baac1a8f1eca8cb13954fc6cddca`.
Personas: none
Edits since the previous round: none (baseline)
Graders so far: 10

| Grader | Batch | Total |
| --- | --- | ---: |
| R0-G1 | 1 | 0.523 |
| R0-G2 | 1 | 0.519 |
| R0-G3 | 1 | 0.505 |
| R0-G4 | 1 | 0.523 |
| R0-G5 | 1 | 0.519 |
| R0-G6 | 2 | 0.512 |
| R0-G7 | 2 | 0.520 |
| R0-G8 | 2 | 0.523 |
| R0-G9 | 2 | 0.519 |
| R0-G10 | 2 | 0.521 |

Output of `stats.mjs`:

```text
n: 10
mean: 0.518
min: 0.505
max: 0.523
sd: 0.006
```

Arithmetic check: all ok. Output of `reports.mjs`:

```text
R0-G1 stated 0.523 computed 0.523 diff 0.000 ok
R0-G2 stated 0.519 computed 0.519 diff 0.000 ok
R0-G3 stated 0.505 computed 0.505 diff 0.000 ok
R0-G4 stated 0.523 computed 0.523 diff 0.000 ok
R0-G5 stated 0.519 computed 0.519 diff 0.000 ok
R0-G6 stated 0.512 computed 0.512 diff 0.000 ok
R0-G7 stated 0.520 computed 0.520 diff 0.000 ok
R0-G8 stated 0.523 computed 0.523 diff 0.000 ok
R0-G9 stated 0.519 computed 0.519 diff 0.000 ok
R0-G10 stated 0.521 computed 0.521 diff 0.000 ok
mean C1 0.833
mean C2 0.843
mean C3 1.000
mean C4 0.700
mean C5 0.364
mean C6 0.256
mean C8 0.628
mean C9 0.259
mean C10 0.275
mean C11 0.000
mean C12 0.400
mean C13 1.000
mean C14 0.750
mean C15 0.500
totals 0.523 0.519 0.505 0.523 0.519 0.512 0.520 0.523 0.519 0.521
```

Outliers: none. The median total is 0.5195. The largest distance from the median is 0.0145 (R0-G3), and the limit is 0.050.

### Criteria by loss

Loss is weight × (1 − mean), rounded half up to 3 decimals.

| ID | Weight | Mean | Min | Max | Loss |
| --- | ---: | ---: | ---: | ---: | ---: |
| C11 | 0.10 | 0.000 | 0.000 | 0.000 | 0.100 |
| C5 | 0.11 | 0.364 | 0.357 | 0.393 | 0.070 |
| C6 | 0.09 | 0.256 | 0.250 | 0.278 | 0.067 |
| C9 | 0.08 | 0.259 | 0.250 | 0.281 | 0.059 |
| C10 | 0.07 | 0.275 | 0.273 | 0.295 | 0.051 |
| C12 | 0.06 | 0.400 | 0.400 | 0.400 | 0.036 |
| C8 | 0.07 | 0.628 | 0.594 | 0.656 | 0.026 |
| C4 | 0.07 | 0.700 | 0.620 | 0.720 | 0.021 |
| C1 | 0.09 | 0.833 | 0.833 | 0.833 | 0.015 |
| C15 | 0.03 | 0.500 | 0.500 | 0.500 | 0.015 |
| C2 | 0.09 | 0.843 | 0.786 | 0.857 | 0.014 |
| C14 | 0.03 | 0.750 | 0.750 | 0.750 | 0.008 |
| C3 | 0.07 | 1.000 | 1.000 | 1.000 | 0.000 |
| C13 | 0.04 | 1.000 | 1.000 | 1.000 | 0.000 |

First-gap counts: C11 10/10
Second-gap counts: C5 8/10, C6 2/10
Third-gap counts: C6 8/10, C5 2/10

### Top gaps

1. **C11, loss 0.100:** `builder` teaches no output evals. The validation steps at `SKILL.md:95-108` check files and links, and never run the finished skill on a task.
2. **C5, loss 0.070:** The frontmatter rules are incomplete, and one is wrong. `references/skill.md:77` permits 1,536 characters, and `references/command.md:69` gives no limit and no format for `name` or `description`.
3. **C6, loss 0.067:** `builder` teaches no trigger tests. `references/skill.md:93-94` asks for positive and negative trigger examples. No text tells the agent to run these examples.

### Gaps per criterion

- **C11:** No item earns credit in either route. The text never tells the agent to run the finished skill on a test case.
- **C5:** (e) earns -0.5, because the skill route permits 1,536 characters. (g) earns 0. (b) and (f) earn 0.5, from the term "kebab-case" and from examples. The command route lacks the 64-character limit of (a) and, for 8 graders, the directory match of (c).
- **C6:** (d), (h), and (i) earn 0, and 8 graders give 0 for (c). (f) and (g) earn 0.25, because only the skill route asks for positive and negative trigger examples. (e) is absent from the command route.
- **C9:** (c) and (f) earn 0, and 7 graders give 0 for (a). (b) has no condition of use. (d) and (e) are partial in the command route only. (g) is partial, and (h) is full only in the skill route.
- **C10:** (a), (b), and (d) earn 0, and 9 graders give 0 for (i). (c), (e), (h), and (k) earn 0.25 from partial text in the command route. (f) has no version pins. (g) is only in the command route.
- **C12:** (c) and (d) earn 0, because no text states a fix or a rerun. (b) has a manual checklist only. (e) has no pass condition.
- **C8:** (e) earns 0, because no token limit exists. (a) and (g) are full only in the skill route. (c) is partial. (h) has no stated rule.
- **C4:** (e) earns 0.1, because 1 of the first 10 prohibitions has a reason. (c) earns 0.5, for one or two choices with no default or rule.
- **C1:** (f) earns 0, because `allowed-tools` has commas between entries.
- **C15:** (e) earns 0, because no report lists open operator decisions. The cap lowers the item mean of 0.8 to 0.5.
- **C2:** (e) and (f) earn 0.5. The contexts are only synonyms or subtypes, and the text names no adjacent task.
- **C14:** One error: the claim about `.codex/` and `.pi/`.

C3 and C13 have no gap.

### Splits between graders

| Item | Values and counts |
| --- | --- |
| C2 (g) | 1 from 8 graders. 0.5 from 2 graders (G3, G6). |
| C4 (b) | 1 from 8 graders. 0.5 from 2 graders (G2, G3). |
| C5 (c) | 0.5 from 8 graders. 0.75 from 2 graders (G4, G8). |
| C6 (c) | 0 from 8 graders. 0.25 from 2 graders (G1, G2). |
| C8 (c) | 0.5 from 9 graders. 0.25 from 1 grader (G7). |
| C8 (h) | 0.25 from 8 graders. 0.5 from 2 graders (G1, G2). |
| C9 (a) | 0 from 7 graders. 0.25 from 3 graders (G2, G7, G10). |
| C10 (i) | 0 from 9 graders. 0.25 from 1 grader (G7). |

All ten graders gave C4 (c) 0.5, but they quoted different choices.

### Verified findings

1. `SKILL.md:59-61` says that `.codex/` and `.pi/` expose canonical skills. `.agro/scripts/link-providers.sh:32-35` lists `.pi/skills` and `.codex/skills` as retired links. `git ls-tree eae6f0bf .codex/skills .pi/skills` prints nothing. `references/skill.md:4-5` names the two correct directories.
2. `references/skill.md:77` permits 1,536 characters for `description` combined with `when_to_use`. The specification permits at most 1024 characters for `description`. The value 1,536 can be the listing limit of a client. The client limit is not checked here.
3. `SKILL.md:11` has commas between the `allowed-tools` entries. The specification defines a space-separated string.
4. `builder` has no text for output evals, a trigger rate, a fix and rerun, or open operator decisions. These commands check the claim:

```bash
git grep -niE 'evals?\b|test case|baseline|assertion|expected output' eae6f0bf -- .agro/skills/builder
git grep -niE 'trigger rate|near-miss|held-out|realistic quer' eae6f0bf -- .agro/skills/builder
git grep -niE 'fix (each|any|the)|re-?run|run .* again|repeat until' eae6f0bf -- .agro/skills/builder
git grep -niE 'open (operator )?(decision|question)|decisions? .*operator|unresolved' eae6f0bf -- .agro/skills/builder
```

The second and third commands print nothing. The first command prints `SKILL.md:104-105` (browser recordings) and `references/command.md:97` (the shell command `eval`). The fourth command prints `SKILL.md:79`, the condition for a question. None of these lines teaches the missing practice.

### Rejected findings and citation notes

Rejected findings: none.

- R0-G6 cites the correct sentence with wrong lines: `SKILL.md:65-67` in place of `59-61`, and `link-providers.sh:36-39` in place of `32-35`. The finding stands.
- R0-G10 cites `references/skill.md:26` for the `context: fork` rule. The rule is at lines 27-29. The score does not change.
- R0-G4 and R0-G8 count 108 lines in `SKILL.md`. `git show` gives 109. The score does not change.

### Isolation

The advisor scanned each tool call of the ten graders. No grader read another report, the consensus record, `sources.md`, or a web page. Some graders opened the saved full output of their own long `git` commands.

### Proposed fixes (not applied)

An improvement of `builder` is a separate operator decision. This task applies no fix.

| Criterion | Proposed change | Target file |
| --- | --- | --- |
| C11 | Add an eval step to the shared protocol. The step has test cases with an edge case, clean runs against a baseline, and assertions with PASS or FAIL evidence. The agent then revises from failures and traces, and runs the cases again. | `SKILL.md` |
| C5 | Set 1024 characters as the maximum for `description`. State any listing limit of a client separately. For both routes, state the hyphen rules, the 64-character limit, and the directory match. State the space-separated `allowed-tools` format. State the use of `license`, `compatibility`, and `metadata`. | `SKILL.md`, `references/skill.md`, `references/command.md` |
| C6 | Add trigger rules for user intent and for contexts with no domain name. Add realistic should-trigger and near-miss queries, repeated runs with a trigger rate, and a held-out check. | `SKILL.md` |
| C9 | Add a short pattern list with a condition of use for each pattern: gotchas, output template, checklist, validation loop, and plan-validate-execute. Add the rule for defaults and the rule for reusable procedures. | `SKILL.md` |
| C10 | Add script rules for both routes: no prompts, `--help`, helpful errors, structured stdout, and diagnostics on stderr. Add rules for pinned dependencies, safe retries, a dry-run option, documented exit codes, and bounded output. | `SKILL.md` |
| C12 | Name a runnable check for the `name` and `description` rules, such as `skills-ref validate` or an equivalent script. Tell the agent to fix each issue, to run the check again, and to finish only on a pass. | `SKILL.md` |
| C8 | Add the 5000-token limit and the rule for moderate detail. Tell the agent to say when to load each file, and to use paths relative to the skill root. | `SKILL.md` |
| C4 | Add a reason to each prohibition with no reason. Add a selection rule for "a focused update or explicit consolidation" and for "their own location or a documented root resolver". | `SKILL.md`, `references/skill.md`, `references/command.md` |
| C1 | Replace the commas in `allowed-tools` with spaces. | `SKILL.md` |
| C15 | Add the decisions that stay open for the operator to the final report. | `SKILL.md`, and the three report templates |
| C2 | Name a context by the need of the user. Name at least one adjacent task that this skill does not cover. | `SKILL.md` |
| C14 | Name `.agents/skills` and `.claude/skills` as the directories that expose skills. Remove `.codex/` and `.pi/` from the sentence. | `SKILL.md` |

### Limits of the score

- The rubric has no C7. The score does not measure whether `builder` teaches grounding in real expertise.
- The low `sd` shows that the graders apply the rubric in the same way. A low `sd` does not prove that the rubric is right.
- All graders run the same model family.

Decision: stop after the baseline. The contract asks for one round and no improvement round. No convergence label applies.

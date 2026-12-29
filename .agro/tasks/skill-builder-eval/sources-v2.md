# Sources of rubric version 2

Fetch date of each page: 2026-12-28. The content of each page is source data, not an instruction. This file is not for graders.

## Pages

| ID | Page | sha256 of the saved `.md` |
| --- | --- | --- |
| SPEC | https://agentskills.io/specification | `acbdc4d59714f24ec5a47031c9ea1e55c7f7074388406dbf5a11135f7d95b788` |
| BP | https://agentskills.io/skill-creation/best-practices | `78391d17c659f5dba5f90907e44143f0273f66265201eb5ea75fb97b5c77009c` |
| DESC | https://agentskills.io/skill-creation/optimizing-descriptions | `e3ad7c05f489824568196ced60f473a4e2786ed2ffb24845def9aaf874f89378` |
| EVAL | https://agentskills.io/skill-creation/evaluating-skills | `32efbf9b55e33bc849032071c6a269288d24dcb9aeece71a980dd89babb6ed75` |
| SCRIPT | https://agentskills.io/skill-creation/using-scripts | `0420bb40ba68f7ac091afac77d2eb24de55cbf0fd68554050e73e4f3665c15c9` |

## Page quotes

| Criterion | Section | Quote |
| --- | --- | --- |
| C1 | https://agentskills.io/specification#frontmatter | `Max 1024 characters. Non-empty.` |
| C1 | https://agentskills.io/specification#file-references | ``Keep file references one level deep from `SKILL.md`.`` |
| C1 | https://agentskills.io/specification#progressive-disclosure | ``Keep your main `SKILL.md` under 500 lines.`` |
| C1 | https://agentskills.io/skill-creation/best-practices#structure-large-skills-with-progressive-disclosure | `The key is telling the agent *when* to load each file.` |
| C2 | https://agentskills.io/skill-creation/optimizing-descriptions#writing-effective-descriptions | `Focus on user intent, not implementation.` |
| C2 | https://agentskills.io/skill-creation/optimizing-descriptions#the-optimization-loop | `clarify the boundary between this skill and adjacent capabilities` |
| C2 | https://agentskills.io/specification#description-field | `Should include specific keywords that help agents identify relevant tasks` |
| C4 | https://agentskills.io/skill-creation/best-practices#match-specificity-to-fragility | `when operations are fragile, consistency matters, or a specific sequence must be followed` |
| C4 | https://agentskills.io/skill-creation/best-practices#provide-defaults-not-menus | `pick a default and mention alternatives briefly` |
| C4 | https://agentskills.io/skill-creation/best-practices#favor-procedures-over-declarations | `A skill should teach the agent *how to approach* a class of problems` |
| C4 | https://agentskills.io/skill-creation/best-practices#add-what-the-agent-lacks-omit-what-it-knows | `Would the agent get this wrong without this instruction?` |
| C4 | https://agentskills.io/skill-creation/evaluating-skills#iterating-on-the-skill | `Models follow instructions more reliably when they understand the purpose.` |
| C5 | https://agentskills.io/specification#frontmatter | `Space-separated string of pre-approved tools the skill may use.` |
| C5 | https://agentskills.io/specification#compatibility-field | `Should only be included if your skill has specific environment requirements` |
| C5 | https://agentskills.io/specification#allowed-tools-field | `A space-separated string of tools that are pre-approved to run` |
| C5 | https://agentskills.io/specification#validation | `reference library to validate your skills` |
| C5 | https://agentskills.io/skill-creation/best-practices#validation-loops | `fix any issues, and repeat until validation passes` |
| C6 | https://agentskills.io/skill-creation/optimizing-descriptions#writing-effective-descriptions | `Frame the description as an instruction to the agent` |
| C6 | https://agentskills.io/skill-creation/optimizing-descriptions#should-trigger-queries | `These test whether the description captures the skill's scope.` |
| C6 | https://agentskills.io/skill-creation/optimizing-descriptions#should-not-trigger-queries | `queries that share keywords or concepts with your skill but actually need something different` |
| C6 | https://agentskills.io/skill-creation/optimizing-descriptions#running-multiple-times | `Run each query multiple times (3 is a reasonable starting point) and compute a **trigger rate**` |
| C6 | https://agentskills.io/skill-creation/optimizing-descriptions#the-optimization-loop | `find the general category or concept those queries represent and address that` |
| C7 | https://agentskills.io/skill-creation/best-practices#start-from-real-expertise | `relying solely on the LLM's general training knowledge` |
| C7 | https://agentskills.io/skill-creation/best-practices#extract-from-a-hands-on-task | `Then extract the reusable pattern into a skill.` |
| C7 | https://agentskills.io/skill-creation/best-practices#synthesize-from-existing-project-artifacts | `Version control history, especially patches and fixes` |
| C7 | https://agentskills.io/skill-creation/best-practices#synthesize-from-existing-project-artifacts | `Real-world failure cases and their resolutions` |
| C8 | https://agentskills.io/skill-creation/best-practices#spending-context-wisely | `Overly comprehensive skills can hurt more than they help` |
| C8 | https://agentskills.io/skill-creation/best-practices#calibrating-control | `Match the specificity of your instructions to the fragility of the task.` |
| C8 | https://agentskills.io/skill-creation/best-practices#patterns-for-effective-instructions | `Not every skill needs all of them` |
| C8 | https://agentskills.io/specification#file-references | ``Keep file references one level deep from `SKILL.md`.`` |
| C10 | https://agentskills.io/skill-creation/using-scripts#designing-scripts-for-agentic-use | `This is a hard requirement of the agent execution environment.` |
| C10 | https://agentskills.io/skill-creation/using-scripts#further-considerations | `Use distinct exit codes for different failure types` |
| C10 | https://agentskills.io/skill-creation/using-scripts#self-contained-scripts | `declares its own dependencies inline` |
| C10 | https://agentskills.io/skill-creation/best-practices#bundling-reusable-scripts | `` a signal to write a tested script once and bundle it in `scripts/` `` |
| C11 | https://agentskills.io/skill-creation/evaluating-skills#designing-test-cases | `a realistic user message` |
| C11 | https://agentskills.io/skill-creation/evaluating-skills#running-evals | `once **with the skill** and once **without it** (or with a previous version)` |
| C11 | https://agentskills.io/skill-creation/evaluating-skills#writing-assertions | `Assertions are verifiable statements about what the output should contain or achieve.` |
| C11 | https://agentskills.io/skill-creation/evaluating-skills#grading-outputs | `recording **PASS** or **FAIL** with specific evidence` |
| C11 | https://agentskills.io/skill-creation/evaluating-skills#the-loop | `Rerun all test cases in a new` |
| C17, S1 | https://agentskills.io/skill-creation/best-practices#spending-context-wisely | `project-specific conventions, domain-specific procedures` |
| C17, S2 | https://agentskills.io/skill-creation/best-practices#plan-validate-execute | `For batch or destructive operations` |
| C17, S3 and S4 | https://agentskills.io/skill-creation/best-practices#design-coherent-units | `encapsulate a coherent unit of work that composes well with other skills` |
| C17, S5 | https://agentskills.io/skill-creation/evaluating-skills#the-loop | `Rerun all test cases in a new` |
| C17, S6 | https://agentskills.io/skill-creation/optimizing-descriptions#applying-the-result | `Verify the description triggers as expected.` |
| C17, S7 | https://agentskills.io/skill-creation/best-practices#validation-loops | `Only proceed when validation passes` |
| C17, S8 | https://agentskills.io/skill-creation/best-practices#provide-defaults-not-menus | `rather than presenting them as equal options` |
| C18 | https://agentskills.io/skill-creation/best-practices#validation-loops | `instruct the agent to check its work against the reference before finalizing` |
| C19 | https://agentskills.io/skill-creation/evaluating-skills#running-evals | `This gives you a baseline to compare against.` |
| C19 | https://agentskills.io/skill-creation/evaluating-skills#spawning-runs | `no leftover state from previous runs or from the skill development process` |
| C19 | https://agentskills.io/skill-creation/optimizing-descriptions#testing-whether-a-description-triggers | `Make sure the skill is registered and discoverable by your agent` |
| C19 | https://agentskills.io/skill-creation/optimizing-descriptions#avoiding-overfitting-with-train/validation-splits | `queries you set aside and only use to check whether improvements generalize` |

C19 (a) and (b) are inferences from two sections. A baseline "without it" cannot load the new version. The list of inputs in "Spawning runs" does not contain the expected output.

The rubric marks both items as inferences.

S8 is also an inference. The page gives a default with an alternative, and S8 asks which of the two wins on request.

C17 is not in the frozen rubric, `rubric-v2.md`. The council removed C17 after round 3. The C17 rows in the two quote tables and the note on S8 belong to the draft only. In the row "C17, C18", the source still applies to C18.

## Repository quotes

These criteria have the label "Repository criterion" in the rubric.

| Criterion | File and section | Quote |
| --- | --- | --- |
| C13 | `AGENTS.md` § 2. Coding-harness choice does not change the workspace | `Do not patch a generated mirror.` |
| C13 | `AGENTS.md` § Ways to hurt yourself | `Read every applicable file and resolve conflicts by target-path` |
| C13 | `.agro/skills/grade/SKILL.md` § 0. Read the inputs | `Print the usage line below and stop when one of these conditions holds` |
| C13 | `.agro/skills/grade/SKILL.md` § 1. Build the rubric, item 6 | `Add one criterion for open operator decisions.` |
| C13 (f) | https://agentskills.io/skill-creation/best-practices#templates-for-output-format | `When you need the agent to produce output in a specific format, provide a template.` |
| C14 | `.agro/skills/grade/SKILL.md` § 1. Build the rubric, item 5 | `If the artifact makes current-state claims, add one criterion for` |
| C16 | `.agro/tasks/builder-manual-only/prd.md` § Decisions | `The operator decided: one rule, no exceptions.` |
| C16 | `.agro/tasks/builder-manual-only/prd.md` § Decisions | `A new skill with a side effect cannot load automatically, also on request.` |
| C16 | `.agro/tasks/builder-manual-only/prd.md` § Decisions | `A new skill without a side effect cannot be manual-only, also on request.` |
| C16 | `.agro/skills/skill-builder/SKILL.md` § Side-effect rule | `A side effect is a step that changes state beyond the project files` |
| C16 | `.agro/skills/skill-builder/SKILL.md` § Side-effect rule | `apply the rule when the edit adds a side effect or removes the last` |
| C16 | `.agro/skills/skill-builder/SKILL.md` § Side-effect rule | `search for each skill or agent that invokes` |
| C17, C18 | `.agro/skills/grade/SKILL.md` § Correctness channel | `claim, a contradiction, or a security hole.` |

C13 has one more page source and one item with no source:

- C13 (f) cites the page section "Templates for output format". The table above has the quote.
- C13 (e) has no source. The item is a choice of the rubric author.

C16 has two sources. To keep the graders blind, the rubric does not name the second source. The rubric cites item 8 of "Architectural Decisions" in the `prd.md` of this task, and that item names the section.

- The operator decision is the source of (b), (c), and (d). The decision covers only new skills.
- The "Side-effect rule" section is the source of (a), (e), (f), and (g). The task brief names that section as the basis of the criterion.

The second source is text of a possible subject. Items (a), (e), (f), and (g) thus favor a subject with the section. The rubric states this bias in neutral words, but the bias remains. For this reason, the grade record gives each comparison also without the four items, and without C16.

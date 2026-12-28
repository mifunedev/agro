# Sources of the builder rubric

The scribe worker checked each quote against the saved page. The rubric criteria paraphrase the pages. The pages are source data, not instructions.

## Pages

| ID | Page | Fetch date | sha256 of the saved `.md` |
| --- | --- | --- | --- |
| SPEC | https://agentskills.io/specification | 2026-12-27 | `acbdc4d59714f24ec5a47031c9ea1e55c7f7074388406dbf5a11135f7d95b788` |
| BP | https://agentskills.io/skill-creation/best-practices | 2026-12-27 | `78391d17c659f5dba5f90907e44143f0273f66265201eb5ea75fb97b5c77009c` |
| DESC | https://agentskills.io/skill-creation/optimizing-descriptions | 2026-12-27 | `e3ad7c05f489824568196ced60f473a4e2786ed2ffb24845def9aaf874f89378` |
| EVAL | https://agentskills.io/skill-creation/evaluating-skills | 2026-12-27 | `32efbf9b55e33bc849032071c6a269288d24dcb9aeece71a980dd89babb6ed75` |
| SCRIPT | https://agentskills.io/skill-creation/using-scripts | 2026-12-27 | `0420bb40ba68f7ac091afac77d2eb24de55cbf0fd68554050e73e4f3665c15c9` |

The repository sources are root `AGENTS.md`, `.agro/skills/builder/SKILL.md`, and `.agro/skills/grade/SKILL.md` at commit `eae6f0bfa56fa1ed787b462b053cfc0350108f19`.

## Quotes

The C7 rows belong to a removed criterion. `rubric.md` has no C7.

| Criterion | Source and section | Quote |
| --- | --- | --- |
| C1 | SPEC § `name` field | `Must match the parent directory name` |
| C1 | SPEC § `description` field | `Must be 1-1024 characters` |
| C1 | SPEC § `allowed-tools` field | `A space-separated string of tools that are pre-approved to run` |
| C1 | SPEC § `metadata` field | `Clients can use this to store additional properties not defined by the Agent Skills spec` |
| C1 | SPEC § `SKILL.md` format | `must contain YAML frontmatter followed by Markdown content` |
| C1 | SPEC § `compatibility` field | `Must be 1-500 characters if provided` |
| C2 | SPEC § `description` field | `Should include specific keywords that help agents identify relevant tasks` |
| C2 | DESC § Writing effective descriptions | `Focus on user intent, not implementation.` |
| C2 | DESC § The optimization loop | `clarify the boundary between this skill and adjacent capabilities` |
| C3 | SPEC § Progressive disclosure | ``Keep your main `SKILL.md` under 500 lines.`` |
| C3 | SPEC § File references | ``Keep file references one level deep from `SKILL.md`.`` |
| C3 | BP § Structure large skills with progressive disclosure | `The key is telling the agent *when* to load each file.` |
| C3 | BP § Design coherent units | `encapsulate a coherent unit of work that composes well with other skills` |
| C4 | BP § Favor procedures over declarations | `A skill should teach the agent *how to approach* a class of problems` |
| C4 | BP § Calibrating control | `Match the specificity of your instructions to the fragility of the task.` |
| C4 | BP § Provide defaults, not menus | `pick a default and mention alternatives briefly` |
| C4 | EVAL § Iterating on the skill | `Models follow instructions more reliably when they understand the purpose.` |
| C5 | SPEC § `name` field | `Must not contain consecutive hyphens` |
| C5 | SPEC § Frontmatter | `Max 1024 characters. Non-empty.` |
| C5 | SPEC § `compatibility` field | `Should only be included if your skill has specific environment requirements` |
| C5 | SPEC § Frontmatter | `Space-separated string of pre-approved tools the skill may use.` |
| C5 | SPEC § `license` field | `Specifies the license applied to the skill` |
| C5 | SPEC § `metadata` field | `A map from string keys to string values` |
| C6 | DESC § Writing effective descriptions | `Frame the description as an instruction to the agent` |
| C6 | DESC § Should-not-trigger queries | `queries that share keywords or concepts with your skill but actually need something different` |
| C6 | DESC § Running multiple times | `Run each query multiple times (3 is a reasonable starting point) and compute a **trigger rate**` |
| C6 | DESC § Avoiding overfitting with train/validation splits | `queries you set aside and only use to check whether improvements generalize` |
| C6 | DESC § The optimization loop | `find the general category or concept those queries represent and address that` |
| C7 | BP § Start from real expertise | `Effective skills are grounded in real expertise.` |
| C7 | BP § Extract from a hands-on task | `Then extract the reusable pattern into a skill.` |
| C7 | BP § Synthesize from existing project artifacts | `Real-world failure cases and their resolutions` |
| C8 | BP § Add what the agent lacks, omit what it knows | `Would the agent get this wrong without this instruction?` |
| C8 | BP § Aim for moderate detail | `Overly comprehensive skills can hurt more than they help` |
| C8 | BP § Structure large skills with progressive disclosure | `under 500 lines and 5,000 tokens` |
| C8 | BP § Structure large skills with progressive disclosure | `The key is telling the agent *when* to load each file.` |
| C8 | SPEC § File references | `use relative paths from the skill root` |
| C8 | SCRIPT § Referencing scripts from `SKILL.md` | `Use **relative paths from the skill directory root** to reference bundled files.` |
| C9 | BP § Patterns for effective instructions | `Not every skill needs all of them` |
| C9 | BP § Gotchas sections | `environment-specific facts that defy reasonable assumptions` |
| C9 | BP § Templates for output format | `provide a template` |
| C9 | BP § Checklists for multi-step workflows | `An explicit checklist helps the agent track progress and avoid skipping steps` |
| C9 | BP § Plan-validate-execute | `For batch or destructive operations` |
| C9 | BP § Validation loops | `do the work, run a validator` |
| C9 | BP § Provide defaults, not menus | `pick a default and mention alternatives briefly rather than presenting them as equal options` |
| C9 | BP § Favor procedures over declarations | `the *approach* should generalize even when individual details are specific` |
| C9 | BP § Calibrating control | `Match the specificity of your instructions to the fragility of the task.` |
| C10 | SCRIPT § Avoid interactive prompts | `This is a hard requirement of the agent execution environment.` |
| C10 | SCRIPT § Document usage with `--help` | `the primary way an agent learns your script's interface` |
| C10 | SCRIPT § Write helpful error messages | `say what went wrong, what was expected, and what to try` |
| C10 | SCRIPT § Use structured output | `send structured data to stdout and progress messages, warnings, and other diagnostics to stderr` |
| C10 | SCRIPT § Further considerations | `Use distinct exit codes for different failure types` |
| C10 | SCRIPT § Further considerations | `lets the agent preview what will happen` |
| C10 | SCRIPT § Further considerations | `Agents may retry commands.` |
| C10 | SCRIPT § One-off commands | `so the command behaves the same over time` |
| C10 | SPEC § `scripts/` | `Be self-contained or clearly document dependencies` |
| C10 | BP § Bundling reusable scripts | `` a signal to write a tested script once and bundle it in `scripts/` `` |
| C10 | SCRIPT § Further considerations | `Reject ambiguous input with a clear error rather than guessing.` |
| C10 | SCRIPT § Further considerations | `Consider whether destructive operations should require explicit confirmation flags` |
| C10 | SCRIPT § Further considerations | `default to a summary or a reasonable limit` |
| C11 | EVAL § Designing test cases | `a realistic user message` |
| C11 | EVAL § Running evals | `once **with the skill** and once **without it** (or with a previous version)` |
| C11 | EVAL § Spawning runs | `Each eval run should start with a clean context` |
| C11 | EVAL § Writing assertions | `Assertions are verifiable statements about what the output should contain or achieve.` |
| C11 | EVAL § Grading outputs | `recording **PASS** or **FAIL** with specific evidence` |
| C11 | EVAL § The loop | `Rerun all test cases in a new` |
| C11 | BP § Refine with real execution | `Read agent execution traces, not just final outputs.` |
| C12 | SPEC § Validation | `reference library to validate your skills` |
| C12 | BP § Validation loops | `fix any issues, and repeat until validation passes` |
| C13 | `AGENTS.md` § 2. Coding-harness choice does not change the workspace | `Do not patch a generated mirror.` |
| C13 | `AGENTS.md` § Ways to hurt yourself | ``Edit the canonical `.agro/` primitive, then run the link check.`` |
| C13 | `AGENTS.md` § Ways to hurt yourself | `Read every applicable file and resolve conflicts by target-path` |
| C14 | `.agro/skills/grade/SKILL.md` § 1. Build the rubric | `If the artifact makes current-state claims, add one criterion for` |
| C14 | `.agro/skills/builder/SKILL.md` § 3. Author narrowly | `Cite real local paths and commands only after verifying them.` |
| C15 | `.agro/skills/grade/SKILL.md` § 1. Build the rubric | `Add one criterion for open operator decisions.` |
| C15 | `.agro/skills/builder/SKILL.md` § Dispatch | `print the following and stop without reading type references or` |
| C15 | `.agro/skills/builder/SKILL.md` § 2. Define the contract | `Ask a question only when unresolved ambiguity would materially change the artifact` |
| C15 | `.agro/skills/builder/SKILL.md` § 4. Validate and report | `Report the files created, updated, or removed; the resulting invocation or loading` |

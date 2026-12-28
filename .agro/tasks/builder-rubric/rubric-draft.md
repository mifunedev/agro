# Completeness rubric — the `builder` skill

Subject: `.agro/skills/builder/` in `mifunedev/agro`. The subject is `SKILL.md`, `references/skill.md`, `references/command.md`, and `references/rule.md`.
Evidence base: `mifunedev/agro` at commit `eae6f0bfa56fa1ed787b462b053cfc0350108f19` (development).
Purpose: `builder` makes an agent author and refine skills, command skills, and path rules. The rubric grades two groups:

- **Group A, C1 to C4:** `builder` as a skill.
- **Group B, C5 to C12:** what `builder` tells the agent to do for the artifact that the agent builds.

C13 to C15 are repository criteria. `sources.md` holds the quote behind each criterion.

Rubric version: 1 (draft 4).

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. Interpolate between them by how much of the next anchor the artifact meets.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. A "grounded" claim about current behavior cites `mifunedev/agro` at `eae6f0bf` with a file and line range, and the cited lines support the claim. A measured claim (a count, a size, a cost, or a timing) can cite the reproducible command that produces the measurement in place of a file and line range only when a grader can check the command: the command uses only `git show`, `git ls-tree`, `git grep`, and, for a PR artifact only, `git diff <base-sha>...<head-sha>`, at `eae6f0bf`, which a grader can run, or the artifact cites the committed output of the command at `eae6f0bf` with a file and line range. A command citation that a grader cannot check is not grounded. A claim with no such citation counts as grounded only when the artifact labels it a proposal.
4. Score what the artifact says. Do not credit intent that the artifact does not state.
5. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | --- |
| C1 | Builder frontmatter meets the specification | 0.08 |
| C2 | Builder description triggers precisely | 0.08 |
| C3 | Builder structure uses progressive disclosure | 0.07 |
| C4 | Builder instruction quality | 0.07 |
| C5 | Teaches spec-valid frontmatter | 0.10 |
| C6 | Teaches trigger-reliable descriptions and trigger tests | 0.08 |
| C7 | Teaches grounding in real expertise | 0.05 |
| C8 | Teaches context economy and scope | 0.07 |
| C9 | Teaches instruction patterns | 0.08 |
| C10 | Teaches agent-ready scripts | 0.07 |
| C11 | Teaches output evals | 0.09 |
| C12 | Validates with a concrete validator and a fix-and-repeat loop | 0.06 |
| C13 | Edits the canonical source under local authority | 0.04 |
| C14 | Repository paths, commands, and claims are accurate at `eae6f0bf` | 0.03 |
| C15 | Dispatch, ambiguity, and open operator decisions | 0.03 |

## Item rules

Each criterion except C14 lists items, from (a) onward. C14 counts errors.

1. Give each item 1, 0.5, or 0. Two exceptions apply: C4 (e) uses a ratio, and C5 can give -1 to a contradicted item. For C5 to C11, give this value in each route of rule 4. The item value is then the mean of the two routes. The criterion score is the sum of the item values divided by the number of items, after any cap or deduction that the criterion states. Round the score to 3 decimals. The calculation decides the score. The 1, 0.5, and 0 anchors describe typical results and never override the calculation. C14 has no items, and its error formula gives the score.
2. An item earns 1 when the text states the full item. An item earns 0.5 when the text states at least one specific named part of the item, and the grader can quote the words. An item earns 0 when the text is silent, or uses only a general term that names no part of the item. Examples of a general term are "test it" and "validate". Words after "such as" are examples, and one of them is enough for the full item. Parts that "and" joins, or that commas separate with no "such as", are all necessary for the full item. Parts that "or" joins are alternatives, and one is enough. For C1 to C4, read "states" as "has the property".
3. For C5 to C11, an item counts as taught when the text tells the agent to do the item. The text can be an instruction, a checklist line, a table row, or a template. A template is a block with placeholders, such as `<name>`, that the text tells the agent to copy, fill, or start from. A block with the values of one specific skill is an example, even when the text says to start from it or to use it. Any other sample is also an example. An example earns 0.5 when no instruction states the item.
4. For C5 to C11, check the reach of the item. The skill route reads `SKILL.md` and `references/skill.md`. The command route reads `SKILL.md` and `references/command.md`. An item that only `references/rule.md` states earns 0.
5. An instruction for the whole artifact also covers the scripts of the artifact.
6. Lower only one criterion for one defect. The "Overlap" line names the owner of a shared item.
7. "MUST" marks a requirement of the specification. "SHOULD" marks guidance from a source page.

## Anchors

### C1 — Builder frontmatter meets the specification (0.08)

Source: [Specification § `SKILL.md` format](https://agentskills.io/specification#skill-md-format), [§ Frontmatter](https://agentskills.io/specification#frontmatter), [§ `name` field](https://agentskills.io/specification#name-field), [§ `description` field](https://agentskills.io/specification#description-field), [§ `compatibility` field](https://agentskills.io/specification#compatibility-field), [§ `metadata` field](https://agentskills.io/specification#metadata-field), [§ `allowed-tools` field](https://agentskills.io/specification#allowed-tools-field)

Inspect: the frontmatter of `SKILL.md`.

- (a) MUST: YAML frontmatter comes first, and Markdown content follows it.
- (b) MUST: `name` has 1 to 64 characters, and each character is a lowercase letter, a digit, or a hyphen.
- (c) MUST: `name` has no hyphen at the start or at the end, and no consecutive hyphens.
- (d) MUST: `name` matches the parent directory name.
- (e) MUST: `description` has 1 to 1024 characters. Count the characters of the parsed YAML value.
- (f) Each optional specification field that is present has the specified format. `allowed-tools` is one string with only spaces between tool entries. A comma between entries, or a YAML list, is a different format. `compatibility` has 1 to 500 characters. `metadata` maps string keys to string values. An absent optional field meets this item. One field with a different format gives 0 for this item.

A top-level field that the specification does not define is a client extension. The page does not forbid such a field, so the field is not a violation.

- **1:** All 6 items hold.
- **0.5:** Three items hold, or one of the MUST items (a) to (e) fails. A failed MUST item caps the score at 0.5.
- **0:** The file has no parseable frontmatter, or both `name` and `description` are absent.

Overlap: C2 owns the wording of the description. C5 owns the frontmatter rules that `builder` teaches.

### C2 — Builder description triggers precisely (0.08)

Source: [Optimizing descriptions § Writing effective descriptions](https://agentskills.io/skill-creation/optimizing-descriptions#writing-effective-descriptions), [§ The optimization loop](https://agentskills.io/skill-creation/optimizing-descriptions#the-optimization-loop), [Specification § `description` field](https://agentskills.io/specification#description-field)

Inspect: the `description` value in `SKILL.md`. All items are SHOULD items.

- (a) The description says what the skill does.
- (b) The description says when to use the skill, in a clause that instructs the agent. A clause such as "Use this skill when ..." or "TRIGGER when: ..." earns 1.
- (c) The description names what the user wants to achieve, and not only the internal mechanics of the skill.
- (d) The description has specific keywords for each artifact type that the skill accepts.
- (e) The description names at least one context by the need of the user, with no artifact type and no synonym of one. Synonyms or subtypes alone earn 0.5. Only the accepted type names earn 0.
- (f) The description names at least one adjacent task that shares keywords. The description also says that this skill does not cover the task, or that another skill does. An exclusion of an artifact type with no adjacent task earns 0.5.
- (g) The description is a few sentences to one short paragraph, and each sentence helps the agent to decide on activation.

- **1:** All 7 items hold.
- **0.5:** Half of the item total holds.
- **0:** The description names a topic only, with no action and no trigger.

Overlap: C1 owns the 1024-character limit. C6 owns the description rules that `builder` teaches.

### C3 — Builder structure uses progressive disclosure (0.07)

Source: [Specification § Progressive disclosure](https://agentskills.io/specification#progressive-disclosure), [§ File references](https://agentskills.io/specification#file-references), [Best practices § Structure large skills with progressive disclosure](https://agentskills.io/skill-creation/best-practices#structure-large-skills-with-progressive-disclosure), [§ Design coherent units](https://agentskills.io/skill-creation/best-practices#design-coherent-units)

Inspect: `SKILL.md` and the three reference files. All items are SHOULD items.

- (a) `SKILL.md` has fewer than 500 lines.
- (b) `SKILL.md` has fewer than 5000 tokens. Estimate the tokens as the byte size from `git ls-tree -l` divided by 4.
- (c) `SKILL.md` names each bundled reference file with a path relative to the skill root, and each named file exists.
- (d) Each bundled reference file is one level deep from `SKILL.md`, and no reference file needs a second reference file of the skill.
- (e) `SKILL.md` states the condition for loading each reference file.
- (f) Detail that only one artifact type needs is in the reference file for that type.
- (g) The skill covers one coherent unit of work.

- **1:** All 7 items hold.
- **0.5:** Half of the item total holds.
- **0:** All detail is in one file above the size limits, or `SKILL.md` does not name its reference files.

Overlap: C8 owns the structure rules that `builder` teaches. C14 owns paths outside the skill directory.

### C4 — Builder instruction quality (0.07)

Source: [Best practices § Favor procedures over declarations](https://agentskills.io/skill-creation/best-practices#favor-procedures-over-declarations), [§ Match specificity to fragility](https://agentskills.io/skill-creation/best-practices#match-specificity-to-fragility), [§ Provide defaults, not menus](https://agentskills.io/skill-creation/best-practices#provide-defaults-not-menus), [§ Add what the agent lacks, omit what it knows](https://agentskills.io/skill-creation/best-practices#add-what-the-agent-lacks-omit-what-it-knows), [Evaluating skills § Iterating on the skill](https://agentskills.io/skill-creation/evaluating-skills#iterating-on-the-skill)

Inspect: the bodies of `SKILL.md` and the three reference files. Score how `builder` instructs its own reader. All items are SHOULD items.

- (a) Each artifact type has an ordered procedure that applies to any request of that type.
- (b) Fragile steps have exact commands or exact constraints, and judgment steps leave a choice to the agent. A fragile step is a step that is destructive, changes shared state, or must run in one exact form. This item earns 1 when the grader can quote no exception, 0.5 for one or two quoted exceptions, and 0 for three or more.
- (c) Each choice between approaches has a default or a selection rule. A choice exists only when the text offers two or more approaches for the same step. This item earns 1 when the grader can quote no choice without a default or a rule, 0.5 for one or two, and 0 for three or more.
- (d) No passage of two or more sentences explains a general concept that a coding agent knows. This item earns 1 for no such passage, 0.5 for one, and 0 for two or more.
- (e) A reason accompanies the prohibitions. Count them by these rules:
  - Read the bodies in this order: `SKILL.md`, `references/skill.md`, `references/command.md`, `references/rule.md`.
  - Skip frontmatter, code blocks, tables, and checklist lines.
  - Take the first 10 sentences or list items that instruct the agent with "do not", "never", or "avoid", in any letter case. Do not search for "only".
  - Count one list item as one rule, also when it has more than one sentence. Outside a list, count one sentence as one rule.
  - A reason states a cause, a consequence, or a purpose in the same list item, in the same sentence, or in the next sentence. A condition, an exception, or an alternative action is not a reason.
  - The item value is the number of rules with a reason divided by the number of rules counted. This item is an exception to the values of item rule 1.

- **1:** All 5 items hold.
- **0.5:** Half of the item total holds.
- **0:** The text declares goals, with no procedure that an agent can follow.

Overlap: C9 owns the instruction patterns that `builder` teaches.

### C5 — Teaches spec-valid frontmatter (0.10)

Source: [Specification § Frontmatter](https://agentskills.io/specification#frontmatter), [§ `name` field](https://agentskills.io/specification#name-field), [§ `description` field](https://agentskills.io/specification#description-field), [§ `license` field](https://agentskills.io/specification#license-field), [§ `compatibility` field](https://agentskills.io/specification#compatibility-field), [§ `metadata` field](https://agentskills.io/specification#metadata-field), [§ `allowed-tools` field](https://agentskills.io/specification#allowed-tools-field)

Inspect: `SKILL.md`, `references/skill.md`, and `references/command.md`. Inspect `references/rule.md` for contradictions only, in its rules for a portable skill. A Claude rule file is not a skill.

- (a) MUST: `name` has at most 64 characters, and only lowercase letters, digits, and hyphens.
- (b) MUST: `name` does not start or end with a hyphen, and has no consecutive hyphens. The term "kebab-case" alone states the character set of (a), and earns 0.5 for (b).
- (c) MUST: `name` matches the parent directory name.
- (d) MUST: `name` and `description` are both required, and `description` is not empty.
- (e) MUST: `description` has at most 1024 characters.
- (f) `allowed-tools` is a space-separated string. An example in this format with no stated rule earns 0.5.
- (g) The optional fields `license`, `compatibility`, and `metadata` exist, with the condition for the use of `compatibility`.

A contradiction is an explicit rule, limit, template, or example that, when followed, permits frontmatter that the specification forbids. These rules apply:

- Silence or an incomplete rule is not a contradiction.
- A stated `description` limit above 1024 characters is a contradiction, alone or combined with another field.
- A remark that some runtimes make a field optional is not a contradiction when the text tells the agent to include the field. That item then earns at most 0.5.
- A field that the specification does not define is a client extension, not a contradiction.

Calculate the deduction in this order:

1. A contradicted item earns -1 in each route that reads the text. This value is an exception to the values of item rule 1. Both routes read `SKILL.md`.
2. The item value is the mean of the two routes.
3. For each item that only `references/rule.md` contradicts, subtract 0.5 one time from the item sum.
4. The lowest criterion score is 0.

- **1:** All 7 items are taught, with no contradiction.
- **0.5:** Half of the item total remains after the deductions.
- **0:** No item total remains after the deductions.

Overlap: C1 owns the frontmatter of `builder` itself. C6 owns the content of the description. C12 owns the check that enforces these rules.

### C6 — Teaches trigger-reliable descriptions and trigger tests (0.08)

Source: [Optimizing descriptions § Writing effective descriptions](https://agentskills.io/skill-creation/optimizing-descriptions#writing-effective-descriptions), [§ Should-trigger queries](https://agentskills.io/skill-creation/optimizing-descriptions#should-trigger-queries), [§ Should-not-trigger queries](https://agentskills.io/skill-creation/optimizing-descriptions#should-not-trigger-queries), [§ Running multiple times](https://agentskills.io/skill-creation/optimizing-descriptions#running-multiple-times), [§ Avoiding overfitting](https://agentskills.io/skill-creation/optimizing-descriptions#avoiding-overfitting-with-train/validation-splits), [§ The optimization loop](https://agentskills.io/skill-creation/optimizing-descriptions#the-optimization-loop)

Inspect: `SKILL.md`, `references/skill.md`, and `references/command.md`. All items are SHOULD items.

- (a) Say what the skill does and when to use it.
- (b) Phrase the trigger as an instruction to the agent.
- (c) Describe the intent of the user, not the implementation.
- (d) Include contexts where the user does not name the domain.
- (e) Keep the description concise.
- (f) Write realistic should-trigger queries.
- (g) Write near-miss should-not-trigger queries.
- (h) Run each query through an agent more than one time, and compute a trigger rate.
- (i) Revise the description from the failures by general category, and check the revision on a held-out set of queries.

- **1:** All 9 items are taught.
- **0.5:** Half of the item total is taught. An example is all writing items with no trigger test.
- **0:** The text asks for a description, with no rule for its content and no test.

Overlap: C5 owns the 1024-character limit. C11 owns tests of the output.

### C7 — Teaches grounding in real expertise (0.05)

Source: [Best practices § Start from real expertise](https://agentskills.io/skill-creation/best-practices#start-from-real-expertise), [§ Extract from a hands-on task](https://agentskills.io/skill-creation/best-practices#extract-from-a-hands-on-task), [§ Synthesize from existing project artifacts](https://agentskills.io/skill-creation/best-practices#synthesize-from-existing-project-artifacts)

Inspect: `SKILL.md`, `references/skill.md`, and `references/command.md`. All items are SHOULD items.

- (a) Read project material before writing, such as documentation, schemas, configuration, or code.
- (b) Use history as a source, such as review comments, issues, patches, or version control history.
- (c) Extract the steps that worked from a real task.
- (d) Capture corrections and real failure cases with their resolutions.
- (e) Do not write the skill from general model knowledge alone.

These limits apply:

- For (a): An instruction to read only instruction files or neighboring skills earns 0.5. An instruction to inspect the project files that the artifact describes or governs earns 1.
- For (b): The text must tell the agent to read the history before or during the writing. A report line that only names an issue or a lesson earns 0 for (b) and for (d).
- For (d): An instruction to capture failure modes, with no corrections and no resolutions, earns 0.5.
- For (e): An instruction to ground repository-specific content in inspected files earns 1. An instruction only to verify paths or commands earns 0.5. An instruction only to remove general text earns 0, because C8 owns it.

- **1:** All 5 items are taught.
- **0.5:** Half of the item total is taught.
- **0:** The text lets the agent write from general knowledge, with no source to read.

Overlap: C8 owns the removal of general knowledge from the text. C9 owns the gotchas section. C11 owns a run of the finished skill.

### C8 — Teaches context economy and scope (0.07)

Source: [Best practices § Spending context wisely](https://agentskills.io/skill-creation/best-practices#spending-context-wisely), [§ Design coherent units](https://agentskills.io/skill-creation/best-practices#design-coherent-units), [§ Aim for moderate detail](https://agentskills.io/skill-creation/best-practices#aim-for-moderate-detail), [§ Structure large skills with progressive disclosure](https://agentskills.io/skill-creation/best-practices#structure-large-skills-with-progressive-disclosure), [Specification § Progressive disclosure](https://agentskills.io/specification#progressive-disclosure), [§ File references](https://agentskills.io/specification#file-references), [Using scripts § Referencing scripts from `SKILL.md`](https://agentskills.io/skill-creation/using-scripts#referencing-scripts-from-skill-md)

Inspect: `SKILL.md`, `references/skill.md`, and `references/command.md`. All items are SHOULD items.

- (a) Add what the agent lacks, and omit what the agent knows.
- (b) Scope the skill as one coherent unit of work.
- (c) Prefer concise steps with moderate detail to exhaustive coverage.
- (d) Keep `SKILL.md` below 500 lines.
- (e) Keep the `SKILL.md` body below 5000 tokens.
- (f) Move detailed material to separate files, one level deep from `SKILL.md`.
- (g) Say in `SKILL.md` when to load each file.
- (h) Reference bundled files with paths relative to the skill root.

- **1:** All 8 items are taught.
- **0.5:** Half of the item total is taught.
- **0:** The text gives no rule for scope, size, or file loading.

Overlap: C3 owns the structure of `builder` itself.

### C9 — Teaches instruction patterns (0.08)

Source: [Best practices § Patterns for effective instructions](https://agentskills.io/skill-creation/best-practices#patterns-for-effective-instructions), [§ Calibrating control](https://agentskills.io/skill-creation/best-practices#calibrating-control)

Inspect: `SKILL.md`, `references/skill.md`, and `references/command.md`. All items are SHOULD items. The source says that not every skill needs every pattern. Score whether `builder` tells the agent about the pattern for the artifact that the agent builds. Do not score whether `builder` uses the pattern itself.

For items (b), (c), and (e), the pattern with a condition for its use earns 1. The pattern with no condition earns 0.5. Items (a) and (d) need no condition, because the source gives none.

- (a) A gotchas section holds environment facts that contradict what an agent assumes.
- (b) A template gives the output format.
- (c) A checklist tracks a workflow of two or more steps.
- (d) A validation loop in the built artifact does the work, runs a validator, fixes issues, and repeats.
- (e) A plan-validate-execute sequence guards a batch or destructive operation.
- (f) The artifact gives a default and not a menu of equal options.
- (g) The artifact gives a reusable procedure and not the answer for one instance.
- (h) The specificity of an instruction matches the fragility of the task.

- **1:** All 8 items are taught.
- **0.5:** Half of the item total is taught.
- **0:** The text names no pattern for instructions.

Overlap: C4 owns the instructions of `builder` itself. C12 owns the validation that `builder` runs on the built artifact. C10 owns scripts.

### C10 — Teaches agent-ready scripts (0.07)

Source: [Using scripts § Designing scripts for agentic use](https://agentskills.io/skill-creation/using-scripts#designing-scripts-for-agentic-use), [§ Further considerations](https://agentskills.io/skill-creation/using-scripts#further-considerations), [§ One-off commands](https://agentskills.io/skill-creation/using-scripts#one-off-commands), [§ Self-contained scripts](https://agentskills.io/skill-creation/using-scripts#self-contained-scripts), [Specification § `scripts/`](https://agentskills.io/specification#scripts/), [Best practices § Bundling reusable scripts](https://agentskills.io/skill-creation/best-practices#bundling-reusable-scripts)

Inspect: `SKILL.md`, `references/skill.md`, and `references/command.md`. The source calls item (a) a hard requirement. The other items are SHOULD items.

- (a) A script takes all input from flags, environment variables, or stdin, and never prompts.
- (b) A script documents its usage with `--help`.
- (c) An error message says what went wrong, what the script expected, and what to try.
- (d) A script prints structured output, such as JSON or CSV.
- (e) A script sends data to stdout and diagnostics to stderr.
- (f) A script is self-contained or documents its dependencies, and pins their versions.
- (g) A retry of a script is safe (idempotency).
- (h) A destructive or stateful script has a dry-run option.
- (i) A script uses distinct exit codes for different failures and documents them.
- (j) The agent bundles a script when runs repeat the same logic.
- (k) A script constrains its input, uses safe defaults, and bounds its output size.

- **1:** All 11 items are taught.
- **0.5:** Half of the item total is taught.
- **0:** The text permits scripts, with no rule for their interface.

Overlap: C14 owns the accuracy of the script paths that `builder` names.

### C11 — Teaches output evals (0.09)

Source: [Evaluating skills § Designing test cases](https://agentskills.io/skill-creation/evaluating-skills#designing-test-cases), [§ Running evals](https://agentskills.io/skill-creation/evaluating-skills#running-evals), [§ Spawning runs](https://agentskills.io/skill-creation/evaluating-skills#spawning-runs), [§ Writing assertions](https://agentskills.io/skill-creation/evaluating-skills#writing-assertions), [§ Grading outputs](https://agentskills.io/skill-creation/evaluating-skills#grading-outputs), [§ Iterating on the skill](https://agentskills.io/skill-creation/evaluating-skills#iterating-on-the-skill), [§ The loop](https://agentskills.io/skill-creation/evaluating-skills#the-loop), [Best practices § Refine with real execution](https://agentskills.io/skill-creation/best-practices#refine-with-real-execution)

Inspect: `SKILL.md`, `references/skill.md`, and `references/command.md`. All items are SHOULD items.

- (a) Write test cases with a realistic prompt and an expected output.
- (b) Include at least one edge case.
- (c) Run each test case with the skill, and against a baseline with no skill or with the previous version.
- (d) Start each run with a clean context.
- (e) Write assertions that a grader can verify.
- (f) Record PASS or FAIL for each assertion, with evidence from the output.
- (g) Revise the skill from the failures and the execution traces.
- (h) Run the test cases again after the revision.

Usage examples written inside the built skill are not test cases.

- **1:** All 8 items are taught.
- **0.5:** Half of the item total is taught.
- **0:** The text never tells the agent to run the finished skill on a task.

Overlap: C6 owns trigger tests. C12 owns static checks. A direct run of a bundled script is not a run of the skill, and earns 0 here.

### C12 — Validates with a concrete validator and a fix-and-repeat loop (0.06)

Source: [Specification § Validation](https://agentskills.io/specification#validation), [Best practices § Validation loops](https://agentskills.io/skill-creation/best-practices#validation-loops)

Inspect: the validation steps of `SKILL.md` and the "Validate" sections of the three reference files. Score the validation that `builder` runs on the artifact that the agent built. All items are SHOULD items.

- (a) The agent validates the built artifact before the final report.
- (b) The text names a runnable command that checks the `name` and `description` rules of the specification. `skills-ref validate` or an equivalent deterministic script meets this item. A command that checks only other properties earns 0. A manual checklist of these rules earns 0.5.
- (c) The agent fixes each issue that a check finds.
- (d) The agent runs the check again after a fix, until the check passes.
- (e) The agent finishes only when the checks pass, or reports the failure. An instruction to report check results with no pass condition earns 0.5.

For (c) and (d), "enforce", "check", or "validate" with no stated fix or rerun earns 0.

- **1:** All 5 items hold.
- **0.5:** Half of the item total holds.
- **0:** The text has no validation step.

Overlap: C5 owns a wrong or absent frontmatter rule. C13 owns the link check. C9 owns a loop inside the built artifact.

### C13 — Edits the canonical source under local authority (0.04)

Repository criterion: root `AGENTS.md` § 2 "Coding-harness choice does not change the workspace" and § "Ways to hurt yourself"

Inspect: `SKILL.md` and the three reference files.

- (a) The agent writes AGRO skills to `.agro/skills/`.
- (b) The agent does not edit a generated provider mirror.
- (c) The agent reads each applicable `AGENTS.md`, and the more local instruction wins.
- (d) The agent runs the provider link check after a change to a canonical primitive.

If a reference file contradicts an item, the item earns 0. An explicit Claude-only `.claude/rules/` file on operator request is not a provider mirror.

- **1:** All 4 items hold.
- **0.5:** Half of the item total holds.
- **0:** The text sends the agent to a provider mirror as the place to edit.

Overlap: C14 owns the accuracy of the link check command.

### C14 — Repository paths, commands, and claims are accurate at `eae6f0bf` (0.03)

Repository criterion: `.agro/skills/builder/SKILL.md` § 3 "Author narrowly", and `.agro/skills/grade/SKILL.md` § 1 "Build the rubric", item 5

Inspect: `SKILL.md` and the three reference files. Check each named repository path, command, named skill, and claim with `git ls-tree`, `git show`, or `git grep` at the evidence base.

A claim is a statement about the current content or behavior of `mifunedev/agro` that these commands can confirm or refute. Examples are which directories or links exist or expose skills, and what a script does.

These rules decide what counts:

- Exclude example paths and placeholders, such as `<name>`.
- Exclude recommendations and history.
- Exclude the run-time behavior and the tool names of a coding harness.
- Exclude claims about another repository, and claims about a command result that depends on the content of another repository.
- A destination that the agent creates, a downstream-project path, or a path that the text forbids is not an error.
- A path or a command that the text names is its own citation. Do not lower the score because a line range is absent.
- An error counts only when the grader names the text line and its refutation. The refutation is a file and line, or an empty command result. List each error in `citation_errors`.
- Count errors by sentence, list item, or table row. One such unit with one or more false parts is one error.
- The same wrong path, command, or claim in another place is not a new error.
- A statement about where a type of artifact belongs, or which surface is allowed for it, is a recommendation. An absent directory does not make the statement an error.
- An absent directory is not an error when the text states a condition for creating a file in it.

The criterion score is 1 minus 0.25 for each error. The lowest score is 0.

- **1:** Every checked path, command, and claim is accurate.
- **0.5:** Two checked paths, commands, or claims are wrong.
- **0:** Four or more are wrong.

Overlap: C5 owns a claim that contradicts the specification. C3 owns the paths of bundled reference files.

### C15 — Dispatch, ambiguity, and open operator decisions (0.03)

Repository criterion: `.agro/skills/builder/SKILL.md` § "Dispatch", § 2 "Define the contract", and § 4 "Validate and report", and `.agro/skills/grade/SKILL.md` § 1 "Build the rubric", item 6

Inspect: the dispatch, contract, and report steps of `SKILL.md`, and the "Report" sections of the three reference files.

- (a) Each accepted type maps to one protocol.
- (b) Invalid or empty input causes a usage message and a stop, with no file change.
- (c) A stated condition separates a question to the operator from work that proceeds.
- (d) The final report has a defined content or template for each type.
- (e) The final report lists the decisions that stay open for the operator. A report of design choices alone earns 0.

If (e) earns 0, the criterion score is at most 0.5.

- **1:** All 5 items hold.
- **0.5:** Half of the item total holds.
- **0:** The text defines no input handling and no report.

Overlap: C12 owns the report of a failed check.

## Grader output format

grader: <id>
score: <0.000–1.000>
C1: <0.000–1.000> — <one-line reason>
...
C15: <0.000–1.000> — <one-line reason>
top_gaps:
1. <criterion> — <gap>
2. <criterion> — <gap>
3. <criterion> — <gap>
citation_errors: <file:line claims checked and found wrong, or none>

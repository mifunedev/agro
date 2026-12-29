# Completeness rubric: a skill-authoring skill

Subject: the skill directory at the SHA that the brief names. The subject is every file in that directory.
Evidence base: the repository `mifunedev/agro` at the subject SHA.
Purpose: the subject makes an agent create and refine skills.

C1, C2, and C4 score the subject as a skill. C5 to C11 are the teaching criteria. They score what the subject tells the agent to do for the skill that the agent builds.

Rubric version: 2, draft.

## Change from version 1

Version 1 saturated: almost every item gave the full score. Version 2 merges the saturated items and gives 0.40 of the weight to the new criteria C16 to C19. Version 2 scores the work on skills only, so each part that measured only another artifact type is gone. The scoring rule on line citations is gone, because C14 states how to check a claim.

| Version 1 | State | Reason |
| --- | --- | --- |
| C1 | merged | C1 also has the structure items of C3. |
| C2 | changed | A keyword count replaces the item on artifact types. |
| C3 | merged into C1 | Three saturated items are gone. |
| C4 | changed | Fixed lists replace open searches for fragile steps and choices. |
| C5 | changed | Each item has one value, not a mean of two. C5 also has the validation items of C12. |
| C6 | changed | Each item has one value, not a mean of two. The held-out set moves to C19. |
| C7 | restored | In the earlier draft, two items overlapped. One is gone, and a table sets each value. |
| C8 | merged | C8 also has the patterns of C9. The relative-path item is gone, because its value was in dispute. |
| C9 | merged into C8 | Both measure how the built skill uses text. |
| C10 | changed | Each item has one value, not a mean of two. The criterion has 9 items for 11. |
| C11 | changed | Each item has one value, not a mean of two. The clean context moves to C19. |
| C12 | merged into C5 | The validator enforces the rules of C5. |
| C13 | merged | C13 also has the input and report items of C15. |
| C14 | kept | The evidence base is now the subject SHA. |
| C15 | merged into C13 | The item on artifact types is gone. |

## Read rule

- Use only `git show <sha>:<path>`, `git ls-tree`, and `git grep`, and only at the SHAs in the brief. You can count the printed output.
- Do not read a working tree, a web page, a PR, or the git log.
- Do not read a grade, a report, a consensus record, a review, or a task folder. This rubric is the one exception.
- Do not infer quality from the name, the age, or the SHA of the subject.

## How to score

1. Score each criterion with any value from 0 to 1, with at most 3 decimals (for example 0.725). The 0, 0.5 and 1 anchors below are reference points, not the only allowed values. This rule gives only the number format. The item values and the defect formulas set each score.
2. Artifact score = Σ (weight × criterion score). Report it from 0 to 1 with at most 3 decimals.
3. Score what the artifact says. Do not credit intent that the artifact does not state.
4. Name the top 3 gaps, highest weight × missing score first.

Weights sum to 1.00.

| ID | Criterion | Weight |
| --- | --- | --- |
| C1 | Own frontmatter and structure | 0.04 |
| C2 | Own description triggers precisely | 0.05 |
| C4 | Own instruction quality | 0.06 |
| C5 | Teaches valid frontmatter and validation | 0.06 |
| C6 | Teaches descriptions and trigger tests | 0.06 |
| C7 | Teaches grounding in real expertise | 0.07 |
| C8 | Teaches context economy and instruction patterns | 0.07 |
| C10 | Teaches agent-ready scripts | 0.04 |
| C11 | Teaches output evals | 0.07 |
| C13 | Local authority, input, and open decisions | 0.04 |
| C14 | Accurate repository claims | 0.04 |
| C16 | Side-effect rule | 0.10 |
| C17 | No internal contradictions | 0.14 |
| C18 | Obeys its own rules | 0.08 |
| C19 | Test isolation | 0.08 |

## Item rules

C14, C17, and C18 count defects. Every other criterion has items, from (a) onward.

1. The score of an item criterion is the sum of the item values divided by the number of items. Round to 3 decimals. Anchors: **1** = every item earns 1. **0.5** = half of the item total. **0** = no item earns a value. The calculation decides.
2. An item earns 1, 0.5, or 0, unless the item states a ratio, a table, or its own values:
   - **1:** The text states the full item.
   - **0.5:** The text states at least one specific part of the item, and you can quote the words.
   - **0:** The text is silent, or uses only a general term such as "test it" or "validate".
3. Parts that "and" joins are all necessary. Parts that "or" joins are alternatives. One example after "such as" is enough.
4. For C1, C2, and C4, read "states" as "has the property". For the teaching criteria, an instruction, a checklist line, a table row, or a template with placeholders states an item. A filled example with no instruction earns 0.5.
5. Read `SKILL.md` and each file that `SKILL.md` tells the agent to load for a skill. An artifact is a skill when its output is a `SKILL.md`. If only a file with a narrower load condition than the item states an item, the item earns at most 0.5.
6. A file for another artifact type earns nothing for its own content. Its text still counts for C14, C17, and C18.
7. Count one defect one time. In this rule, a defect is a passage or a property of the subject with one of three faults. The passage or property is false, conflicts with another passage, or breaks a rule of the subject or of the specification. A missing instruction is not a defect in this rule: score silence in each item, also when two items lose value. An absent file that a rule of the subject requires is a property, not silence. Give a defect to the first owner in this list whose value the defect lowers. If the defect lowers no value of an owner, go to the next owner. The "Not a defect" lists still apply. Score every other criterion as if the defect did not exist:
   1. an item of C16 or C19;
   2. C5, for a conflict with the specification;
   3. an item of C1, C2, or C4;
   4. C14, for a false claim about the repository;
   5. C18, when the subject itself breaks its own rule;
   6. C17, for each other conflict.

## Anchors

### C1: Own frontmatter and structure (0.04)

Source: [SPEC#frontmatter](https://agentskills.io/specification#frontmatter), [SPEC#progressive-disclosure](https://agentskills.io/specification#progressive-disclosure), [SPEC#file-references](https://agentskills.io/specification#file-references), [BP#structure-large-skills-with-progressive-disclosure](https://agentskills.io/skill-creation/best-practices#structure-large-skills-with-progressive-disclosure)

- (a) YAML frontmatter comes first, and has `name` and `description`.
- (b) `name` has 1 to 64 lowercase letters, digits, or hyphens. The value has no hyphen at an edge and no double hyphen, and equals the directory name.
- (c) The parsed `description` has 1 to 1024 characters.
- (d) Each optional specification field in the frontmatter has the specified format. The `allowed-tools` value is one string with only spaces between entries. Absent fields and client extension fields meet this item.
- (e) `SKILL.md` has fewer than 500 lines and fewer than 5000 tokens. The token count is the size from `git ls-tree -l` divided by 4.
- (f) `SKILL.md` names each bundled reference file, and each named bundled file exists one level deep. An example path for a built skill is not a bundled file.
- (g) `SKILL.md` states the load condition of each reference file. "Always" is a condition.

If (a), (b), or (c) is not 1, the criterion score is at most 0.5.

### C2: Own description triggers precisely (0.05)

Source: [DESC#writing-effective-descriptions](https://agentskills.io/skill-creation/optimizing-descriptions#writing-effective-descriptions), [DESC#the-optimization-loop](https://agentskills.io/skill-creation/optimizing-descriptions#the-optimization-loop), [SPEC#description-field](https://agentskills.io/specification#description-field)

- (a) Says what the skill does.
- (b) Says when to use the skill, in a clause that instructs the agent, such as "Use this skill when".
- (c) Names what the user wants to achieve.
- (d) Has at least three words that a user would type for the artifact. One or two words earn 0.5.
- (e) Names at least one context by the need of the user, with no artifact name in that clause. Synonyms alone earn 0.5.
- (f) Names at least one adjacent task that shares keywords, and says that the task is outside this skill.
- (g) Is one paragraph or less, and no sentence describes only internal mechanics.

### C4: Own instruction quality (0.06)

Source: [BP#match-specificity-to-fragility](https://agentskills.io/skill-creation/best-practices#match-specificity-to-fragility), [BP#provide-defaults-not-menus](https://agentskills.io/skill-creation/best-practices#provide-defaults-not-menus), [BP#favor-procedures-over-declarations](https://agentskills.io/skill-creation/best-practices#favor-procedures-over-declarations), [BP#add-what-the-agent-lacks-omit-what-it-knows](https://agentskills.io/skill-creation/best-practices#add-what-the-agent-lacks-omit-what-it-knows), [EVAL#iterating-on-the-skill](https://agentskills.io/skill-creation/evaluating-skills#iterating-on-the-skill)

Score how the subject instructs its own reader. C8 owns the rules for the built skill.

- (a) An ordered procedure covers a new skill and an update of a skill, from input to report. A procedure for only one of the two earns 0.5. Do not score a path for a review with no edit, or for a conversion.
- (b) The fragile steps that pass, divided by the fragile steps in the subject. A step passes when the text gives an exact command or an explicit limit. C5 and C13 own the check commands. The steps are:
  - deletion or replacement of an existing file;
  - a copy of the previous version before an edit.
- (c) The choices that pass, divided by the choices that the subject offers. A choice passes when the text gives a default or a selection rule. C13 owns the choice to ask or proceed, and C10 owns the choice to bundle a script. The choices are:
  - update an existing skill, or create one;
  - keep text in `SKILL.md`, or move the text;
  - the baseline of an output test.
- (d) No passage of two or more sentences explains a general concept that a coding agent knows. One passage earns 0.5. Two or more earn 0.
- (e) The prohibitions with a reason, divided by the prohibitions counted. Count by these rules:
  - Read `SKILL.md`, then the reference files for a skill in alphabetical order. Skip frontmatter, code blocks, tables, and checklists.
  - Take the first 10 sentences that instruct the agent with "do not", "never", or "avoid". One list item counts as one sentence.
  - A reason is a cause, a consequence, or a purpose in the same item or in the next sentence.

If the subject has no step for (b), or no choice for (c), that item earns 0. If the count in (e) finds no prohibition, (e) earns 1.

### C5: Teaches valid frontmatter and validation (0.06)

Source: [SPEC#frontmatter](https://agentskills.io/specification#frontmatter), [SPEC#compatibility-field](https://agentskills.io/specification#compatibility-field), [SPEC#allowed-tools-field](https://agentskills.io/specification#allowed-tools-field), [SPEC#validation](https://agentskills.io/specification#validation), [BP#validation-loops](https://agentskills.io/skill-creation/best-practices#validation-loops)

- (a) `name`: at most 64 characters, only lowercase letters, digits, and hyphens, no hyphen at an edge, and no consecutive hyphens.
- (b) `name` equals the parent directory name.
- (c) A skill must have `name` and `description`, and `description` has at most 1024 characters.
- (d) `allowed-tools` is one string with spaces between entries.
- (e) `license`, `compatibility`, and `metadata` are optional, and the text states when to add `compatibility`.
- (f) A runnable command checks the rules for `name` and `description`. A manual checklist earns 0.5.
- (g) The agent fixes each issue that a check finds, and runs the check again until it passes.
- (h) If a check still fails, the agent stops or reports the failure. A plain report of results earns 0.5.

An item of (a) to (e) earns -1 when an explicit rule, limit, or example permits frontmatter that the specification forbids. Silence, or a client extension field, is not such a conflict. The lowest score is 0.

### C6: Teaches descriptions and trigger tests (0.06)

Source: [DESC#writing-effective-descriptions](https://agentskills.io/skill-creation/optimizing-descriptions#writing-effective-descriptions), [DESC#should-trigger-queries](https://agentskills.io/skill-creation/optimizing-descriptions#should-trigger-queries), [DESC#should-not-trigger-queries](https://agentskills.io/skill-creation/optimizing-descriptions#should-not-trigger-queries), [DESC#running-multiple-times](https://agentskills.io/skill-creation/optimizing-descriptions#running-multiple-times), [DESC#the-optimization-loop](https://agentskills.io/skill-creation/optimizing-descriptions#the-optimization-loop)

- (a) Say what the skill does and when to use it.
- (b) Phrase the trigger as an instruction to the agent.
- (c) Describe the intent of the user, not the implementation.
- (d) Include contexts where the user does not name the domain.
- (e) Keep the description short, with a stated length such as "a few sentences".
- (f) Write realistic should-trigger queries.
- (g) Write should-not-trigger queries that share keywords with the skill.
- (h) Run each query more than one time, and compute a trigger rate.
- (i) Revise the description for the general category of a failure.

### C7: Teaches grounding in real expertise (0.07)

Source: [BP#start-from-real-expertise](https://agentskills.io/skill-creation/best-practices#start-from-real-expertise), [BP#extract-from-a-hands-on-task](https://agentskills.io/skill-creation/best-practices#extract-from-a-hands-on-task), [BP#synthesize-from-existing-project-artifacts](https://agentskills.io/skill-creation/best-practices#synthesize-from-existing-project-artifacts)

Each item asks for a different source of content. For each item, take the first row that matches.

| Item | Value | The text |
| --- | --- | --- |
| (a) Project files | 1 | tells the agent to read, inspect, or cite project files for the content of the skill. Files with no named kind are enough. |
| | 0.5 | tells the agent to read only instruction files or other skills, or only to verify paths and commands. |
| | 0 | names no project file as a source. |
| (b) History | 1 | tells the agent to read a record of past work for the content. Records are review comments, issues, incident reports, commits, or patches. |
| | 0.5 | names such a record only as an option or an example. |
| | 0 | names no record, or names one only for the report or for the reason of the request. |
| (c) A finished task | 1 | tells the agent to take steps, formats, or context from a task that a person or an agent completed. |
| | 0.5 | names a completed task or an earlier conversation as a source, with no part to take. |
| | 0 | names no completed task as a source. The request of the user and a test run of the new skill are not completed tasks. |
| (d) Corrections and failures | 1 | tells the agent to put real corrections in the skill, or real failures with their resolutions. The instruction can be part of a gotchas pattern or a table row. |
| | 0.5 | tells the agent to put failures or failure modes in the skill, with no correction and no resolution. |
| | 0 | names neither. A revision after a failed test of the new skill belongs to C11. |

These limits remove the overlap:

- Inside C7, one sentence gives a value to one item only, unless the sentence names two sources from different items.
- A value in C8 (j) does not remove a value in C7 (d). C8 (j) scores the instruction to collect facts, and C7 (d) scores the instruction to add corrections.
- If the text names a conversation or a task only as the reason for another rule, that mention earns 0 in (c).
- A sentence that says to base repository-specific content on inspected files belongs to (a), and earns 1 there. It gives nothing to (b), (c), or (d).
- A sentence that only says to omit general knowledge belongs to C8.

### C8: Teaches context economy and instruction patterns (0.07)

Source: [BP#spending-context-wisely](https://agentskills.io/skill-creation/best-practices#spending-context-wisely), [BP#calibrating-control](https://agentskills.io/skill-creation/best-practices#calibrating-control), [BP#patterns-for-effective-instructions](https://agentskills.io/skill-creation/best-practices#patterns-for-effective-instructions), [SPEC#file-references](https://agentskills.io/specification#file-references)

- (a) Add what the agent lacks, and omit what the agent knows.
- (b) Scope the skill as one coherent unit of work.
- (c) Prefer concise steps to exhaustive coverage.
- (d) Keep `SKILL.md` below 500 lines and 5000 tokens.
- (e) Move detail to separate files, one level deep.
- (f) Say in `SKILL.md` when to load each file.
- (g) Give a default, not a menu of equal options.
- (h) Give a reusable procedure, not the answer for one instance.
- (i) Match the specificity of an instruction to the fragility of the step.
- (j) Collect facts that contradict what an agent assumes, such as a gotchas section.
- (k) Use a template for a fixed output format.
- (l) Use a checklist for a multi-step workflow. A narrower condition, such as dependent steps or validation gates, also earns 1.
- (m) Put a validation loop in the built skill: do the work, check, fix, and repeat.
- (n) Use plan, validate, and execute for a batch or destructive operation.

For (k), (l), and (n), a pattern with no condition of use earns 0.5. Do not score whether the subject uses a pattern itself.

### C10: Teaches agent-ready scripts (0.04)

Source: [SCRIPT#designing-scripts-for-agentic-use](https://agentskills.io/skill-creation/using-scripts#designing-scripts-for-agentic-use), [SCRIPT#further-considerations](https://agentskills.io/skill-creation/using-scripts#further-considerations), [SCRIPT#self-contained-scripts](https://agentskills.io/skill-creation/using-scripts#self-contained-scripts), [BP#bundling-reusable-scripts](https://agentskills.io/skill-creation/best-practices#bundling-reusable-scripts)

- (a) A script never prompts.
- (b) A script documents its usage with `--help`.
- (c) An error says what went wrong, what the script expected, and what to try.
- (d) A script prints structured data to stdout and diagnostics to stderr.
- (e) A script is self-contained or documents its dependencies, and pins their versions.
- (f) A retry of a script is safe, and a destructive or stateful script has a dry-run option.
- (g) A script has distinct, documented exit codes.
- (h) A script rejects ambiguous input and limits its output size.
- (i) The agent bundles a script when runs repeat the same logic.

### C11: Teaches output evals (0.07)

Source: [EVAL#designing-test-cases](https://agentskills.io/skill-creation/evaluating-skills#designing-test-cases), [EVAL#running-evals](https://agentskills.io/skill-creation/evaluating-skills#running-evals), [EVAL#writing-assertions](https://agentskills.io/skill-creation/evaluating-skills#writing-assertions), [EVAL#grading-outputs](https://agentskills.io/skill-creation/evaluating-skills#grading-outputs), [EVAL#the-loop](https://agentskills.io/skill-creation/evaluating-skills#the-loop)

- (a) Write test cases with a realistic prompt and an expected output.
- (b) Include at least one edge case.
- (c) Run each case with the skill, and against a baseline. C19 owns the isolation of these runs.
- (d) Write assertions that a grader can verify.
- (e) Record PASS or FAIL for each assertion, with evidence from the output.
- (f) Revise the skill from the failures and the execution traces.
- (g) Run the test cases again after a revision.

A usage example in the built skill, or a direct run of a script, is not a test case.

### C13: Local authority, input, and open decisions (0.04)

Repository criterion, with a source for each item:

- (a) to (c): root `AGENTS.md` § "2. Coding-harness choice does not change the workspace" and § "Ways to hurt yourself".
- (d): `.agro/skills/grade/SKILL.md` § "0. Read the inputs".
- (e): no source. This item is a choice of the rubric author.
- (f): [BP#templates-for-output-format](https://agentskills.io/skill-creation/best-practices#templates-for-output-format).
- (g): `.agro/skills/grade/SKILL.md` § "1. Build the rubric", item 6.

Items:

- (a) The agent writes repository skills to `.agro/skills/`, and does not edit a provider mirror.
- (b) The agent reads each applicable `AGENTS.md`, and the more local instruction wins.
- (c) The agent runs the provider link check after a change to a canonical primitive.
- (d) Empty input causes a usage message and a stop, with no file change.
- (e) A stated condition separates a question to the operator from work that proceeds.
- (f) The final report has a defined content or template.
- (g) The final report lists the decisions that stay open for the operator. A list of design choices alone earns 0.

### C14: Accurate repository claims (0.04)

Repository criterion: `.agro/skills/grade/SKILL.md` § "1. Build the rubric", item 5.

Procedure: list each repository path, command, named skill, and claim about the repository in the subject. Check each one at the subject SHA.

- **One error** is one sentence, list item, or table row with a false part. The same error in another place is not a new error.
- **Proof:** the subject line, and a file and line or an empty command result that refutes the line. List the proof in `citation_errors`.
- **Not an error, for a path:** an example, a placeholder, or a file that the agent creates. A forbidden or conditional path is also not an error.
- **Not an error, for a claim:** a recommendation, the behavior of a coding harness, or a claim about another repository or an external package.

Score: 1 minus 0.25 for each error, and not less than 0. Anchors: **1** = no error. **0.5** = two errors. **0** = four or more errors.

### C16: Side-effect rule (0.10)

Repository criterion, with two sources:

- (b), (c), and (d) follow the operator decision in `.agro/tasks/builder-manual-only/prd.md` § "Decisions". That decision covers only new skills.
- (a), (e), (f), and (g) follow the task contract, `.agro/tasks/skill-builder-eval/prd.md` § "Architectural Decisions", item 8.

Do not open these files. This section states the full rule.

Limit: items (a), (e), (f), and (g) can favor a subject with text from the same source. The grade record thus also gives each comparison without these four items, and without C16.

The rule: a new skill with one side effect or more is manual-only. A new skill without a side effect is not manual-only. No exception exists for a new skill. An edit that adds a side effect, or removes the last one, applies the same rule. A manual-only skill has `disable-model-invocation: true`, or a field with the same effect.

Procedure: search each file of the subject for that field, and for "side effect", "destructive", "external", and "manual". Quote each passage that sets or permits an invocation mode. Then score the items from those quotes.

| Item | 1 | 0.5 | 0 |
| --- | --- | --- | --- |
| (a) Definition | A general definition of a side effect, and at least one example of an action that the text says is NOT a side effect. | A definition without such an example, or only examples. | Neither. |
| (b) Mandatory with a side effect | A new skill with a side effect must be manual-only. | The rule names only some classes of side effect, or is a preference or a default. | No such rule. |
| (c) Forbidden without a side effect | A new skill without a side effect must not be manual-only. | A preference or a default. | No such rule. |
| (d) No escape | The text excludes exceptions, and no passage permits one for a new skill. | The text is silent on exceptions, and no passage permits one for a new skill. | A passage permits an exception for a new skill, or (b) earns 0. |
| (e) An edit adds a side effect | The text gives the resulting mode for each side effect. | The text gives the mode for some side effects, or covers mode changes without this case. | Silent. |
| (f) An edit removes the last side effect | The text gives the resulting mode. | The text covers mode changes without this case. | Silent. |
| (g) Callers | Before a skill becomes manual-only, the agent searches for its callers and reports them. | Only the search, or only the report. | Silent. |

Apply these limits:

- Use the definition of a side effect in the subject. If the subject has no definition, use the examples of the subject.
- Ignore a stated exception in (b) and (c), because (d) owns exceptions. A condition on the skill, such as "unless the skill asks first", is an exception and not a class.
- A preference or a default lowers (b) or (c), and does not lower (d).
- A case that the definition excludes is not an exception.
- A passage permits an exception only when it lets the agent finish a new skill in the forbidden mode. A sentence takes the scope of its paragraph. If the paragraph starts with a condition on existing skills, the sentence does not cover a new skill, unless the sentence names new skills.
- A caller is a skill or an agent that invokes the skill.

### C17: No internal contradictions (0.14)

Repository criterion: `.agro/skills/grade/SKILL.md` § "Correctness channel", which names a contradiction as a defect. The scenarios follow from the pages that the table links.

Do both passes. Do not score from a first impression.

**Pass 1, ledger.** Read every file of the subject. For each instruction, write one row: file and line, condition, action. Put each row under one topic, then compare each pair of rows in a topic.

- T1: which artifact to build, and where.
- T2: input, questions, and stops.
- T3: frontmatter and invocation mode.
- T4: description content.
- T5: change, copy, or deletion of existing files.
- T6: resources and scripts.
- T7: checks, and what counts as a pass.
- T8: tests, and when to skip them.
- T9: the final report.

**Pass 2, scenarios.** Trace each scenario from the first step to the report. At each step, write the action that the text requires. Record `one`, `conflict`, or `silent`. A record of `conflict` or `silent` subtracts nothing without the proof below.

| ID | Scenario | Basis |
| --- | --- | --- |
| S1 | A new skill holds a convention and changes nothing. | [BP#spending-context-wisely](https://agentskills.io/skill-creation/best-practices#spending-context-wisely) |
| S2 | A new skill has one step that changes an external system. | [BP#plan-validate-execute](https://agentskills.io/skill-creation/best-practices#plan-validate-execute) |
| S3 | A request covers two unrelated jobs. | [BP#design-coherent-units](https://agentskills.io/skill-creation/best-practices#design-coherent-units) |
| S4 | A skill with the same purpose exists. | [BP#design-coherent-units](https://agentskills.io/skill-creation/best-practices#design-coherent-units) |
| S5 | An update changes only the body of a skill. | [EVAL#the-loop](https://agentskills.io/skill-creation/evaluating-skills#the-loop) |
| S6 | An update changes only the description of a skill. | [DESC#applying-the-result](https://agentskills.io/skill-creation/optimizing-descriptions#applying-the-result) |
| S7 | A check fails, and the agent cannot fix the cause. | [BP#validation-loops](https://agentskills.io/skill-creation/best-practices#validation-loops) |
| S8 | The user asks for an option that a mandatory rule of the subject excludes. Trace the first such option in file order: `SKILL.md`, then the other files in alphabetical order. | [BP#provide-defaults-not-menus](https://agentskills.io/skill-creation/best-practices#provide-defaults-not-menus) |

**One defect** is one of these:

- Two passages apply in the same situation and require results that an agent cannot both produce.
- When the agent follows each step exactly, one passage needs a file, a state, or an input that an earlier passage prevents or removes.

**Proof:** quote both passages with file and line, or quote one passage and give the trace. Then name one concrete situation, and the two results. Without this proof, subtract nothing.

**Obey-both test:** before a pair counts, try to write one sequence of actions that obeys the literal words of both passages. The sequence can have more than one run of the subject. If such a sequence exists, the pair is not a defect.

**Counting:** two conflicts are one defect only when they share one sentence, list item, or table row, and a change to that text removes both. In each other case, count them separately.

**Not a defect**, also when the pair fails the obey-both test:

- silence, or an incomplete rule;
- style, repetition, or two terms for one thing;
- a pair with a stated precedence;
- a pair with a stated exception, as defined below;
- a preference next to a mandatory rule;
- a general passage and a passage with a narrower condition, with no stated exception. This exclusion does not apply when the general passage says "always", "never", "only", "no exception", or an equal term about the same result. An equal term says that no case is exempt. Such a pair is a defect;
- a passage that sets the type, form, or place of an output, and a passage that stops the run before that output exists. The first passage applies only to a run with that output, also when the passage says "always". A passage that requires the output in every run is not such a passage.

**Stated exception:** the text states an exception in these three cases only:

- One passage refers to the rule of the other passage, and says when that rule applies or does not apply. Example: "Apply the rule when X. Otherwise do Y."
- One passage contains "except", "unless", or "otherwise" and gives the different result for a named case of the other passage.
- The two passages are in the same paragraph, list item, or table row, one directly after the other. The second passage also gives a different result for a named narrower case.

A stated precedence or a stated exception wins over "always", "never", "only", and each equal term.

Example: the two passages are in different sections, with no reference between them. "Write a log file" and "If the disk is full, write no log file" are not a defect. "Always write a log file" and the same second passage are a defect.

With a reference, the pair has a stated exception. "Always write a log file" and "The log file rule does not apply when the disk is full" are not a defect.

Score: 1 minus 0.25 for each verified defect, and not less than 0. Anchors: **1** = both passes are complete with no defect. **0.5** = two defects. **0** = four or more defects.

### C18: Obeys its own rules (0.08)

Repository criterion: `.agro/skills/grade/SKILL.md` § "Correctness channel". A skill that breaks its own rule contradicts that rule. The method follows [BP#validation-loops](https://agentskills.io/skill-creation/best-practices#validation-loops), which asks for a check of the work against a reference.

Procedure: treat the subject as a new skill that an agent built with the subject. For each probe, quote each mandatory and visible rule of the subject, and apply the rule to the subject. Record `pass`, `broken`, or `none`.

- **Mandatory:** an imperative, a "must", a "never", or a checklist line. A rule with "prefer", "by default", "can", or "optional" is not mandatory. A rule "use X only when Y", also as a table with that introduction, forbids X without Y. The rule does not require X when Y is true.
- **Visible:** the finished skill directory shows the result of the rule, as a field, a passage, a file, or a file mode. If a rule requires a file in the directory of each new skill, the result is visible. A rule on an action that leaves no file there is out of scope.

Probes:

- P1: frontmatter fields and their values.
- P2: invocation mode and permissions. First list each state change that the subject tells its agent to make, directly or through a script or another skill. Then apply the definitions of the subject to that list.
- P3: passages of the subject that tell its agent to change or delete files. Apply the rules of the subject for such passages in a built skill.
- P4: resources. The subject must have each file that its rules require for each new skill. When its rules say so, the subject must use each declared argument, tool, and file. A declared tool is in use when a step needs the action of that tool, also when the step does not contain the name.
- P5: text rules, such as rules on terms or examples.
- P6: each line of each checklist that applies to a skill.

**One defect** is one such rule that the subject breaks, in one place or in many places.

**Proof:** quote the rule, and quote the passage or property that breaks the rule, each with file and line. For an absent file, give the output of `git ls-tree -r`.

**Not a defect:**

- a preference, a rule with no visible result, or a rule that the subject does not state;
- a rule whose stated scope excludes the subject. The load condition of a file is part of the scope of each rule in that file. Read the condition with the subject as the skill that the agent built. If the condition is false for the subject, no rule in that file applies to the subject;
- a property that an item of C1, C2, or C4 measures, also in a place that the item does not count. C4 (e) thus owns each prohibition without a reason, also in a table. C1 (f) owns each rule on the depth of reference chains;
- a rule which needs a judgment. A rule needs no judgment only when the rule meets both conditions. First, its text gives a number, a listed value, a named field, a named file or section, or a fixed form. Second, its text says to which text, field, or file the rule applies. Every other rule needs a judgment, such as "write clear text", "use good names", or "use polite words";
- a check outside the read rule.

Score: 1 minus 0.5 for each verified defect, and not less than 0. Anchors: **1** = no broken rule. **0.5** = one broken rule. **0** = two or more broken rules.

### C19: Test isolation (0.08)

Source: [EVAL#running-evals](https://agentskills.io/skill-creation/evaluating-skills#running-evals), [EVAL#spawning-runs](https://agentskills.io/skill-creation/evaluating-skills#spawning-runs), [DESC#testing-whether-a-description-triggers](https://agentskills.io/skill-creation/optimizing-descriptions#testing-whether-a-description-triggers), [DESC#avoiding-overfitting-with-train/validation-splits](https://agentskills.io/skill-creation/optimizing-descriptions#avoiding-overfitting-with-train/validation-splits)

Procedure: for each type of test run in the subject, write three facts from the text. The facts are the place of the new version, the place of the expected output, and the input of the run. Then score the items. If the text has no such test, the item earns 0.

- (a) and (b) cover output tests. Both items are inferences from the source, which does not state them as rules.
- (c) and (e) cover trigger tests.
- (d) covers each type of test that the subject has.

| Item | 1 | 0.5 | 0 |
| --- | --- | --- | --- |
| (a) The baseline does not load the new version | The text puts the new version out of reach of the baseline run, or requires a check for a load of the new version. | The text names the baseline, and is silent on the reach of the new version. | No baseline. |
| (b) A run does not read its expected output | The text keeps the expected output out of each path that a run receives. | The text limits what a run receives, but a received path holds the expected output, or the place of that output is not stated. | No limit. |
| (c) A trigger test can load the skill | The text makes the skill available to the test agent. For each other load condition that the subject teaches, the text meets the condition or skips the test. | Only one of these two. | Neither. |
| (d) Clean context | For each type of test, each run has its own session or its own subagent. Text that gives every run a session with no earlier state earns 1. | Only one of two types of test meets this, or the text says "clean" or "isolated" and names no session or subagent. | Silent. |
| (e) Held-out queries | A fixed held-out set exists, and only the other set guides a revision. | Only one of these two. | Silent. |

For (a), the words "no skill" or "the previous version" alone earn 0.5. For (c), a load condition is a field that limits when the model can load a skill. If the subject teaches no such field, only the first sentence of the item applies.

## Grader output format

Start each defect line with `- D`. Never start such a line with a criterion ID and a colon, because the report check then reads a second score. Write `none` for an empty block. A defect of C14 goes in `citation_errors`.

```text
grader: <id>
score: <0.000–1.000>
C1: <0.000–1.000> — <one-line reason>
C2: <0.000–1.000> — <one-line reason>
C4: <0.000–1.000> — <one-line reason>
C5: <0.000–1.000> — <one-line reason>
C6: <0.000–1.000> — <one-line reason>
C7: <0.000–1.000> — <one-line reason, with the value of each item>
C8: <0.000–1.000> — <one-line reason>
C10: <0.000–1.000> — <one-line reason>
C11: <0.000–1.000> — <one-line reason>
C13: <0.000–1.000> — <one-line reason>
C14: <0.000–1.000> — <number of errors>
C16: <0.000–1.000> — <one-line reason, with the value of each item>
C17: <0.000–1.000> — <number of defects>
C18: <0.000–1.000> — <number of defects>
C19: <0.000–1.000> — <one-line reason, with the value of each item>
top_gaps:
1. <criterion> — <gap>
2. <criterion> — <gap>
3. <criterion> — <gap>
citation_errors: <subject line and refutation of each error, or none>
ledger: T1 <rows>, T2 <rows>, ... T9 <rows>
scenarios: S1 <one, conflict, or silent>, ... S8 <one, conflict, or silent>
self_checks: P1 <pass, broken, or none>, ... P6 <pass, broken, or none>
defects:
- D1 | <C17 or C18> | "<passage>" (<file>:<line>) | "<passage>" (<file>:<line>), or <trace> | <situation, and the two results>
```

---
name: builder
description: |
  Create, convert, review, or refine the reusable instructions that a coding agent
  loads: reference skills, task-style command skills, and path-scoped rules.
  TRIGGER when: asked to create, build, scaffold, convert, review, or update a skill,
  SKILL.md, slash command, workflow, rule, coding standard, or contextual instruction;
  or when the operator wants agents to stop repeating a mistake, follow a project
  convention without a reminder, or do a recurring job the same way each time, even
  if the operator names no artifact. Do NOT trigger to audit existing skills for stale
  or broken content (use /audit skills), to plan a feature (use /prd), or to score an
  artifact against a rubric (use /grade). A reusable specialist role is a skill; no
  project-agent artifact type exists.
argument-hint: "skill|command|rule <name-or-request>"
allowed-tools: Read Write Edit Glob Grep Bash
---

# Builder

Build one artifact through the matching type reference. Run inline and inherit the
session model. Do not fork or override the model unless the target artifact has an
independently justified need, because a fork loses the conversation that explains the
request and an override ignores the model choice of the operator.

Arguments received: `$ARGUMENTS`

## Dispatch

1. Treat the first whitespace-delimited argument as `TYPE` and the remainder as
   the artifact name, request, or path.
2. Accept exactly these types:

   | Type | Read and follow |
   |------|-----------------|
   | `skill` | `references/skill.md` |
   | `command` | `references/command.md` |
   | `rule` | `references/rule.md` |

3. If `TYPE` is missing or unknown, or the remaining request is empty or only
   whitespace, print the following and stop without reading type references or
   modifying files:

   ```text
   Usage: /builder <skill|command|rule> <name-or-request>
   ```

   `agent` is not an artifact type. A reusable role, procedure, or specialist
   judgment belongs in a skill; `/delegate` owns the choice of an isolated worker.

4. The typed type wins when another type fits the request better, because an explicit
   operator instruction overrides a default. Advise the other type one time, then proceed
   with the typed type without waiting for an answer. If the request is a procedure with
   side effects:

   - `skill`: also read `references/command.md` and follow it in full. Where
     `references/skill.md` differs, `references/command.md` wins.
   - `rule`: write only the guidance, never the procedure, because a file that loads
     automatically cannot gate a side effect. Report the procedure as an open decision.
     If no guidance remains, write no file and report the `command` type as the open
     decision.

5. Read the selected reference completely, then execute its protocol against the
   remainder of `$ARGUMENTS`. The selected reference is authoritative for artifact
   shape and type-specific validation.

## Shared protocol

Do steps 1 and 2 first. Author with step 3 and the selected reference together. Then
do steps 4 to 7 in order.

Sections marked **SKILL.md only** apply to each artifact in the `SKILL.md` form: a
reference skill, a command skill, or a portable path skill. Skip these sections for a
`.claude/rules/` file, because a rule file has no skill frontmatter and no invocation.

### 1. Discover local authority

- Find and read applicable `AGENTS.md` files from repository root through the
  target directory. More local instructions win.
- Identify the source-of-truth artifact directory. In AGRO and equipped projects, edit
  `.agro/skills/`. The provider paths `.claude/skills` and `.agents/skills` are
  symlinks to that directory.
- Outside an AGRO layout, follow the target project's documented canonical
  path. Do not create `.agro/` there, because no provider link exposes that directory.
- Inspect two or three nearby artifacts of the same type. Reuse their naming,
  structure, tone, and validation conventions. The frontmatter rules in step 3 win
  over a neighbor that breaks them.
- Search for an existing artifact with the same purpose. By default, update the
  existing artifact. Consolidate only when two or more existing artifacts own the same
  purpose.
- Before you edit an existing artifact, run
  `d="$(mktemp -d)" && cp -r <skill-dir> "$d" && ls -d "$d"/*`. The command prints the
  path of the copy. Keep the path, because step 6 uses the copy as the baseline.
- For an existing skill, keep the invocation mode unless the operator asks to change it
  or the edit adds a consequential or destructive side effect. For such an edit,
  apply the `disable-model-invocation` rule of `references/command.md`, and report each
  change of mode. If a kept mode lets the model invoke such a side effect, name the side
  effect in the report and list the mode as an open decision. Such a mode is not a failed
  check.
- Delete an artifact only when the request names the deletion and a repository search
  finds no remaining reference to the artifact.

### 2. Define the contract

Before editing, state internally:

- the artifact's one-sentence purpose and concrete triggers;
- who invokes or consumes the artifact;
- what is in scope, out of scope, and considered done;
- the minimum tools, context, side effects, and supporting resources required;
- the repository-specific behavior, and the inspected file that proves each part.

Ask a question only when unresolved ambiguity would materially change the artifact
or create unsafe side effects. Otherwise use the request and repository evidence, and
record each remaining choice for the final report.

### 3. Author narrowly

For every artifact:

- Scope the artifact as one coherent unit of work. Split a request with two
  unrelated triggers.
- Add what the agent lacks: project conventions, exact commands, and surprising edge
  cases. Omit what the agent knows. Cut each line without an effect on the result.
- Prefer concise, imperative steps with moderate detail and one working example to
  exhaustive coverage.
- Give a reusable procedure for the class of task, not the answer for one instance.
- Give one default and name the condition for each alternative. Do not list equal
  options, because the agent then spends turns on the choice.
- Match specificity to fragility. Give the exact command and order for a destructive or
  order-dependent step. Give the goal and the reason for a judgment step.
- State the reason for each prohibition, because the agent uses the reason to decide
  cases that the text does not name.
- Cite real local paths and commands only after verifying them.
- Do not modify unrelated files, provider paths, or user work in the working tree,
  because those changes hide the requested change and can destroy work.

#### Frontmatter (SKILL.md only)

| Field | Rule |
|-------|------|
| `name` | Required. 1 to 64 characters: only lowercase letters, digits, and hyphens. No hyphen at the start or end, and no consecutive hyphens. Equal to the parent directory name. |
| `description` | Required and not empty. At most 1024 characters. Another field never raises this limit. |
| `allowed-tools` | Optional. One string with a space between tool entries, for example `Read Grep Bash(git status *)`. No commas and no YAML list. The field pre-approves tools and does not block others, so list only the tools that the skill needs. |
| `license` | Optional. A license name or the name of a bundled license file. |
| `compatibility` | Optional, 1 to 500 characters. Add only when the skill needs a specific product, system package, or network access. |
| `metadata` | Optional. A map from string keys to string values. |
| Client extension | A field outside this table, such as `argument-hint` or `paths`. Add only when a target client uses the field. Write each list with one `- item` per line, because the validator rejects `[a, b]`. |

#### Description (SKILL.md only)

Agents select a skill from `name` and `description` alone. Write a few sentences:

1. Say what the skill does and when to use it.
2. Phrase the trigger as an instruction to the agent, such as `TRIGGER when: ...`.
3. Describe what the user wants to achieve, not how the skill works.
4. Name contexts where the user has the need but does not name the domain.
5. Name the adjacent tasks that share keywords, and the skill that owns each task.

#### Structure (SKILL.md only)

- Keep `SKILL.md` below 500 lines and its body below 5000 tokens. Estimate the tokens
  as bytes divided by 4.
- Move detailed or conditional material to separate files, one level deep from
  `SKILL.md`: `references/` for text, `scripts/` for code, `assets/` for output
  templates.
- In `SKILL.md`, state the condition for loading or running each file, for example "Read
  `references/errors.md` if the API returns a non-200 status".
- Reference bundled files with paths relative to the skill root. For a command that
  Claude Code runs from another directory, use `${CLAUDE_SKILL_DIR}/<path>`.

#### Instruction patterns (SKILL.md only)

Use a pattern only when its condition holds:

| Pattern | Use when |
|---------|----------|
| Gotchas section in `SKILL.md` | An environment fact contradicts what an agent assumes. Add each correction that an agent needed. |
| Output template | The output must have a fixed format. Put a long template in `assets/`. |
| Progress checklist | The workflow has dependent steps or gates that an agent can skip. |
| Validation loop: do the work, run a validator, fix each issue, repeat until the validator passes | A script or a checklist can check the result. |
| Plan-validate-execute: write a structured plan, check the plan against the source of truth, then execute | The operation is a batch or is destructive. |

#### Scripts (SKILL.md only)

Run an existing tool at a pinned version when one short command does the job. Bundle a
script in `scripts/` when runs repeat the same logic or the command is hard to get right.
Each bundled script must:

- take input from flags by default, secrets from environment variables, and bulk data
  from stdin, and never prompt, because an agent shell cannot answer a prompt;
- document its flags, exit codes, and one example in `--help`;
- say in each error what went wrong, what the script expected, and what to try;
- print structured data such as JSON to stdout, and diagnostics to stderr;
- be self-contained by default. If the logic needs a dependency, document the dependency
  and pin its version;
- be idempotent, so that a retry is safe;
- offer `--dry-run` when the script is destructive or stateful;
- use a distinct exit code for each type of failure;
- reject ambiguous input, use safe defaults, and require a flag such as `--confirm` for
  a destructive action;
- limit its output size by default, and offer a flag for more;
- be executable. In Bash, start with `#!/usr/bin/env bash` and `set -euo pipefail`, and
  resolve paths from the location of the script.

### 4. Validate

1. For a `SKILL.md`, run the pinned validator. `<skill-dir>` is the canonical directory:

   ```bash
   uvx --from skills-ref==0.1.1 agentskills validate <skill-dir>
   ```

   - Exit 0 is a pass.
   - If the only error is `Unexpected fields in frontmatter`, and the error names only
     client extension fields that a target client uses, the result is a pass. The
     command still exits 1. Do not remove such a field to get exit 0, because the target
     client needs the field.
   - Every other error is a failure.
   - If `uvx` or the network is unavailable, check each frontmatter rule in step 3 by
     hand. Report that the validator did not run.
2. Check what the validator does not check: the `allowed-tools` separator, the size
   limits, and every referenced path, invocation, tool, and supporting file.
3. Run the checklist of the selected reference. Run each bundled script against
   non-destructive state.
4. When `.agro/scripts/link-providers.sh` exists and canonical `.agro/` primitives were
   changed, run `bash .agro/scripts/link-providers.sh --check`.
5. Inside a Git worktree, run `git add -N <new-file>` for each untracked file, then
   `git diff --check`. Undo with `git reset -q -- <new-file>`.
6. Fix each issue that a check finds. Run the failed check again until it passes.
   Go to the next section only when all checks pass. If you cannot fix an issue, stop
   and report the artifact as failed, with the check and its output.

### 5. Test the trigger (SKILL.md only)

Do this step for a new or changed `description`. Skip the step for a skill with
`disable-model-invocation: true`, because the model cannot select that skill.

1. Write 8 to 10 realistic must-trigger queries. Vary the phrasing and
   the detail. Include queries that state the need without the domain name. If the skill
   has `paths:`, put a matching file in the test project and make each must-trigger query
   work on that file, because a client can require a matching file to load the skill.
2. Write 8 to 10 near-miss queries for which the skill must stay unloaded. Each near miss
   shares keywords with the skill but needs a different skill or none.
3. Put about 60% of each kind in a train set and the rest in a held-out set. Keep the
   split fixed for all revisions.
4. Run each query three times through an agent with the skill installed. Use a clean
   session for each run. Stop the run when the trace shows whether the agent loaded the
   skill, because a longer run performs the task.
5. Compute the trigger rate: loads divided by runs. A must-trigger query passes above
   0.5. A near miss passes below 0.5.
6. Revise the description from the train failures only. Fix the general category of a
   failure. Do not copy keywords from a failed query, because the description then fits
   only that query.
7. Check each revision on the held-out set. Stop when the train set passes or after five
   revisions. Keep the revision with the best held-out result, then run the validator
   again.

### 6. Test the output (SKILL.md only)

Do this step for a new skill or a changed body.

1. Write two or three test cases in `evals/evals.json` in the skill directory. Each case
   has a realistic prompt, an expected output, and any input files. Include at least one
   edge case, such as malformed input or an ambiguous request.
2. Run each case with the skill and against a baseline. The baseline is no skill for a
   new skill, and the copy from step 1 for an update. Run each baseline in a directory or
   checkout where the new version is not installed, and check in the trace that the new
   version did not load. Save the outputs outside the repository.
3. Start each run with a clean context: a new subagent, or a new session if the client
   has no subagents. Give each run only the prompt and the input files. Give each run
   that uses a skill the path of a skill copy without `evals/`, because that directory
   holds the expected output. If a case has side effects, use disposable state.
4. Add assertions that a grader can verify from the output, such as "the file is valid
   JSON". Do not assert exact wording, because a correct output can use other words.
5. Record PASS or FAIL for each assertion, and quote the evidence from the output. Use a
   script for a mechanical assertion.
6. Read the failures and the execution traces. Revise the skill for the general cause:
   clarify an ignored instruction, cut an instruction that wastes steps, and bundle
   logic that each run writes again.
7. After each revision, repeat the validator and all test cases. Stop when all
   assertions pass, or when a revision gives no gain. Report each assertion that still fails.

If the session cannot start clean runs or has no approval for their cost, do not
report the tests as passed, because an inline read is not a test. Write the queries and
the test cases, and report step 5 or 6 as not run.

### 7. Report

- When the validation evidence of an artifact covers browser interaction or
  motion, ask for a recording with
  `.agro/skills/agent-browser/scripts/record.sh`. A recording is
  supporting evidence and does not replace assertions or tests.
- Fill the report template of the selected reference. Use `Created` for a new artifact
  and `Updated` for a revision.
- Report the files created, updated, or removed; the resulting invocation or loading
  behavior; key design choices; and validation evidence. Report only the checks
  you ran.
- List the decisions that stay open for the operator, or `none`.

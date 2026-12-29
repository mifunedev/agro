---
name: skill-builder
description: |
  Create, convert, review, or refine a skill: the reusable instructions that a coding
  agent loads to follow a convention or to do a recurring job.
  TRIGGER when: asked to create, build, scaffold, convert, review, or update a skill,
  SKILL.md, slash command, workflow, coding standard, or reusable procedure; or when
  the operator wants agents to stop repeating a mistake, follow a project convention
  without a reminder, or do a recurring job the same way each time, even if the
  operator names no artifact. Do NOT trigger to audit existing skills for stale or
  broken content (use /audit skills), to plan a feature (use /prd), or to score an
  artifact against a rubric (use /grade).
argument-hint: "<name-or-request>"
allowed-tools: Read Write Edit Glob Grep Bash
---

# Skill Builder

Build one skill. Run inline and inherit the session model. Do not fork or override the
model unless the target skill has an independently justified need, because a fork loses
the conversation that explains the request and an override ignores the model choice of
the operator.

Request received: `$ARGUMENTS`

## Input

The request is a skill name, a path, or a description of the need. If the request is
empty or only whitespace, print the following and stop. Do not change a file, because the
request names no target.

```text
Usage: /skill-builder <name-or-request>
```

The result is always a `SKILL.md`, also for a slash command, a workflow, a coding
standard, or a specialist role. Do not create a `.claude/commands/` file, because
`.agro/scripts/link-providers.sh` exposes only skills and hooks.

If guidance must apply to every task, report the local `AGENTS.md` as its owner and stop,
because a skill loads only when its description matches.

| File | Read when |
|------|-----------|
| `references/skill.md` | Always, before you write, edit, or review a skill. |
| `references/side-effects.md` | Only if the side-effect list of protocol step 2 is not empty. |

## Side-effect rule

A side effect is a step that changes state beyond the project files that belong to the
task in progress. Examples are a delete from a shared registry, a write to a data
store, a new branch, a push, a deploy, and a post to a service. A command that changes a
shared registry or a data store is a side effect also when the project holds its file. A
command that deletes files or discards uncommitted work is a side effect also inside the
project, unless the same run created those files or changes. The following are not side
effects: a read-only command, a local test run, a scratch file or a local cache that the
same run writes, a local change that the same run undoes, a convention for code that the
operator asked for, and an edit to the content of project files that belongs to the task,
such as removed code lines, or the docs or the changelog entry that a convention requires
with a code change.

Count the effects with these rules:

- Count only the effects that the call reaches. If a skill runs one part of another
  skill, the effects of the other parts do not count.
- Do not count a handoff. In a handoff, the skill ends its work or names another skill as
  the owner of the next step, and does not run the named skill.
- An instruction to put text in an issue, a PR, or a comment is a step.
- A request to a service that stores nothing is not a post to a service.

**A skill with one side effect or more sets `disable-model-invocation: true`. A skill
without a side effect does not set the field.** Only the exception and the rule for
existing skills below change this result. A confirmation step, a narrow `allowed-tools`,
or the value of automatic loading does not change it. Without the field, the model can load
the skill and start the side effect with no operator request. If the guidance also needs
automatic loading, report a split into two skills as an open decision.

The only exception is `escalate`. It stays automatic although it posts to a service,
because an unattended session must reach the operator and no operator is present to type
`/escalate`.

For an existing skill, apply the rule when the edit adds a side effect or removes the last
one. Otherwise keep the current mode, or set the mode that the operator requests. Before
you change an existing skill to manual-only, search for each skill or workflow that starts
it. The Skill tool refuses a manual-only skill for the main session, a caller skill, and a
subagent. If another skill or an unattended workflow must start the skill, keep it
automatic and report an open decision. Report each change of mode. If the final mode lets
the model start a side effect, name the side effect as an open decision, not as a failed
check.

## Protocol

Do steps 1 and 2 first. Author with step 3 and the loaded references together. Then do
steps 4 to 7 in order.

### 1. Discover local authority

- Find and read applicable `AGENTS.md` files from repository root through the
  target directory. More local instructions win.
- Identify the source-of-truth skill directory. In AGRO and equipped projects, edit
  `.agro/skills/`. The provider paths `.claude/skills` and `.agents/skills` are
  symlinks to that directory.
- Outside an AGRO layout, follow the target project's documented canonical
  path. Do not create `.agro/` there, because no provider link exposes that directory.
- Inspect two or three nearby skills. Reuse their naming,
  structure, tone, and validation conventions. The frontmatter rules in step 3 win
  over a neighbor that breaks them.
- Search for an existing skill with the same purpose. By default, update the existing
  skill. Consolidate only when two or more existing skills own the same purpose.
- Leave each superseded skill or source file in place and report its deletion as an open
  decision, because `skill-builder` deletes only files that the same run created.
- Before you edit an existing skill, run
  `d="$(mktemp -d)" && cp -r <skill-dir> "$d" && ls -d "$d"/*`. The command prints the
  path of the copy. Keep the path, because step 6 uses the copy as the baseline.

### 2. Define the contract

Before editing, state internally:

- the skill's one-sentence purpose and concrete triggers;
- who invokes or consumes the skill;
- what is in scope, out of scope, and considered done;
- the minimum tools, context, and supporting resources required;
- the repository-specific behavior, and the inspected file that proves each part;
- each side effect that the skill causes directly, through a script, or through the
  part of another skill that the skill runs. Read the called part to find the effects
  that the call reaches. Do not count a handoff. Include a single step inside guidance.
  If the list is not empty, read `references/side-effects.md` now.

Ask a question only when unresolved ambiguity would materially change the skill or
create unsafe side effects. Otherwise use the request and repository evidence, and
record each remaining choice for the final report.

### 3. Author narrowly

- Scope the skill as one coherent unit of work. Split a request with two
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

#### Frontmatter

| Field | Rule |
|-------|------|
| `name` | Required. 1 to 64 characters: only lowercase letters, digits, and hyphens. No hyphen at the start or end, and no consecutive hyphens. Equal to the parent directory name. |
| `description` | Required and not empty. At most 1024 characters. Another field never raises this limit. |
| `allowed-tools` | Optional. One string with a space between tool entries, for example `Read Grep Bash(git status *)`. No commas and no YAML list. The field pre-approves tools and does not block others, so list only the tools that the skill needs. |
| `license` | Optional. A license name or the name of a bundled license file. |
| `compatibility` | Optional, 1 to 500 characters. Add only when the skill needs a specific product, system package, or network access. |
| `metadata` | Optional. A map from string keys to string values. |
| Client extension | A field outside this table, such as `argument-hint` or `paths`. Add only when a target client uses the field. The side-effect rule alone decides `disable-model-invocation`. Write each list with one `- item` per line, because the validator rejects `[a, b]`. |

#### Description

Agents select a skill from `name` and `description` alone. Write a few sentences:

1. Say what the skill does and when to use it.
2. Phrase the trigger as an instruction to the agent, such as `TRIGGER when: ...`.
3. Describe what the user wants to achieve, not how the skill works.
4. Name contexts where the user has the need but does not name the domain.
5. Name the adjacent tasks that share keywords, and the skill that owns each task.

#### Structure

- Keep `SKILL.md` below 500 lines and its body below 5000 tokens. Estimate the tokens
  as bytes divided by 4.
- Move detailed or conditional material to separate files, one level deep from
  `SKILL.md`: `references/` for text, `scripts/` for code, `assets/` for output
  templates.
- In `SKILL.md`, state the condition for loading or running each file, for example "Read
  `references/errors.md` if the API returns a non-200 status".
- Reference bundled files with paths relative to the skill root. For a command that
  Claude Code runs from another directory, use `${CLAUDE_SKILL_DIR}/<path>`.

#### Instruction patterns

Use a pattern only when its condition holds:

| Pattern | Use when |
|---------|----------|
| Gotchas section in `SKILL.md` | An environment fact contradicts what an agent assumes. Add each correction that an agent needed. |
| Output template | The output must have a fixed format. Put a long template in `assets/`. |
| Progress checklist | The workflow has dependent steps or gates that an agent can skip. |
| Validation loop: do the work, run a validator, fix each issue, repeat until the validator passes | A script or a checklist can check the result. |
| Plan-validate-execute: write a structured plan, check the plan against the source of truth, then execute | The operation is a batch or is destructive. |

#### Scripts

Run an existing tool at a pinned version when one short command does the job. Bundle a
script in `scripts/` when runs repeat the same logic or the command is hard to get right.
Keep judgment and branching instructions in `SKILL.md`.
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
- use a distinct exit code for each outcome: success, usage error, blocked, no-op, and
  each type of failure;
- reject ambiguous input, use safe defaults, and require a flag such as `--confirm` for
  a destructive action;
- limit its output size by default, and offer a flag for more;
- be executable. In Bash, start with `#!/usr/bin/env bash` and `set -euo pipefail`, and
  resolve paths from the location of the script.

### 4. Validate

1. Run the pinned validator. `<skill-dir>` is the canonical directory:

   ```bash
   uvx --from skills-ref==0.1.1 agentskills validate <skill-dir>
   ```

   - Exit 0 is a pass.
   - If the only error is `Unexpected fields in frontmatter`, and the error names only
     client extension fields that step 3 permits, the result is a pass. The
     command still exits 1. Do not remove such a field to get exit 0, because the target
     client needs the field.
   - Every other error is a failure.
   - If `uvx` or the network is unavailable, check each frontmatter rule in step 3 by
     hand. Report that the validator did not run.
2. Check what the validator does not check: the `allowed-tools` separator, the size
   limits, and every referenced path, invocation, tool, and supporting file.
3. Check the invocation mode against the side-effect rule. Then complete the checklist of
   each loaded reference. Run each bundled script one time against
   non-destructive state. If the script has `--dry-run`, use that flag by default.
4. When `.agro/scripts/link-providers.sh` exists and canonical `.agro/` primitives were
   changed, run `bash .agro/scripts/link-providers.sh --check`.
5. Inside a Git worktree, run `git add -N <new-file>` for each untracked file, then
   `git diff --check`. Undo with `git reset -q -- <new-file>`.
6. Fix each issue that a check finds. Run the failed check again until it passes.
   Go to the next section only when all checks pass. If you cannot fix an issue, stop
   and report the skill as failed, with the check and its output.

### 5. Test the trigger

Do this step for a new or changed `description`, or when the edit removes
`disable-model-invocation`. Skip the step for a skill with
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

### 6. Test the output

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

If the validation evidence covers browser interaction or motion, ask for a recording
through `/agent-browser`. A recording is supporting evidence and does not replace
assertions or tests.

Fill this template. Report only the checks that you ran.

```markdown
## Skill <Created, Updated, or Reviewed>: <name>

**Files**: <each file created or updated>
**Invocation**: `/<name> <arguments, if any>`; <automatic, with triggers and any `paths:`, or manual-only>
**Side effects**: <each side effect with its class, confirmation policy, and rollback, or none>
**Resources**: <references, scripts, and assets, or none>
**Design choices**: <key choices and reasons>
**Validation**: <checks and results>
**Trigger and output tests**: <pass rates and failed assertions, or not run and why>
**Open decisions**: <decisions for the operator, or none>
**Motivated by**: <Lessons entries or issues, or none (direct request)>
```

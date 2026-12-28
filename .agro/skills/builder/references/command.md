# Task-Style Command Skill Builder

Author a deliberate, user-invoked workflow as a skill. The public type remains
`command` because users experience it as `/<name>`, but the artifact is always
`.agro/skills/<name>/SKILL.md` in AGRO. Never create
`.claude/commands/<name>.md` or another legacy command file, because
`.agro/scripts/link-providers.sh` exposes only skills and hooks.

## Contents

1. [Choose a task-style skill](#choose-a-task-style-skill)
2. [Model side effects](#model-side-effects)
3. [Frontmatter](#frontmatter)
4. [Authoring protocol](#authoring-protocol)
5. [Arguments and scripts](#arguments-and-scripts)
6. [Validate](#validate)
7. [Report](#report)

## Choose a task-style skill

Use this type for an on-demand procedure that performs a recognizable job from
input to reported result: deploy, release, publish, sync, migrate, scaffold, sweep,
or triage. Use `/builder skill` for knowledge Claude should apply inline while
working. A specialist role is also a skill; `/delegate` decides when its work
runs in a bounded isolated worker context.

A task-style skill should have:

- an explicit invocation and accurate argument hint;
- ordered or conditionally ordered actions;
- named side effects and safety gates;
- terminal success, failure, blocked, and no-op outcomes;
- validation that checks real state rather than trusting command exit text alone.

## Model side effects

Classify every operation before writing:

| Class | Examples | Required treatment |
|-------|----------|--------------------|
| Read-only | inspect status, query an API, render a report | May be model-invocable when triggers are unambiguous. |
| Reversible mutation | create branch, edit generated draft, start disposable process | State the rollback and validate the resulting state. |
| External or consequential mutation | push, publish, post, deploy, close, destroy | Prefer `disable-model-invocation: true`; require explicit user intent and the smallest permission scope. |
| Irreversible or destructive | delete data, revoke access, force rewrite | Add a final confirmation immediately before the action and fail closed on ambiguity. |

Scope each Bash pattern in `allowed-tools` to the commands that the workflow runs. Do
not claim that `allowed-tools` blocks other commands, because the field only
pre-approves. Keep the safety instructions in the body.

## Frontmatter

The rules for `name`, `description`, and `allowed-tools` are in step 3 of the shared
protocol. A task skill adds client extension fields, for example:

```yaml
---
name: deploy-preview
description: |
  Deploy the current branch to the preview environment and verify its health.
  TRIGGER when: the user explicitly asks to deploy or refresh a preview.
argument-hint: "[environment]"
arguments:
  - environment
disable-model-invocation: true
allowed-tools: Bash(git status *) Bash(gh *)
---
```

Guidance:

- Make `argument-hint` match accepted syntax exactly.
- Use `arguments` for stable positional fields and reference each variable in the
  body. Otherwise use `$ARGUMENTS` deliberately.
- Set `disable-model-invocation: true` for consequential side effects or when only
  explicit slash invocation is safe.
- Omit `model` to inherit unless the workflow has a stable model requirement.
- Use `context: fork` only when intermediate work would pollute the parent and the
  body is a self-contained task prompt. Otherwise run inline in the active session.
- Omit `paths:` by default. File-triggered loading belongs to reference skills.

## Authoring protocol

1. Define accepted input, preconditions, side effects, terminal states, and rollback
   behavior.
2. Inspect the shared scripts that neighboring task-style skills compose.
3. Decide what must be deterministic. Put parsing, repeated command sequences, and
   exact validation in `scripts/`. Keep judgment and branching instructions in
   SKILL.md.
4. Write the procedure in execution order:
   - parse and validate arguments;
   - inspect prerequisites and current state;
   - stop safely on missing authority, ambiguity, or dirty state;
   - perform the smallest mutation;
   - verify external and local postconditions;
   - report a single clear terminal result.
5. Make no-op and idempotent behavior explicit so retries do not duplicate effects.
6. Use arrays and quoted variables in shell examples. Avoid `eval` and
   string-built commands, because input can then run as code. Avoid secrets in argv,
   because the process list shows them.
7. Wait for a long process with the bounded monitor of the host runtime: `Monitor` in
   Claude Code, `MonitorCreate` in Pi. Do not embed unbounded `while`/`sleep` polling,
   because a stalled process then blocks the session forever.
8. For a batch or destructive operation, use plan-validate-execute from step 3
   of the shared protocol, and put the final confirmation between validate and execute.
9. Add realistic invocation examples for normal, invalid, and recovery paths.

## Arguments and scripts

- `$ARGUMENTS`: full input string. Use when syntax is naturally free-form.
- Named arguments: use by default for stable positional syntax. If the target client does
  not support the `arguments` field, use `$0` and `$1`.
- Shell injection: reserve for fast state needed at load time. Do not use shell injection
  for mutations, secrets, or slow network calls, because the command runs at load time,
  before any check in the body.

Apply the script rules in step 3 of the shared protocol. The scripts of a command skill
must also:

- give usage error, blocked state, no-op, and failure different exit codes;
- use bounded timeouts for external calls;
- never depend on a provider path such as `.claude/skills`, because another client or
  checkout can lack that link.

## Validate

Complete this checklist in step 4 of the shared protocol:

- [ ] Artifact is `.agro/skills/<name>/SKILL.md`, never `.claude/commands/`.
- [ ] `/<name>` syntax and `argument-hint` agree with the parser.
- [ ] The body uses every argument variable, and every example uses valid syntax.
- [ ] Side effects, confirmation gates, rollback, idempotency, and terminal states
      are explicit.
- [ ] Consequential workflows are manual-only unless autonomous invocation is
      specifically justified.
- [ ] `allowed-tools` is narrow and not described as an enforcement boundary.
- [ ] Commands quote variables, avoid secrets in argv, and use bounded waits.
- [ ] The validator passes, and SKILL.md is within the size limits.
- [ ] Before the report, a dry run passes. For a read-only workflow, a real run passes
      instead.

## Report

```markdown
## Command Skill Created: <name>

**File**: `.agro/skills/<name>/SKILL.md`
**Invocation**: `/<name> <argument-hint>`
**Side effects**: <what changes and confirmation policy>
**Auto-invocable**: <yes/no and why>
**Resources**: <scripts/references/assets or none>
**Validation**: <checks and results>
**Trigger and output tests**: <pass rates and failed assertions, or not run and why>
**Open decisions**: <decisions for the operator, or none>
**Motivated by**: <Lessons entries or issues, or none (direct request)>
```

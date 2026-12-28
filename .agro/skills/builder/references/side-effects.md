# Side Effects

Make each side effect of a skill explicit, gated, and safe to retry.

## Classify each side effect

| Class | Examples | Required treatment |
|-------|----------|--------------------|
| Reversible | create a branch, add a label | State the rollback and validate the resulting state. |
| External or consequential | push, publish, post, deploy, close | Require explicit operator intent and the smallest permission scope. |
| Irreversible or destructive | delete data, revoke access, force rewrite | Add a confirmation gate and fail closed on ambiguity. |

A step in two classes gets both treatments.

## Frontmatter

An example:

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
allowed-tools: Bash(git status *) Bash(gh workflow run *)
---
```

- Scope each Bash pattern in `allowed-tools` to the commands that the workflow runs. Do
  not claim that `allowed-tools` blocks other commands, because the field only
  pre-approves. Keep the safety instructions in the body.
- Omit `paths:`, because a matching file does not load a manual-only skill.

## Write the procedure

1. Define the preconditions, the rollback, and the terminal states: success, no-op,
   blocked, and failure.
2. Inspect the shared scripts that neighboring skills use for the same operation.
3. Put parsing, repeated command sequences, and exact validation in `scripts/`. Keep
   judgment and branching instructions in `SKILL.md`.
4. Write the steps in execution order:
   - parse and validate the input;
   - inspect prerequisites and current state;
   - stop safely on missing authority, ambiguity, or dirty state;
   - perform the smallest mutation;
   - verify the real local and external state, not only the exit text of the command;
   - report one terminal state.
5. Make no-op and idempotent behavior explicit, so that a retry does not duplicate an
   effect.
6. For a batch or destructive operation, use plan-validate-execute. Put the confirmation
   gate between validate and execute.
7. Add realistic invocation examples for normal, invalid, and recovery paths.

### Confirmation gate

Put the gate immediately before the action. Show the exact target and the effect, then ask
the operator. Continue only on an explicit yes. Without an answer, report `blocked`.

### Commands and scripts

- Use arrays and quoted variables in shell examples. Avoid `eval` and string-built
  commands, because input can then run as code.
- Avoid secrets in argv, because the process list shows them.
- Wait for a long process with the bounded monitor of the host runtime: `Monitor` in
  Claude Code, `MonitorCreate` in Pi. Do not embed unbounded `while`/`sleep` polling,
  because a stalled process then blocks the session forever.
- Give usage error, blocked state, no-op, and failure different exit codes.
- Use bounded timeouts for external calls.
- Never depend on a provider path such as `.claude/skills`, because another client or
  checkout can lack that link.

## Validate

Complete this checklist in step 4 of the protocol:

- [ ] Each side effect has the treatment of its class.
- [ ] Confirmation gates, rollback, idempotency, and terminal states are explicit.
- [ ] `allowed-tools` is narrow and not described as an enforcement boundary.
- [ ] Commands quote variables, avoid secrets in argv, and use bounded waits.
- [ ] A dry run or a run against disposable state passes. Use the dry run by default.

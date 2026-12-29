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

An example of a skill that deploys with no stop before the effect:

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
allowed-tools: Bash(git status *) Bash(gh workflow run deploy-preview.yml *)
---
```

- Scope each Bash pattern in `allowed-tools` to the commands that the workflow runs. Keep
  the safety instructions in the body.
- If the skill sets `disable-model-invocation: true`, omit `paths:`, because a matching
  file does not load a manual-only skill. Also do not set `user-invocable: false`, because
  no one can then start the skill.

## Write the procedure

1. Define the preconditions, the rollback, and the terminal states: success, no-op,
   blocked, and failure.
2. Inspect the shared scripts that neighboring skills use for the same operation.
3. Write the steps in execution order:
   - parse and validate the input;
   - inspect prerequisites and current state;
   - stop safely on missing authority, ambiguity, or dirty state;
   - perform the smallest mutation;
   - verify the real local and external state, not only the exit text of the command;
   - report one terminal state.
4. Make no-op and idempotent behavior explicit, so that a retry does not duplicate an
   effect.
5. Add realistic invocation examples for normal, invalid, and recovery paths.

### Confirmation gate

Put the gate immediately before the action. In a plan-validate-execute sequence, that
place is between validate and execute. Show the exact target and the effect, then ask
the operator. Continue only on an explicit yes. Without an answer, report `blocked`.

### Commands and scripts

- Use arrays and quoted variables in shell examples. Avoid `eval` and string-built
  commands, because input can then run as code.
- Avoid secrets in argv, because the process list shows them.
- Wait for a long process with the bounded monitor of the host runtime: `Monitor` in
  Claude Code, `MonitorCreate` in Pi. Do not embed unbounded `while`/`sleep` polling,
  because a stalled process then blocks the session forever.
- Use bounded timeouts for external calls.
- Never depend on a provider path such as `.claude/skills`, because another client or
  checkout can lack that link.

## Validate

Complete this checklist in step 4 of the protocol:

- [ ] Each side effect has the treatment of its class.
- [ ] Confirmation gates, rollback, idempotency, and terminal states are explicit.
- [ ] `allowed-tools` is narrow.
- [ ] Commands quote variables, avoid secrets in argv, and use bounded waits.

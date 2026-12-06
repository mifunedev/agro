---
name: hands
description: |
  Choose where work runs: on the host, on a hand, or on an exe.dev VM for
  validation. TRIGGER when: asked where to run a command, run an isolated
  command, offload work to a hand, fork a hand, use agro hands, create an
  exe.dev VM, validate a fresh AGRO install or release, run a hosting matrix,
  cgroup probe, restart test, Hermes home, Docker egress, or add a validation
  adapter. Does not own persistent workspace lifecycle, interactive process
  management, or checkout isolation.
license: MIT
---

# Sandbox

## Shared safety

- Use `agro` as the control interface, not as a provider name.
- Keep provider, runtime, and resource role separate. A hand is a remote
  resource role, not another provider. The `hands` route serves console,
  exe.dev, and docker hands.
- The host is the node that runs `agro`, even on a remote VM.
  The host is the default place for work in `projects/<owner>/<repo>`.
- When work needs isolation or its own resources, use a hand.
- Never build nested isolation inside the brain. Do not start an extra
  container or microVM on the brain to isolate one command.
- Get explicit operator authority before billable create or fork operations.
  Agree on resource ownership and teardown scope before creation.
- Never silently switch to weaker isolation after a refusal.
  Stop at a guard. Follow its remedy or report the block.
- Inspect installed capabilities with `agro --version` and the selected
  command's help before using optional flags.
  Installed help remains the authority. Do not assume source capabilities exist in the installed CLI.
- Preserve checkout changes. Commit work before it moves to a hand.
- Use bounded harness completion monitoring for long operations.
  In Pi, use `MonitorCreate` with a completion wake; use the equivalent in other harnesses.
  Do not shell-poll logs with sleep loops.

## Select a route

Read the selected execution reference before acting.

| Route | Choose when | Reference |
|---|---|---|
| `host` | Work in `projects/<owner>/<repo>` on the host. Use a worktree for parallel work. | [`/worktrees`](../worktrees/SKILL.md) |
| `hands` | Work needs isolation or its own resources, on a hand from the `console`, `exedev`, or `docker` provider. | [Hands](references/hands.md) |

Choose the route from the request's intent and the execution environment.
Ask the operator only if the required location remains unresolved.

For application runs, decide in this order:

1. If the request names an explicit location, use that location.
2. If the work needs isolation or its own resources, run `agro hands list`.
   Use a hand only if its status is `running` and it holds this project.
   Any other status does not count. If more than one running hand holds the project, ask the operator which hand to use.
   If no running hand holds the project, ask the operator. Put the project on a hand only when the operator asks.
3. On the selected hand, push the current branch to the brain remote `hand-<hand>` (not `origin`), and confirm that the hand HEAD equals the brain HEAD.
   Then run `agro hands exec <hand> --project <owner>/<repo> -- <command>`.
   [Hands § Choose when](references/hands.md#choose-when) gives the commands.
4. Otherwise, use the host: run the command in `projects/<owner>/<repo>`.
   For parallel work, give each agent its own worktree through `/worktrees`.

The default never resumes or creates a hand.
If `agro hands exec` fails, stop and report the error. Offer the host, and switch only after the operator agrees.
One agent at a time uses a project on a hand.
Do not infer billable authority from a route selection.

## Boundaries

For persistent Docker workspaces, use the public
[lifecycle commands](https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md).
For interactive agents, tests, or servers, use `/herdr`.
For checkout isolation, use `/worktrees`.
For AGRO validation, use [`/validate-agro`](../validate-agro/SKILL.md).
Keep headless gateways and tunnels in named tmux sessions.
Do not make persistent work depend on an attached shell.

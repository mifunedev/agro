---
name: validate-agro
description: |
  Validate AGRO itself, not a user application, on approved provider VMs.
  Run the fresh-install check, the hosting matrix, the cgroup probe, the
  restart test, the Hermes generated home, and the Docker egress allowlist.
  Set up or add a validation adapter, and drive an exe.dev VM through the
  exe.dev command API. TRIGGER when: asked to validate a fresh AGRO install
  or an AGRO release, run the hosting matrix, the cgroup probe, the restart
  test, the Hermes generated home, or the Docker egress allowlist check, add
  a validation adapter, or run validation commands on an exe.dev VM. Route
  application work, a command on a hand, and host-or-hand selection to
  /hands.
license: MIT
---

# Validate AGRO

This skill validates AGRO itself, not a user application.
For application work on the host or on a hand, use [`/hands`](../hands/SKILL.md).

## Shared safety

- Use `agro` as the control interface, not as a provider name.
- Get explicit operator authority before billable create or fork operations.
- Agree on resource ownership and teardown scope before creation.
- Never silently switch to weaker isolation after a refusal.
- Stop at a guard. Follow its remedy or report the block.
- Inspect installed capabilities with `agro --version` and the selected
  command's help before you use optional flags.
- Installed help remains the authority.
- Use bounded harness completion monitoring for long operations.
  In Pi, use `MonitorCreate` with a completion wake.
  In other harnesses, use the equivalent operation.
- Do not shell-poll logs with sleep loops.
- Do not infer billable authority from a route selection.

## Select a route

Read the selected reference before you act.

| Route | Choose when | Reference |
|---|---|---|
| `validation` | Run a fresh-install check or a validation scenario through the validation driver. | [Validation](references/validation.md) |
| `exedev` | Run approved validation commands on an exe.dev VM through the SSH command API, not as a hand. | [exe.dev execution](references/exedev.md) |

The `exedev` route is a validation VM, not a hand provider.
To use an exe.dev VM as a hand, use the `hands` route in [`/hands`](../hands/SKILL.md).

## References

- [Validation](references/validation.md) holds the commands, the variables,
  the result grammar, and the adapter contract for each scenario.
- [Validation providers](references/providers.md) holds the validation adapter
  setup and the owned-resource cleanup.
  The internal adapter IDs are `console`, `exedev`, and `vercel`.
  These IDs are not route names.
- [Validation rationale](references/rationale.md) holds the purpose of each row,
  the historical baselines, and the driver failure evidence.
- [exe.dev execution](references/exedev.md) holds the exe.dev command API.

## Validation driver

Run these scripts only through the validation procedure.

- Driver: [run](scripts/run.sh), [restart](scripts/restart-test.sh),
  [summarize](scripts/summarize.sh), and [shared library](scripts/lib.sh).
- Adapters: [console](adapters/console.sh), [exedev](adapters/exedev.sh), and
  [vercel](adapters/vercel.sh).
- Checks: [fresh install](checks/fresh-install.sh), [cgroups](checks/cg-probe.sh),
  [hosting rows](checks/agro-rows.sh), [Hermes home](checks/hermes-home.sh), and
  [Docker egress](checks/docker-egress.sh).

## Boundaries

For persistent Docker workspaces, use the public
[lifecycle commands](https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md).
For interactive agents, tests, or servers, use `/herdr`.
Keep headless gateways and tunnels in named tmux sessions.
Do not make persistent work depend on an attached shell.

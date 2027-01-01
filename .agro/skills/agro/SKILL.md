---
name: agro
description: |
  Run, choose, or explain an agro node, agro tool, agro harness, agro gateway,
  or agro workspace command: the profiles base, hand, and brain, and where work
  runs. TRIGGER when: asked to run, choose, or explain one of these commands or
  an AGRO node; asked where to run a build, a test, or a dev server; asked to
  offload work to a node; asked to list, create, fork, recreate, update, pause,
  resume, cold-pause, destroy, describe, check, shell into, exec on, fetch from,
  or set the lifecycle of a node; asked to install a tool or a harness, start a
  gateway, or create a host workspace. Do NOT trigger on the word AGRO alone,
  for example an edit to this repository. Do NOT trigger for agro auth or agro
  config: use installed help. For the usage of an installed tool, use its skill,
  for example /agent-browser. For AGRO validation, use /validate-agro. For
  interactive processes, use /herdr. For checkout isolation, use /worktrees. For
  the lifecycle of a persistent Docker workspace, use the lifecycle docs.
license: MIT
---

# AGRO nodes

## Shared safety

- Use `agro` as the control interface, not as a provider name.
- Keep provider, runtime, and profile separate. A node is a resource, not another provider. The `hands` route serves console, exe.dev, and docker nodes.
- The host is the machine that runs `agro`, even on a remote VM.
  The host is the default place for work in `projects/<owner>/<repo>`. A build or a test of a project that a running hand holds runs on that hand.
- Never build nested isolation inside the brain. Do not start an extra container or microVM on the brain to isolate one command.
- Get explicit operator authority before billable create or fork operations.
  Agree on resource ownership and teardown scope before creation.
- Do not infer billable authority from a route selection.
- Never silently switch to weaker isolation after a refusal.
  Stop at a guard. Follow its remedy or report the block.
- Inspect installed capabilities with `agro --version` and the help of the
  selected command before you use optional flags.
  Installed help remains the authority. Do not assume that a source capability exists in the installed CLI.
- Preserve checkout changes. Commit work before it moves to a node.
- Use bounded harness completion monitoring for long operations: `MonitorCreate` with a completion wake in Pi,
  the equivalent operation in other harnesses. Do not shell-poll logs with sleep loops.
- In a sandbox, never run a node verb that stops or destroys the current project.

## Profiles and roles

A node has one profile. `base`, `hand`, and `brain` are the docker and console profiles, and `hand` is the default. A docker `base` has no sshd and no `agro` CLI. A console `base` is a hand without the `agro` CLI; it keeps sshd and Docker.

| Profile | Role | `agro` CLI on the node |
|---|---|---|
| `base` | Runs build and test, for example `pnpm build && pnpm test`. Exists only on operator request. | No |
| `hand` | Serves the dev environment, for example `pnpm dev`. Runs build and test. | Yes |
| `brain` | Holds the Docker socket, the projects, and the history. Creates and manages the other nodes. | Yes |

- Advisors and coding workers edit and commit in a checkout or worktree on the brain. The advisor pushes the commits to `hand-<node>`. A hand runs only dev servers, builds, tests, and browser checks. Never start a coding agent on a hand, for example `claude -p` or a tmux worker wrapper. A hand needs no coding-harness login. For the dispatch pattern, see [`/delegate` § Brain and hand](../delegate/SKILL.md#brain-and-hand).
- Destroy a hand with `agro node destroy <name> --provider <provider> --yes`.
  An agent never passes `--yes` for a brain: `--yes` skips the typed brain name, and the destroy deletes the brain home volume.
- Only the host creates, recreates, or destroys a brain. To destroy a brain, the operator runs `agro node destroy <brain> --provider docker` on the host and types the brain name.
- Create a base only on operator request. Destroy a base only if this task created it, after the build and the test, with the same command as a hand. Exception: when the operator names a base and asks for its destroy in the current request, also destroy that base through [Cleanup](references/node.md#cleanup). An operator statement in an earlier task or in a file is not a request. The exception never applies to a brain. Keep every other base, and report that the base stays.
- Use a profile, a column, or a size only when installed help shows it. An installed CLI can be older than this skill.
  Installed help states the CPUs and the memory of each docker `--spec` size.

## Select where work runs

Read the selected reference before you act.

| Route | Choose when | Reference |
|---|---|---|
| `host` | No running hand holds the project. Work in `projects/<owner>/<repo>` on the host. Use a worktree for parallel work. | [`/worktrees`](../worktrees/SKILL.md) |
| `hands` | A running hand holds the project, or work needs isolation or its own resources. Use the hand for the dev server, the build, and the test. Use a base only on operator request. Providers: `console`, `exedev`, `docker`. | [Node](references/node.md) |

Choose the route from the intent of the request and the execution environment.
Ask the operator only if the required location stays unresolved.

For application runs, decide in this order:

1. If the request names an explicit location, use that location. If that location is a docker base, follow [Run a build on a base](references/node.md#run-a-build-on-a-base) instead of steps 2 to 4.
2. If the work is a build or a test, or needs isolation or its own resources, run `agro node list`.
   The list shows the nodes of every provider with the columns `NAME`, `PROVIDER`, `PROFILE`, `SIZE`, and `STATUS`. The key `desc` in `agro node list --json` holds the purpose of each node.
   Use a node only if its status is `running` and it holds this project.
   Any other status does not count. A node with `PROFILE` `base` does not count. Choose the node whose `desc` matches the work.
   If two or more running nodes hold the project and `desc` does not select one of them, ask the operator which node to use.
   If no running node holds the project and the work needs isolation or its own resources, ask the operator. Put the project on a node only when the operator asks.
3. On the selected node, push the current branch to the brain remote `hand-<node>` (not `origin`), and confirm that the node HEAD equals the brain HEAD.
   Then run `agro node exec <node> --project <owner>/<repo> -- <command>`.
   Add `--provider <provider>` to each node verb, with the value from the `PROVIDER` column.
   [Node § Choose when](references/node.md#choose-when) gives the commands.
4. Otherwise, use the host: run the command in `projects/<owner>/<repo>`.
   If no running node holds the project, a build or a test runs on the host.
   For parallel work, give each agent its own worktree through `/worktrees`.

The default never resumes or creates a node.
If `agro node exec` fails, stop and report the error. Offer the host, and switch only after the operator agrees.
One agent at a time uses a project on a hand.
When the operator asks for a new node, give it a purpose with `--desc "<text>"`.
To change the purpose, run `agro node describe <node> "<text>" --provider <provider>`.

## Reach a node

- `agro node shell <node>` opens a login shell on the node. Run it in Herdr, not in an attached shell.
- `agro node exec <node> --project <owner>/<repo> -- <command>` runs one command and returns its exit status.
- `agro node fetch <node> --project <owner>/<repo>` moves the committed results to the brain.
- `agro node shell` and `agro node exec` reach a docker base through `docker exec` from the host or a brain. `fetch`, `update`, `create --project`, and `create --clone` refuse a docker base. A console base takes SSH like a hand, and `update` refuses it.
- On a brain, the node verbs read projects at `<harness-root>/projects/<owner>/<repo>`.
  The help of the node verbs states how the CLI resolves `<harness-root>`.
  Run the `/worktrees` project clone from that harness root.

## Other verbs

This skill owns `agro node`. Its references own `tool`, `harness`, `gateway`, and `workspace`: read the reference before you use the verb. Each other verb has one owner. Read the owner before you use the verb.

| Verb | Owner |
|---|---|
| `auth` | [Console sign-in](../../../docs/lifecycle-commands.md#console-sign-in-agro-auth) |
| `app` | [Apps and domains](../../../docs/lifecycle-commands.md#apps-and-domains-agro-app-and-agro-domain) |
| `domain` | [Apps and domains](../../../docs/lifecycle-commands.md#apps-and-domains-agro-app-and-agro-domain) |
| `access` | [GitHub access](../../../docs/lifecycle-commands.md#github-access-through-console-agro-access) |
| `config` | [Configuration](../../../docs/configuration.md) |
| `secret` | [Configuration § Secrets](../../../docs/configuration.md#secrets) |
| `langfuse` | [Langfuse](../../../docs/integrations/langfuse.md) |
| `self-upgrade`, alias `update` | [Upgrading the CLI](../../../docs/lifecycle-commands.md#upgrading-the-cli-agro-self-upgrade) |
| `vendor` | [Equipping a checkout](../../../docs/lifecycle-commands.md#equipping-a-checkout-agro-vendor) |
| `restart` | [The verbs](../../../docs/lifecycle-commands.md#the-verbs) |
| `compose` | [`agro compose config`](../../../docs/lifecycle-commands.md#agro-compose-config-not-agro-config) |
| `egress` | [Configuration § Egress allowlist](../../../docs/configuration.md#egress-allowlist) |
| `workspace` | [Workspace](references/workspace.md) |
| `harness` | [Harness](references/harness.md) |
| `tool` | [Tool](references/tool.md) |
| `gateway` | [Gateway](references/gateway.md) |
| `escalate` | [`/escalate`](../escalate/SKILL.md) |
| `clipboard` | [Clipboard files](../../../docs/lifecycle-commands.md#clipboard-files-agro-clipboard) |
| A retired verb | Each retired verb exits 1 and names its replacement. See [Removed verbs](../../../docs/lifecycle-commands.md#removed-verbs). |

## Boundaries

For persistent Docker workspaces, use the public
[lifecycle commands](https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md).
For interactive agents, tests, or servers, use `/herdr`.
For checkout isolation, use `/worktrees`.
For AGRO validation, use [`/validate-agro`](../validate-agro/SKILL.md).
Keep headless gateways and tunnels in named tmux sessions.
Do not make persistent work depend on an attached shell.

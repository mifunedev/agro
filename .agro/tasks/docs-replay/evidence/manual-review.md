# Manual review: docs and skill text against the built CLI (US-003)

Shape: server, CLI, or API (`.agro/skills/git/references/manual-review.md`).

- Commit measured: `3943b2497fec730335cace2800f062f8d348fb00`. This run replaces an earlier run at `b3c2fca7`.
- Date: 2026-12-19T03:59:15Z.
- Location: sandbox, local. Directory `/home/sandbox/harness/.worktrees/task/docs-replay`, branch `task/1806-docs-replay`.
- Node: v24.22.1.
- CLI: `.agro/cli/dist/agro.js`, built from this branch by the step in Setup. Git ignores `.agro/cli/dist`.
- Each output is copied from the observed run. A line `[...]` marks removed lines.

No step creates, changes, or removes a node. No cleanup is necessary. The node `mifune` existed before this run and does not belong to this task.

## Setup

Prerequisites: a checkout of the branch, Node 22 or newer, and `pnpm`. Runs in the sandbox, local.

```bash
pnpm build:harness
```

Output:

```text
> node build.mjs


  dist/agro.js  539.1kb

⚡ Done in 22ms
```

Exit status: 0.

## A. The help text

Prerequisites: Setup. Runs in the sandbox, local.

```bash
node .agro/cli/dist/agro.js node --help > <scratch>/help.txt
```

Redirect the output to a file. In this run, the output through a pipe stopped after 8192 or 16384 of the 20544 bytes. The table below gives this fact as disagreement 3.

Content of the file:

```text
agro node — Create and manage hands and console VMs from a brain or an operator host

Usage:
[...]
  agro node create --provider docker [--name <name>] [--spec <spec>] [--profile base|hand|brain] [--cpus <n>] [--memory <size>] [--project <owner>/<repo> | --clone <owner>/<repo>] [--desc "<text>"] [--volume <volume>] [--harness <id>]
[...]
  agro node fork <hand> --provider docker [--spec <spec>] [--cpus <n>] [--memory <size>] [--name <name>]
[...]
  agro node exec <hand> [--project <owner>/<repo>] -- <command...>
  agro node fetch <hand> --project <owner>/<repo>
[...]
  `list` prints one table with NAME, PROVIDER, PROFILE, SIZE, and STATUS.
  A - marks a value that the provider does not supply or that agro cannot
  read. An exe.dev row has no PROFILE and no SIZE. SIZE is the spec name. For
  a docker hand whose container limits differ from the `--spec` table, SIZE
  is the limits, for example 2c/4g for 2 CPUs and 4 GiB.
  `list --json` prints the keys of each provider plus provider, profile,
  size, and desc. An absent value is null. desc is the description of the
  hand in ${AGRO_HOME:-~/.agro}/hands.json.
[...]
goes to /etc/ssh/agro_authorized_keys/sandbox in the hand. `--spec` takes
n2 (1 CPU, 2 GiB), n4 (2 CPUs, 4 GiB), n8 (4 CPUs, 8 GiB), n16 (4 CPUs,
16 GiB), n32 (8 CPUs, 32 GiB), or n64 (8 CPUs, 64 GiB). The default is n4.
[...]
For a brain, `destroy` asks for the typed brain name instead, and
`docker volume rm` removes its home volume. Without a terminal, it exits 1
unless --yes is given. --keep-volume keeps the home volume of a brain and
applies to no other node. --disposable, --profile, --docker,
--t3, --code-server, --desktop, --ssh-key, --count, and --json apply only
to `create` for console hands. `list --json` prints name, provider,
profile, size, status, spec, sshHost, sshPort, desc, and installSet. spec is
the spec label. installSet is the parsed
/home/sandbox/.agro/install-set.json of a running hand, else null.
[...]
For a docker node, `--profile` sets the role. The profile defaults to hand.
A hand serves the dev environment: sshd and the pinned agro install. A base
runs build and test: it has no sshd and no agro, and `agro node shell` and
`agro node exec` reach it through docker exec from the host or a brain.
`fetch`, `update`, `--project`, and `--clone` refuse a base. A brain holds
the host Docker socket.
[...]
Only the host creates, recreates to, or destroys a docker brain. Inside a
brain, where /etc/mifunetu-contract and the Docker socket exist,
`create --profile brain`, `recreate --docker-socket`, `recreate` of a brain,
and `destroy` of a brain exit 1 before any change.
[...]
```

Exit status: 0.

## B. The docker list

Prerequisites: Setup, and a Docker daemon that answers `docker version`. Runs in the sandbox, local. The rows depend on the Docker host of the reviewer.

1. Run the text list:

   ```bash
   node .agro/cli/dist/agro.js node list --provider docker
   ```

   Output:

   ```text
   NAME    PROVIDER  PROFILE  SIZE   STATUS
   mifune  docker    hand     2c/4g  running
   ```

   Exit status: 0.

2. Run the JSON list:

   ```bash
   node .agro/cli/dist/agro.js node list --provider docker --json
   ```

   Output:

   ```text
   [{"name":"mifune","status":"running","spec":"n2","sshHost":"agro-hand-mifune","sshPort":null,"installSet":null,"provider":"docker","profile":"hand","size":"2c/4g","desc":"Local docker hand, mifunetu 0.48.0. VS Code attaches as sandbox. No project checked out yet."}]
   ```

   Exit status: 0.

The list removes the stored description of a docker node that no longer exists. Here it removed nothing: the SHA-256 of `~/.agro/hands.json` was the same before and after the run.

## C. Failure path: a base refuses a project

Prerequisites: Setup. Runs in the sandbox, local.

The source shows that this refusal comes before any docker command of the create. `parseCreate` in `.agro/cli/src/commands/hands.ts` returns the error. `runHands` returns that error before it calls `commandPreflight` and before it opens the provider.

1. Request a base with a project:

   ```bash
   node .agro/cli/dist/agro.js node create --provider docker --name agro-docs-6a --profile base --project acme/widget
   ```

   Output:

   ```text
   agro node create: --project needs sshd and agro, and a base has no sshd and no agro CLI; use --profile hand
   ```

   Exit status: 1.

2. Run the list again:

   ```bash
   node .agro/cli/dist/agro.js node list --provider docker
   ```

   Output:

   ```text
   NAME    PROVIDER  PROFILE  SIZE   STATUS
   mifune  docker    hand     2c/4g  running
   ```

   Exit status: 0. The list shows no node `agro-docs-6a`.

## D. The text checks

Prerequisites: a checkout of the branch with its dependencies installed. Runs in the sandbox, local.

1. Search for the removed column:

   ```bash
   grep -rn 'DESC' .agro/skills/agro docs/lifecycle-commands.md
   ```

   Output: none. Exit status: 1, because no line matches.

2. Run the skill test:

   ```bash
   npx vitest run .agro/scripts/__tests__/agro-skill.test.ts
   ```

   Output:

   ```text
    Test Files  1 passed (1)
         Tests  13 passed (13)
   ```

   Exit status: 0.

## Transcript against the docs

"Docs" is `docs/lifecycle-commands.md`. "Skill" is `.agro/skills/agro/SKILL.md`. "Node reference" is `.agro/skills/agro/references/node.md`. Line numbers are those of the measured commit.

| Step | Observed fact | Stated at | Result |
|---|---|---|---|
| A | Docker `create` takes `--profile base\|hand\|brain`, `--cpus`, `--memory`, `--volume`, and `--harness` | Docs 102 | Agrees |
| A | Docker `fork` takes `--spec`, `--cpus`, and `--memory` | Docs 102 | Agrees |
| A | The docker profile defaults to `hand` | Docs 35, Skill 46 | Agrees |
| A | A base has no sshd and no `agro`. A brain holds the Docker socket | Docs 39 to 41, Skill 50 to 52 | Agrees |
| A | The six sizes and the default `n4` | Docs 1209 to 1216 | Agrees |
| A | A brain destroy asks for the typed name, removes the home volume, and exits 1 without a terminal and without `--yes` | Docs 1184 to 1187, Skill 55 to 56, Node reference 253 | Agrees |
| A | `--keep-volume` applies only to a brain | Docs 1187 to 1188 | Agrees |
| A | Only the host creates, recreates, or destroys a brain | Docs 1131 to 1133, Skill 56 | Agrees |
| A, B | The columns are `NAME`, `PROVIDER`, `PROFILE`, `SIZE`, and `STATUS` | Docs 676 to 677, Skill 77 | Agrees |
| B | `mifune` has the spec label `n2` and the size `2c/4g`, because its limits differ from the `n2` row | Docs 680 to 682 | Agrees |
| B | The JSON has `provider`, `profile`, `size`, and `desc` | Docs 685 to 687, Skill 77 | Agrees |
| B | `installSet` is `null` for the running hand `mifune` | Docs 1319 to 1322 | Agrees: the docs give `null` also for a file that the CLI cannot read or parse |
| C | A base refuses `--project` and exits 1 | Docs 774 to 775, Skill 101 | Agrees |
| A | The help says that `--profile` applies only to `create` for console hands | Docs 923 to 924, Skill 46 | Disagrees, see 1 |
| A | Base procedure: the help gives `create --provider docker --profile base --name`, `exec <hand> [--project <owner>/<repo>] -- <command...>`, and `exec` on a base through `docker exec` from the host or a brain. A base refuses `fetch` | Node reference 203 to 241, Skill 75 | Agrees, with the help wording in 2. The review ran no step of the procedure on a base |

Disagreements:

1. The help contradicts itself. The docker section lists `--profile` as a flag "only to `create` for console hands". The usage line and a later paragraph of the same help give `--profile base|hand|brain` for docker. The docs and the skill agree with the usage line.
2. The help says that "`--project`" refuses a base, and names no verb. Only `create --project` refuses a base (docs 774, skill 101). `runExec` in `.agro/cli/src/commands/hands.ts` accepts `exec --project` on a base, and the base procedure uses `exec --project`.
3. The help is incomplete through a pipe. `node .agro/cli/dist/agro.js node --help | wc -c` printed 8192 in one run and 16384 in two runs. The redirected file has 20544 bytes. The skill tells an agent to read installed help, so an agent that filters the help through a pipe can miss the docker section.

The three defects are in the CLI, which is out of scope for this task. The task changes no file in `.agro/cli`.

The earlier run recorded a disagreement about `installSet`. Commit `9c483134` repaired the docs. The help still omits the case of a file that the CLI cannot read or parse. The review did not inspect `mifune` to find the cause of its `null`.

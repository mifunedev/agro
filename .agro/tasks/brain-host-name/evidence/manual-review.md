# Manual review: brain host names and networks in the built CLI (US-004)

Shape: server, CLI, or API (`.agro/skills/git/references/manual-review.md`).

- Commit measured: `99094db783b16f4031d2a4bacdb1771a76d14175`.
- Date: 2026-12-19T04:38:22Z.
- Location: sandbox, local. Directory `/home/sandbox/harness/.worktrees/task/brain-host-name`, branch `task/1816-brain-host-name`.
- Node: v24.22.1.
- CLI: `.agro/cli/dist/agro.js`, built from this branch by the step in Setup. Git ignores `.agro/cli/dist`.
- Each output is copied from the observed run. A line `[...]` marks removed lines.

**Limit of this review.** No live agro brain ran. Only tests with a fake Docker runner prove the host name fix and the network fix. The tests are in `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts`. The steps below show the help text, the list, and a refusal outside the fix.

No step creates, changes, or removes a node. No cleanup is necessary. The node `mifune` existed before this run and does not belong to this task.

## Setup

Prerequisites: a checkout of the branch, Node 22 or newer, and `pnpm`. Runs in the sandbox, local.

```bash
pnpm build:harness
```

Output:

```text
[...]
> node build.mjs


  dist/agro.js  540.9kb

⚡ Done in 25ms
```

Exit status: 0.

## A. The changed help paragraph

Prerequisites: Setup. Runs in the sandbox, local.

```bash
node .agro/cli/dist/agro.js node --help > <scratch>/help.txt
```

Redirect the output to a file, because help through a pipe can stop early (issue #1813). The file has 21108 bytes.

Content of the file, lines 310 to 321:

```text
[...]
the other mode created.
A brain container needs one of two host names: the first 12 characters of the
container id, or agro-hand-<name>, which `create --profile brain` and
`recreate --docker-socket` set. For agro-hand-<name>, the provider checks
the container name, the configured host name, the label agro.hand=1, and the
Docker socket mount. The verbs refuse each other host name.
Only a brain container with the host name agro-hand-<name> can use the
default bridge network, or agro-hands as its only network, for example after
`recreate --docker-socket` of a hand. Each other brain container needs a
user-defined network other than agro-hands that is not internal. The provider
refuses host, none, and a brain with only internal networks (egress mode) for
each host name.
[...]
```

Exit status: 0.

The same facts are in `docs/lifecycle-commands.md` and in `.agro/skills/agro/references/node.md`.

## B. The docker list

Prerequisites: Setup, and a Docker daemon that answers `docker version`. Runs in the sandbox, local. The rows depend on the Docker host of the reviewer.

```bash
node .agro/cli/dist/agro.js node list --provider docker
```

Output:

```text
NAME    PROVIDER  PROFILE  SIZE   STATUS
mifune  docker    hand     2c/4g  running
```

Exit status: 0.

`list` does not connect the brain container to `agro-hands`. `list` removes the stored description of a docker node that no longer exists. Here it removed nothing: the SHA-256 of `~/.agro/hands.json` was the same before and after the run.

## C. Failure path: a docker list refuses operator authority

Prerequisites: Setup. Runs in the sandbox, local.

The verb `list` creates and changes no node, so this step is safe even if the refusal fails. `runHands` in `.agro/cli/src/commands/hands.ts` returns this refusal before it calls `commandPreflight`. Thus the refusal comes before any docker command.

1. Request the docker list with `--operator`:

   ```bash
   node .agro/cli/dist/agro.js node list --provider docker --operator
   ```

   Output:

   ```text
   agro node list: --operator applies only to console hands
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

   Exit status: 0. The list is the same as in step B.

## D. The tests that prove the fix

Prerequisites: a checkout of the branch with its dependencies installed. Runs in the sandbox, local. The tests use a fake Docker runner and create no container.

```bash
npx vitest run .agro/cli/src/lib/hands/__tests__/docker-provider.test.ts .agro/cli/src/commands/__tests__/hands-docker.test.ts
```

Output:

```text
[...]
 Test Files  2 passed (2)
      Tests  610 passed (610)
[...]
```

Exit status: 0.

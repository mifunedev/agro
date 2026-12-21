# Manual review: docker node sizes (E5)

This file records an observed run of the branch build on 2026-12-18. The
operator approved the node names `agro-size-e5a` and `agro-size-e5b` on local
Docker only. The run created both nodes and destroyed both nodes at the end.
The run touched no other node.

Prerequisites: the branch `feat/1796-node-sizes` at commit `1f81b93c`, built
with `pnpm build` (exit status 0). Docker 29.9.3 is reachable through the
mounted Docker socket.

Location: the sandbox, local. Each command runs from the execution directory
`/home/sandbox/harness/.worktrees/task/node-sizes`.

**A. Read-only checks before any create**

1. Check that the Docker server answers:

   ```bash
   docker version --format '{{.Server.Version}}'
   ```

   Output:

   ```text
   29.9.3
   ```

   Exit status: 0.

2. List the docker nodes:

   ```bash
   node .agro/cli/dist/agro.js node list --provider docker
   ```

   Output:

   ```text
   NAME    PROVIDER  STATUS   DESC
   mifune  docker    running  Local docker hand, mifunetu 0.48.0. VS Code attaches as sandbox. No project checked out yet.
   ```

   Exit status: 0.

3. Confirm that no container and no volume uses one of the two names. The
   pattern also matches the container form `agro-hand-agro-size-e5a` and
   `agro-hand-agro-size-e5b`:

   ```bash
   { docker ps -a --format '{{.Names}}'; docker volume ls --format '{{.Name}}'; } | grep -E 'agro-size-e5[ab]'
   ```

   Output: no line. Exit status of `grep`: 1, which means no match.

**B. Create the two nodes**

1. Create `agro-size-e5a` with the default spec:

   ```bash
   node .agro/cli/dist/agro.js node create --provider docker --name agro-size-e5a
   ```

   Output on stdout:

   ```text
   name: agro-size-e5a
   status: running
   spec: n4
   ssh host: agro-hand-agro-size-e5a
   ```

   Output on stderr: no line. The command gives no `--spec`, so it prints no
   size notice. Exit status: 0.

2. Create `agro-size-e5b` with `--spec n4 --cpus 1 --memory 1g`:

   ```bash
   node .agro/cli/dist/agro.js node create --provider docker --name agro-size-e5b --spec n4 --cpus 1 --memory 1g
   ```

   Output on stdout:

   ```text
   name: agro-size-e5b
   status: running
   spec: n4
   ssh host: agro-hand-agro-size-e5b
   ```

   Output on stderr:

   ```text
   agro node create: --spec n4 on docker now means 2 CPUs and 4 GiB; it meant 4 CPUs and 8 GiB before this release
   ```

   Exit status: 0.

**C. Inspect the limits of each container**

1. Read the CPU and memory limits of `agro-size-e5a`:

   ```bash
   docker container inspect --format '{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}' agro-hand-agro-size-e5a
   ```

   Output:

   ```text
   2000000000 4294967296
   ```

   Exit status: 0. The container has 2 CPUs and 4 GiB, the `n4` table values.

2. Read the CPU and memory limits of `agro-size-e5b`:

   ```bash
   docker container inspect --format '{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}' agro-hand-agro-size-e5b
   ```

   Output:

   ```text
   1000000000 1073741824
   ```

   Exit status: 0. The container has 1 CPU and 1 GiB, the override values.

3. Read the spec label of each container:

   ```bash
   docker container inspect --format '{{index .Config.Labels "agro.hand.spec"}}' agro-hand-agro-size-e5a
   docker container inspect --format '{{index .Config.Labels "agro.hand.spec"}}' agro-hand-agro-size-e5b
   ```

   Output:

   ```text
   n4
   n4
   ```

   Exit status: 0 for each command. The label keeps the spec name when the
   overrides are given.

**D. Record one refusal**

1. Give a spec that is not in the table:

   ```bash
   node .agro/cli/dist/agro.js node create --provider docker --name agro-size-e5c --spec n3
   ```

   Output:

   ```text
   agro node create: --spec must be one of n2, n4, n8, n16, n32, n64 (got "n3")
   ```

   Exit status: 1.

2. Confirm that the refusal created nothing:

   ```bash
   { docker ps -a --format '{{.Names}}'; docker volume ls --format '{{.Name}}'; } | grep -E 'agro-size-e5c'
   ```

   Output: no line. Exit status of `grep`: 1, which means no match.

**E. Destroy the two nodes**

1. Destroy each node:

   ```bash
   node .agro/cli/dist/agro.js node destroy agro-size-e5a --provider docker --yes
   node .agro/cli/dist/agro.js node destroy agro-size-e5b --provider docker --yes
   ```

   Output:

   ```text
   destroyed agro-size-e5a
   destroyed agro-size-e5b
   ```

   Exit status: 0 for each command.

2. Confirm that no container and no volume of the run remains:

   ```bash
   { docker ps -a --format '{{.Names}}'; docker volume ls --format '{{.Name}}'; } | grep -E 'agro-size-e5'
   ```

   Output: no line. Exit status of `grep`: 1, which means no match.

3. List the docker nodes:

   ```bash
   node .agro/cli/dist/agro.js node list --provider docker
   ```

   Output:

   ```text
   NAME    PROVIDER  STATUS   DESC
   mifune  docker    running  Local docker hand, mifunetu 0.48.0. VS Code attaches as sandbox. No project checked out yet.
   ```

   Exit status: 0. The list equals the list before the run.

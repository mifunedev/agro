# Manual review: docker node profiles (E2)

This file records an observed run of the branch build on 2026-12-18. The
operator approved the node names `agro-base-e2`, `agro-hand-e2`, and
`agro-brain-e2`. The run created the base and the hand. The run did not create
the brain. See [Brain not created](#brain-not-created).

Prerequisites: the branch `feat/1794-node-profiles` at commit `17b6197d`, built
with `pnpm build`. Docker 29.9.3 is reachable through `/var/run/docker.sock`.

Location: the sandbox, local. The sandbox mounts the Docker socket, so the CLI
runs as a brain in container mode. Container mode publishes no SSH port, so
`ports={}` is the expected value for each node.

**A. Read-only checks before any create**

1. List the docker nodes:

   ```bash
   node .agro/cli/dist/agro.js node list --provider docker
   ```

   Output:

   ```text
   NAME    PROVIDER  STATUS   DESC
   mifune  docker    running  Local docker hand, mifunetu 0.48.0. VS Code attaches as sandbox. No project checked out yet.
   ```

   Exit status: 0.

2. Confirm that no container and no volume uses one of the three names.
   A docker node container has the prefix `agro-hand-`, so the check also
   matches `agro-hand-agro-*-e2`:

   ```bash
   { docker ps -a --format '{{.Names}}'; docker volume ls --format '{{.Name}}'; } | grep -E 'agro-(base|hand|brain)-e2|agro-hand-agro-.*-e2'
   ```

   Output: no line. Exit status of `grep`: 1, which means no match. Each
   `docker` command exits 0.

**B. Create a base and a hand**

1. Create the base:

   ```bash
   node .agro/cli/dist/agro.js node create --provider docker --name agro-base-e2 --profile base
   ```

   Output:

   ```text
   name: agro-base-e2
   status: running
   spec: n2
   ssh host: -
   ```

   Exit status: 0. The base has no SSH host.

2. Create the hand with the default profile:

   ```bash
   node .agro/cli/dist/agro.js node create --provider docker --name agro-hand-e2
   ```

   Output:

   ```text
   name: agro-hand-e2
   status: running
   spec: n2
   ssh host: agro-hand-agro-hand-e2
   ```

   Exit status: 0.

**C. Inspect each container**

1. Read the profile label, the mount destinations, and the published ports of
   each container:

   ```bash
   docker inspect --format 'profile={{index .Config.Labels "agro.hand.profile"}} mounts={{range .Mounts}}{{.Destination}} {{end}}ports={{json .NetworkSettings.Ports}}' agro-hand-agro-base-e2
   docker inspect --format 'profile={{index .Config.Labels "agro.hand.profile"}} mounts={{range .Mounts}}{{.Destination}} {{end}}ports={{json .NetworkSettings.Ports}}' agro-hand-agro-hand-e2
   ```

   Output:

   ```text
   profile=base mounts=/home/sandbox ports={}
   profile=hand mounts=/home/sandbox ports={}
   ```

   Exit status: 0 for each command. Neither container mounts
   `/var/run/docker.sock`.

2. List the processes of each container:

   ```bash
   docker top agro-hand-agro-base-e2 -o pid,user,args
   docker top agro-hand-agro-hand-e2 -o pid,user,args
   ```

   Output, trimmed. This transcript replaces the middle of the long start
   script of the hand with `...`:

   ```text
   PID                 USER                COMMAND
   18596               root                /sbin/docker-init -- sh -c exec sleep infinity
   18620               root                sleep infinity

   PID                 USER                COMMAND
   19112               root                /sbin/docker-init -- sh -c install -d -m 755 -o root -g root /etc/ssh/agro_authorized_keys && ... && exec /usr/sbin/sshd -D -e
   19144               root                sshd: /usr/sbin/sshd -D -e [listener] 0 of 10-100 startups
   ```

   Exit status: 0 for each command. The base runs `sleep infinity` under
   `docker-init` and has no `sshd` process. The hand runs `sshd`.

**D. Reach the base**

1. Run a command on the base:

   ```bash
   node .agro/cli/dist/agro.js node exec agro-base-e2 --provider docker -- uname -a
   ```

   Output:

   ```text
   Linux agro-hand-agro-base-e2 6.18.58.1-microsoft-standard-WSL2 #1 SMP PREEMPT_DYNAMIC Tue Oct 27 00:24:11 UTC 2026 x86_64 GNU/Linux
   ```

   Exit status: 0.

2. Failure path. Fetch a project from the base:

   ```bash
   AGRO_HOME=<state dir> node .agro/cli/dist/agro.js node fetch agro-base-e2 --provider docker --project mifunedev/agro-console
   ```

   `fetch` reads the brain project from `$AGRO_HOME/workspaces/harness`. In
   this sandbox, the harness is at `/home/sandbox/harness`. The run sets
   `AGRO_HOME` to a scratch directory where `workspaces/harness` is a link to
   `/home/sandbox/harness`.

   Output:

   ```text
   agro node fetch: hand agro-base-e2 is a base; a base has no sshd and no agro CLI
   ```

   Exit status: 1.

   Without that `AGRO_HOME`, `fetch` stops at the project check before the
   base check. Output:
   `agro node fetch: brain project /home/sandbox/.agro/workspaces/harness/projects/acme/widget not found`.
   Exit status: 1.

3. List the docker nodes:

   ```bash
   node .agro/cli/dist/agro.js node list --provider docker
   ```

   Output:

   ```text
   NAME          PROVIDER  STATUS   DESC
   agro-hand-e2  docker    running  -
   agro-base-e2  docker    running  -
   mifune        docker    running  Local docker hand, mifunetu 0.48.0. VS Code attaches as sandbox. No project checked out yet.
   ```

   Exit status: 0.

**E. Cleanup**

1. Destroy the two nodes:

   ```bash
   node .agro/cli/dist/agro.js node destroy agro-base-e2 --provider docker --yes
   node .agro/cli/dist/agro.js node destroy agro-hand-e2 --provider docker --yes
   ```

   Output:

   ```text
   destroyed agro-base-e2
   destroyed agro-hand-e2
   ```

   Exit status: 0 for each command.

2. Confirm that no labeled container and no volume of the run remains:

   ```bash
   docker ps -a --filter label=agro.hand.name --format '{{.Names}}'
   docker volume ls --format '{{.Name}}' | grep -E 'agro-(base|hand|brain)-e2'
   ```

   Output of `docker ps`:

   ```text
   agro-hand-mifune
   ```

   Exit status of `docker ps`: 0. The output of `grep` has no line, and its
   exit status is 1. The node `mifune` existed before the run.

## Brain not created

`agro node destroy` refuses a node that mounts the Docker socket. The
refusal names `agro destroy <name>` on the host. The run may not use
`agro destroy`. Thus the run could not remove a brain that it created, and
the run did not create `agro-brain-e2`. The unit tests in
`docker-provider.test.ts` and `hands-docker.test.ts` pin the `docker run`
arguments of a brain: the socket mount, `AGRO_GUARD_SETTINGS`,
`BRAIN_START_SCRIPT`, and the label `agro.hand.profile=brain`.

To capture the brain on the host, run these commands. Then remove the brain
with `agro destroy agro-brain-e2` on the host:

```bash
agro node create --provider docker --name agro-brain-e2 --profile brain
docker inspect --format 'profile={{index .Config.Labels "agro.hand.profile"}} mounts={{range .Mounts}}{{.Destination}} {{end}}' agro-hand-agro-brain-e2
```

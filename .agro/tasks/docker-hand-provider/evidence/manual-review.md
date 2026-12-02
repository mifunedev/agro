# US-006 manual review: `agro hands --provider docker` end to end

Brain: the sandbox container `agro-sbx-local` with the host Docker socket, 2026-12-01.
Branch `feat/1694-docker-hand-provider` at `6c5e1683`, fresh build.
`E` is a new temp directory: `E=/tmp/claude-1000/-home-sandbox-harness/96009caa-22b6-423e-9df8-3654c7143e87/scratchpad/e2e`.
Each command ran from `/home/sandbox/harness` with the literal path in place of `$E`.
Every agro call passed `AGRO_HOME=$E/agro-home` in the environment of the call; no env file was written.
The review did not read `~/.ssh` or `~/.docker/config.json`. The image was present; no pull ran.
Output is verbatim; `exit=` is the status of the command.

## 1. Fresh build and preflight

```sh
npm run build:harness
```

```
  dist/agro.js  463.0kb

⚡ Done in 23ms
exit=0
```

```sh
node .agro/cli/dist/agro.js --version
```

```
0.41.1
exit=0
```

```sh
docker ps -a --filter label=agro.hand=1 -q
docker volume ls --filter name=agro-hand- -q
```

```
exit=0
exit=0
```

Both listings are empty before the review.

```sh
docker version --format '{{.Server.Version}}'
```

```
29.9.3
exit=0
```

## 2. Temp project as input path

```sh
mkdir $E && mkdir -p $E/agro-home $E/harness/projects/e2e && git init -q -b main $E/harness/projects/e2e/demo && git -C $E/harness/projects/e2e/demo -c user.name=brain -c user.email=brain@example.invalid commit -q --allow-empty -m 'initial commit on brain' && git -C $E/harness/projects/e2e/demo log --oneline
```

```
a15570c initial commit on brain
exit=0
```

```sh
printf '{"version":1,"harnessRoot":"$E/harness"}\n' > $E/agro-home/config.json && cat $E/agro-home/config.json
```

```
{"version":1,"harnessRoot":"/tmp/claude-1000/-home-sandbox-harness/96009caa-22b6-423e-9df8-3654c7143e87/scratchpad/e2e/harness"}
exit=0
```

## 3. Create, list, caps, exec, commit, fetch, destroy

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker create --name e2e --project e2e/demo
```

```
name: e2e
status: running
spec: n2
ssh host: agro-hand-e2e
project: ~/projects/e2e/demo
Warning: Permanently added 'a0a2ccf0222898ac8ac17b3b7e31d9bce54b9cb7d79d687b53371ae262fa303f' (ED25519) to the list of known hosts.
To agro-hand-e2e:projects/e2e/demo
 * [new branch]      main -> main
remote: hand-e2e
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker list
```

```
NAME  STATUS   SPEC  SSH HOST
e2e   running  n2    agro-hand-e2e
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker list --json
```

```
[{"name":"e2e","status":"running","spec":"n2","sshHost":"agro-hand-e2e","sshPort":null}]
exit=0
```

```sh
docker inspect --format '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NanoCpus}} {{.HostConfig.PidsLimit}} {{.HostConfig.OomScoreAdj}}' agro-hand-e2e
```

```
4294967296 4294967296 2000000000 1024 1000
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker exec e2e -- agro --version
```

```
0.41.1
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker exec e2e --project e2e/demo -- git -c user.name=hand -c user.email=hand@example.invalid commit --allow-empty -m "commit from hand"
```

```
[main 2fc3c08] commit from hand
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker exec e2e --project e2e/demo -- git log --oneline -2
```

```
2fc3c08 commit from hand
a15570c initial commit on brain
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker fetch e2e --project e2e/demo
```

```
From agro-hand-e2e:projects/e2e/demo
   a15570c..2fc3c08  main       -> hand-e2e/main
exit=0
```

```sh
git -C $E/harness/projects/e2e/demo log --oneline hand-e2e/main -2
```

```
2fc3c08 commit from hand
a15570c initial commit on brain
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker destroy e2e --yes
docker ps -a --filter label=agro.hand=1 -q
docker volume ls --filter name=agro-hand- -q
```

```
destroyed e2e
exit=0
exit=0
exit=0
```

## 4. Memory-cap kill

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker create --name oom --spec n1
```

```
name: oom
status: running
spec: n1
ssh host: agro-hand-oom
exit=0
```

```sh
docker inspect --format '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NanoCpus}} {{.HostConfig.PidsLimit}} {{.HostConfig.OomScoreAdj}}' agro-hand-oom
```

```
2147483648 2147483648 1000000000 1024 1000
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker exec oom -- cat /sys/fs/cgroup/memory.events
```

```
Warning: Permanently added '57e19066993a058c3a387002a9da206da61f6ac8c5210b1d9179f83692dbcb70' (ED25519) to the list of known hosts.
low 0
high 0
max 0
oom 0
oom_kill 0
oom_group_kill 0
exit=0
```

First attempt: node runs as the remote command itself. The shell execs node, so the
kernel kill reaches sshd as a signal. The OpenSSH client reports a remote signal death
as 255, not as an exit status. The output went through `| tail -5` and was empty.

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker exec oom -- node -e 'const a=[];for(;;)a.push(Buffer.alloc(64*1024*1024,1))' 2>&1 | tail -5
```

```
exit=255
```

```sh
docker inspect --format '{{.State.Status}} {{.State.OOMKilled}}' agro-hand-oom
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker exec oom -- cat /sys/fs/cgroup/memory.events
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker exec oom -- agro --version
```

```
running true
exit=0
low 0
high 0
max 28
oom 1
oom_kill 1
oom_group_kill 0
exit=0
0.41.1
exit=0
```

Retry (one): a `sh -c` wrapper keeps the shell alive and returns the node exit status.

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker exec oom -- sh -c 'node -e "const a=[];for(;;)a.push(Buffer.alloc(64*1024*1024,1))"; rc=$?; echo node_exit=$rc; exit $rc'
```

```
Killed
node_exit=137
exit=137
```

```sh
docker inspect --format '{{.State.Status}} {{.State.OOMKilled}}' agro-hand-oom
```

```
running true
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker exec oom -- cat /sys/fs/cgroup/memory.events
```

```
low 0
high 0
max 68
oom 2
oom_kill 2
oom_group_kill 0
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker exec oom -- agro --version
```

```
0.41.1
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker destroy oom --yes
docker ps -a --filter label=agro.hand=1 -q
```

```
destroyed oom
exit=0
exit=0
```

## 5. Admission refusal

No hand runs at this point.

```sh
docker info --format '{{.MemTotal}}'
```

```
25196412928
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker create --name big --spec n10
```

```
agro hands create: refusing n10: hand memory caps would total 20.0 GiB, above the 75% limit of 17.6 GiB of host memory
exit=1
```

```sh
docker ps -a --filter label=agro.hand=1 -q
docker ps -a --filter name=agro-hand-big -q
docker volume ls --filter name=agro-hand- -q
```

```
exit=0
exit=0
exit=0
```

## 6. Destroy of an unlabeled container refused

```sh
docker run -d --name agro-hand-unlabeled --entrypoint sleep ghcr.io/mifunedev/mifunetu:0.41.1 infinity
```

```
6725b01afd2de1bb6950751fffa2a300619de82380d14a1ada0ffeba1f6bfa79
exit=0
```

```sh
docker inspect --format '{{json .Config.Labels}}' agro-hand-unlabeled
```

```
{"desktop.docker.io/wsl-distro":"Ubuntu-24.04","org.opencontainers.image.licenses":"Apache-2.0","org.opencontainers.image.source":"https://github.com/mifunedev/agro","org.opencontainers.image.title":"mifunetu"}
exit=0
```

```sh
AGRO_HOME=$E/agro-home node .agro/cli/dist/agro.js hands --provider docker destroy unlabeled --yes
```

```
agro hands destroy: refusing to destroy agro-hand-unlabeled: it is not labeled agro.hand=1
exit=1
```

```sh
docker ps --filter name=agro-hand-unlabeled --format '{{.Names}} {{.Status}}'
```

```
agro-hand-unlabeled Up Less than a second
exit=0
```

```sh
docker rm -f agro-hand-unlabeled
```

```
agro-hand-unlabeled
exit=0
```

## 7. Final state

```sh
docker ps -a --filter label=agro.hand=1 -q
docker volume ls --filter name=agro-hand- -q
docker ps -a --filter name=agro-hand- --format '{{.Names}}'
docker images --filter reference='agro-hand-*' -q
```

```
exit=0
exit=0
exit=0
exit=0
```

```sh
rm -rf /tmp/claude-1000/-home-sandbox-harness/96009caa-22b6-423e-9df8-3654c7143e87/scratchpad/e2e
```

```
exit=0
```

## Observed

- The fresh build exits 0. `docker version` exits 0 with server `29.9.3` before the first create.
- `create --project` starts the hand, pushes the brain branch, and adds the remote `hand-e2e`. `list` and `list --json` show the running hand.
- The n2 caps are 4 GiB memory, 4 GiB memory+swap (swap off), 2 CPUs, 1024 pids, and OOM score adj 1000. The n1 caps are 2 GiB, 2 GiB, 1 CPU, 1024, 1000.
- `exec e2e -- agro --version` prints `0.41.1`. A commit made in the hand (`2fc3c08`) reaches the brain through `fetch` as `hand-e2e/main`. `destroy --yes` removes the container and the volume.
- The memory hog dies at the 2 GiB cap: node exits 137 (`Killed`), `OOMKilled` is `true`, `memory.events` counts `oom_kill`, the container stays `running`, and `agro --version` still works. Without a wrapper shell, `exec` returns 255, because ssh reports a remote signal death as 255.
- `create --spec n10` exits 1 with the 75% admission refusal (20.0 GiB > 17.6 GiB) and creates no container or volume.
- `destroy` of the unlabeled `agro-hand-unlabeled` exits 1, and the container still runs until the review removes it.
- The review ends with empty hand container, volume, and fork-image listings and no test container. The CLI added two host-key lines (aliases are the container ids) to the default known_hosts file; that is product behavior.

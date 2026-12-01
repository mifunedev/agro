# Input: docker hand provider (accepted direction)

Operator decision (2026-12-01): build a `docker` agro hands provider. A hand is a
mifunetu container with agro installed, on the brain's Docker host, with no
agro-console auth, and with hard resource caps so a hand CANNOT OOM or starve the host.
Accepted defaults: `--spec nN` = N CPUs and 2N GiB memory; default `n2`; `create`
refuses when the sum of hand memory caps would exceed 75% of host MemTotal.

## Architecture Brief (accepted)

Classification: ARCHITECTURAL — third provider behind the public `agro hands`
contract; new isolation boundary; resource-cap contract.

Current state (facts):
- Providers: console, exedev (`.agro/cli/src/lib/host-config.ts:16` HAND_PROVIDER_IDS;
  `lib/hands/provider.ts` HandProvider interface; `lib/hands/console-provider.ts`,
  `lib/hands/exedev-provider.ts`). Both need external auth.
- exec/fetch/project push are SSH + git remote `sshDest:path`
  (`.agro/cli/src/commands/hands.ts` runSsh ~:124, remote add ~:570, runExec ~:846).
- `agro run` docker target (`lib/execution/ephemeral-target.ts`) sets no resource caps.
- mifunetu: user sandbox uid 1000, WORKDIR /home/sandbox, includes openssh-server
  (`.devcontainer/Dockerfile:1-7`, ADR #1635).
- `ghcr.io/mifunedev/mifunetu:0.41.1` pulls anonymously. In this sandbox the default
  Docker config has a broken credential helper; `DOCKER_CONFIG=<empty dir> docker pull`
  works.
- PoC 2026-12-01: `docker run --memory 2g --memory-swap 2g --cpus 2 --pids-limit 512`
  -> cgroup memory.max 2147483648, memory.swap.max 0, cpu.max 200000 100000, pids.max 512;
  `npm i -g @mifune/agro@0.41.1` works as sandbox without sudo; a node memory hog was
  killed (exit 137, OOMKilled=true) while the container kept running.
- Host: 25 GB RAM, 32 CPUs, cgroup v2. Brain container is on network
  `agro-sbx-local_default`; compose maps host.docker.internal:host-gateway.

Invariants:
- `agro hands` keeps no local state; Docker (label `agro.hand=1`) is the only hand list (ADR #1622).
- console and exedev behavior and tests unchanged.
- exec -> commit -> fetch contract and `~/projects/<owner>/<repo>` paths unchanged.
- No token, .env, or private key goes to a hand; only the brain public key.
- No verb touches a container without the hand label, nor the brain's own container.
- Caps are mandatory; there is no uncapped mode.

Recommendation (Option 3, SSH transport):
- Provider id `docker`, selected by `--provider docker` or `hands.provider docker`.
- Identity: container `agro-hand-<name>`, label `agro.hand=1`; remote `hand-<name>`.
- Image `ghcr.io/mifunedev/mifunetu:<cli version>`; create installs
  `@mifune/agro@<cli version>` and verifies `agro --version`.
- Named volume per hand at /home/sandbox; `--restart unless-stopped`.
- Caps: `--memory`, `--memory-swap` equal to memory, `--cpus`, `--pids-limit`,
  `--oom-score-adj 1000`; spec mapping and 75% admission check above.
- Network: containerized brain attaches the hand to the brain's own network and uses
  the container name (no host port); a non-containerized brain publishes sshd on
  127.0.0.1:<ephemeral>.
- sshd in the hand with the brain public key; reuse existing SSH/host-key/remote code.
- Verbs: pause=docker stop, resume=docker start, fork=commit + volume copy + run with the
  same caps, destroy=rm -f + volume rm (label-guarded).
- No auth; preflight = `docker version`. Pull with an empty DOCKER_CONFIG (public image).
- Failures: agro install fails -> create exits 1 and removes the container; no socket -> exit 2.

Validation needed: e2e create -> exec `agro --version` -> commit in hand -> fetch ->
destroy; admission refusal test; destroy refuses unlabeled container. Falsifier: sshd
cannot run in mifunetu without image changes, or the brain cannot reach a sibling
container on its network.

Surfaces: CLI provider + host-config ids + hands help; `docs/lifecycle-commands.md`;
CHANGELOG; `.agro/skills/sandbox` routing. Non-goals: disk/IO caps, GPUs, desktop,
docker-in-hand, remote Docker hosts. Changing `agro run` caps is out of scope.

Decision record: PROPOSE ADR: "docker is a third agro hands provider: label-discovered
mifunetu containers on the brain's Docker host, always resource-capped, with no console
auth". The advisor drafts it in the PR body; the operator decides on opening the issue.

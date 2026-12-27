Closes #1870

## Stories

- [x] US-001: The docker provider uses the node name as the container name
- [x] US-002: The default home volume is `<name>_workspace`
- [x] US-003: The docs, skills, and validation checks state the new name
- [x] US-004: A live run proves the name on real containers

## What the issue asked for

`agro node create --name agro-sbx-local` started the container `agro-hand-agro-sbx-local`. The operator asked for one name: the container, the host name, and the node match. The operator then asked for the same consistency in the default home volume.

## What was built

- A new docker node `<name>` of each profile has the container name `<name>`, the host name `<name>`, and the default volume `<name>_workspace`.
- Each verb still finds a legacy container `agro-hand-<name>` by `<name>`. `agro node recreate <name>` gives it the plain name. No existing volume gets a new name.
- The label `agro.hand.name` owns the identity. No verb acts on an unlabeled container or on a container of another node. `create` and `fork` refuse a name or a volume that exists.
- `destroy` of a hand keeps a volume that `--volume` mounted. A container label records the mount.
- A brain identifies itself by the new and the legacy host name. In container mode, the SSH host is `<name>.agro-hands`.
- `create --profile brain --volume` and the brain recreate paths print a `next:` line with `agro update`.
- `recreate` and `fork` print the real CPU and memory limits.

## Where it diverged

- ADR #1710 also adds the label `agro.node.id` and one network for each brain. This PR changes only the names.
- ADR #1710 removes derived volume names. This PR keeps a derived default, `<name>_workspace`, because the operator chose that form on 2026-12-27.
- The fork image keeps the repository name `agro-hand-<name>`. The prefix separates a local fork image from other images.
- A new node name needs 2 characters. Docker refuses a shorter container name. The old limit was 1 character.
- `create --volume <other>` also refuses when the default volume of that node name exists. The plan named this refusal only for `create` without `--volume`. The wider rule stops two home volumes for one node name.
- The advisor, not a worker, ran US-004. The host mode needs the Docker host, and workers run only in the sandbox.

## Manual review

`agro-pr` is `node .agro/cli/dist/agro.js` after `pnpm run build` on this branch. Each step runs on the Docker host, local. The full output is in [live.log](https://github.com/mifunedev/agro/blob/HEADSHA/.agro/tasks/node-container-name/evidence/live.log?raw=true).

Steps A to D match sections A to D of `live.log`. Section C shows the refusal of step A2 with other names. Section K shows the `destroy` of step D, after an extra `recreate`. Sections N and O show an interrupted recreate and a taken name. Section Q shows a volume that CLI 0.57.0 mounted. The live run used the build of `a803e6ba`. Step E matches section E, and its cleanup and step F match section L.

**A. A new node**

Prerequisites: Docker, and `~/.ssh/id_ed25519.pub` on the host.

1. Create a node and read its names:

   ```bash
   agro-pr node create --provider docker --name ncn-new --cpus 1 --memory 1g
   docker inspect ncn-new --format 'host={{.Config.Hostname}} volume={{range .Mounts}}{{.Name}}{{end}}'
   ```

   Expected output ends with `host=ncn-new volume=ncn-new_workspace`. Expected exit status: 0.

2. Failure path. Use the same name again:

   ```bash
   agro-pr node create --provider docker --name ncn-new --cpus 1 --memory 1g
   ```

   Expected output: `agro node create: a container named ncn-new already exists`. Expected exit status: 1.

**B. A legacy node**

Prerequisites: the released CLI 0.57.0 as `agro`.

1. Create a legacy node, then recreate it:

   ```bash
   agro node create --provider docker --name ncn-old --cpus 1 --memory 1g
   docker exec -u mifune agro-hand-ncn-old sh -c 'echo kept-b > ~/marker'
   agro-pr node recreate ncn-old --provider docker
   docker inspect ncn-old --format 'host={{.Config.Hostname}} volume={{range .Mounts}}{{.Name}}{{end}}'
   agro-pr node exec ncn-old --provider docker -- cat marker
   ```

   Expected output contains `host=ncn-old volume=agro-hand-ncn-old` and `kept-b`. Expected exit status: 0.

**C. A container that is not a node**

1. Failure path. Use a node verb on an unrelated container:

   ```bash
   docker run -d --name ncn-busy --entrypoint sleep ghcr.io/mifunedev/mifunetu:0.57.0 infinity
   agro-pr node destroy ncn-busy --provider docker --yes
   ```

   Expected output: `agro node destroy: refusing to destroy ncn-busy: it is not labeled agro.hand=1`. Expected exit status: 1.

**D. A kept volume**

1. Mount the volume of step A again on a node of the same name, then destroy the node:

   ```bash
   docker rm -f ncn-new
   agro-pr node create --provider docker --name ncn-new --volume ncn-new_workspace --cpus 1 --memory 1g
   agro-pr node destroy ncn-new --provider docker --yes
   docker volume ls -q --filter name=ncn-new_workspace
   ```

   Expected output ends with `ncn-new_workspace`. Expected exit status: 0.

**E. A brain on a kept volume**

1. Mount the home volume of a removed brain on a new brain:

   ```bash
   agro-pr node create --provider docker --name ncn-brain --profile brain --cpus 2 --memory 2g
   docker rm -f ncn-brain
   agro-pr node create --provider docker --name ncn-brain --profile brain --volume ncn-brain_workspace --cpus 2 --memory 2g
   docker inspect ncn-brain --format 'name={{.Name}} host={{.Config.Hostname}} volume={{range .Mounts}}{{.Name}} {{end}}'
   ```

   Expected output contains these lines. Expected exit status: 0.

   ```text
   next: run agro update --version 0.57.0 in the brain ncn-brain, because an older agro in its home volume rejects the new host name
   name=/ncn-brain host=ncn-brain volume=ncn-brain_workspace
   ```

2. Delete the brain and its volume:

   ```bash
   agro-pr node destroy ncn-brain --provider docker
   ```

   At the prompt, type `ncn-brain`. The live run used `--yes` instead. Expected output ends with `destroyed the brain ncn-brain: removed the container ncn-brain and the volume ncn-brain_workspace`. Expected exit status: 0.

**F. Cleanup**

1. Delete each resource:

   ```bash
   docker volume rm ncn-new_workspace
   agro-pr node destroy ncn-old --provider docker --yes
   docker rm -f ncn-busy
   ```

   Expected exit status: 0. `docker ps -a --filter name=ncn-` then prints no container.

## What remains unverified

- Podman. The network alias `<name>.agro-hands` has a unit test for the argument, and nobody ran a Podman brain.

## Next steps for the operator

After the release, do these steps on the host for an existing brain such as `agro-sbx-local`:

1. Run `agro update`.
2. Run `agro node recreate <name> --provider docker`. The command ends each session in the brain. The command refuses when the container has changes outside the home volume. Save these files. Then add the flag `--discard-container-changes`.
3. Run the `agro update` command from the `next:` line in the brain. CLI 0.57.0 or older rejects the new host name.
4. When the brain recreates a legacy hand, run the `git remote set-url` command that `agro node fetch` prints.

No decision stays open.

## Verification

- `pnpm run lint`: exit 0. The root script prints `No root lint configured`.
- `pnpm run typecheck`: exit 0.
- `pnpm run build`: exit 0.
- `pnpm test`: exit 0, with 5808 passed and 8 skipped.
- Sandbox-routing replay: all 17 cases match, for 13.01 USD of the approved 14 USD.
- Grading with 3 independent graders in each round: mean 0.926, 0.955, and 0.950. The last round is inside the grader spread.
- Unit tests, without a live run: a renamed legacy hand in container mode, with its new SSH host and the `fetch` remedy. Also `destroy` of a hand from CLI 0.57.0, which has no mount label.
- `/code-review high`: pass 1 gave 4 findings, and this PR fixes each one. Pass 2 at `39ce6c6f` gave no finding. The grading then found one path that deleted a kept volume, and `a803e6ba` fixes it. Pass 3 on the commits after `39ce6c6f` gave no finding.
- Live run on Docker: each section passed, and the lists of containers, volumes, and images are equal before and after.

## Lessons

- Fixed in this PR: the 1-character name limit, the kept volume in `destroy`, the kept volume that CLI 0.57.0 mounted, the `next:` line for a graduated hand, the network alias, the printed size, and tests that pin the names of ADR #1710.
- Dropped: the wrong remedy text in the shipped CLI 0.57.0, because a shipped version cannot change.
- Dropped: processes that the Slack supervisor tests leave behind, because the defect is test tooling outside this change.
- Dropped: the paid replay after an edit of a hashed file, because `sandbox-routing.test.ts` requires a current record. That repository rule is not an open decision.

## Checklist

- [x] Title is `FROM <source-branch> TO <target-branch>`
- [x] Base branch is the repository's integration branch
- [x] Closing keyword links every issue this PR completes
- [x] Every acceptance criterion in the linked issue is met
- [x] Tests written **before** implementation (TDD)
- [x] The repository's lint, typecheck, test, and build commands pass
- [x] No new dependencies, or each one is justified above
- [x] Changelog and user-facing documentation updated, or this is a pure chore

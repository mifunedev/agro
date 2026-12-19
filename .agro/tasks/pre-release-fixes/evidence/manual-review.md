# Manual review: node destroy, agy search guard, tier banner, and help text (US-005)

Shape: server, CLI, or API (`.agro/skills/git/references/manual-review.md`).

- Commit measured: `93eec71939735b0e3da5085cdcda4bf983e30543`.
- Date: 2026-12-19T06:18:10Z.
- Location: sandbox, local. Directory `/home/sandbox/harness/.worktrees/task/pre-release-fixes`, branch `task/1818-pre-release-fixes`.
- Node: v24.22.1.
- CLI: `.agro/cli/dist/agro.js`, built from this branch by the step in Setup. Git ignores `.agro/cli/dist`.
- `<scratch>` is a new temp directory in the session scratchpad.
- Each output is copied from the observed run. `<scratch>` replaces the temp path in the commands. A line `[...]` marks removed lines.

## What stays unverified

- **No live Docker.** Each `docker` call in step A went to a fake program. No step created, changed, or removed a container, an image, or a volume.
- **The successful brain destroy with `--keep-volume`.** The sandbox is a container with the brain contract, so the CLI refuses that destroy. Step A1 shows the refusal. Only tests with a fake Docker runner prove the destroy itself. The tests are in `.agro/cli/src/lib/hands/__tests__/docker-provider.test.ts` and `.agro/cli/src/commands/__tests__/hands-docker.test.ts`.
- **No live `agy` session.** Step B runs the wrapper through the repository tests.
- **No live node banner.** Step C uses temp roots, not a started node.

## Setup

Prerequisites: a checkout of the branch, Node 22 or newer, and `pnpm`. Runs in the sandbox, local.

```bash
pnpm build:harness
mkdir -p <scratch>/bin <scratch>/home <scratch>/agro
```

Output:

```text
[...]
  dist/agro.js  541.0kb

⚡ Done in 23ms
```

Exit status: 0.

Write the fake program below to `<scratch>/bin/docker` and set the execute permission of the file. The program writes each call to `$DOCKER_LOG`. An unknown call, for example `volume rm`, goes to the log and exits 1.

```sh
#!/bin/sh
printf '%s\n' "$*" >> "$DOCKER_LOG"
id=1111111111111111111111111111111111111111111111111111111111111111
for last; do :; done
case "$*" in
  "version "*) echo 27.0.0 ;;
  "context inspect "*) echo unix:///nonexistent/docker.sock ;;
  "container inspect --format {{.Id}}{{range "*) echo "$last review-net" ;;
  "container inspect --format {{json .Mounts}} "*)
    printf '%s\n' '[{"Type":"volume","Name":"agro-hand-review-brain","Destination":"/home/sandbox"},{"Type":"bind","Source":"/var/run/docker.sock","Destination":"/var/run/docker.sock"}]' ;;
  "container inspect "*" agro-hand-review-brain")
    printf '%s\t/agro-hand-review-brain\trunning\tmifunetu:fake\t1\treview-brain\tn4\thost\tbrain\t/home/sandbox,/var/run/docker.sock,\n' "$id" ;;
  "volume inspect "*" agro-hand-review-kept") printf '1\treview-kept\n' ;;
  "container inspect "*) echo "Error: No such container" >&2; exit 1 ;;
  *) echo "fake docker: no answer for $*" >&2; exit 1 ;;
esac
```

## A. Destroy keeps data

Prerequisites: Setup. Runs in the sandbox, local. `env -i` gives the CLI a `PATH` with only the fake `docker`, so the CLI cannot find the real program.

1. Destroy a brain and keep its volume:

   ```bash
   env -i PATH=<scratch>/bin HOME=<scratch>/home AGRO_HOME=<scratch>/agro DOCKER_LOG=<scratch>/brain.log \
     /usr/local/bin/node .agro/cli/dist/agro.js node destroy review-brain --provider docker --keep-volume --yes
   ```

   Output:

   ```text
   agro node destroy: refusing to destroy brain review-brain inside a brain: only the host creates, recreates, or destroys a brain; run agro node destroy review-brain --provider docker --keep-volume on the host
   ```

   Exit status: 1. The suggested command keeps `--keep-volume`.

   The log has four calls. Each call reads. `<INSPECT_FORMAT>` replaces the long format text of the provider:

   ```text
   version --format {{.Server.Version}}
   container inspect --format {{.Id}}{{range $k,$v := .NetworkSettings.Networks}} {{$k}}{{end}} ec39999c894d
   container inspect --format <INSPECT_FORMAT> agro-hand-review-brain
   container inspect --format {{json .Mounts}} 1111111111111111111111111111111111111111111111111111111111111111
   ```

2. Failure path. Destroy a name with a kept volume and no container:

   ```bash
   env -i PATH=<scratch>/bin HOME=<scratch>/home AGRO_HOME=<scratch>/agro DOCKER_LOG=<scratch>/kept.log \
     /usr/local/bin/node .agro/cli/dist/agro.js node destroy review-kept --provider docker --yes
   ```

   Output:

   ```text
   agro node destroy: no docker hand named review-kept; volume agro-hand-review-kept stays; it can hold kept data; mount it on a new node that has another name with --volume agro-hand-review-kept, or delete it with docker volume rm agro-hand-review-kept
   ```

   Exit status: 1.

   The log has five calls and no `volume rm`:

   ```text
   version --format {{.Server.Version}}
   container inspect --format {{.Id}}{{range $k,$v := .NetworkSettings.Networks}} {{$k}}{{end}} ec39999c894d
   container inspect --format <INSPECT_FORMAT> agro-hand-review-kept
   container inspect --format <INSPECT_FORMAT> agro-hand-review-kept
   volume inspect --format {{index .Labels "agro.hand"}}	{{index .Labels "agro.hand.name"}} agro-hand-review-kept
   ```

## B. The agy search guard

Prerequisites: a checkout of the branch with installed packages. Runs in the sandbox, local.

The secret guard of the session denied a command with inline search payloads. Thus the repository tests are the entry point. Each test starts `agro-agy-hook.sh deny-secret-paths.sh` with the payload in its title.

```bash
npx vitest run .agro/scripts/__tests__/agy-hooks.test.ts --reporter=verbose -t "adapter .deny-secret-paths"
```

Output, without the file name, the suite name, and the time of each line:

```text
[...]
 ✓ deny: grep_search {"SearchPath":"src","Includes":["*.ts",".env"]}
 ✓ deny: find_by_name {"SearchDirectory":".","Pattern":"*.pem"}
 ✓ deny: find_by_name {"SearchDirectory":".","Extensions":["pem"]}
[...]
 ✓ allow: grep_search {"SearchPath":"src","Includes":["!**/.env"]}
[...]
 ✓ allow: grep_search {"SearchPath":"src","Includes":["*.ts"]}
[...]
 ✓ allow: find_by_name {"SearchDirectory":".","Pattern":"*.md"}
[...]
 Test Files  1 passed (1)
      Tests  27 passed | 34 skipped (61)
```

Exit status: 0. The `deny` lines are the failure path of the guard.

## C. The tier banner

Prerequisites: Setup. Runs in the sandbox, local. Prepare the temp roots:

```bash
mkdir -p <scratch>/hand/etc/ssh/sshd_config.d <scratch>/base <scratch>/tools
mkdir -p <scratch>/bhome/.agro/workspaces/harness/.git <scratch>/bhome/.local/share/agro/harnesses
touch <scratch>/hand/etc/ssh/sshd_config.d/agro.conf <scratch>/tools/agro <scratch>/tools/node
touch <scratch>/bhome/.local/share/agro/harnesses/claude.installed
chmod +x <scratch>/tools/agro <scratch>/tools/node
```

1. A hand that the host created has the sshd file and no Docker socket:

   ```bash
   env -i PATH=<scratch>/tools HOME=<scratch>/bhome MIFUNETU_ROOT=<scratch>/hand \
     SANDBOX_NAME=review-hand SANDBOX_VOLUME=agro-hand-review-hand \
     /bin/sh -ic '. .devcontainer/mifunetu/tier-banner.sh'
   ```

   Output:

   ```text
   /bin/sh: 0: can't access tty; job control turned off
   name: review-hand
   profile: hand
   volume: agro-hand-review-hand → /home/sandbox (persists across recreate)
   next: agro node recreate review-hand --provider docker --docker-socket (on the host)
   ```

   Exit status: 0. The first line comes from the shell, because the run had no terminal.

2. A base has neither file:

   ```bash
   env -i PATH=<scratch>/tools HOME=<scratch>/bhome MIFUNETU_ROOT=<scratch>/base \
     SANDBOX_NAME=review-base SANDBOX_VOLUME=agro-hand-review-base \
     /bin/sh -ic '. .devcontainer/mifunetu/tier-banner.sh'
   ```

   Output:

   ```text
   /bin/sh: 0: can't access tty; job control turned off
   name: review-base
   profile: base
   volume: agro-hand-review-base → /home/sandbox (persists across recreate)
   next: agro node create --provider docker --name <name> (on the brain)
   ```

   Exit status: 0.

The banner has no failure output. The tests in `.agro/scripts/__tests__/tier-banner.test.ts` cover the other states.

## D. The help text

Prerequisites: Setup. Runs in the sandbox, local.

```bash
node .agro/cli/dist/agro.js node --help > <scratch>/help.txt
```

Redirect the output to a file, because help through a pipe can stop early (issue #1813). Content of the file, lines 235 to 241:

```text
[...]
`destroy` runs `docker rm -f`, also removes the hand volume, and asks for
confirmation unless --yes is given. Without a container, `destroy` keeps the
hand volume and exits 1.
For a brain, `destroy` asks for the typed brain name instead, and
`docker volume rm` removes its home volume. Without a terminal, it exits 1
unless --yes is given. --keep-volume keeps the home volume of a brain and
applies to no other node. --disposable, --profile, --docker,
[...]
```

Exit status: 0. Step A2 is the failure path of the changed sentence.

## Cleanup

No step creates a Docker resource. Delete the directory `<scratch>` after the review.

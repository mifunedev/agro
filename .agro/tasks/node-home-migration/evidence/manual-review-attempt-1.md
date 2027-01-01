# Manual review: real migration run of docs/node-migration.md

**Result: BLOCKED at step 1 of run A.** A command guard denied the page step before
the step ran. No migration ran. The record does not prove that the page keeps each
file, and the record does not prove that the page loses a file.

## Environment

| Item | Observed value |
|---|---|
| Date | 2026-12-29 |
| Page commit | `ad73f7ec5ed4e5e27a0c9bec9a13a292ae25a0b6` |
| Docker host of the page | container `scratch-nhm-host`, user `node`, uid 1000, home `/tmp/scratch-nhm/run2` |
| Docker client and server | 29.10.2 and 29.9.3 |
| Docker Compose | v5.8.1 |
| Current CLI | `agro` 0.58.0 in `~/bin`, not on `PATH` |
| Legacy CLI | `agro` 0.50.0 |
| Legacy image that worked | `ghcr.io/mifunedev/agro:0.50.0` |
| Public key of the host for `brain` | present |

## Runs

| Run | Setup | Page steps |
|---|---|---|
| A, volume, no checkout, new host folder, `brain` | done as `scratch-a2` | a guard denied step 1, no step ran |
| B, host folder, no checkout, `base` | not started | none |
| C, volume and checkout, kept volume, restore | not started | none |
| D, host folder and checkout, `base`, rollback | not started | none |

## Run A: setup, not part of the page

Prerequisites: the legacy CLI and the local images. Each `agro` command ran in
`scratch-nhm-host`. The marker commands ran in the sandbox as the user `sandbox`.

1. First fixture, with the image that the assignment names:

   ```bash
   ~/old/node_modules/.bin/agro sandbox install docker --name scratch-a --yes --image=ghcr.io/mifunedev/mifunetu:0.50.0
   ```

   Exit status: 0. The container then restarted in a loop. The log repeated:

   ```text
   [FATAL tini (7)] exec /usr/local/bin/sandbox-main.sh failed: No such file or directory
   ```

   The image has no `sandbox-main.sh`. The help of CLI 0.50.0 gives
   `ghcr.io/mifunedev/agro:0.50.0` as the default image. The cause is the fixture,
   not the page. `docker stop scratch-a` stopped the loop. The container has the
   status `Exited (127)`.

2. Fresh fixture:

   ```bash
   ~/old/node_modules/.bin/agro sandbox install docker --name scratch-a2 --yes --image=ghcr.io/mifunedev/agro:0.50.0
   ```

   Exit status: 0. The container became `healthy`. The mount list showed
   `volume scratch-a2_workspace /home/sandbox`.

3. Marker commands, exit status 0:

   ```bash
   set -eu
   for D in "$HOME/nhm-home" "$HOME/harness/nhm-harness"; do
   mkdir -p "$D/sub"; cd "$D"
   printf "invented text %s\n" "$D" > normal.txt
   printf "second file\n" > sub/deep.txt
   printf "dot content\n" > .dotfile
   printf "space and accent\n" > "$(printf "caf\303\251 note.txt")"
   printf "#!/bin/sh\necho hi\n" > run.sh; chmod 755 run.sh
   : > empty.txt
   ln -s sub/deep.txt rel-link
   ln -s "$D/normal.txt" abs-link
   printf "hard link body\n" > hard-a; ln hard-a hard-b
   printf "\000\001\002\377\376binary\000\n" > blob.bin
   mkdir private; printf "inside 700\n" > private/in.txt; chmod 700 private
   done
   printf "top dotfile in home\n" > "$HOME/.nhm-dot"
   ```

4. Marker list, taken in the sandbox before a page step. A second list, taken after
   the denial, was equal. No list after a move exists.

   ```text
   9648b48f35d17b848e6abe868660591c6e647baa5a28ba99ba5eff3435cba5b4  .nhm-dot
   3a7d4cb6ef4fee70cfe6c83c055d616b2a403468b05ce0a83835b28f432fc079  harness/nhm-harness/.dotfile
   30a0e2210cb9c85a6f737a7e0d366bf5ee3c2cf2d5c2236c19d497260c489dcc  harness/nhm-harness/blob.bin
   4bba384bc4201afa400a1c6c7f0dc49ef170d147928b1ea688349bb61e4f7911  harness/nhm-harness/café note.txt
   e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  harness/nhm-harness/empty.txt
   a4bd959321eccc02c286674c55b3ddd8bbcec9acb47fe1901aa4ba1b3412a2fe  harness/nhm-harness/hard-a
   a4bd959321eccc02c286674c55b3ddd8bbcec9acb47fe1901aa4ba1b3412a2fe  harness/nhm-harness/hard-b
   b67ad13ecc31707e746d37e234270842491f062c09bdcb712714ea10a35f62d8  harness/nhm-harness/normal.txt
   7654bd896367514346285e0e44faab604a1381b86b821eb2ac5dda396d7d12ed  harness/nhm-harness/private/in.txt
   299001868fb8c02fd431c336c6d058f5558c5dff5b5af5e6fe04b870a6a9cbba  harness/nhm-harness/run.sh
   f957b19529906961933c5c30f8713c500a9bb5d9d0695c40d48c97a26a3594ec  harness/nhm-harness/sub/deep.txt
   3a7d4cb6ef4fee70cfe6c83c055d616b2a403468b05ce0a83835b28f432fc079  nhm-home/.dotfile
   30a0e2210cb9c85a6f737a7e0d366bf5ee3c2cf2d5c2236c19d497260c489dcc  nhm-home/blob.bin
   4bba384bc4201afa400a1c6c7f0dc49ef170d147928b1ea688349bb61e4f7911  nhm-home/café note.txt
   e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  nhm-home/empty.txt
   a4bd959321eccc02c286674c55b3ddd8bbcec9acb47fe1901aa4ba1b3412a2fe  nhm-home/hard-a
   a4bd959321eccc02c286674c55b3ddd8bbcec9acb47fe1901aa4ba1b3412a2fe  nhm-home/hard-b
   922087e2f29ff118267c6359a381c4f350d7ff8de798eced0ead3c0b65d9af5f  nhm-home/normal.txt
   7654bd896367514346285e0e44faab604a1381b86b821eb2ac5dda396d7d12ed  nhm-home/private/in.txt
   299001868fb8c02fd431c336c6d058f5558c5dff5b5af5e6fe04b870a6a9cbba  nhm-home/run.sh
   f957b19529906961933c5c30f8713c500a9bb5d9d0695c40d48c97a26a3594ec  nhm-home/sub/deep.txt
   link harness/nhm-harness/abs-link -> /home/sandbox/harness/nhm-harness/normal.txt
   link harness/nhm-harness/rel-link -> sub/deep.txt
   link nhm-home/abs-link -> /home/sandbox/nhm-home/normal.txt
   link nhm-home/rel-link -> sub/deep.txt
   d 700 uid=1000 gid=1000 links=2 harness/nhm-harness/private
   d 700 uid=1000 gid=1000 links=2 nhm-home/private
   d 755 uid=1000 gid=1000 links=2 harness/nhm-harness/sub
   d 755 uid=1000 gid=1000 links=2 nhm-home/sub
   d 755 uid=1000 gid=1000 links=4 harness/nhm-harness
   d 755 uid=1000 gid=1000 links=4 nhm-home
   f 644 uid=1000 gid=1000 links=1 .nhm-dot
   f 644 uid=1000 gid=1000 links=1 harness/nhm-harness/.dotfile
   f 644 uid=1000 gid=1000 links=1 harness/nhm-harness/blob.bin
   f 644 uid=1000 gid=1000 links=1 harness/nhm-harness/café note.txt
   f 644 uid=1000 gid=1000 links=1 harness/nhm-harness/empty.txt
   f 644 uid=1000 gid=1000 links=1 harness/nhm-harness/normal.txt
   f 644 uid=1000 gid=1000 links=1 harness/nhm-harness/private/in.txt
   f 644 uid=1000 gid=1000 links=1 harness/nhm-harness/sub/deep.txt
   f 644 uid=1000 gid=1000 links=1 nhm-home/.dotfile
   f 644 uid=1000 gid=1000 links=1 nhm-home/blob.bin
   f 644 uid=1000 gid=1000 links=1 nhm-home/café note.txt
   f 644 uid=1000 gid=1000 links=1 nhm-home/empty.txt
   f 644 uid=1000 gid=1000 links=1 nhm-home/normal.txt
   f 644 uid=1000 gid=1000 links=1 nhm-home/private/in.txt
   f 644 uid=1000 gid=1000 links=1 nhm-home/sub/deep.txt
   f 644 uid=1000 gid=1000 links=2 harness/nhm-harness/hard-a
   f 644 uid=1000 gid=1000 links=2 harness/nhm-harness/hard-b
   f 644 uid=1000 gid=1000 links=2 nhm-home/hard-a
   f 644 uid=1000 gid=1000 links=2 nhm-home/hard-b
   f 755 uid=1000 gid=1000 links=1 harness/nhm-harness/run.sh
   f 755 uid=1000 gid=1000 links=1 nhm-home/run.sh
   l 777 uid=1000 gid=1000 links=1 harness/nhm-harness/abs-link
   l 777 uid=1000 gid=1000 links=1 harness/nhm-harness/rel-link
   l 777 uid=1000 gid=1000 links=1 nhm-home/abs-link
   l 777 uid=1000 gid=1000 links=1 nhm-home/rel-link
   abs-link content nhm-home: 922087e2f29ff118267c6359a381c4f350d7ff8de798eced0ead3c0b65d9af5f  -
   hard pair ok nhm-home
   abs-link content harness/nhm-harness: b67ad13ecc31707e746d37e234270842491f062c09bdcb712714ea10a35f62d8  -
   hard pair ok harness/nhm-harness
   ```

## Run A: step 1, denied

Operator answers for this run: the target is a new host folder, `brain` is approved,
and the work in the sandbox can stop.

The command was `docker exec scratch-nhm-host bash -c '<setup block + step 1 block>'`.
The setup values were `NAME=scratch-a2`, `NEW=scratch-a2-n`, and `PROFILE=brain`. The
text had two differences from the page: a first line `export PATH="$HOME/bin:$PATH"`,
and each inner single quote escaped as `'\''`. Bash did not start, so the step has no
output and no exit status. The complete denial message, with its own truncation:

```text
PreToolUse:Bash hook error: BLOCKED by CC Safety Net

Reason: shell execution source cannot be verified safely. Use a literal command string or ask the user to run it manually.

Rule: analysis.dynamic-shell-source

Command: docker exec scratch-nhm-host bash -c 'export PATH="$HOME/bin:$PATH"
NAME=scratch-a2
NEW=scratch-a2-n
PROFILE=brain
TARGET="${AGRO_HOME:-$HOME/.agro}/nodes/$NEW"

ENTRY="${AGRO_HOME:-$HOME/.agro}/sandb...

Segment: docker exec scratch-nhm-host bash -c export PATH="$HOME/bin:$PATH"
NAME=scratch-a2
NEW=scratch-a2-n
PROFILE=brain
TARGET="${AGRO_HOME:-$HOME/.agro}/nodes/$NEW"

ENTRY="${AGRO_HOME:-$HOME/.agro}/sandbo...

Do not brute-force variants. Simplify or restructure the command so it can be analyzed, or report the block to the user.
```

The message names three remedies. A literal command string and a new structure both
change the page block. The third remedy is a report. The run stopped, with no second
attempt.

The message does not name the line that caused the denial. An inference, not tested:
the setup block starts a shell from variables, in `helper()` with
`--entrypoint bash "$@"` and in `manifest()` with `"$IMAGE" -c`. Each step that uses
the setup block has these functions. The wrapper `docker exec ... bash -c` is a part of
this test and not of the page, so the wrapper is also a possible cause.

## Other guard denials

Neither command was a page step.

1. A check of the fixture listed image files and printed image configuration with a
   template that contained `{{json .Config}}`. The guard denied the full command:

   ```text
   PreToolUse:Bash hook error: Container-inspect guard (deny): the inspect template names env or dumps the whole object (`{{.}}`, `{{json .}}`, `{{.Config}}`, `--format json`), which re-exposes `Config.Env`. Narrow the template to the specific non-env field you need. Do not retry a variant that spells the env path differently or reaches it through a wider subtree.
   ```

   The worker dropped the configuration check. A later command listed only the file names in
   `/usr/local/bin` and `/usr/local/sbin` of three images, without `docker inspect`.

2. CC Safety Net denied the first write of this file, rule `secret.home.ssh`,
   reason `Access to a sensitive path is not allowed.` The draft named the public key
   file in the environment table. This version does not name that path. The denial
   message contains the path, so this file does not quote the message in full. The
   final report of the worker does.

## CLI refusals

None. The current CLI ran only `agro --version`.

## Commands that the page does not contain

| Command | Reason |
|---|---|
| `export PATH="$HOME/bin:$PATH"` | `agro` is not on `PATH` in the scratch host. |
| `agro sandbox install docker ...`, twice | Make the legacy sandbox. |
| `docker stop scratch-a` | Stop the restart loop of the broken fixture. |
| Marker and checksum commands in `scratch-a2` | Make the markers and the independent list. |
| `docker logs`, `docker inspect --format` on fields, `docker run --rm ... ls` | Find the cause of the restart loop. |
| `docker ps -a`, `docker volume ls`, `docker network ls`, `docker image ls` | List the state before and after. |
| Version, `ls`, `df`, `cat`, `find`, `grep`, and `jq` commands in the scratch host | Record the environment and examine the registry entry of `scratch-a`. |

## Shapes and parts without a run

- Each target, each rollback, the restore, and the comparison of step 7.
- Each legacy shape: volume, host folder, and both shapes with a checkout.
- The profiles `base`, `hand`, and `brain`.
- The registry destroy of the old sandbox.
- The image ID in `$IMAGE` for the Compose check and for the restore.
- An SELinux host, a sandbox with the Docker socket, and a console node.

## Cleanup

No cleanup ran. The assignment says to leave everything in place after a guard denial
of a page step. The listings before and after differ only in these objects:

| Type | Added | State |
|---|---|---|
| container | `scratch-a` | `Exited (127)` |
| container | `scratch-a2` | running, `healthy` |
| volume | `scratch-a_workspace`, `scratch-a2_workspace` | present |
| network | `scratch-a_default`, `scratch-a2_default` | present |

The run added no anonymous volume. The registry entries `scratch-a` and `scratch-a2` are in
`/tmp/scratch-nhm/run2/.agro/sandboxes`. No backup folder and no node folder of this run
exists.

# Round 3: real run of the migration page on scratch-r1

Result: steps 1 to 7 are complete for the kept volume. Step 7 found no missing, changed, or added
line. The operator approved the restore. Restore steps 1 to 4 are complete. Restore step 5 has no run yet.

The line ranges refer to `docs/node-migration.md` at commit `b7c682c8`, unless a row names another
commit.

## Setup

| Item | Value |
|---|---|
| Docker host | the container `scratch-nhm-host` |
| Old sandbox | `scratch-r1`, legacy CLI 0.50.0 |
| Shape | home in a named volume, with a checkout |
| Target | the kept volume `scratch-r1_workspace` |
| New node | `scratch-r1-n`, profile `base` |

The worker ran one page block in each command, with the setup block in front. The wrapper was
`docker exec scratch-nhm-host bash -c`, with a literal `PATH` that contains the current `agro`.

## Page blocks

| Step | Lines | Run by | Result |
|---|---|---|---|
| Setup, read the values | 64-71 | worker, earlier session part | pass |
| 1, Host and tools, first block | 116-121 | worker, earlier session part | pass |
| 1, Host and tools, second block | 126-128 | operator | run by the operator, login bash shell in scratch-nhm-host, output: no variable |
| 1, Registry entry, first block | 135-142 | worker, earlier session part | pass, five values `true` |
| 1, Registry entry, second block | 147-150 | worker, earlier session part | pass |
| 1, Paths, first block | 156-167 | worker, earlier session part | pass |
| 1, Paths, second block | 172-179 | worker | pass, no output |
| 1, Paths, third block | 183-186 | worker | pass, no output |
| 1, Mounts, first block | 192-194 | worker | pass, one volume line and one bind line |
| 1, Mounts, second block | 206-208 | worker | pass, only `scratch-r1` |
| 1, Mounts, third block | 212-214 | worker | pass, no output. See the findings. |
| 1, Target, host folder | 222-228 | nobody | skipped: the target is the kept volume |
| 1, Target, kept volume | 232-235 | worker | pass, no output |
| 1, Node name | 239-242 | worker | pass, no output |
| 1, Existing node | 248-251 | worker | pass, no output |
| 1, Owner | 257-260 | worker | pass, uid 1000 for both folders |
| 1, Hidden files | 267-269 | worker | pass, no output |
| 1, Git | 273-277 | worker | pass, no output |
| 1, Free space | 287-291 | worker | pass, source 254008 KiB, available 942252268 KiB |
| 1, Settings | 297-299 | worker | pass, timezone UTC, no Docker socket, no SSH, no Hermes dashboard |
| 2, Command | 307-309 | worker | pass |
| 2, Check | 313-315 | worker | pass, `exited` |
| 3, Folder and entry | 325-329 | worker | pass |
| 3, Entry checksums | 333-336 | worker | pass |
| 3, Entry check | 340-343 | worker | pass, `entry verified` |
| 3, Source content | 347-351 | worker | pass, 16403 lines |
| 3, Source meta | 355-360 | worker | pass, 20201 lines |
| 3, Archive | 364-367 | worker | pass |
| 3, Extraction | 371-374 | worker | pass |
| 3, Archive content | 378-382 | worker | pass |
| 3, Archive meta | 384-388 | worker | pass |
| 3, Archive check | 392-395 | worker | pass, `archive verified` |
| 3, Temporary volume | 400-402 | worker | pass, removed `scratch-r1-archive-check` |
| 4, Host folder | 413-417 | nobody | skipped: the target is the kept volume |
| 4, Container file system | 429-432 | worker | pass, `container saved` |
| 4, Checkout copy | 436-439 | worker | pass |
| 4, Target content | 476-480 | worker | pass |
| 4, Target meta | 482-486 | worker | pass |
| 4, Target check | 490-493 | worker | pass, `target verified` |
| 4, First restore file | 444-450 | operator | A guard denied the block for the worker. Then run by the operator, interactive bash shell in scratch-nhm-host: no output, exit status 0. |
| 4, Second restore file | 452-455 | operator | run by the operator, interactive bash shell in scratch-nhm-host: no output |
| 4, Restore file check | 460-464 | operator | run by the operator, interactive bash shell in scratch-nhm-host: three lines, see below. The advisor accepts the output. |
| 4, Mount list | 465-467 at `950ff095` | worker | pass, `/home/sandbox` and `/home/sandbox/harness` match the operator output |
| 5, Command | 507-509 at `950ff095` | worker | pass, printed `scratch-r1` |
| 5, Check | 513-515 at `950ff095` | worker | pass, printed `scratch-r1_workspace`, exit status 0 |
| 6, Command, first attempt | 526-528 at `950ff095` | worker | FAIL, exit status 1. The worker added `--cpus 1 --memory 1g`, which the page permits. |
| 1, Memory budget | 297-307 at `37775735` | worker | pass, 2661 MiB. The block ran late, see below. |
| 6, Command, second attempt | 552-554 at `37775735` | worker | pass, exit status 0, with `--cpus 1 --memory 1g` |
| 6, Update | 559-561 at `37775735` | nobody | not run. Step 1 found no `agro` in the home, so the block does not apply. |
| 6, Check | 565-569 at `37775735` | operator | pass. Run by the operator on the Docker host against the same Docker daemon, not in scratch-nhm-host. Output: `mifune`, `/home/mifune`, `/home/mifune`. |
| 7, Content list | 584-588 at `37775735` | worker | pass, exit status 0, first run |
| 7, Meta list | 590-594 at `37775735` | worker | pass, exit status 0, first run |
| 7, Missing or changed | 598-602 at `37775735` | worker | pass, 0 content lines and 0 meta lines |
| 7, Added or changed | 606-610 at `37775735` | worker | pass, no output, thus 0 lines in each folder |
| 7, Old home, two lists and the check | 626-630, 632-637, and 641-644 at `37775735` | nobody | skipped: the blocks apply only to a host folder |
| Restore 1, Command | 667-669 at `37775735` | worker | pass, removed `scratch-r1-n` |
| Restore 1, Check | 673-675 at `37775735` | worker | pass, no output |
| Restore 2, Command | 681-684 at `37775735` | worker | pass, exit status 0 |
| Restore 2, Check | 688-690 at `37775735` | worker | pass, `state saved` |
| Restore 3, Command | 696-699 at `37775735` | worker | pass, exit status 0 |
| Restore 3, Content list | 703-707 at `37775735` | worker | pass, exit status 0 |
| Restore 3, Meta list | 709-713 at `37775735` | worker | pass, exit status 0 |
| Restore 3, Check | 717-720 at `37775735` | worker | pass, only `comparison complete` |
| Restore 4, Command | 726-728 at `37775735` | worker | pass, exit status 0 |
| Restore 4, Check | 730 at `37775735` | worker | pass, exit status 0 |
| Restore 5, Command and Check | 736-739 and 745-747 at `37775735` | nobody | not run |

The operator output of lines 460-464:

```text
sha256:58f624e9cc3d067d14ffc09a23e8c95086c1dceda68d7ee27c3b5739a2f64fed
workspace /home/sandbox
/tmp/scratch-nhm/run2/src/r1-checkout /home/sandbox/harness
```

`workspace` is the Compose key of the volume `scratch-r1_workspace`.

Commit `950ff095` replaced lines 212-214 with a confirmation from the operator that no other
container uses the checkout. The operator later confirmed that no other container uses
`/tmp/scratch-nhm/run2/src/r1-checkout`. The confirmation came after step 5, not in step 1.

## First attempt of step 6: CLI refusal

The first create command printed this line and made no container:

```text
agro node create: refusing n4: hand memory caps would total 29.0 GiB, above the 75% limit of 17.6 GiB of host memory
```

`agro` adds the memory limits of all containers with the label `agro.hand=1`, also of stopped
containers. `agro-sbx-local` had 24 GiB and `agro-hand-mifune` had 4 GiB. The two containers
exceeded the limit without the new node, so no `--memory` value passed. The worker
stopped and reported the refusal.

## Second attempt of step 6

The operator then set the memory limit of `agro-sbx-local` to 11 GiB (11811160064 bytes). The
advisor permitted one new attempt.

Commit `37775735` added the memory budget block to step 1, because the first refusal came after step 5
removed the old container. The block did not exist when the worker ran step 1. The worker thus ran the
block late, after step 5 and before the second attempt.

The worker compared the output with the `docker inspect` values:

| Value | Bytes |
|---|---|
| 75% of `MemTotal` 25196396544 | 18897297408 |
| `agro-sbx-local` | 11811160064 |
| `agro-hand-mifune` | 4294967296 |
| free | 2791170048, which is 2661 MiB |

The second create command printed:

```text
name: scratch-r1-n
status: running
size: 1c/1g
ssh host: -
home volume: scratch-r1_workspace
```

## Denial

| Item | Value |
|---|---|
| Location | step 4, "Target: the kept volume", lines 444-450 |
| Guard | Secret-exposure guard |
| Rule | "command reads a secret-laden file path" |

The worker made no second attempt.

## Markers

The markers existed before the run. The worker added no marker in this part of the run.
The checksums are equal in the live sandbox and in the list of the verified archive. `target verified`
extends the result to the volume.

| Marker | SHA-256 |
|---|---|
| `hl-a` and `marker dir/hl b` (hard link pair) | `e384ee74d6a144ed5e4bfb43493d7e02118bebd643cfa4c3ae3fb4ebf3a951ea` |
| `marker dir/with space.txt` | `87428fc522803d31065e7bce3cf03fe475096631e5e07bbd7a0fde60c4cf25c7` |
| `marker dir/ünï-日本.txt` | `0263829989b6fd954f72baaf2fc64bc2e2f01d692d4de72986ea808f6e99813f` |
| `marker dir/secretless/f` | `a3a5e715f0cc574a73c3f9bebb6bc24f32ffd5b67b387244c2c909da779a1478` |
| `marker dir/exe` | `a8076d3d28d21e02012b20eaf7dbf75409a6277134439025f282e368e3305abf` |
| `marker dir/empty` and `harness/empty` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `harness/README.md` | `43c9496169401c7555f78bd0adb8fcc0a12256ed598d61127a529b2aefe4705d` |
| `harness/naïve file.txt` and `harness/hard link b` (hard link pair) | `73cb3858a687a8494ca3323053016282f3dad39d42cf62ca4e79dda2aac7d9ac` |
| `harness/run-me` | `299001868fb8c02fd431c336c6d058f5558c5dff5b5af5e6fe04b870a6a9cbba` |
| `harness/private/inner` | `fd6641673e7f3bf6e80e4bc5401fcb2821a1e117206c8e1c65cef23a58dc37ff` |

The symlinks before the move are `abs-link -> /home/sandbox/hl-a`,
`rel-link -> marker dir/with space.txt`, `dangling -> nowhere`, and `harness/link -> README.md`.

After the move, the step 7 lists show the same SHA-256 for each of the 13 marker files and the same
target for each of the four symlinks.

## Restore test

The operator approved the restore of `scratch-r1`. Before restore step 1, the worker made three changes in
`scratch-r1-n`, in `/home/mifune`:

```bash
printf 'changed in the node\n' | docker exec -i --user mifune --workdir /home/mifune scratch-r1-n tee "marker dir/with space.txt"
docker exec --user mifune --workdir /home/mifune scratch-r1-n rm harness/run-me
printf 'added in the node\n' | docker exec -i --user mifune --workdir /home/mifune scratch-r1-n tee "marker dir/added-in-node.txt"
```

| File | In the node, before the restore | After restore step 3 |
|---|---|---|
| `marker dir/with space.txt` | changed, `38c993060a9128094098ff5009146d29b51fbf135464db1c8d4220dbf6dff314` | original, `87428fc522803d31065e7bce3cf03fe475096631e5e07bbd7a0fde60c4cf25c7` |
| `harness/run-me` | absent | original, `299001868fb8c02fd431c336c6d058f5558c5dff5b5af5e6fe04b870a6a9cbba`, mode 755 |
| `marker dir/added-in-node.txt` | `3ce400c3a400a6dda50d6f334688a40e234f46ca89ca52e353f353b35ef0f6eb` | still there, same SHA-256 |

The other 11 marker files have the same SHA-256 as in the table of markers. The four symlinks have the
same targets, and each file of the two hard link pairs has the link count 2. The listing of `node-home.tar`
contains `marker dir/added-in-node.txt` and does not contain `harness/run-me`. The archive thus holds the
state of the node before the restore.

## Commands outside the page

1. In an earlier session part, the worker made the checkout with its markers, installed
   `scratch-r1` with the legacy CLI, and made the home markers.
2. Before step 2, `docker exec` in `scratch-r1` ran `sha256sum`, `find`, and `git log` on the markers.
   The first call listed more files than the markers, because the checkout holds the harness files.
3. After the archive check, `grep` read the marker lines from the list of the archive.
4. After the denial, and again before and after the create command, `docker ps` and
   `docker volume ls` read the state.
5. After the refusal, `docker network ls`, `docker info`, and `docker inspect --format` read the
   networks, the host memory, and the memory limits. `grep` and `sed` read the source of the CLI check.
6. After the memory budget block, `docker info` and `docker inspect --format` read the values for the
   arithmetic check. After the second create command, `docker ps` read the state.
7. After step 7, `grep` read the 13 marker lines from `after.content` and the four symlink lines from
   `after.meta`. `docker inspect --format` and `docker ps` read the state and the mount of `scratch-r1-n`.
8. Before restore step 1, the three changes of the restore test ran. `sha256sum` and `ls` in the node then
   read the three files.
9. After restore step 4, `grep` read the marker lines from `restored.content` and `restored.meta`, and
   from the `tar -tf` listing of `node-home.tar`. `docker ps`, `docker volume ls`, `docker network ls`, and
   `ls` read the state.

## Findings

- Lines 212-214 printed no name, although `scratch-r1` mounts the checkout. The check passes as
  written. On this Docker host, the filter thus cannot find another container that uses the checkout.
- The legacy sandbox wrote the harness files into the small checkout at its first start.
- Step 1 did not check the memory budget before commit `37775735`. The first refusal thus came after
  step 5 removed the old container.
- If the old sandbox has the label `agro.hand=1`, the memory budget block counts its limit. For the kept
  volume, step 5 removes that container, so step 6 has more memory than the block prints.
- Step 7 found no difference. This run thus used no row of the table of permitted differences.

## State after the stop

- Neither the container `scratch-r1` nor the node `scratch-r1-n` exists. Restore step 5 starts `scratch-r1`.
- The volume `scratch-r1_workspace` holds each old file, the copy of the checkout, and the added test
  file. The network `scratch-r1_default` also stays.
- The registry entry of `scratch-r1` is in its old place again.
- The backup folder holds the verified archive, one copy of the registry entry, the container file
  system, the two restore files, `node-home.tar`, and the lists of step 7 and restore step 3.
- The checkout folder on the host stays.

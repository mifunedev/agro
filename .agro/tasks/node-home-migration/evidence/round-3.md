# Round 3: real run of the migration page on scratch-r1 and scratch-r2

Result for `scratch-r1`: steps 1 to 7 and the restore are complete for the kept volume. Step 7 found no
missing, changed, or added line. The restored sandbox has each marker.

Result of the negative tests: the archive check finds changed content, a changed mode, and a missing
file. At `37775735`, the check wrongly passed for four empty lists. Commit `e173012a` corrects the check,
and the retest passes.

Result for `scratch-r2`: each step that applies to the new host folder passes, and the rollback passes. Step 7
found no missing, changed, or added line, and found no change in the old home. The old sandbox runs again and
has each marker. Commit `0b262d8d` closes the finding about lines 206-208.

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

## Page blocks for scratch-r1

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
| Restore 5, Command | 736-739 at `37775735` | operator | pass. Run by the operator, interactive bash shell in scratch-nhm-host. Compose printed `[+] up 1/1` and `Container scratch-r1 Started`, exit status 0. |
| Restore 5, Check | 745-747 at `37775735` | worker | pass: `running`, `volume scratch-r1_workspace /home/sandbox`, and `bind  /home/sandbox/harness` |

In the operator shell, one `syntax error near unexpected token` line came from a pasted instruction
line, not from the page.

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

After restore step 5, the container `scratch-r1` was healthy. In the running sandbox, the 13 marker files
and `marker dir/added-in-node.txt` have the SHA-256 values above. The four symlinks have the same
targets. Then the worker stopped the container with `docker stop -t 60 scratch-r1`.

## Negative tests

The tests used page blocks at `37775735` with the setup block of `scratch-r1` and two test values:
`BACKUP` was the folder `scratch-neg`, and `CHECK_VOLUME` was `scratch-neg-archive-check`. The folder held
copies of `home.tar`, `source.content`, and `source.meta`. Each test ran the list blocks 402-406 and
408-412, then the check 416-419.

| Test | Change | Expected | Actual output of the check | Exit status |
|---|---|---|---|---|
| a. Control | none, after the extraction 395-398 | `archive verified` | `archive verified` | 0 |
| b. Content | `marker dir/with space.txt`, same size | failure | `source.content` and `archive.content` differ at line 7180 | 1 |
| c. Mode | `marker dir/exe` from 755 to 644 | failure from the meta list | `source.meta` and `archive.meta` differ at line 6670 | 1 |
| d. Missing file | `harness/run-me` deleted | failure | `source.content` and `archive.content` differ at line 2662 | 1 |

Before tests c and d, the worker put back the earlier change.

Test e used an image ID of 64 zeros and the empty folder `scratch-neg2`:

| Order | Block | Output | Exit status |
|---|---|---|---|
| 1 | source content list, 371-375 | `No such image`, no line count | 125 |
| 2 | archive content list, 402-406 | `No such image` | 125 |
| 3 | archive meta list, 408-412 | `No such image` | 125 |
| 4 | archive check, 416-419 | `cmp` found no `source.meta` | 2 |
| 5 | source meta list, 379-384 | `No such image`, no line count | 125 |
| 6 | archive check, 416-419 | `archive verified` | 0 |

Each list block reports the failed `docker run`. Each list block also leaves an empty file. Four empty
files are equal, so the last check passes although the check compared no file. Two other rules of the page
stop an agent in this case: a failed command is a stop condition, and both `wc` numbers must be more
than zero. The check block alone does not find the failure.

### Retest after the correction

Commit `e173012a` adds one line to the archive check, now lines 416-420. The line requires that
`source.content` and `source.meta` exist and are not empty. The worker ran the new block two times:

| Test | Lists | Expected | Actual output | Exit status |
|---|---|---|---|---|
| e. Empty lists | the four empty files in `scratch-neg2` | failure | no output | 1 |
| a. Control | the lists in `scratch-neg` | `archive verified` | `archive verified` | 0 |

Before the control, the worker copied `source.content` to `archive.content` and `source.meta` to
`archive.meta` in `scratch-neg`, because the archive lists there came from test d. The control thus tests
only the check block, not a new extraction. The worker did not run tests b, c, and d again, because the
two `cmp` commands did not change.

## Migration of scratch-r2

| Item | Value |
|---|---|
| Old sandbox | `scratch-r2`, legacy CLI 0.50.0, image `ghcr.io/mifunedev/agro:0.50.0` |
| Shape | home in the host folder `/tmp/scratch-nhm/run2/src/r2-home`, no checkout |
| Target | the new host folder `/tmp/scratch-nhm/run2/.agro/nodes/scratch-r2-n` |
| New node | `scratch-r2-n`, profile `base` |

The worker made the sandbox in `scratch-nhm-host`:

```bash
agro sandbox install docker --name scratch-r2 --yes --image=ghcr.io/mifunedev/agro:0.50.0 --home-mount /tmp/scratch-nhm/run2/src/r2-home
```

The worker then made the markers in `/home/sandbox`. Each line ran through `docker exec --user sandbox`. The
text of each file came through standard input to `tee`:

```text
mkdir "r2 markers"
mkdir -m 700 "r2 markers/private"
printf 'r2 space\n' | tee "r2 markers/with space.txt"
printf 'r2 unicode\n' | tee "r2 markers/ünï-日本.txt"
printf 'r2 inner\n' | tee "r2 markers/private/inner"
printf '#!/bin/sh\necho r2\n' | tee "r2 markers/exe"
chmod 755 "r2 markers/exe"
touch "r2 markers/empty"
printf 'r2 hard link\n' | tee r2-hl-a
ln r2-hl-a "r2 markers/hl b"
ln -s /home/sandbox/r2-hl-a r2-abs-link
ln -s "r2 markers/with space.txt" r2-rel-link
ln -s r2-nowhere r2-dangling
```

| Marker | SHA-256 or target |
|---|---|
| `r2-hl-a` and `r2 markers/hl b` (hard link pair) | `a15a2a237af7310fa78f84e702a73f38d5c2cc5bffc4f39cb7b3927d1a5fc15c` |
| `r2 markers/with space.txt` | `15658db0ac228ae3eaa18c8c4a02a3bb8753ae267d47e13e886b95db8887c67e` |
| `r2 markers/ünï-日本.txt` | `20a0e24b95649cc807fe4a95326fe51cfb859b8410eb518d6a9f583dda57996a` |
| `r2 markers/private/inner`, in a folder with mode 700 | `4ff791c4a9325bda0c5e8bb5bd29bca41de102254348236f216fcaf6a7fb333c` |
| `r2 markers/exe`, mode 755 | `6a6857cf316ea71764dcdb67778ad457aade2021abba706c2520ee207d028726` |
| `r2 markers/empty` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `r2-abs-link` | `/home/sandbox/r2-hl-a` |
| `r2-rel-link` | `r2 markers/with space.txt` |
| `r2-dangling` | `r2-nowhere` |

Page blocks at `37775735`:

| Step | Lines | Run by | Result |
|---|---|---|---|
| Setup, read the values | 64-71 | worker | pass, the host folder, an empty checkout, and the mount `/home/sandbox` |
| 1, Host and tools, first block | 116-121 | worker | pass, no `STOP` line |
| 1, Host and tools, second block | 126-128 | operator | pass. Run by the operator on 2027-01-01, login bash shell in scratch-nhm-host, output: no variable |

The operator runs lines 126-128 one time for each run, with no carry-over from `scratch-r1`.

The next blocks ran at commit `e173012a`. The worker ran each block with an exit status in this table:

| Step | Lines | Output | Exit status | Result |
|---|---|---|---|---|
| 1, Registry entry, first block | 135-142 | five values `true` | 0 | pass |
| 1, Registry entry, second block | 147-150 | the image ID and `scratch-r2` | 0 | pass |
| 1, Paths, first block | 156-167 | `no checkout` | 0 | pass |
| 1, Paths, second block | 172-179 | none | 0 | pass |
| 1, Paths, third block | 183-186 | none | 0 | pass |
| 1, Mounts, first block | 192-194 | `bind  /home/sandbox` | 0 | pass |
| 1, Mounts, second block | 206-208 | none | 0 | pass as written. See the findings. |
| 1, Target, host folder | 220-226 | none | 0 | pass |
| 1, Target, kept volume | 230-233 | | | skipped: the target is a host folder |
| 1, Node name | 237-240 | none | 0 | pass |
| 1, Existing node | 246-249 | none | 0 | pass |
| 1, Owner | 255-258 | `1000 /src` | 0 | pass |
| 1, Hidden files | 265-267 | | | skipped: no checkout |
| 1, Git | 271-275 | none | 0 | pass |
| 1, Free space | 285-289 | source 253772 KiB, available 940483060 KiB | 0 | pass |
| 1, Memory budget | 297-307 | `2661` | 0 | pass for a node of 1 GiB |
| 1, Settings | 321-323 | timezone UTC, no Docker socket, no SSH, no Hermes dashboard | 0 | pass |
| 2, Command | 331-333 | `scratch-r2` | 0 | pass |
| 2, Check | 337-339 | `exited` | 0 | pass |
| 3, Folder and entry | 349-353 | none | 0 | pass |
| 3, Entry checksums | 357-360 | none | 0 | pass |
| 3, Entry check | 364-367 | `entry verified` | 0 | pass |
| 3, Source content | 371-375 | 16367 lines | 0 | pass |
| 3, Source meta | 379-384 | 20141 lines | 0 | pass |
| 3, Archive | 388-391 | none | 0 | pass |
| 3, Extraction | 395-398 | none | 0 | pass |
| 3, Archive content | 402-406 | none | 0 | pass |
| 3, Archive meta | 408-412 | none | 0 | pass |
| 3, Archive check | 416-420 | `archive verified` | 0 | pass |
| 3, Temporary volume | 425-427 | `scratch-r2-archive-check` | 0 | pass |
| 4, Host folder | 438-442 | none | 0 | pass, after `archive verified` |
| 4, Kept volume, all blocks | 454-457, 461-464, 469-475, 477-480, 486-490, and 492-494 | | | skipped: the target is a host folder |
| 4, Target content | 502-506 | none | 0 | pass |
| 4, Target meta | 508-512 | none | 0 | pass |
| 4, Target check | 516-519 | `target verified` | 0 | pass |
| 5, all blocks | 534-536 and 540-542 | | | skipped: the target is a host folder |
| 6, Command | 553-555 | see below | 0 | pass |
| 6, Update | 560-562 | | | skipped: step 1 found no `agro` in the home |
| 6, Check | 566-570 | `mifune`, `/home/mifune`, `/home/mifune` | | pass. Run by the operator on 2027-01-01, on the Docker host against the same Docker daemon, not in scratch-nhm-host. |
| 7, Content list | 585-589 | none | 0 | pass, first run |
| 7, Meta list | 591-595 | none | 0 | pass, first run |
| 7, Missing or changed | 599-603 | 0 content lines and 0 meta lines | 0 | pass |
| 7, Added or changed | 607-611 | none, thus 0 lines in each folder | 0 | pass |
| 7, Old home, content list | 627-631 | none | 0 | pass |
| 7, Old home, meta list | 633-638 | none | 0 | pass |
| 7, Old home, check | 642-645 | `source unchanged` | 0 | pass |
| 6, Rollback for a host folder, first command | 572 | `scratch-r2-n` | 0 | pass |
| 6, Rollback for a host folder, second command | 572 | `scratch-r2` | 0 | pass |

Deviation: the worker added `--cpus 1 --memory 1g` to the step 6 command. The page permits these options.
The command printed:

```text
name: scratch-r2-n
status: running
size: 1c/1g
ssh host: -
home folder: /tmp/scratch-nhm/run2/.agro/nodes/scratch-r2-n
```

After step 4 and before step 6, the worker read the markers in the source home and in the target. Each of
the seven marker files has the SHA-256 of the marker table in both folders. In the target, the three
symlinks have the targets of the table, the hard link pair has the link count 2, `private` has the mode 700,
and `exe` has the mode 755.

Step 7 found no difference, so this run used no row of the table of permitted differences. The lists were not
empty: `after.content` has 16367 lines and `after.meta` has 20141 lines, as the source lists have.

Before the rollback, the worker confirmed that the step 6 command made `scratch-r2-n`. The container had the
node label `scratch-r2-n`, the creation time 2027-01-01T18:09:45Z, the memory limit 1 GiB, and the target
folder at `/home/mifune`.

After the rollback, `scratch-r2` was healthy, with `/tmp/scratch-nhm/run2/src/r2-home` at `/home/sandbox`. In
the running sandbox, the seven marker files and the three symlinks agree with the marker table. The hard link pair has the link count 2, `private` has the mode 700, and
`exe` has the mode 755.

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
10. After restore step 5, `sha256sum` and `find` in `scratch-r1` read the markers. `docker stop` stopped the
    container.
11. For the negative tests, `mkdir` and `cp` made the two test folders. One `docker run` command made each
    change in the test volume, with `tee`, `chmod`, or `rm`. `docker volume rm` removed
    `scratch-neg-archive-check`.
12. The commands of the section about `scratch-r2` made the sandbox and the markers. `sha256sum`, `find`,
    `ls`, `id`, and `docker inspect --format` read the state.
13. For the retest, two `cp` commands replaced the archive lists in `scratch-neg`. `ls` read the file sizes
    in `scratch-neg2`.
14. For `scratch-r2`, three `docker run` commands with `find` read the markers in the source home and in
    the target, with read-only mounts. `docker ps` and `docker volume ls` read the state.
15. After step 7 of `scratch-r2`, `docker inspect --format` read the identity of `scratch-r2-n`, and `wc -l`
    counted the lines of `after.content` and `after.meta`.
16. After the rollback, `docker inspect --format` read the health and the mount of `scratch-r2`. `sha256sum`
    and `find` in the sandbox read the markers. `docker ps` and `ls -d` read the state.

## Findings

- Lines 212-214 printed no name, although `scratch-r1` mounts the checkout. The check passes as
  written. On this Docker host, the filter thus cannot find another container that uses the checkout.
- The legacy sandbox wrote the harness files into the small checkout at its first start.
- Step 1 did not check the memory budget before commit `37775735`. The first refusal thus came after
  step 5 removed the old container.
- If the old sandbox has the label `agro.hand=1`, the memory budget block counts its limit. For the kept
  volume, step 5 removes that container, so step 6 has more memory than the block prints.
- Step 7 found no difference. This run thus used no row of the table of permitted differences.
- Before commit `e173012a`, the archive check passed for four empty lists. See test e and the retest.
- CLOSED by commit `0b262d8d`. For `scratch-r2`, lines 206-208 at `e173012a` printed no name, although
  `scratch-r2` mounts the home folder. On this Docker host, the filter thus cannot find another container that
  uses a home in a host folder. At `e173012a`, the page asked the operator for a confirmation only for a
  checkout. On 2027-01-01, the operator decided to extend the confirmation to a home in a host folder.
  The new page text did not exist during the run of `scratch-r2`, and no operator confirmation for its home
  folder exists. Worker fact: this run created the folder `/tmp/scratch-nhm/run2/src/r2-home` for
  `scratch-r2` only.
- Commit `0b262d8d` changes only prose. The text of each command block is equal to the text at `e173012a`.
  The block at lines 206-208 is now at lines 208-210. Each later block moved down by three lines. For
  example, lines 566-570 are now lines 569-573.

## State after the stop

- The container `scratch-r1` exists, with the status `exited`. The node `scratch-r1-n` does not exist.
- The container `scratch-r2` runs with its old home folder. Its network and its registry entry stay.
- The node `scratch-r2-n` does not exist. The target folder
  `/tmp/scratch-nhm/run2/.agro/nodes/scratch-r2-n` stays.
- The backup folder of `scratch-r2` holds the verified archive, the lists, and a copy of the registry entry.
  The volume `scratch-r2-archive-check` does not exist.
- The folders `scratch-neg` and `scratch-neg2` stay in `/tmp/scratch-nhm/run2/agro-migration`. The folder
  `scratch-neg` holds a copy of the archive. The test volume does not exist.
- The volume `scratch-r1_workspace` holds each old file, the copy of the checkout, and the added test
  file. The network `scratch-r1_default` also stays.
- The registry entry of `scratch-r1` is in its old place again.
- The backup folder holds the verified archive, one copy of the registry entry, the container file
  system, the two restore files, `node-home.tar`, and the lists of step 7 and restore step 3.
- The checkout folder on the host stays.

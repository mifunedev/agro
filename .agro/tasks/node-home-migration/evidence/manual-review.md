# Manual review, attempt 2: real migration runs of docs/node-migration.md

**Result: in progress.** Run A waits for the operator at step 6, lines 569-573. The archive
and the target passed the checks of the page. Step 7 did not run.
The record of the earlier blocked attempt is in
[manual-review-attempt-1.md](manual-review-attempt-1.md).

## Environment

| Item | Observed value |
|---|---|
| Date | 2027-01-01 |
| Page commit | `0b262d8d` |
| Docker host of the page | container `scratch-nhm-host`, user `node`, uid 1000, home `/tmp/scratch-nhm/run2` |
| Docker client and server | 29.10.2 and 29.9.3 |
| Current CLI | `agro` 0.58.0 in `/tmp/scratch-nhm/run2/bin`, not on the default `PATH` |

## Runs

| Run | Setup | Page steps |
|---|---|---|
| A, volume, no checkout, new host folder, `brain` | `scratch-a2` from attempt 1 | stopped before lines 569-573 |
| B, C, D | not assigned | none |

## Method

Each page block ran as `docker exec scratch-nhm-host bash -c '<setup block + page block>'`.
The text has two additions. The first line is a literal `PATH` line, because `agro` is not
on `PATH`. The command writes each inner single quote as `'\''`, so bash receives the page text
without a change. The setup read block has only the line `NAME` in front, as on the page.

Operator-run blocks appear only by line range. This record does not contain their text.

## Run A: operator answers

- The target is a new host folder, at the default path of the page.
- The operator approved the profile `brain`.
- The work in the sandbox can stop.
- The size for the create is `--cpus 1 --memory 1g`.

## Run A: page blocks

| Lines | Block | Run by | Exit | Result |
|---|---|---|---|---|
| 64-71 | Setup, read | worker | 0 | values below |
| 86-98 | Setup, filled | worker | 0 | in front of each block |
| 116-121 | Step 1, Host and tools, first block | worker | 0 | check passed |
| 126-128 | Step 1, Host and tools, second block | operator, login bash shell in `scratch-nhm-host`, 2027-01-01 | not reported | output exactly `no variable`, check passed |
| 136-141 | Registry entry, values | worker | 0 | five values `true` |
| 148-149 | Registry entry, image and project | worker | 0 | image and name `scratch-a2`, no `STOP` line |
| 157-166 | Paths, sources | worker | 0 | `scratch-a2_workspace`, `no checkout` |
| 173-178 | Paths, nesting | worker | 0 | no output |
| 184-185 | Paths, backup and check volume | worker | 0 | no output |
| 193 | Mounts | worker | 0 | `volume scratch-a2_workspace /home/sandbox` |
| 209 | Containers that use the volume | worker | 0 | `scratch-a2` |
| 224-228 | Target, new host folder | worker | 0 | no output |
| 234-235 | Target, kept volume | not run | none | the target is a host folder |
| 241-242 | Node name and public key | worker | 0 | no output |
| 250-251 | Existing node | worker | 0 | no output |
| 259-260 | Owner | worker | 0 | `1000 /src` |
| 269 | Files that the checkout hides | not run | none | `CHECKOUT` is empty |
| 275-277 | Git links and `agro` in the home | worker | 0 | no output, so the home has no own `agro` |
| 289-291 | Free space | worker | 0 | source 253836 KiB, available 939982656 KiB |
| 301-309 | Memory | worker | 0 | 2661 MiB, more than the approved 1024 MiB |
| 325 | Settings | worker | 0 | `{"timezone":"UTC","dockerSocket":false,"ssh":false,"hermes":false}` |
| 335 | Step 2, stop | worker | 0 | `scratch-a2` |
| 341 | Step 2, check | worker | 0 | `exited` |
| 353-355 | Step 3, backup folder and entry | worker | 0 | no output |
| 361-362 | Step 3, entry checksums | worker | 0 | no output |
| 368-369 | Step 3, entry check | worker | 0 | `entry verified` |
| 375-377 | Step 3, `source.content` | worker | 0 | 16381 lines |
| 383-386 | Step 3, `source.meta` | worker | 0 | 20160 lines |
| 392-393 | Step 3, archive | worker | 0 | no output, no skipped socket |
| 399-400 | Step 3, extraction to the temporary volume | worker | 0 | no output |
| 406-408 | Step 3, `archive.content` | worker | 0 | no output |
| 412-414 | Step 3, `archive.meta` | worker | 0 | no output |
| 420-422 | Step 3, archive check | worker | 0 | `archive verified` |
| 429 | Step 3, remove the temporary volume | worker | 0 | `scratch-a2-archive-check` |
| 442-444 | Step 4, extraction to the host folder | worker | 0 | no output |
| 458-496 | Step 4, kept volume, each block | not run | none | the target is a host folder |
| 506-508 | Step 4, `target.content` | worker | 0 | no output |
| 512-514 | Step 4, `target.meta` | worker | 0 | no output |
| 520-521 | Step 4, target check | worker | 0 | `target verified` |
| 538, 544 | Step 5 | not run | none | the page skips step 5 for a host folder |
| 557 | Step 6, create, with `--cpus 1 --memory 1g` added | worker | 0 | output below |
| 564 | Step 6, `agro update` | not run | none | the home had no own `agro` |
| 569-573 | Step 6, check | operator | not run | pending |

Output of lines 64-71:

```text
ENTRY='/tmp/scratch-nhm/run2/.agro/sandboxes/scratch-a2'
HOME_SOURCE='scratch-a2_workspace'
CHECKOUT=''
IMAGE=sha256:58f624e9cc3d067d14ffc09a23e8c95086c1dceda68d7ee27c3b5739a2f64fed
mount /home/sandbox
```

Filled setup block, lines 86-98:

```bash
NAME=scratch-a2
NEW=scratch-a2-n
PROFILE=brain
TARGET=/tmp/scratch-nhm/run2/.agro/nodes/scratch-a2-n
ENTRY='/tmp/scratch-nhm/run2/.agro/sandboxes/scratch-a2'
HOME_SOURCE='scratch-a2_workspace'
CHECKOUT=''
OLD_HOME=/home/sandbox
IMAGE=sha256:58f624e9cc3d067d14ffc09a23e8c95086c1dceda68d7ee27c3b5739a2f64fed
BACKUP="$HOME/agro-migration/$NAME"
CHECK_VOLUME="$NAME-archive-check"
```

Output of lines 116-121. The block printed three paths, three lines with the option, and no
`STOP` line:

```text
/usr/bin/jq
/usr/local/bin/docker
/tmp/scratch-nhm/run2/bin/agro
  agro node create --provider docker [--name <name>] [--spec <spec>] [--profile base|hand|brain] [--cpus <n>] [--memory <size>] [--project <owner>/<repo> | --clone <owner>/<repo>] [--desc "<text>"] [--volume <volume|absolute path>] [--allow-host-home] [--harness <id>]
home, for example /root or /home/<user>, unless --allow-host-home is given.
--volume and --allow-host-home apply only to docker hands.
```

Output of line 557:

```text
name: scratch-a2-n
status: running
size: 1c/1g
ssh host: scratch-a2-n.agro-hands
docker socket: mounted
harness: claude
home folder: /tmp/scratch-nhm/run2/.agro/nodes/scratch-a2-n
next: run agro update --version 0.58.0 in the brain scratch-a2-n, because an older agro in its home folder rejects the new host name
```

The container `scratch-a2-n` is running with no restart. The container has 1 GiB of memory, 1 CPU,
and two bind mounts: the host folder at `/home/mifune` and the Docker socket. The old
container `scratch-a2` has the status `Exited (143)`. The volume `scratch-a2_workspace` is present.

## Run A: observations

1. The create printed a `next:` line, but step 1 found no `agro` in the home. The page gives
   the `agro update` command only if step 1 printed `/src/.local/bin/agro`. The worker did not
   run the command. `source.meta` has no `agro` link, and the link in the target has a time 6
   seconds after the creation of the container. The target has `agro` 0.58.0, the version in the
   `next:` line. Thus the create or the new node made the link.
2. The operator result for lines 126-128 has no exit status.

## Run A: marker checksums

| Time | Result |
|---|---|
| Before the move, container running | 60 of 60 lines are equal to the list in attempt 1, "Run A: setup", item 4 |
| In the host folder after `target verified`, before the create | 58 of 58 lines are equal. The worker did not read the two `abs-link` contents, because the link path exists only in a node. |
| In the host folder after the create | The 58 lines are equal again. The list has the SHA-256 `dd065fffa44a54bce8b83f47f7314a9858d601ef279da8b1015df709ff578265`. |

The marker list holds the checksum, type, mode, uid, gid, and link count of each marker. The list also
holds the target of each symbolic link and a check of each hard link pair. After
`LC_ALL=C sort`, the list has this SHA-256:
`6e4d68b13d95faa1645d78907816132ea52bf5f12bcff2210e331387bde4410b`.

The comparison covers only the markers. The comparison does not prove that the other files of
the home stayed the same after attempt 1.

## Guard denials

None.

## CLI refusals

None.

## Commands that the page does not contain

| Command | Reason |
|---|---|
| `PATH=/tmp/scratch-nhm/run2/bin:...` | `agro` is not on `PATH` in the scratch host. |
| `docker exec -u sandbox scratch-a2 bash -c` with `find`, `sort`, and `sha256sum` | Read the markers and compare them with the record. |
| `id`, `agro --version`, `docker version`, `docker ps -a` | Record the environment and the container states. |
| `find` and `sha256sum` in the host folder, before and after the create | Compare the markers in the target with the record. |
| `docker inspect --format` on state, size, and mounts of `scratch-a2-n`, and `docker volume ls` | Record the state after the create. |
| `grep -c` on `source.meta`, and `ls`, `readlink`, and `jq` on `agro` in the target | Find the source of the `next:` line. One `jq` read used a wrong path and failed. |

## Shapes and parts without a run

- Run A after line 557: the step 6 check, step 7, and the registry destroy.
- Runs B, C, and D.
- The kept volume, the restore, and each rollback.

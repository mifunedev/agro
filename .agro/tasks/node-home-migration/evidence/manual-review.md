# Manual review, attempt 2: real migration runs of docs/node-migration.md

**Result: in progress.** Run A waits for the operator at step 1. No data moved.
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
| A, volume, no checkout, new host folder, `brain` | `scratch-a2` from attempt 1 | stopped before lines 126-128 |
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
| 126-128 | Step 1, Host and tools, second block | operator | not run | pending |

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

## Run A: marker checksums

| Time | Result |
|---|---|
| Before the move, container running | 60 of 60 lines are equal to the list in attempt 1, "Run A: setup", item 4 |
| After the move | not run |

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

## Shapes and parts without a run

- Run A after lines 116-121: the move, step 7, and the registry destroy.
- Runs B, C, and D.
- The kept volume, the restore, and each rollback.

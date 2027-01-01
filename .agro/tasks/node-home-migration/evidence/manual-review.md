# Manual review, attempt 2: real migration runs of docs/node-migration.md

**Result: complete, with one page problem that the page now corrects.** The four runs lost no file that
the lists of the page cover. In runs A, B, and D, step 7 found no missing or changed line. In run C,
`agro update` changed three files of `@mifune/agro`, and the table permits the three lines. All 60 marker
lines were equal in each new node, in the restored sandbox of run C, and in the sandbox of run D after
the rollback.

The page problem: in run C, the create of a brain failed because the home had `agro` 0.50.0, and the page
at `0b262d8d` had no step for this state. The new branch of step 6 at page commit `558bf063` completed the
setup.

The record of the earlier blocked attempt is in
[manual-review-attempt-1.md](manual-review-attempt-1.md).

## Environment

| Item | Observed value |
|---|---|
| Date | 2027-01-01 |
| Page commit | `0b262d8d` for runs A and B, and for run C up to the failed create. `558bf063` for the continuation of run C and for run D. |
| Docker host of the page | container `scratch-nhm-host`, user `node`, uid 1000, home `/tmp/scratch-nhm/run2` |
| Docker client and server | 29.10.2 and 29.9.3 |
| Current CLI | `agro` 0.58.0 in `/tmp/scratch-nhm/run2/bin`, not on the default `PATH` |

## Runs

| Run | Setup | Page steps |
|---|---|---|
| A, volume, no checkout, new host folder, `brain` | `scratch-a2` from attempt 1 | complete, with the destroy |
| B, host folder, no checkout, new host folder, `base` | `scratch-b` | complete, with the destroy |
| C, volume and checkout, kept volume, `brain` | `scratch-c` | complete, with the restore |
| D, host folder and checkout, new host folder, `base` | `scratch-d` | complete, with the rollback |

| Run | Files listed | Missing or changed | Added or changed | Markers in the node | Markers in the old sandbox at the end |
|---|---|---|---|---|---|
| A | 16381 | 0 | 5829 lines | 60 of 60 | the destroy removed the sandbox |
| B | 16381 | 0 | 0 lines | 60 of 60 | the destroy removed the sandbox |
| C | 16417 | 3, permitted | 5577 lines | 60 of 60 | 60 of 60 after the restore |
| D | 16406 | 0 | 0 lines | 60 of 60 | 60 of 60 after the rollback |

## Operator-run blocks

Each block passed. The line numbers use the page commit of the run at that time.

| Run | Lines | Block |
|---|---|---|
| A, B, C, D | 126-128 | Step 1, Host and tools, second block |
| B, C, D | 214-217 | Step 1, confirmation for a host folder or a checkout |
| A, B | 569-573 at `0b262d8d` | Step 6, check |
| C, D | 588-592 at `558bf063` | Step 6, check |
| C | 472-478, 480-483, 489-493 | Step 4, restore files and their check |
| C | 759-762, 768-770 at `558bf063` | Restore step 5, start and check |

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
| 569-573 | Step 6, check | operator, on the Docker host, 2027-01-01 | 0 | `mifune`, `/home/mifune`, `/home/mifune`, check passed |
| 589-591 | Step 7, `after.content` | worker | 0 | no output |
| 595-597 | Step 7, `after.meta` | worker | 0 | no output |
| 603-605 | Step 7, `missing or changed` | worker | 0 | 0 lines in `lost.content`, 0 lines in `lost.meta` |
| 611-613 | Step 7, `added or changed` | worker | 0 | counts below |
| 631-633 | Step 7, old home, content | worker | 0 | no output |
| 637-640 | Step 7, old home, metadata | worker | 0 | no output |
| 646-647 | Step 7, old home check | worker | 0 | `source unchanged` |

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

## Run A: step 7, classification

| List | Lines |
|---|---|
| `source.content`, `after.content` | 16381, 18923 |
| `source.meta`, `after.meta` | 20160, 23447 |
| `lost.content`, `lost.meta` | 0, 0 |
| `new.content`, `new.meta` | 2542, 3287 |
| `source-after.content`, `source-after.meta` | 16381, 20160 |

`missing or changed` has no line, so no permitted difference occurred and no stop condition
exists. The run did not exercise the `missing or changed` rows of the table.

Output of lines 611-613:

```text
      1 ./.agro
     83 ./.agro/cli
      2 ./.agro/install-set.json
   5422 ./.agro/workspaces
      3 ./.local/bin
     30 ./.local/lib
    288 ./.local/share
```

The sum is 5829 lines, equal to the two `new` lists. Each line is in `./.agro/` or `./.local/`,
and the table permits both folders. No other folder has an added line. The three lines in
`./.local/bin` are the links `agro`, `cc-safety-net`, and `claude`.

The lists of the page do not hold modification times. Run A does not prove that the
modification times stayed the same.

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
| In the host folder after step 7 | The 58 lines are equal. |
| In the node as `mifune` after step 7 | 60 of 60 lines are equal, with the two `abs-link` contents. The list has the same SHA-256 as the list before the move. |

The marker list holds the checksum, type, mode, uid, gid, and link count of each marker. The list also
holds the target of each symbolic link and a check of each hard link pair. After
`LC_ALL=C sort`, the list has this SHA-256:
`6e4d68b13d95faa1645d78907816132ea52bf5f12bcff2210e331387bde4410b`.

The comparison covers only the markers. The comparison does not prove that the other files of
the home stayed the same after attempt 1.

## Run A: end

The operator directed the destroy of `scratch-a2` after the acceptance of step 7.

Reads before the destroy: the container, the volume `scratch-a2_workspace`, and the network
`scratch-a2_default` had the Compose project `scratch-a2`. Only `scratch-a2` used the volume. The
registry entry had the name `scratch-a2`. The node `scratch-a2-n` mounted only the host folder and
the Docker socket.

| Lines | Command | Run by | Exit | Result |
|---|---|---|---|---|
| 762 | `agro node destroy scratch-a2 --yes` | worker, for the operator | 0 | output below |
| 575 | `docker rm -f scratch-a2-n` | worker | 0 | `scratch-a2-n` |

```text
 Container scratch-a2 Stopping
 Container scratch-a2 Stopped
 Container scratch-a2 Removing
 Container scratch-a2 Removed
 Volume scratch-a2_workspace Removing
 Network scratch-a2_default Removing
 Volume scratch-a2_workspace Removed
 Network scratch-a2_default Removed
removed the sandbox entry /tmp/scratch-nhm/run2/.agro/sandboxes/scratch-a2
```

| Object | State after the destroy |
|---|---|
| container, registry entry, volume, and network of `scratch-a2` | gone |
| node `scratch-a2-n` | running |
| 60 marker lines in the node | equal to the list before the move |
| target folder and backup folder | present |

After `docker rm -f scratch-a2-n`, the target folder was present with the 21 marker files.

The page does not contain the flag `--yes`. The linked section "`agro node destroy` and its
confirmation policy" requires the flag if stdin is not a terminal.

## Run B: fixture, not part of the page

The source folder, the registry entry, the target, and the backup of `scratch-b` did not exist.
The memory limit of `agro-sbx-local` was 11811160064. `SANDBOX_NAME` had no value.

```bash
~/old/node_modules/.bin/agro sandbox install docker --name scratch-b --yes --image=ghcr.io/mifunedev/agro:0.50.0 --home-mount /tmp/scratch-nhm/run2/src/b-home
```

Exit status: 0. The container became `healthy` with no restart. The only mount was the bind
mount of `/tmp/scratch-nhm/run2/src/b-home` at `/home/sandbox`.

The marker commands of attempt 1, "Run A: setup", item 3, ran as the user `sandbox` with exit
status 0. The list has 60 lines. Each line is equal to the list of `scratch-a2` in attempt 1,
because the commands and the paths are the same. The sorted list has the SHA-256
`6e4d68b13d95faa1645d78907816132ea52bf5f12bcff2210e331387bde4410b`.

## Run B: operator answers

- The target is a new host folder, at the default path of the page.
- The operator approved the profile `base`.
- The work in the sandbox can stop.
- The size for the create is `--cpus 1 --memory 1g`.
- For lines 214-217, the operator confirmed on 2027-01-01 that no other container uses
  `/tmp/scratch-nhm/run2/src/b-home`. A mount scan of all containers on the Docker host shows
  only `scratch-b`. The worker did not do the scan.

## Run B: page blocks

| Lines | Block | Run by | Exit | Result |
|---|---|---|---|---|
| 64-71 | Setup, read | worker | 0 | values below |
| 86-98 | Setup, filled | worker | 0 | in front of each block |
| 116-121 | Step 1, Host and tools, first block | worker | 0 | same output as in run A, check passed |
| 126-128 | Step 1, Host and tools, second block | operator, login bash shell in `scratch-nhm-host`, 2027-01-01 | 0 | output exactly `no variable`, check passed |
| 136-141 | Registry entry, values | worker | 0 | five values `true` |
| 148-149 | Registry entry, image and project | worker | 0 | image and name `scratch-b`, no `STOP` line |
| 157-166 | Paths, sources | worker | 0 | `no checkout`, no `STOP` line |
| 173-178 | Paths, nesting | worker | 0 | no output |
| 184-185 | Paths, backup and check volume | worker | 0 | no output |
| 193 | Mounts | worker | 0 | `bind  /home/sandbox` |
| 209 | Containers that use the volume | not run | none | the home is a host folder |
| 214-217 | No other container uses the home folder | operator | none | confirmed |
| 224-228 | Target, new host folder | worker | 0 | no output |
| 234-235 | Target, kept volume | not run | none | the target is a host folder |
| 241-242 | Node name and public key | worker | 0 | no output |
| 250-251 | Existing node | worker | 0 | no output |
| 259-260 | Owner | worker | 0 | `1000 /src` |
| 269 | Files that the checkout hides | not run | none | `CHECKOUT` is empty |
| 275-277 | Git links and `agro` in the home | worker | 0 | no output, so the home has no own `agro` |
| 289-291 | Free space | worker | 0 | source 253836 KiB, available 938553088 KiB |
| 301-309 | Memory | worker | 0 | 2661 MiB, more than the approved 1024 MiB |
| 325 | Settings | worker | 0 | `{"timezone":"UTC","dockerSocket":false,"ssh":false,"hermes":false}` |
| 335 | Step 2, stop | worker | 0 | `scratch-b` |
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
| 429 | Step 3, remove the temporary volume | worker | 0 | `scratch-b-archive-check` |
| 442-444 | Step 4, extraction to the host folder | worker | 0 | no output |
| 458-496 | Step 4, kept volume, each block | not run | none | the target is a host folder |
| 506-508 | Step 4, `target.content` | worker | 0 | no output |
| 512-514 | Step 4, `target.meta` | worker | 0 | no output |
| 520-521 | Step 4, target check | worker | 0 | `target verified` |
| 538, 544 | Step 5 | not run | none | the page skips step 5 for a host folder |
| 557 | Step 6, create, with `--cpus 1 --memory 1g` added | worker | 0 | output below |
| 564 | Step 6, `agro update` | not run | none | the home had no own `agro` |
| 569-573 | Step 6, check | operator, on the Docker host, 2027-01-01 | 0 | `mifune`, `/home/mifune`, `/home/mifune`, check passed |
| 589-591 | Step 7, `after.content` | worker | 0 | no output |
| 595-597 | Step 7, `after.meta` | worker | 0 | no output |
| 603-605 | Step 7, `missing or changed` | worker | 0 | 0 lines in `lost.content`, 0 lines in `lost.meta` |
| 611-613 | Step 7, `added or changed` | worker | 0 | no output, 0 lines in `new.content`, 0 lines in `new.meta` |
| 631-633 | Step 7, old home, content | worker | 0 | no output |
| 637-640 | Step 7, old home, metadata | worker | 0 | no output |
| 646-647 | Step 7, old home check | worker | 0 | `source unchanged` |

Output of lines 64-71:

```text
ENTRY='/tmp/scratch-nhm/run2/.agro/sandboxes/scratch-b'
HOME_SOURCE='/tmp/scratch-nhm/run2/src/b-home'
CHECKOUT=''
IMAGE=sha256:58f624e9cc3d067d14ffc09a23e8c95086c1dceda68d7ee27c3b5739a2f64fed
mount /home/sandbox
```

Filled setup block, lines 86-98:

```bash
NAME=scratch-b
NEW=scratch-b-n
PROFILE=base
TARGET=/tmp/scratch-nhm/run2/.agro/nodes/scratch-b-n
ENTRY='/tmp/scratch-nhm/run2/.agro/sandboxes/scratch-b'
HOME_SOURCE='/tmp/scratch-nhm/run2/src/b-home'
CHECKOUT=''
OLD_HOME=/home/sandbox
IMAGE=sha256:58f624e9cc3d067d14ffc09a23e8c95086c1dceda68d7ee27c3b5739a2f64fed
BACKUP="$HOME/agro-migration/$NAME"
CHECK_VOLUME="$NAME-archive-check"
```

Immediately before line 557, the memory limit of `agro-sbx-local` was 11811160064.

Output of line 557, with no `next:` line for the profile `base`:

```text
name: scratch-b-n
status: running
size: 1c/1g
ssh host: -
home folder: /tmp/scratch-nhm/run2/.agro/nodes/scratch-b-n
```

The container `scratch-b-n` is running with no restart. The container has 1 GiB of memory, 1 CPU,
and one mount, the host folder at `/home/mifune`. The container `scratch-b` has the status
`Exited (143)`.

## Run B: marker checksums

| Time | Result |
|---|---|
| In `scratch-b`, before the move | 60 lines |
| In the host folder after `target verified`, before the create | 58 of 58 lines are equal. The worker did not read the two `abs-link` contents, because the link path exists only in a node. |
| In the host folder after the create | The 58 lines are equal. The list has the SHA-256 `dd065fffa44a54bce8b83f47f7314a9858d601ef279da8b1015df709ff578265`. |
| In the host folder after step 7 | The 58 lines are equal. |
| In the node as `mifune` after step 7 | 60 of 60 lines are equal, with the two `abs-link` contents. |
| In the node as `mifune` after the destroy | 60 of 60 lines are equal. |

## Run B: step 7, classification

The lists `source.content`, `after.content`, and `source-after.content` have 16381 lines each.
The lists `source.meta`, `after.meta`, and `source-after.meta` have 20160 lines each. No line is
missing, changed, or added. The `base` node added no file to the home.

## Run B: end

The operator directed the destroy of `scratch-b` after step 7. Before the destroy, the container
and the network had the Compose project `scratch-b`, and the registry entry had that name.

| Lines | Command | Run by | Exit | Result |
|---|---|---|---|---|
| 762 | `agro node destroy scratch-b --yes` | worker, for the operator | 0 | output below |
| 575 | `docker rm -f scratch-b-n` | worker | 0 | `scratch-b-n` |

```text
 Container scratch-b Stopping
 Container scratch-b Stopped
 Container scratch-b Removing
 Container scratch-b Removed
 Network scratch-b_default Removing
 Network scratch-b_default Removed
removed the sandbox entry /tmp/scratch-nhm/run2/.agro/sandboxes/scratch-b
```

| Object | State after the destroy |
|---|---|
| container, registry entry, and network of `scratch-b` | gone |
| old home folder `src/b-home` | present, a new list is equal to `source.content` and `source.meta` |
| node `scratch-b-n` | running |
| target folder and backup folder | present |

After `docker rm -f scratch-b-n`, the target folder was present with the 21 marker files.

## Run C: fixture, not part of the page

The names `scratch-c` and `scratch-c-n`, the volume `scratch-c_workspace`, the checkout folder, and
the backup did not exist.

1. The worker made the checkout `/tmp/scratch-nhm/run2/src/c-checkout` with `git init`, one
   `README.md`, and one commit. The worker invented the local git identity.
2. Legacy install, exit status 0:

   ```bash
   ~/old/node_modules/.bin/agro sandbox install docker --name scratch-c --yes --image=ghcr.io/mifunedev/agro:0.50.0 --checkout /tmp/scratch-nhm/run2/src/c-checkout
   ```

   The container became `healthy` with no restart. The mounts are the volume
   `scratch-c_workspace` at `/home/sandbox` and a bind mount at `/home/sandbox/harness`. Docker
   Desktop shows another source path for the bind mount. The commit and the git identity in
   `~/harness` show that the mount is the checkout.
3. The legacy sandbox filled the checkout with the files of its own harness and replaced the content
   of `README.md`. `git status --short` showed 30 lines after the markers. The change came
   before the migration and is not a result of the page.
4. The marker commands of attempt 1, "Run A: setup", item 3, ran as the user `sandbox` with exit
   status 0. The `nhm-harness` markers are in the checkout.
5. `npm install -g --prefix "$HOME/.local" @mifune/agro@0.50.0` ran as the user `sandbox` with exit
   status 0. `~/.local/bin/agro` is a link and prints version 0.50.0. The install also made `~/.npm`.
   Runs A and B had no `agro` in the home, so this state is a test of line 564.
6. The marker list after the last change has 60 lines. Each line is equal to the list of `scratch-a2`.
   The sorted list has the SHA-256
   `6e4d68b13d95faa1645d78907816132ea52bf5f12bcff2210e331387bde4410b`.

## Run C: operator answers

- The target is the kept volume `scratch-c_workspace`.
- The operator approved the profile `brain`.
- The work in the sandbox can stop.
- The size for the create is `--cpus 1 --memory 1g`.
- For lines 214-217, the operator confirmed on 2027-01-01 that no other container uses
  `/tmp/scratch-nhm/run2/src/c-checkout`. A mount scan of all containers on the bind path that
  Docker Desktop shows finds only `scratch-c`. The worker did not do the scan.
- The operator approved the restore of `scratch-c` in advance. The worker ran
  restore steps 1 to 4 only after step 7 passed.

## Run C: page blocks

| Lines | Block | Run by | Exit | Result |
|---|---|---|---|---|
| 64-71 | Setup, read | worker | 0 | values below |
| 86-98 | Setup, filled | worker | 0 | in front of each block |
| 116-121 | Step 1, Host and tools, first block | worker | 0 | same output as in run A, check passed |
| 126-128 | Step 1, Host and tools, second block | operator, login bash shell in `scratch-nhm-host`, 2027-01-01 | 0 | output exactly `no variable`, check passed |
| 136-141 | Registry entry, values | worker | 0 | five values `true` |
| 148-149 | Registry entry, image and project | worker | 0 | image and name `scratch-c`, no `STOP` line |
| 157-166 | Paths, sources | worker | 0 | `scratch-c_workspace`, no `STOP` line |
| 173-178 | Paths, nesting | worker | 0 | no output |
| 184-185 | Paths, backup and check volume | worker | 0 | no output |
| 193 | Mounts | worker | 0 | `volume scratch-c_workspace /home/sandbox` and `bind  /home/sandbox/harness` |
| 209 | Containers that use the volume | worker | 0 | `scratch-c` |
| 214-217 | No other container uses the checkout | operator | none | confirmed |
| 224-228 | Target, new host folder | not run | none | the target is the kept volume |
| 234-235 | Target, kept volume | worker | 0 | no output |
| 241-242 | Node name and public key | worker | 0 | no output |
| 250-251 | Existing node | worker | 0 | no output |
| 259-260 | Owner | worker | 0 | `1000 /src` and `1000 /src/harness` |
| 269 | Files that the checkout hides | worker | 0 | no output |
| 275-277 | Git links and `agro` in the home | worker | 0 | `/src/.local/bin/agro` |
| 289-291 | Free space | worker | 0 | source 254936 KiB, available 938025388 KiB |
| 301-309 | Memory | worker | 0 | 2661 MiB, more than the approved 1024 MiB |
| 325 | Settings | worker | 0 | `{"timezone":"UTC","dockerSocket":false,"ssh":false,"hermes":false}` |
| 335 | Step 2, stop | worker | 0 | `scratch-c` |
| 341 | Step 2, check | worker | 0 | `exited` |
| 353-355 | Step 3, backup folder and entry | worker | 0 | no output |
| 361-362 | Step 3, entry checksums | worker | 0 | no output |
| 368-369 | Step 3, entry check | worker | 0 | `entry verified` |
| 375-377 | Step 3, `source.content` | worker | 0 | 16417 lines |
| 383-386 | Step 3, `source.meta` | worker | 0 | 20233 lines |
| 392-393 | Step 3, archive | worker | 0 | no output, no skipped socket |
| 399-400 | Step 3, extraction to the temporary volume | worker | 0 | no output |
| 406-408 | Step 3, `archive.content` | worker | 0 | no output |
| 412-414 | Step 3, `archive.meta` | worker | 0 | no output |
| 420-422 | Step 3, archive check | worker | 0 | `archive verified` |
| 429 | Step 3, remove the temporary volume | worker | 0 | `scratch-c-archive-check` |
| 442-444 | Step 4, host folder | not run | none | the target is the kept volume |
| 458-459 | Step 4, container copy | worker | 0 | `container saved` |
| 465-466 | Step 4, checkout to the volume | worker | 0 | no output |
| 506-508 | Step 4, `target.content` | worker | 0 | no output |
| 512-514 | Step 4, `target.meta` | worker | 0 | no output |
| 520-521 | Step 4, target check | worker | 0 | `target verified` |
| 472-478 | Step 4, first restore file | operator, non-interactive `bash -s` in `scratch-nhm-host`, 2027-01-01 | 0 | no output reported |
| 480-483 | Step 4, second restore file | operator, same method | not reported | ran |
| 489-493 | Step 4, restore file check | operator, same method | not reported | three lines: the image ID of `IMAGE`, `workspace /home/sandbox`, and `/tmp/scratch-nhm/run2/src/c-checkout /home/sandbox/harness`, check passed |
| 496 | Step 4, mounts for the check | worker | 0 | `/home/sandbox` and `/home/sandbox/harness`, the same two mounts as in the output of lines 489-493 |
| 538 | Step 5, release the volume | worker | 0 | `scratch-c` |
| 544 | Step 5, check | worker | 0 | `scratch-c_workspace` |
| 241-242 | Node name and public key, again before the create | worker | 0 | no output |
| 557 | Step 6, create, with `--cpus 1 --memory 1g` added | worker | 1 | failed, output below |
| 564 | Step 6, `agro update` | not run | none | the create failed and printed no `next:` line |
| 569-573 | Step 6, check | operator | not run | the create failed. At `558bf063`, this block is at lines 588-592. |

Output of lines 64-71:

```text
ENTRY='/tmp/scratch-nhm/run2/.agro/sandboxes/scratch-c'
HOME_SOURCE='scratch-c_workspace'
CHECKOUT='/tmp/scratch-nhm/run2/src/c-checkout'
IMAGE=sha256:58f624e9cc3d067d14ffc09a23e8c95086c1dceda68d7ee27c3b5739a2f64fed
mount /home/sandbox
mount /home/sandbox/harness
```

Filled setup block, lines 86-98:

```bash
NAME=scratch-c
NEW=scratch-c-n
PROFILE=brain
TARGET=scratch-c_workspace
ENTRY='/tmp/scratch-nhm/run2/.agro/sandboxes/scratch-c'
HOME_SOURCE='scratch-c_workspace'
CHECKOUT='/tmp/scratch-nhm/run2/src/c-checkout'
OLD_HOME=/home/sandbox
IMAGE=sha256:58f624e9cc3d067d14ffc09a23e8c95086c1dceda68d7ee27c3b5739a2f64fed
BACKUP="$HOME/agro-migration/$NAME"
CHECK_VOLUME="$NAME-archive-check"
```

The page puts the list and the comparison of lines 501-522 before lines 472-478, so the
worker ran lines 506-521 first.

Step 1 printed `/src/.local/bin/agro`. In that case, the page gives one more command in step 6: after
the create, run the `next:` command from the output in the node, lines 560-565. The version comes
from the `next:` line.

State before lines 472-478: the container `scratch-c` has the status `Exited (143)`, and only this
container uses the volume `scratch-c_workspace`. The volume now also holds a copy of the checkout in
`harness`. The registry entry, the checkout folder, and the backup are present. `home.tar` has
228024320 bytes and `container.tar` has 1166583808 bytes, both with mode 600.

## Run C: the create failed

Immediately before line 557, the memory limit of `agro-sbx-local` was 11811160064. Output of
line 557, exit status 1:

```text
agro node create: brain setup on scratch-c-n failed at step harness: docker exec failed with status 2: agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.; the brain container stays; run agro node shell scratch-c-n --provider docker, then agro workspace create, then cd ~/.agro/workspaces/harness and agro harness install claude
```

The worker stopped, made no second attempt, and did not run the commands that the message names.

Facts:

- In the node, `agro` is `/home/mifune/.local/bin/agro` and prints 0.50.0. The node has no other
  `agro` on its path.
- In `.agro/cli/src/lib/hands/docker-provider.ts`, `installMissingAgro` installs no `agro` if the home
  has one. `setUpBrain` then runs `agro workspace create` and `agro harness install claude` with the
  `agro` of the home.
- The step `workspace` completed. The step `harness` failed, and `~/.local/bin/claude` does not exist.

Conclusion: the create of a brain uses the old `agro` of the home. With `agro` 0.50.0, the create
fails before the `next:` line. The page gives the update at line 564 only after the create, and the
version comes from the `next:` line. Thus the page at `0b262d8d` has no step for this state except the rollback.

Cause of status 2: the failure message shows only a warning. The advisor then ran the read-only command
`agro harness status claude` in the node. The command printed
`agro: cannot run as user "sandbox" from user "mifune" inside the sandbox` and exited 2. Runs A and B had no `agro` in the home and did not show this failure.

State after the failure:

| Object | State |
|---|---|
| `scratch-c-n` | running, no restart, 1 GiB, 1 CPU, image `ghcr.io/mifunedev/mifunetu:0.58.0` |
| mounts of `scratch-c-n` | the volume `scratch-c_workspace` at `/home/mifune`, and the Docker socket |
| container `scratch-c` | removed by step 5 |
| registry entry | moved to `entry-retired` in the backup by step 5 |
| network `scratch-c_default`, checkout folder, and backup | present |

## Run C: continuation with the new branch of step 6

Page commit `558bf063` adds a branch to step 6, lines 567-584, for a brain create that fails at the
step `harness`. The operator approved the fix. The line numbers in this section are from `558bf063`.
The rows before this section use the page at `0b262d8d`. The worker did not run the create again.

| Item | `agro` version |
|---|---|
| home of `scratch-c`, before the update | 0.50.0 |
| Docker host of the page | 0.58.0 |
| node image `ghcr.io/mifunedev/mifunetu:0.58.0` | the image has no `agro` of its own |
| home in `scratch-c-n`, after the update | 0.58.0 |

| Lines | Block | Run by | Exit | Result |
|---|---|---|---|---|
| 570-571 | Step 6, `agro --version` on the host | worker | 0 | `0.58.0` |
| 564 | Step 6, `agro update` after a successful create | not run | none | the create failed |
| 574 | Step 6, branch, `agro update --version 0.58.0` | worker | 0 | output below |
| 580 | Step 6, branch, install the harness | worker | 0 | output below |
| 588-592 | Step 6, check | operator, on the Docker host, 2027-01-01 | 0 | `mifune`, `/home/mifune`, `/home/mifune`, check passed |
| 608-610 | Step 7, `after.content` | worker | 0 | no output |
| 614-616 | Step 7, `after.meta` | worker | 0 | no output |
| 622-624 | Step 7, `missing or changed` | worker | 0 | 3 lines in `lost.content`, 0 lines in `lost.meta` |
| 630-632 | Step 7, `added or changed` | worker | 0 | counts below |
| 650-666 | Step 7, old home and old checkout, each block | not run | none | the target is the kept volume |
| 691 | Restore step 1, remove the node | worker | 0 | `scratch-c-n` |
| 697 | Restore step 1, check | worker | 0 | no output |
| 705-706 | Restore step 2, save the state | worker | 0 | no output |
| 712 | Restore step 2, check | worker | 0 | `state saved` |
| 720-721 | Restore step 3, restore the volume | worker | 0 | no output |
| 727-729 | Restore step 3, `restored.content` | worker | 0 | no output |
| 733-735 | Restore step 3, `restored.meta` | worker | 0 | no output |
| 741-742 | Restore step 3, check | worker | 0 | only `comparison complete` |
| 750 | Restore step 4, registry entry | worker | 0 | no output |
| 753 | Restore step 4, check | worker | 0 | no output |
| 759-762 | Restore step 5, start | operator, 2027-01-01 | 0 | Compose created and started `scratch-c` |
| 768-770 | Restore step 5, check | operator, 2027-01-01 | 0 | running, with both mounts, check passed |
| 768-770 | Restore step 5, check, again | worker | 0 | `running`, `volume scratch-c_workspace /home/sandbox`, `bind  /home/sandbox/harness` |

Output of line 574:

```text
agro: warning: /etc/agro/sandbox is missing; detected the sandbox from /.dockerenv and SANDBOX_NAME. Upgrade the sandbox image.
agro update: upgraded to 0.58.0
```

Output of line 580:

```text
installing Claude Code into the sandbox…

added 2 packages in 11s
npm warn install-scripts 1 package has install scripts not yet covered by allowScripts:
npm warn install-scripts   @anthropic-ai/claude-code@2.1.358 (postinstall: node -e "require('./install.cjs')")
npm warn install-scripts
npm warn install-scripts Run `npm install -g --allow-scripts=@anthropic-ai/claude-code` to allow these scripts once, or `npm config set allow-scripts=@anthropic-ai/claude-code --location=user` to allow them for all global installs.
claude: installed — see https://github.com/mifunedev/agro/blob/main/docs/harnesses/claude-code.md for authentication
```

State after line 580: `scratch-c-n` is running with no restart, 1 GiB of memory, and 1 CPU. The mounts
are the volume `scratch-c_workspace` at `/home/mifune` and the Docker socket. `~/.local/bin/claude`
exists and is a link to an executable file of 326460080 bytes. The worker did not start `claude`.

## Run C: step 7, classification

| List | Lines |
|---|---|
| `source.content`, `after.content` | 16417, 18882 |
| `source.meta`, `after.meta` | 20233, 23342 |
| `lost.content`, `lost.meta` | 3, 0 |
| `new.content`, `new.meta` | 2468, 3109 |

The worker compared each line of `lost.content` and `lost.meta` with the table:

| Table row, `missing or changed` | Condition in this run | Lines |
|---|---|---|
| `./.zshrc` | not applicable | 0 |
| `./.local/bin/agro`, `./.local/bin/cc-safety-net`, `./.agro/` | the profile is `brain`, and `agro update` ran | 0 |
| `./.local/lib/node_modules/@mifune/agro/`, `./.local/share/npm-cache/` | `agro update` ran | 3 |
| `./.local/bin/claude`, `./.local/lib/node_modules/@anthropic-ai/`, `./.npm/` | the profile is `brain` | 0 |
| no row | none | 0 |

The three lines are `dist/agro.js`, `README.md`, and `package.json` in
`./.local/lib/node_modules/@mifune/agro/`. The update from 0.50.0 to 0.58.0 replaced their content.

Output of lines 630-632:

```text
      1 ./.agro
   5422 ./.agro/workspaces
      1 ./.local/bin
     31 ./.local/lib
    122 ./.local/share
```

The sum is 5577 lines, equal to the two `new` lists. The table permits both folders. No added line is
in another folder.

## Run C: state after restore step 4

| Object | State |
|---|---|
| node `scratch-c-n` | removed by restore step 1 |
| volume `scratch-c_workspace` | present, no container uses the volume |
| registry entry `scratch-c` | at its place, each file is equal to `entry.sha256` |
| network `scratch-c_default`, and the checkout folder | present |
| backup | present, with the new `node-home.tar` of 853944320 bytes and mode 600 |

The lists `restored.content` and `restored.meta` have 18882 and 23342 lines. These counts are equal to the
`after` lists, because the restore deletes no file that the node added. The page states this behavior.

## Run C: marker checksums

| Time | Result |
|---|---|
| In `scratch-c`, before the move | 60 lines |
| In the volume after `target verified` | 58 of 58 lines are equal. The worker did not read the two `abs-link` contents, because the link path exists only in a sandbox or a node. The list has the SHA-256 `dd065fffa44a54bce8b83f47f7314a9858d601ef279da8b1015df709ff578265`. |
| In the node as `mifune`, after the failed create | 60 of 60 lines are equal, with the two `abs-link` contents. |
| In the node as `mifune`, after line 580 | 60 of 60 lines are equal, with the two `abs-link` contents. |
| In the node as `mifune`, after step 7 and before the restore | 60 of 60 lines are equal, with the two `abs-link` contents. |
| In the volume, after restore step 4 | 58 of 58 lines are equal. The two `abs-link` contents are not readable there. |
| In the restored sandbox `scratch-c`, as `sandbox` | 60 of 60 lines are equal, with the two `abs-link` contents. |

## Run C: end

The restored `scratch-c` was `healthy` with no restart and used the image of `IMAGE`. The bind mount at
`/home/sandbox/harness` is the checkout: the folder has the commit and the `nhm-harness` markers of
`c-checkout`. `~/.local/bin/agro` printed 0.50.0, the version before the update.
After the check, the page states that the container does not have the old software from outside the home. The worker
did not examine the software outside the home.

The advisor directed the removal after the markers passed. Before the removal, only `scratch-c` used the
volume and the network, and both had the Compose project `scratch-c`.

| Command | Exit | Result |
|---|---|---|
| `docker rm -f scratch-c` | 0 | `scratch-c` |
| `docker volume rm scratch-c_workspace` | 0 | `scratch-c_workspace` |
| `docker network rm scratch-c_default` | 0 | `scratch-c_default` |

The backup, the registry entry `scratch-c`, and the checkout folder are present.

## Run D: fixture, not part of the page

The folders `src/d-home` and `src/d-checkout`, the names `scratch-d` and `scratch-d-n`, the target, and
the backup did not exist. `SANDBOX_NAME` had no value.

1. The worker made the checkout `/tmp/scratch-nhm/run2/src/d-checkout` with `git init`, one `README.md`,
   and one commit, with an invented local git identity.
2. Legacy install, exit status 0:

   ```bash
   ~/old/node_modules/.bin/agro sandbox install docker --name scratch-d --yes --image=ghcr.io/mifunedev/agro:0.50.0 --home-mount /tmp/scratch-nhm/run2/src/d-home --checkout /tmp/scratch-nhm/run2/src/d-checkout
   ```

   The container became `healthy` with no restart. The mounts are the two folders at `/home/sandbox` and
   `/home/sandbox/harness`. The help of CLI 0.50.0 has no flag for a CPU or memory limit, so
   `scratch-d` has no limit. `scratch-b` also had none.
3. The legacy sandbox filled the checkout with its own harness files, as in run C. `git status --short`
   showed 30 lines after the markers.
4. The marker commands of attempt 1, "Run A: setup", item 3, ran as the user `sandbox` with exit status 0.
   The list has 60 lines. Each line is equal to the list of `scratch-a2`. The sorted list has the SHA-256
   `6e4d68b13d95faa1645d78907816132ea52bf5f12bcff2210e331387bde4410b`.
5. The home has no `agro`.

## Run D: answers

- The assignment gives a new host folder at the default path of the page as the target.
- The assignment gives the profile `base`.
- The work in the sandbox can stop.
- The size for the create is `--cpus 1 --memory 1g`.
- For lines 214-217, the operator confirmed on 2027-01-01 that no other container uses
  `/tmp/scratch-nhm/run2/src/d-home` or `/tmp/scratch-nhm/run2/src/d-checkout`. The mount scan of the
  operator covers all containers, running and stopped. Only `scratch-d` mounts the folders directly, and
  `scratch-nhm-host` mounts the parent folder as the test Docker host.

Before the confirmation, the worker made a read-only mount list of all containers with the same result. Only `scratch-d` mounts `d-home` and
`d-checkout` directly. `scratch-nhm-host`, the Docker host of this test, mounts the parent folder
`/tmp/scratch-nhm/run2`. The other containers mount only named volumes and the Docker socket.

## Run D: page blocks

| Lines | Block | Run by | Exit | Result |
|---|---|---|---|---|
| 64-71 | Setup, read | worker | 0 | values below |
| 86-98 | Setup, filled | worker | 0 | in front of each block |
| 116-121 | Step 1, Host and tools, first block | worker | 0 | same output as in run A, check passed |
| 126-128 | Step 1, Host and tools, second block | operator, in `scratch-nhm-host`, 2027-01-01 | 0 | output exactly `no variable`, check passed |
| 136-141 | Registry entry, values | worker | 0 | five values `true` |
| 148-149 | Registry entry, image and project | worker | 0 | image and name `scratch-d`, no `STOP` line |
| 157-166 | Paths, sources | worker | 0 | no output |
| 173-178 | Paths, nesting | worker | 0 | no output |
| 184-185 | Paths, backup and check volume | worker | 0 | no output |
| 193 | Mounts | worker | 0 | `bind  /home/sandbox` and `bind  /home/sandbox/harness` |
| 209 | Containers that use the volume | not run | none | the home is a host folder |
| 214-217 | No other container uses the two folders | operator | none | confirmed for each folder |
| 224-228 | Target, new host folder | worker | 0 | no output |
| 234-235 | Target, kept volume | not run | none | the target is a host folder |
| 241-242 | Node name and public key | worker | 0 | no output |
| 250-251 | Existing node | worker | 0 | no output |
| 259-260 | Owner | worker | 0 | `1000 /src` and `1000 /src/harness` |
| 269 | Files that the checkout hides | worker | 0 | no output |
| 275-277 | Git links and `agro` in the home | worker | 0 | no output, so the home has no own `agro` |
| 289-291 | Free space | worker | 0 | source 254008 KiB, available 935548556 KiB |
| 301-309 | Memory | worker | 0 | 2661 MiB, more than the approved 1024 MiB |
| 325 | Settings | worker | 0 | `{"timezone":"UTC","dockerSocket":false,"ssh":false,"hermes":false}` |
| 335 | Step 2, stop | worker | 0 | `scratch-d` |
| 341 | Step 2, check | worker | 0 | `exited` |
| 353-355 | Step 3, backup folder and entry | worker | 0 | no output |
| 361-362 | Step 3, entry checksums | worker | 0 | no output |
| 368-369 | Step 3, entry check | worker | 0 | `entry verified` |
| 375-377 | Step 3, `source.content` | worker | 0 | 16406 lines |
| 383-386 | Step 3, `source.meta` | worker | 0 | 20201 lines |
| 392-393 | Step 3, archive | worker | 0 | no output, no skipped socket |
| 399-400 | Step 3, extraction to the temporary volume | worker | 0 | no output |
| 406-408 | Step 3, `archive.content` | worker | 0 | no output, 16406 lines |
| 412-414 | Step 3, `archive.meta` | worker | 0 | no output, 20201 lines |
| 420-422 | Step 3, archive check | worker | 0 | `archive verified` |
| 429 | Step 3, remove the temporary volume | worker | 0 | `scratch-d-archive-check` |
| 442-444 | Step 4, extraction to the host folder | worker | 0 | no output |
| 458-496 | Step 4, kept volume, each block | not run | none | the target is a host folder |
| 506-508 | Step 4, `target.content` | worker | 0 | no output, 16406 lines |
| 512-514 | Step 4, `target.meta` | worker | 0 | no output, 20201 lines |
| 520-521 | Step 4, target check | worker | 0 | `target verified` |
| 538, 544 | Step 5 | not run | none | the page skips step 5 for a host folder |
| 557 | Step 6, create, with `--cpus 1 --memory 1g` added | worker | 0 | output below |
| 564, 574, 580 | Step 6, `agro update` and the branch for a brain | not run | none | the home had no own `agro`, and the profile is `base` |
| 588-592 | Step 6, check | operator, 2027-01-01 | 0 | `mifune`, `/home/mifune`, `/home/mifune`, check passed |
| 608-610 | Step 7, `after.content` | worker | 0 | no output, 16406 lines |
| 614-616 | Step 7, `after.meta` | worker | 0 | no output, 20201 lines |
| 622-624 | Step 7, `missing or changed` | worker | 0 | 0 lines in `lost.content`, 0 lines in `lost.meta` |
| 630-632 | Step 7, `added or changed` | worker | 0 | no output, 0 lines in `new.content`, 0 lines in `new.meta` |
| 650-652 | Step 7, old home and checkout, content | worker | 0 | no output, 16406 lines |
| 656-659 | Step 7, old home and checkout, metadata | worker | 0 | no output, 20201 lines |
| 665-666 | Step 7, old home check | worker | 0 | `source unchanged` |
| 594 | Rollback for a host folder, `docker rm -f` | worker | 0 | `scratch-d-n` |
| 594 | Rollback for a host folder, `docker start` | worker | 0 | `scratch-d` |

Output of lines 64-71:

```text
ENTRY='/tmp/scratch-nhm/run2/.agro/sandboxes/scratch-d'
HOME_SOURCE='/tmp/scratch-nhm/run2/src/d-home'
CHECKOUT='/tmp/scratch-nhm/run2/src/d-checkout'
IMAGE=sha256:58f624e9cc3d067d14ffc09a23e8c95086c1dceda68d7ee27c3b5739a2f64fed
mount /home/sandbox
mount /home/sandbox/harness
```

Filled setup block, lines 86-98:

```bash
NAME=scratch-d
NEW=scratch-d-n
PROFILE=base
TARGET=/tmp/scratch-nhm/run2/.agro/nodes/scratch-d-n
ENTRY='/tmp/scratch-nhm/run2/.agro/sandboxes/scratch-d'
HOME_SOURCE='/tmp/scratch-nhm/run2/src/d-home'
CHECKOUT='/tmp/scratch-nhm/run2/src/d-checkout'
OLD_HOME=/home/sandbox
IMAGE=sha256:58f624e9cc3d067d14ffc09a23e8c95086c1dceda68d7ee27c3b5739a2f64fed
BACKUP="$HOME/agro-migration/$NAME"
CHECK_VOLUME="$NAME-archive-check"
```

Immediately before line 557, the memory limit of `agro-sbx-local` was 11811160064. Output of line 557:

```text
name: scratch-d-n
status: running
size: 1c/1g
ssh host: -
home folder: /tmp/scratch-nhm/run2/.agro/nodes/scratch-d-n
```

State after line 557: `scratch-d-n` is running with no restart, 1 GiB of memory, and 1 CPU. The only mount is
the host folder at `/home/mifune`. `scratch-d` has the status `Exited (143)`. The two source folders, the
registry entry, the network `scratch-d_default`, and the backup are present. The six lists and `home.tar`
(227164160 bytes, mode 600) are in `/tmp/scratch-nhm/run2/agro-migration/scratch-d`.

## Run D: marker checksums

| Time | Result |
|---|---|
| In `scratch-d`, before the move | 60 lines |
| In the host folder after `target verified`, before the create | 58 of 58 lines are equal. The two `abs-link` contents are not readable there. |
| In the host folder after the create | The 58 lines are equal. The list has the SHA-256 `dd065fffa44a54bce8b83f47f7314a9858d601ef279da8b1015df709ff578265`. |
| In the node `scratch-d-n` as `mifune`, after step 7 | 60 of 60 lines are equal, with the two `abs-link` contents. |
| In `scratch-d` as `sandbox`, after the rollback | 60 of 60 lines are equal, with the two `abs-link` contents. |

## Run D: rollback and end

The operator directed the rollback test. The page gives no check after the rollback for a host folder, so
the worker read the state. `scratch-d` was running and `healthy` with no restart. The two mounts were
`src/d-home` at `/home/sandbox` and `src/d-checkout` at `/home/sandbox/harness`. The device and inode numbers of
both folders were equal on the Docker host of the page and in the container.

The `base` node changed no file in run D. Thus the rollback test does not show a rollback after work in the
node. Work in the node stays in the target folder and does not go back to the old home.

The advisor directed the removal after the checks passed. Before the removal, only `scratch-d` used the
network, and the network had the Compose project `scratch-d`. `scratch-d` had no volume.

| Command | Exit | Result |
|---|---|---|
| `docker rm -f scratch-d` | 0 | `scratch-d` |
| `docker network rm scratch-d_default` | 0 | `scratch-d_default` |

The backup, the registry entry `scratch-d`, `src/d-home`, `src/d-checkout`, and the target folder are present.

## Page problems

| Problem | State |
|---|---|
| The create of a brain fails if the home has `agro` 0.50.0, and the page had no step for this state. | The branch at lines 567-584 of `558bf063` corrects the page. Run C tested the branch. |
| The create of run A printed a `next:` line, but the home had no `agro` before the migration. | The condition of the page is correct. The output of the CLI is not. |
| The page does not give the flag `--yes` for `agro node destroy` without a terminal. | Only the linked section gives the flag. |
| The page gives no check after the rollback for a host folder. | open |

## Guard denials

None.

## CLI refusals

Run C, line 557: see "Run C: the create failed".

## Commands that the page does not contain

| Command | Reason |
|---|---|
| `PATH=/tmp/scratch-nhm/run2/bin:...` | `agro` is not on `PATH` in the scratch host. |
| `docker exec -u sandbox scratch-a2 bash -c` with `find`, `sort`, and `sha256sum` | Read the markers and compare them with the record. |
| `id`, `agro --version`, `docker version`, `docker ps -a` | Record the environment and the container states. |
| `find` and `sha256sum` in the host folder, before and after the create | Compare the markers in the target with the record. |
| `docker inspect --format` on state, size, and mounts of `scratch-a2-n`, and `docker volume ls` | Record the state after the create. |
| `grep -c` on `source.meta`, and `ls`, `readlink`, and `jq` on `agro` in the target | Find the source of the `next:` line. One `jq` read used a wrong path and failed. |
| `docker exec --user mifune scratch-a2-n bash -c` with `find` and `sha256sum` | Read the markers in the node. |
| `wc -l` and `grep` on the lists in the backup folder | Count the lines and look for an added line outside the table. |
| `--yes` on `agro node destroy scratch-a2` | The command has no terminal for the typed name. |
| `docker inspect --format`, `docker volume ls`, `docker network ls`, `ls`, and `jq` before and after the destroy | Confirm the owner of each object and record what stayed. |
| `agro sandbox install docker` with the legacy CLI, and the marker commands | Make the fixture `scratch-b`. |
| In run B, the same marker reads and `docker inspect --format` reads as in run A | Compare the markers and record the state. |
| `--yes` on `agro node destroy scratch-b`, and a new list of `src/b-home` | Give the required flag without a terminal. Show that the destroy kept the old home folder. |
| `git init`, `git config --local`, `git add`, `git commit`, the legacy install, `npm install`, and reads in `scratch-c` | Make and check the fixture `scratch-c`. |
| `docker run --rm --network none` with the volume `scratch-c_workspace` as read-only, and `stat` on the backup | Compare the markers in the volume and record the state. |
| `command -v agro`, `agro --version`, `ls`, `jq`, `git log`, and `ps` in `scratch-c-n`, and a read of the CLI source | Record the state and find the cause of the failed create. |
| In the continuation of run C, `command -v agro`, `agro --version`, and `ls` in `scratch-c-n`, and the marker reads | Record the version before and after the update, the state, and the markers. |
| `agro harness status claude` in `scratch-c-n`, run by the advisor | Find the cause of status 2. |
| `wc -l` and `grep` on the lists of step 7, `docker run --rm --network none` with the volume as read-only, and `sha256sum --check` on the registry entry | Classify each line, compare the markers, look for sockets, and record the state after restore step 4. |
| `git log`, `agro --version`, and the marker reads in the restored `scratch-c`, and `docker inspect --format` on its volume and network | Compare the markers and find each user of the objects before the removal. |
| `docker rm -f scratch-c`, `docker volume rm scratch-c_workspace`, `docker network rm scratch-c_default` | Remove the objects of run C, as the advisor directed. |
| `git init`, `git commit`, the legacy install and its `--help`, and the marker commands for `scratch-d` | Make the fixture `scratch-d`. |
| `docker inspect --format` on the mounts of all containers | Support the operator confirmation for run D. |
| In run D, the marker reads in the host folder, `docker inspect --format` on `scratch-d-n`, `wc -l` on the lists, and `stat` | Compare the markers and record the state. |
| `docker inspect --format`, `stat`, `git log`, and the marker reads in `scratch-d-n` and in `scratch-d` after the rollback | Compare the markers and the mounts. The page gives no check. |
| `docker rm -f scratch-d`, `docker network rm scratch-d_default` | Remove the objects of run D, as the advisor directed. |

## Shapes and parts without a run

Blocks and states of the page:

- Line 564, `agro update` after a successful create with an old `agro` in the home.
- A brain create on a new host folder with an old `agro` in the home.
- The `missing or changed` rows of step 7 other than the row of `@mifune/agro`.
- The software outside the home after a restore.
- `claude` in the nodes of runs A and C: the create or line 580 installed `claude`, but no run started it.
- The rollbacks of steps 2, 3, and 4, and the rollbacks of the restore steps.
- A rollback or a restore after the operator did work in the node.

Shapes:

- A volume with a checkout, or a host folder with a checkout and the profile `brain`, on a new host folder.
- The kept volume without a checkout, and the kept volume with the profile `base` or `hand`.
- The profile `hand`.
- A sandbox with the Docker socket, SSH, the Hermes dashboard, a limited egress, or Compose overrides.
- An owner with another uid, ACLs, extended attributes, sockets, and hard links to files outside the home.
- An SELinux host, a host file system that ignores case, and a Docker host without Docker Desktop.

The lists of the page hold no modification times. No run proves that the modification times stayed the same.

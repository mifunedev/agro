# Round 3: real run of the migration page on scratch-r1

Result: BLOCKED in step 4. A guard denied lines 444-450.

The line ranges refer to `docs/node-migration.md` at commit `b7c682c8`.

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
| 4, First restore file | 444-450 | worker | DENIED, not run |
| 4, Second restore file | 452-455 | nobody | not run |
| 4, Restore file check | 460-464 and 466-468 | nobody | not run |
| 5, all blocks | 508-510 and 514-516 | nobody | not run |
| 6, Command | 527-529 | nobody | not run |
| 6, Update | 534-536 | nobody | not run. Step 1 found no `agro` in the home, so the block does not apply. |
| 6, Check | 540-544 | nobody | not run, reserved for the operator |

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

## Commands outside the page

1. In an earlier session part, the worker made the checkout with its markers, installed
   `scratch-r1` with the legacy CLI, and made the home markers.
2. Before step 2, `docker exec` in `scratch-r1` ran `sha256sum`, `find`, and `git log` on the markers.
   The first call listed more files than the markers, because the checkout holds the harness files.
3. After the archive check, `grep` read the marker lines from the list of the archive.
4. After the denial, `docker ps` and `docker volume ls` read the state.

## Findings

- Lines 212-214 printed no name, although `scratch-r1` mounts the checkout. The check passes as
  written. On this Docker host, the filter thus cannot find another container that uses the checkout.
- The legacy sandbox wrote the harness files into the small checkout at its first start.

## State after the stop

- The container `scratch-r1` still exists, with the status `exited`. The rollback of step 4 is available.
- The volume `scratch-r1_workspace` holds the old home and a verified copy of the checkout.
- The backup folder holds the verified archive, the registry entry, and the container file system.
- The node `scratch-r1-n` does not exist.

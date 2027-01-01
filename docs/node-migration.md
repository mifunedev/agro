# Move a legacy sandbox to an agro node

This procedure moves a registry sandbox, for example `agro-sbx-local`, to a docker
node. An operator gives this page to an agent. The agent runs each command in
`bash` on the Docker host, not in a sandbox and not in a node.

The procedure copies the data and compares checksums. A legacy sandbox has one
home and can have a checkout:

| Shape | `agro.json` of the sandbox |
|---|---|
| home in the named volume `<name>_workspace` | `storage.homePath` is absent |
| home in a host folder | `storage.homePath` is the folder |
| checkout mounted at `$HOME/harness`, with one of the two homes | `checkout` or `repo` is the folder |

The operator selects one target:

| Target | Use | Rollback |
|---|---|---|
| a new host folder | The default, for each shape. The old container, home, and checkout stay unchanged. | `docker start` of the old sandbox |
| the kept named volume | Only for a home in a named volume. The node writes to the old home. | restore from the backup |

The procedure is not tested on an SELinux host.

## Rules for the agent

1. **Stop condition.** A `STOP` line, a failed command, or a failed check is a stop
   condition. Do no more steps. Report the line and the step to the operator. Do
   not work around the condition.
2. If you stop after step 2, ask the operator before you run the rollback of the step.
3. Delete no source home, no source checkout, and no backup. These deletions are
   [operator work](#operator-work-after-acceptance).
4. The backup holds logins and keys. Do not print a file of the sandbox, a `.env`
   file, or a full list from the backup. Do not run `docker inspect` without `--format`,
   and do not run `compose config` without the filter in step 4. Without `--log-driver none`,
   Docker copies the output of a `docker run`, which holds logins, to its container log.
5. Until the operator accepts the result, run no `agro node destroy <name>` for the
   old name. For a registry entry, that command runs `down -v` and deletes the home
   volume and the entry.
6. If a guard denies a block, do not change the block and do not run the block again. Give
   the exact block, with the setup block in front, to the operator. The operator runs the
   block on the Docker host. Continue only with the output from the operator.

## What changes for the user `sandbox`

| Item | Legacy sandbox | New node |
|---|---|---|
| login user | `sandbox` | `mifune` |
| home | `/home/sandbox` | `/home/mifune` |
| old path | none | The symlink `/home/sandbox -> /home/mifune` keeps old absolute paths valid. The next release removes the symlink. |
| uid | 1000, or the uid of the checkout owner | 1000. Another uid is a stop condition. |
| group | gid 1000, or the gid of the checkout owner | The files keep their numeric gid. The node user owns the files by uid. |
| harness folder | `~/harness` | The old folder stays at `~/harness`. A brain also clones its own harness into `~/.agro/workspaces/harness`. |
| git remotes | `sandbox@<host>:...` | The procedure changes no remote. After the host of a remote gets the user `mifune`, run `git remote set-url <remote> mifune@<host>:<path>`. |

After the move, the old files and the files of the node are separate copies. For a host-folder
target, the old files are the old home and the old checkout. For the kept volume, the old files are
the old checkout. An edit in one copy does not appear in the other copy.

The node does not read `agro.json` or `.env` of the sandbox. The timezone, the sshd
port, the Hermes dashboard, the egress policy, and the variables in `.env` do not
move. Software that the sandbox installed outside its home does not move.
A `brain` node gets the Docker socket and open egress. If the sandbox
had no Docker socket, ask the operator to approve `brain` or to select `base`.

## Setup

Ask the operator which target and which profile to use, and whether the work in the
sandbox can stop. Then read the values of the sandbox. This block changes nothing:

```bash
NAME=<sandbox>
ENTRY="${AGRO_HOME:-$HOME/.agro}/sandboxes/$NAME"
jq -r --arg entry "$ENTRY" '"ENTRY=\($entry | @sh)",
  "HOME_SOURCE=\(.storage.homePath // (.name + "_workspace") | @sh)",
  "CHECKOUT=\(.checkout // .repo // "" | @sh)"' "$ENTRY/agro.json"
docker inspect --format 'IMAGE={{.Image}}{{range .Mounts}}{{println}}mount {{.Destination}}{{end}}' "$NAME"
```

If the registry entry is missing, this procedure does not apply. `docker inspect` can show
another source path for a host folder on Docker Desktop, so the procedure reads each path
from `agro.json`.

Write the values into the setup block:

- Copy the lines `ENTRY`, `HOME_SOURCE`, `CHECKOUT`, and `IMAGE` from the output.
- `OLD_HOME` is the mount `/home/sandbox` or `/home/mifune` from the output.
- `NEW` is a new node name. For the kept volume, `NEW` can be the old name.
- `TARGET` is the absolute path of the new host folder. The default is
  `<home>/.agro/nodes/<node>`. For the kept volume, `TARGET` is the value of `HOME_SOURCE`.
- `PROFILE` is `brain`, `hand`, or `base`.

```bash
NAME=<sandbox>
NEW=<node>
PROFILE=<profile>
TARGET=<target>
ENTRY=<entry>
HOME_SOURCE=<home>
CHECKOUT=<checkout>
OLD_HOME=<old-home>
IMAGE=<image>
BACKUP="$HOME/agro-migration/$NAME"
CHECK_VOLUME="$NAME-archive-check"
```

If your shell does not keep variables between commands, put the setup block before each
later block. Step 1 checks the values. Do not change a value after step 1.

## Step 1: Preflight

This step changes no data of the sandbox. If the node image is missing, the step pulls the
image. Run each block. Tell the operator to edit no file in the home or
the checkout until step 7. The archive and the comparison do not cover ACLs and extended
attributes. If the sandbox uses ACLs or extended attributes, stop.

A file can have a hard link to a file outside the home and the checkout. Examples are a file
from a pnpm store on the host and a git object from a local `git clone`. The archive has a
different hard link count for such a file, so the last check in step 3 fails. The source loses
no file. If that check fails, stop and report the failure to the operator.

### Host and tools

```bash
command -v jq docker agro
[ ! -e /etc/agro/sandbox ] || echo "STOP: this is a sandbox"
[ ! -e /etc/mifunetu-contract ] || echo "STOP: this is a node"
agro node --help | grep -e --allow-host-home || echo "STOP: the CLI is too old for a host folder"
```

**Check:** The block prints three paths, then one or more lines with `--allow-host-home`, and no
`STOP` line.

```bash
env | grep -oE -e '^(SANDBOX_NAME|AGRO_SANDBOX_IMAGE|AGRO_HOME_MOUNT|AGRO_REPO_DIR|AGRO_NODE_HOME)=' \
  -e '^(AGRO_PULL_POLICY|AGRO_EGRESS|DOCKER_SOCKET|SANDBOX_SSH|SANDBOX_SSH_PORT)=' \
  -e '^(TZ|GIT_USER_NAME|GIT_USER_EMAIL)=' || echo "no variable"
```

**Check:** The block prints only `no variable`. Another line is the name of a variable, without its
value. The line is a stop condition, because the variable replaces a value of the sandbox.

### Registry entry

```bash
jq --arg name "$NAME" --arg home "$HOME_SOURCE" --arg checkout "$CHECKOUT" '{
  name: (.name == $name),
  home: ((.storage.homePath // (.name + "_workspace")) == $home),
  checkout: ((.checkout // .repo // "") == $checkout),
  no_overrides: ((.composeOverrides // []) == []),
  open_egress: ((.access.egress // "open") == "open")}' "$ENTRY/agro.json"
```

**Check:** Each of the five values is `true`. The node supports no `composeOverrides` and no
limited egress.

```bash
docker inspect --format '{{.Image}} {{index .Config.Labels "com.docker.compose.project"}}' "$NAME" |
  grep -Fx "$IMAGE $NAME" || echo "STOP: the container has another image or project"
```

**Check:** The block prints the image and the name, and no `STOP` line.

### Paths

```bash
case "$HOME_SOURCE$CHECKOUT$ENTRY$TARGET$BACKUP" in *:*) echo "STOP: a path has a colon" ;; esac
case "$HOME_SOURCE" in
  /*) [ -d "$HOME_SOURCE" ] || echo "STOP: no folder $HOME_SOURCE" ;;
  *) docker volume inspect --format '{{.Name}}' "$HOME_SOURCE" || echo "STOP: no volume $HOME_SOURCE" ;;
esac
case "$CHECKOUT" in
  "") echo "no checkout" ;;
  /*) [ -d "$CHECKOUT" ] || echo "STOP: no folder $CHECKOUT" ;;
  *) echo "STOP: $CHECKOUT is not an absolute path" ;;
esac
```

**Check:** The block prints no `STOP` line. `docker run -v` creates a missing source without a
message, so run no later block before this check passes.

The next checks compare text, so each path must have a plain form, without a slash at the end:

```bash
for value in "$HOME_SOURCE" "${CHECKOUT:-none}" "$ENTRY" "$BACKUP"; do
  case "$value/" in *//* | */./* | */../*) echo "STOP: $value has an empty, . or .. part" ;; esac
done
```

**Check:** The block prints nothing.

```bash
case "$HOME_SOURCE/" in "$ENTRY"/*) echo "STOP: the home is inside the registry entry" ;; esac
case "$CHECKOUT/" in "$ENTRY"/*) echo "STOP: the checkout is inside the registry entry" ;; esac
case "$BACKUP/" in "$HOME_SOURCE"/*) echo "STOP: the backup is inside the home" ;; esac
case "$BACKUP/" in "${CHECKOUT:-none}"/*) echo "STOP: the backup is inside the checkout" ;; esac
case "$HOME_SOURCE/" in "${CHECKOUT:-none}"/*) echo "STOP: the home is inside the checkout" ;; esac
case "$CHECKOUT/" in "$HOME_SOURCE"/*) echo "STOP: the checkout is inside the home" ;; esac
```

**Check:** The block prints nothing.

```bash
[ ! -e "$BACKUP" ] || echo "STOP: $BACKUP exists"
docker volume ls --quiet --filter "name=$CHECK_VOLUME"
```

**Check:** The block prints nothing.

### Mounts and other containers

```bash
docker inspect --format '{{range .Mounts}}{{.Type}} {{.Name}} {{.Destination}}{{println}}{{end}}' "$NAME"
```

**Check:** The output has only lines from this table. A missing line or another line is a stop
condition:

| Line | Condition |
|---|---|
| `volume <HOME_SOURCE> <OLD_HOME>` | The home is a volume. |
| `bind  <OLD_HOME>` | The home is a host folder. |
| `bind  <OLD_HOME>/harness` | `CHECKOUT` is not empty. |
| `bind  /var/run/docker.sock` or `bind  /run/docker.sock` | optional |

If the home is a named volume, list the containers that use the volume:

```bash
docker ps -a --filter "volume=$HOME_SOURCE" --format '{{.Names}}'
```

**Check:** The block prints no name other than the name of the sandbox.

If the home is a host folder, or `CHECKOUT` is not empty, ask the operator to confirm that no other
container uses that folder. If both conditions apply, ask for a confirmation for each folder.
On Docker Desktop, the `volume` filter of `docker ps` does not find a bind mount by its host path.
Continue only after the operator confirms.

### Target and node name

For a new host folder:

```bash
[ ! -e "$TARGET" ] || echo "STOP: $TARGET exists"
[[ $TARGET =~ ^/[A-Za-z0-9._/@+-]*$ ]] || echo "STOP: a character in $TARGET is not permitted"
[ "$NEW" != "$NAME" ] || echo "STOP: a host folder needs a new node name"
case "$TARGET/" in "$HOME_SOURCE"/*) echo "STOP: the target is inside the home" ;; esac
case "$TARGET/" in "${CHECKOUT:-none}"/*) echo "STOP: the target is inside the checkout" ;; esac
case "$TARGET/" in "${ENTRY%/*}"/*) echo "STOP: the target is inside the registry folder" ;; esac
case "$TARGET/" in "$BACKUP"/*) echo "STOP: the target is inside the backup" ;; esac
case "$BACKUP/" in "$TARGET"/*) echo "STOP: the backup is inside the target" ;; esac
case "$TARGET/" in *//* | */./* | */../*) echo "STOP: $TARGET has an empty, . or .. part" ;; esac
```

For the kept volume:

```bash
[ "$TARGET" = "$HOME_SOURCE" ] || echo "STOP: the target is not the home volume"
case "$TARGET" in /*) echo "STOP: the home is not a volume" ;; esac
```

**Check:** The block prints nothing.

```bash
[[ $NEW =~ ^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$ ]] || echo "STOP: $NEW is not a node name"
[ "$PROFILE" = base ] || [ -s "$HOME/.ssh/id_ed25519.pub" ] || echo "STOP: the host has no ~/.ssh/id_ed25519.pub"
```

**Check:** The block prints nothing. A `hand` or a `brain` needs the SSH public key of the host.

Look for containers and volumes with the names of the new node. For the kept volume, the block
accepts the old container and the home volume:

```bash
for name in "$NEW" "agro-hand-$NEW"; do
  [ "$name" != "$NAME" ] || [ "$TARGET" != "$HOME_SOURCE" ] || continue
  docker ps -a --filter "name=^/$name\$" --format 'STOP: a container {{.Names}} exists' || echo "STOP: docker ps failed"
done
for name in "${NEW}_workspace" "agro-hand-$NEW"; do
  [ "$name" != "$TARGET" ] || continue
  docker volume ls --filter "name=^$name\$" --format 'STOP: a volume {{.Name}} exists' || echo "STOP: docker volume ls failed"
done
[ "$NEW" = "$NAME" ] || [ ! -e "${ENTRY%/*}/$NEW" ] || echo "STOP: a registry entry $NEW exists"
```

**Check:** The block prints nothing.

```bash
endpoint=${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}
case "$PROFILE $endpoint" in
  "brain unix:///var/run/docker.sock") ;;
  brain*) echo "STOP: a brain needs unix:///var/run/docker.sock, not $endpoint" ;;
  *" unix://"* | *" npipe://"* | *" tcp://127.0.0.1:"* | *" tcp://localhost:"*) ;;
  *) echo "STOP: the endpoint $endpoint is not local" ;;
esac
```

**Check:** The block prints nothing.

Find the node image. If the image is missing, this block pulls the image:

```bash
node_image="ghcr.io/mifunedev/mifunetu:$(agro --version)"
docker image inspect --format '{{.Id}}' "$node_image" || docker pull "$node_image" || echo "STOP: no image $node_image"
```

**Check:** The block prints an image ID or the output of a pull, and no `STOP` line.

### Owner and git

```bash
owners=$(docker run --rm --log-driver none --network none --user 0 -v "$HOME_SOURCE:/src:ro" ${CHECKOUT:+-v "$CHECKOUT:/src/harness:ro"} \
  --entrypoint stat "$IMAGE" -c '%u %n' /src ${CHECKOUT:+/src/harness}) || echo "STOP: docker run failed"
echo "$owners" | grep -qv '^1000 ' && echo "STOP: an owner is not uid 1000"
echo "$owners"
```

**Check:** The block prints `1000 /src`, also `1000 /src/harness` if `CHECKOUT` is not empty, and no
`STOP` line. The second mount puts the checkout inside the home, as
the sandbox did. One archive and one list thus hold both.

If `CHECKOUT` is not empty, look for files that the checkout hides:

```bash
docker run --rm --log-driver none --network none --user 0 -v "$HOME_SOURCE:/src:ro" --entrypoint ls "$IMAGE" -A /src/harness
```

**Check:** The block prints nothing.

```bash
docker run --rm --log-driver none --network none --user 0 -v "$HOME_SOURCE:/src:ro" ${CHECKOUT:+-v "$CHECKOUT:/src/harness:ro"} \
  --entrypoint find "$IMAGE" /src -maxdepth 5 -path /src/harness/.git -type f -print \
  -o -path /src/harness/.git/objects/info/alternates -size +0 -print -o -path /src/.local/bin/agro -printf '%p %y\n'
```

**Check:** The block prints nothing, or only one of these two lines. With one of these lines, the home
has its own `agro`, and step 6 has one more command for a `hand` or a `brain`:

- `/src/.local/bin/agro l`: a symlink, from npm or a user-space install.
- `/src/.local/bin/agro f`: a regular file, the standalone CLI.

Another line is a stop condition. Examples:

- `/src/harness/.git`: the harness folder is a linked git worktree.
- `/src/harness/.git/objects/info/alternates`: the repository borrows objects from another path.

### Free space and settings

```bash
docker run --rm --log-driver none --network none --user 0 -v "$HOME_SOURCE:/src:ro" ${CHECKOUT:+-v "$CHECKOUT:/src/harness:ro"} \
  --entrypoint du "$IMAGE" -sk /src
```

The number is the size of the source in KiB. For the kept volume, also read the size of the container
in KiB:

```bash
echo $(($(docker inspect --size --format '{{.SizeRootFs}}' "$NAME") / 1024))
```

Read the free space of the backup disk, then of the Docker disk:

```bash
df -Pk "$HOME"
docker run --rm --log-driver none --network none --entrypoint df "$IMAGE" -Pk /
```

For a new host folder, also read the free space of the disk of `TARGET`. `TARGET` does not exist yet,
so the block uses the nearest folder that exists:

```bash
folder=$TARGET
while [ ! -e "$folder" ]; do folder=$(dirname "$folder"); done
df -Pk "$folder"
```

**Check:** `Available` of each disk is more than the need in this table:

| Disk | Need for a new host folder | Need for the kept volume |
|---|---|---|
| backup | the source, for the archive | two times the source, for the archive and the restore, plus three times the container, for its file system and the image |
| Docker | the source, for the temporary volume | the source, for the temporary volume or the checkout |
| `TARGET` | the source | none |

If two paths share a disk, or if you cannot tell, add the needs of these paths. Compare the sum with the
smallest `Available` of these paths.

Read the memory that a new node can get, in MiB:

```bash
limit=$(docker info --format '{{.MemTotal}}') || echo "STOP: docker info failed"
nodes=$(docker ps -aq --filter label=agro.hand=1) || echo "STOP: docker ps failed"
used=0
for id in $nodes; do
  cap=$(docker inspect --format '{{.HostConfig.Memory}}' "$id") || echo "STOP: docker inspect failed"
  used=$((used + cap))
done
free=$((limit * 3 / 4 - used))
echo $((free / 1048576))
```

**Check:** The block prints one number and no `STOP` line. The number is at least the memory of
the new node:

- Without `--memory` and `--spec`, the node gets the 4 GiB of the default spec `n4`. If the number is
  4096 or more, run the step 6 command without a change.
- If the number is less than 4096, ask the operator for a smaller size of `<N>` GiB. If the number is
  at least `<N>` times 1024, add `--memory <N>g` to the step 6 command.
- If no approved size fits, stop. For the kept volume, a refusal in step 6 comes after step 5
  removes the old container.

The rule is in [Docker hands](lifecycle-commands.md#docker-hands), under "Admission".

Read the CPU count of the Docker host:

```bash
docker info --format '{{.NCPU}}' || echo "STOP: docker info failed"
```

**Check:** The spec `n4` needs 2 CPUs. If the number is less than 2, ask the operator for a CPU count
`<N>` up to the number, and add `--cpus <N>` to the step 6 command.

```bash
jq -c '{timezone, dockerSocket: .access.dockerSocket, ssh: .access.ssh, hermes: .hermesDashboard.enabled}' "$ENTRY/agro.json"
```

Report these settings to the operator, because the node does not read `agro.json`.

## Step 2: Stop the sandbox

**Command:**

```bash
docker stop -t 60 "$NAME"
```

**Check:** The command prints `exited`:

```bash
docker inspect --format '{{.State.Status}}' "$NAME"
```

**Rollback:** `docker start "$NAME"`

## Step 3: Back up and verify

The archive holds the home and the checkout. The registry entry is a folder next to it.

**Command:** Make the backup folder and copy the registry entry:

```bash
(umask 077 && mkdir -p "$BACKUP") && chmod 700 "$BACKUP" &&
printf '%s\n' "$IMAGE" > "$BACKUP/image" &&
cp -a "$ENTRY" "$BACKUP/entry"
```

List the checksum of each file of the entry:

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$ENTRY:/src:ro" -w /src --entrypoint find "$IMAGE" \
  . -type f -exec sha256sum {} + > "$BACKUP/entry.sha256")
```

**Check:** The copy has the same checksums, and the block prints `entry verified`:

```bash
docker run --rm -i --log-driver none --network none --user 0 -v "$BACKUP/entry:/src:ro" -w /src --entrypoint sha256sum "$IMAGE" \
  --check --strict --quiet < "$BACKUP/entry.sha256" && echo "entry verified"
```

**Command:** Make two lists of the source. `source.content` lists the checksum of each file:

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$HOME_SOURCE:/src:ro" ${CHECKOUT:+-v "$CHECKOUT:/src/harness:ro"} \
  -w /src --entrypoint find "$IMAGE" . -type f -exec sha256sum {} + > "$BACKUP/source.content") &&
LC_ALL=C sort -o "$BACKUP/source.content" "$BACKUP/source.content" && wc -l "$BACKUP/source.content"
```

`source.meta` lists each type, mode, owner, group, hard link count, and symlink target:

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$HOME_SOURCE:/src:ro" ${CHECKOUT:+-v "$CHECKOUT:/src/harness:ro"} \
  -w /src --entrypoint find "$IMAGE" . -type d -printf '%y %m %U:%G %p\n' \
  -o ! -type s -printf '%y %m %U:%G links=%n %p -> %l\n' > "$BACKUP/source.meta") &&
LC_ALL=C sort -o "$BACKUP/source.meta" "$BACKUP/source.meta" && wc -l "$BACKUP/source.meta"
```

Make the archive. `tar` skips each socket and prints `socket ignored`:

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$HOME_SOURCE:/src:ro" ${CHECKOUT:+-v "$CHECKOUT:/src/harness:ro"} \
  --entrypoint tar "$IMAGE" --numeric-owner -cf - -C /src . > "$BACKUP/home.tar")
```

Extract the archive into the new temporary volume `<name>-archive-check`:

```bash
docker run --rm -i --log-driver none --network none --user 0 -v "$CHECK_VOLUME:/to" --entrypoint tar "$IMAGE" \
  -xpf - --numeric-owner -C /to < "$BACKUP/home.tar"
```

Make the same two lists of the extracted files:

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$CHECK_VOLUME:/src:ro" -w /src --entrypoint find "$IMAGE" \
  . -type f -exec sha256sum {} + > "$BACKUP/archive.content") &&
LC_ALL=C sort -o "$BACKUP/archive.content" "$BACKUP/archive.content"
```

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$CHECK_VOLUME:/src:ro" -w /src --entrypoint find "$IMAGE" \
  . -type d -printf '%y %m %U:%G %p\n' -o ! -type s -printf '%y %m %U:%G links=%n %p -> %l\n' > "$BACKUP/archive.meta") &&
LC_ALL=C sort -o "$BACKUP/archive.meta" "$BACKUP/archive.meta"
```

**Check:** Both `wc` numbers of the source are more than zero, and the block prints `archive verified`:

```bash
[ -s "$BACKUP/source.content" ] && [ -s "$BACKUP/source.meta" ] &&
cmp "$BACKUP/source.content" "$BACKUP/archive.content" &&
cmp "$BACKUP/source.meta" "$BACKUP/archive.meta" && echo "archive verified"
```

If the check passes, remove the temporary volume. This procedure made the volume, and the
archive holds the same files:

```bash
docker volume rm "$CHECK_VOLUME"
```

**Rollback:** `docker start "$NAME"`. The backup folder stays. If the check failed, the
temporary volume also stays for the operator.

## Step 4: Make the target

### Target: a host folder

**Command:** Extract the archive into the new folder:

```bash
(umask 077 && mkdir -p "$TARGET") &&
docker run --rm -i --log-driver none --network none --user 0 -v "$TARGET:/to" --entrypoint tar "$IMAGE" \
  -xpf - --numeric-owner -C /to < "$BACKUP/home.tar"
```

Then [list and compare the target](#list-and-compare-the-target).

**Rollback:** `docker start "$NAME"`. The new folder stays for the operator.

After the comparison, continue with step 6.

### Target: the kept volume

**Command:** Save the container file system, because step 5 removes the container:

```bash
(umask 077 && docker export "$NAME" > "$BACKUP/container.tar") &&
tar -tf "$BACKUP/container.tar" >/dev/null && echo "container saved"
```

After step 5, no container uses the old image, and a prune can delete the image. Save the image:

```bash
(umask 077 && docker image save "$IMAGE" > "$BACKUP/image.tar") &&
tar -tf "$BACKUP/image.tar" >/dev/null &&
tar -xOf "$BACKUP/image.tar" index.json manifest.json | grep -qF "${IMAGE#sha256:}" && echo "image saved"
```

**Check:** The blocks print `container saved` and `image saved`.

If `CHECKOUT` is not empty, copy the checkout into the empty `harness` folder of the volume:

```bash
docker run --rm -i --log-driver none --network none --user 0 -v "$TARGET:/to" --entrypoint tar "$IMAGE" \
  -xpf - --numeric-owner -C /to ./harness < "$BACKUP/home.tar"
```

Then [list and compare the target](#list-and-compare-the-target). Next, write the two files
that the restore uses:

```bash
jq -r --arg image "$IMAGE" --arg home "$OLD_HOME" '{SANDBOX_NAME: .name, TZ: .timezone,
  AGRO_REPO_DIR: (.checkout // .repo), GIT_USER_NAME: .git.userName, GIT_USER_EMAIL: .git.userEmail,
  DOCKER_SOCKET: .access.dockerSocket, SANDBOX_SSH: .access.ssh, SANDBOX_SSH_PORT: .access.sshPort,
  AGRO_SANDBOX_IMAGE: $image, AGRO_PULL_POLICY: "never", AGRO_NODE_HOME: $home}
  | to_entries[] | select(.value != null) | "\(.key)=\(.value)"' "$ENTRY/agro.json" > "$BACKUP/compose.env"
```

```bash
jq -n --arg source "$CHECKOUT" --arg target "$OLD_HOME/harness" '{services: {sandbox: {volumes:
  [$source | select(. != "") | {type: "bind", source: ., target: $target}]}}}' > "$BACKUP/compose.json"
```

**Check:** The first block prints the image, and one line for each mount in the output of the second
block. The source in the home line is `workspace`, the Compose key of the
volume `<sandbox>_workspace`. The filter hides each secret:

```bash
(cd "$BACKUP/entry" && bash .agro/scripts/docker-compose.sh --extra-env-file "$BACKUP/compose.env" \
  -f "$BACKUP/compose.json" config --format json) |
  jq -r '.services.sandbox | .image, (.volumes[] | "\(.source) \(.target)")'
```

```bash
docker inspect --format '{{range .Mounts}}{{println .Destination}}{{end}}' "$NAME"
```

**Rollback:** `docker start "$NAME"`. The old checkout mount hides the copy in the volume.

### List and compare the target

These blocks write only to the backup folder:

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$TARGET:/src:ro" -w /src --entrypoint find "$IMAGE" \
  . -type f -exec sha256sum {} + > "$BACKUP/target.content") &&
LC_ALL=C sort -o "$BACKUP/target.content" "$BACKUP/target.content"
```

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$TARGET:/src:ro" -w /src --entrypoint find "$IMAGE" \
  . -type d -printf '%y %m %U:%G %p\n' -o ! -type s -printf '%y %m %U:%G links=%n %p -> %l\n' > "$BACKUP/target.meta") &&
LC_ALL=C sort -o "$BACKUP/target.meta" "$BACKUP/target.meta"
```

**Check:** The block prints `target verified`:

```bash
cmp "$BACKUP/source.content" "$BACKUP/target.content" &&
cmp "$BACKUP/source.meta" "$BACKUP/target.meta" && echo "target verified"
```

On a file system that ignores case, two names that differ only in case fail this check.

## Step 5: Release the kept volume

For a host folder, skip this step. The old container then stays for the rollback.

`agro node create` refuses a volume that a stopped container uses. `docker rm` without
`-v` removes only the container. `agro node destroy <name> --keep-volume` also deletes the
registry entry, so this procedure does not use it. The second command moves
the entry into the backup. No later `agro node destroy` can then act on the entry and delete the volume.

**Command:**

```bash
docker rm "$NAME" && mv "$ENTRY" "$BACKUP/entry-retired"
```

**Check:** The command prints the volume name and no error:

```bash
docker volume inspect --format '{{.Name}}' "$TARGET" && [ ! -e "$ENTRY" ]
```

**Rollback:** [Restore the old sandbox](#restore-the-old-sandbox-on-the-kept-volume).

## Step 6: Create the node

Give the full `--volume` value. Without `--volume`, `create` refuses a non-empty default
folder. If step 1 selected a smaller size, add `--memory <N>g`, `--cpus <N>`, or both.

**Command:**

```bash
agro node create --provider docker --name "$NEW" --profile "$PROFILE" --volume "$TARGET"
```

If step 1 printed a line for `/src/.local/bin/agro`, the profile is `hand` or `brain`, and the create
succeeds, also update the `agro` of the home. A `base` does not use `agro`.

For `/src/.local/bin/agro l`, `<version>` is the output of `agro --version` on the host:

```bash
docker exec --user mifune "$NEW" agro update --version <version>
```

For `/src/.local/bin/agro f`, the standalone CLI accepts no `--version`. This command installs the
latest release:

```bash
docker exec --user mifune "$NEW" agro update
```

If step 1 printed a line for `/src/.local/bin/agro`, the profile is `brain`, and the create fails with
`brain setup on <name> failed at step harness`, do not stop and do not run the create again. The
create uses the old `agro` of the home, and a version before 0.55.0 cannot install a harness for
`mifune`. The container stays. Run the update command above for the line from step 1. Then install the
harness:

```bash
docker exec --user mifune --workdir /home/mifune/.agro/workspaces/harness "$NEW" agro harness install claude
```

Continue with the check below. If the update or the install of the harness fails, or if the create
fails at another step, use the rollback of this step.

**Check:** The commands print `mifune`, `/home/mifune`, and `/home/mifune`:

```bash
docker exec --user mifune "$NEW" id -un &&
docker exec --user mifune "$NEW" printenv HOME &&
docker exec --user mifune "$NEW" readlink /home/sandbox
```

**Rollback for a host folder:** `docker rm -f "$NEW"`, then `docker start "$NAME"`. The
folder stays.

**Check after the rollback for a host folder:** The block prints only `<sandbox> running`:

```bash
docker ps -a --filter "name=^/$NAME\$" --filter "name=^/$NEW\$" --format '{{.Names}} {{.State}}'
```

**Rollback for the kept volume:** [Restore the old sandbox](#restore-the-old-sandbox-on-the-kept-volume).
Do not run `agro node destroy "$NEW"` without `--keep-volume`, because the command deletes the volume.

## Step 7: Compare

This step writes only to the backup folder.

**Command:** List the home of the node. If a block fails because a program in the node
deletes a file during the read, run the block again:

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$TARGET:/src:ro" -w /src --entrypoint find "$IMAGE" \
  . -type f -exec sha256sum {} + > "$BACKUP/after.content") &&
LC_ALL=C sort -o "$BACKUP/after.content" "$BACKUP/after.content"
```

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$TARGET:/src:ro" -w /src --entrypoint find "$IMAGE" \
  . -type d -printf '%y %m %U:%G %p\n' -o ! -type s -printf '%y %m %U:%G links=%n %p -> %l\n' > "$BACKUP/after.meta") &&
LC_ALL=C sort -o "$BACKUP/after.meta" "$BACKUP/after.meta"
```

List the `missing or changed` lines:

```bash
LC_ALL=C comm -23 "$BACKUP/source.content" "$BACKUP/after.content" > "$BACKUP/lost.content" &&
LC_ALL=C comm -23 "$BACKUP/source.meta" "$BACKUP/after.meta" > "$BACKUP/lost.meta" &&
wc -l "$BACKUP/lost.content" "$BACKUP/lost.meta"
```

Divide these lines into permitted lines and stop lines. The long number is the checksum of an empty file:

```bash
zshrc='^e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  \./\.zshrc$'
agro='\.local/bin/(agro|cc-safety-net)|\.local/lib/node_modules/@mifune/agro|\.local/share/npm-cache|\.agro/(cli|install-set\.json)'
claude='\.local/bin/claude|\.local/lib/node_modules/@anthropic-ai/claude-code|\.local/share/agro/harnesses/claude(-code)?\.installed'
case "$PROFILE" in
  brain) permitted="$zshrc|^[^.]*\./($agro|$claude)(/| -> |\$)" ;;
  hand) permitted="$zshrc|^[^.]*\./($agro)(/| -> |\$)" ;;
  base) permitted="$zshrc" ;;
  *) permitted='^$'; echo "STOP: $PROFILE is not a profile" ;;
esac
LC_ALL=C sed -nE "\#$permitted#p" "$BACKUP/lost.content" "$BACKUP/lost.meta" > "$BACKUP/permitted.list" &&
LC_ALL=C sed -E "\#$permitted#d" "$BACKUP/lost.content" "$BACKUP/lost.meta" > "$BACKUP/stop.list" &&
count=$(wc -l < "$BACKUP/stop.list") && head -n 50 "$BACKUP/stop.list" &&
if [ "$count" -eq 0 ]; then echo "no stop line"; else echo "STOP: $((count)) lines in $BACKUP/stop.list"; fi
```

**Check:** The block prints only `no stop line`. The block shows at most 50 stop lines, so report the
total from the `STOP` line also.

Count the permitted lines by folder, and report the counts:

```bash
LC_ALL=C sed -E 's/ -> .*//; s/^[^.]*(\.\/[^/]*(\/[^/]*)?).*$/\1/' "$BACKUP/permitted.list" | sort | uniq -c
```

Count the `added or changed` lines by folder:

```bash
LC_ALL=C comm -13 "$BACKUP/source.content" "$BACKUP/after.content" > "$BACKUP/new.content" &&
LC_ALL=C comm -13 "$BACKUP/source.meta" "$BACKUP/after.meta" > "$BACKUP/new.meta" &&
sed -E 's/ -> .*//; s/^[^.]*(\.\/[^/]*(\/[^/]*)?).*$/\1/' "$BACKUP/new.content" "$BACKUP/new.meta" | sort | uniq -c
```

The table gives each permitted difference. The filter above permits the same `missing or changed` paths.

| Permitted difference | List | Condition |
|---|---|---|
| A socket is absent. The lists do not contain sockets. | none | always |
| `./.zshrc` | `missing or changed` | The old file was empty. |
| `./.local/bin/agro`, `./.local/bin/cc-safety-net`, `./.agro/cli/`, `./.agro/install-set.json` | `missing or changed` | The profile is `hand` or `brain`. |
| `./.local/lib/node_modules/@mifune/agro/`, `./.local/share/npm-cache/` | `missing or changed` | The profile is `hand` or `brain`. |
| `./.local/bin/claude`, `./.local/lib/node_modules/@anthropic-ai/claude-code/` | `missing or changed` | The profile is `brain`. |
| `./.local/share/agro/harnesses/claude.installed`, `./.local/share/agro/harnesses/claude-code.installed` | `missing or changed` | The profile is `brain`. |
| `./.agro/`, `./.local/`, `./.cache/`, `./.zshrc` | `added or changed` | The node adds files. Report each other folder to the operator. |

### List the old home again

For a host folder, also list the old home and the old checkout again:

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$HOME_SOURCE:/src:ro" ${CHECKOUT:+-v "$CHECKOUT:/src/harness:ro"} \
  -w /src --entrypoint find "$IMAGE" . -type f -exec sha256sum {} + > "$BACKUP/source-after.content") &&
LC_ALL=C sort -o "$BACKUP/source-after.content" "$BACKUP/source-after.content"
```

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$HOME_SOURCE:/src:ro" ${CHECKOUT:+-v "$CHECKOUT:/src/harness:ro"} \
  -w /src --entrypoint find "$IMAGE" . -type d -printf '%y %m %U:%G %p\n' \
  -o ! -type s -printf '%y %m %U:%G links=%n %p -> %l\n' > "$BACKUP/source-after.meta") &&
LC_ALL=C sort -o "$BACKUP/source-after.meta" "$BACKUP/source-after.meta"
```

**Check:** The block prints `source unchanged`:

```bash
cmp "$BACKUP/source.content" "$BACKUP/source-after.content" &&
cmp "$BACKUP/source.meta" "$BACKUP/source-after.meta" && echo "source unchanged"
```

### Report the result

Report the result, the setup values, and each permitted difference that occurred.
Do not start the old sandbox while the new node runs, because both can use the same
logins and gateways.

**Rollback:** the rollback of step 6.

## Restore the old sandbox on the kept volume

Use this section after step 5 removed the old container. The restore puts each old file
back into the volume and deletes no added file. Get the approval of the operator first,
because the restore replaces each file that the node changed. Restore step 2 saves the
current state in `$BACKUP/node-home.tar`.

`agro restart` cannot start a removed container. The current CLI also rewrites the Compose
files of a registry entry and drops the mount of `checkout`. Restore step 5 thus uses the script in
the entry with the files from step 4.

Use the setup block with the values from step 1. `$BACKUP/image` holds the image ID. If the image
is missing, load the image from the backup:

```bash
docker image inspect --format '{{.Id}}' "$IMAGE" || docker image load -i "$BACKUP/image.tar"
```

**Check:** The block prints `image present`:

```bash
docker image inspect --format '{{.Id}}' "$IMAGE" | grep -Fx "$IMAGE" && echo "image present"
```

1. Remove the new node. The command keeps the volume. If step 6 did not run, skip this command.

   ```bash
   docker rm -f "$NEW"
   ```

   **Check:** The command prints nothing:

   ```bash
   docker ps -a --filter "volume=$TARGET" --format '{{.Names}}'
   ```

   **Rollback:** Run step 6 again.

2. Save the current state.

   ```bash
   (umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$TARGET:/src:ro" --entrypoint tar "$IMAGE" \
     --numeric-owner -cf - -C /src . > "$BACKUP/node-home.tar")
   ```

   **Check:** The command prints `state saved`:

   ```bash
   tar -tf "$BACKUP/node-home.tar" >/dev/null && echo "state saved"
   ```

   **Rollback:** None. The command changes only the backup folder.

3. Restore the volume.

   ```bash
   docker run --rm -i --log-driver none --network none --user 0 -v "$TARGET:/to" --entrypoint tar "$IMAGE" \
     -xpf - --numeric-owner -C /to < "$BACKUP/home.tar"
   ```

   List the restored files:

   ```bash
   (umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$TARGET:/src:ro" -w /src --entrypoint find "$IMAGE" \
     . -type f -exec sha256sum {} + > "$BACKUP/restored.content") &&
   LC_ALL=C sort -o "$BACKUP/restored.content" "$BACKUP/restored.content"
   ```

   ```bash
   (umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$TARGET:/src:ro" -w /src --entrypoint find "$IMAGE" \
     . -type d -printf '%y %m %U:%G %p\n' -o ! -type s -printf '%y %m %U:%G links=%n %p -> %l\n' > "$BACKUP/restored.meta") &&
   LC_ALL=C sort -o "$BACKUP/restored.meta" "$BACKUP/restored.meta"
   ```

   **Check:** The command prints only `comparison complete`:

   ```bash
   LC_ALL=C comm -23 "$BACKUP/source.content" "$BACKUP/restored.content" &&
   LC_ALL=C comm -23 "$BACKUP/source.meta" "$BACKUP/restored.meta" && echo "comparison complete"
   ```

   **Rollback:** `$BACKUP/node-home.tar` holds the state before the restore.

4. Put the registry entry back. If step 5 did not move the entry, skip this command.

   ```bash
   mv "$BACKUP/entry-retired" "$ENTRY"
   ```

   **Check:** `[ -f "$ENTRY/agro.json" ]` exits 0.

   **Rollback:** `mv "$ENTRY" "$BACKUP/entry-retired"`

5. Start the old container again from the saved files.

   ```bash
   (cd "$ENTRY" && bash .agro/scripts/docker-compose.sh --extra-env-file "$BACKUP/compose.env" \
     -f "$BACKUP/compose.json" up -d --no-build)
   ```

   **Check:** The output shows `running` and each mount from the check in step 4. The
   home line is `volume <sandbox>_workspace <OLD_HOME>`. Another volume name is a stop
   condition, because a new empty volume has the same destination:

   ```bash
   docker inspect --format '{{.State.Status}}{{range .Mounts}}{{println}}{{.Type}} {{.Name}} {{.Destination}}{{end}}' "$NAME"
   ```

   **Rollback:** `docker rm -f "$NAME"`. The command keeps the volume.

The new container does not have the software that the old container had outside its home.
`$BACKUP/container.tar` holds those files.

## Operator work after acceptance

Only the operator does this work. Each deletion is permanent.

Before each deletion below, look for edits in the old files after the backup. The check needs the
backup and the old image.

For a host-folder target, run the three blocks of [List the old home again](#list-the-old-home-again).

**Check:** The last block prints `source unchanged`.

For the kept volume, if `CHECKOUT` is not empty, run the block below:

```bash
(umask 077 && docker run --rm --log-driver none --network none --user 0 -v "$CHECKOUT:/src/harness:ro" -w /src \
  --entrypoint find "$IMAGE" ./harness -type f -exec sha256sum {} + > "$BACKUP/checkout.list" &&
docker run --rm --log-driver none --network none --user 0 -v "$CHECKOUT:/src/harness:ro" -w /src \
  --entrypoint find "$IMAGE" ./harness -type d -printf '%y %m %U:%G %p\n' \
  -o ! -type s -printf '%y %m %U:%G links=%n %p -> %l\n' >> "$BACKUP/checkout.list") &&
LC_ALL=C sort -o "$BACKUP/checkout.list" "$BACKUP/checkout.list" &&
LC_ALL=C sed -nE '\#^[^.]*\./harness(/|$)#p' "$BACKUP/source.content" "$BACKUP/source.meta" | LC_ALL=C sort |
  cmp - "$BACKUP/checkout.list" && echo "checkout unchanged"
```

**Check:** The block prints `checkout unchanged`.

If a check fails, keep the old sandbox, the old home, and the old checkout until the edits are in the
node. Until then, do not run `agro node destroy <sandbox>`, because the command deletes a home volume.

- Delete the old sandbox. For a host-folder target, `agro node destroy <sandbox>` removes the
  old container, the registry entry, and a home in the volume `<sandbox>_workspace`. For the
  kept volume, only the network `<sandbox>_default` stays. Run `docker network rm <sandbox>_default`.
- Delete the old home folder, the old checkout, and a target folder that a rollback left.
- Delete the backup folder. The folder holds logins.
- For a node on the kept volume, always use
  `agro node destroy <node> --provider docker --keep-volume`. Without `--keep-volume`,
  the command deletes the home of a brain.
- Before the release that removes `/home/sandbox`, change each absolute link and path to
  `/home/mifune`. For a git worktree, run `git worktree repair`.
- Move work from `~/harness` to `~/.agro/workspaces/harness` if the brain must use the
  projects there.

## Related pages

- [The node user: `mifune` and `sandbox`](lifecycle-commands.md#the-node-user-mifune-and-sandbox)
- [The home of a docker node](lifecycle-commands.md#the-home-of-a-docker-node)
- [`agro node destroy` and its confirmation policy](lifecycle-commands.md#agro-node-destroy-and-its-confirmation-policy)

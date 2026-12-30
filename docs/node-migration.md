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
| the kept named volume | Only for a home in a named volume, for example on an SELinux host. The node writes to the old home. | restore from the backup |

## Rules for the agent

1. **Stop condition.** A `STOP` line, a failed command, or a failed check is a stop
   condition. Do no more steps. Report the line and the step to the operator. Do
   not work around the condition.
2. If you stop after step 2, ask the operator before you run the rollback of the step.
3. Delete no source home, no source checkout, and no backup. These deletions are
   [operator work](#operator-work-after-acceptance).
4. The backup holds logins and keys. Do not print a file of the sandbox, a `.env`
   file, or a full manifest. Do not run `docker inspect` without `--format`, and do
   not run `compose config` without the filter in step 4.
5. Until the operator accepts the result, run no `agro node destroy <name>` for the
   old name. For a registry entry, that command runs `down -v` and deletes the home
   volume and the entry.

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

The node does not read `agro.json` or `.env` of the sandbox. The timezone, the sshd
port, the Hermes dashboard, the egress policy, and the variables in `.env` do not
move. Software that the sandbox installed outside its home does not move.
A `brain` node gets the Docker socket and open egress. If the sandbox
had no Docker socket, ask the operator to approve `brain` or to select `base`.

## Setup block

Replace the three values. If your shell does not keep variables between commands,
run the setup block again before each later block. The setup block changes nothing.

- `NEW` is a new node name. For the kept volume, `NEW` can be the old name.
- `TARGET` is the new host folder. For the kept volume, set
  `TARGET="${NAME}_workspace"`.

```bash
NAME=<sandbox>
NEW=<node>
PROFILE=brain
TARGET="${AGRO_HOME:-$HOME/.agro}/nodes/$NEW"

ENTRY="${AGRO_HOME:-$HOME/.agro}/sandboxes/$NAME"
BACKUP="$HOME/agro-migration/$NAME"
CONFIG="$ENTRY/agro.json"; [ -f "$CONFIG" ] || CONFIG="$BACKUP/entry/agro.json"
HOME_PATH=$(jq -r '.storage.homePath // empty' "$CONFIG")
CHECKOUT=$(jq -r '.checkout // .repo // empty' "$CONFIG")
IMAGE=$(cat "$BACKUP/image" 2>/dev/null || docker inspect --format '{{.Image}}' "$NAME")

mount_arg() {
  case $1 in /*) kind=bind ;; *) kind=volume ;; esac
  printf 'type=%s,source=%s,target=%s%s' "$kind" "$1" "$2" "${3:-}"
}
HOME_SOURCE="${HOME_PATH:-${NAME}_workspace}"
CHECK_VOLUME="$NAME-archive-check"
SOURCE=(--mount "$(mount_arg "$HOME_SOURCE" /src ,readonly)")
[ -z "$CHECKOUT" ] || SOURCE+=(--mount "$(mount_arg "$CHECKOUT" /src/harness ,readonly)")

manifest() (
  set -o pipefail; umask 077; export LC_ALL=C
  mounts=(--mount "$(mount_arg "$2" /src ,readonly)")
  [ -z "${3:-}" ] || mounts+=(--mount "$(mount_arg "$3" /src/harness ,readonly)")
  docker run --rm --network none --user 0 --workdir /src "${mounts[@]}" --entrypoint find "$IMAGE" \
    . -type f -exec sha256sum {} + | sort > "$BACKUP/$1.content" &&
  docker run --rm --network none --user 0 --workdir /src "${mounts[@]}" --entrypoint find "$IMAGE" \
    . -type f -printf '%y %m %U:%G links=%n %p\n' -o -type l -printf '%y %m %U:%G %p -> %l\n' \
    -o ! -type s -printf '%y %m %U:%G %p\n' | sort > "$BACKUP/$1.meta" &&
  wc -l "$BACKUP/$1.content"
)
same() { cmp "$BACKUP/$1.content" "$BACKUP/$2.content" && cmp "$BACKUP/$1.meta" "$BACKUP/$2.meta" && echo "same: $1 $2"; }
```

`SOURCE` mounts the checkout inside the home, as the sandbox did. One archive and
one manifest thus hold both. `manifest <x> <home> [<checkout>]` writes two lists.
`<x>.content` lists each file checksum. `<x>.meta` lists each type, mode, owner, group,
hard link count, and symlink target. If a `docker run` fails, `manifest` fails.

## Step 1: Preflight

This step changes nothing. Ask the operator which target to use, and whether the work in
the sandbox can stop. A `hand` or a `brain` needs the SSH public key of the host.
Tell the operator to edit no file in the home or the checkout until step 7.
The archive and the comparison do not cover ACLs and extended attributes. If the sandbox
uses ACLs or extended attributes, stop.

**Command:**

```bash
stop() { echo "STOP: $*"; }
inside() { case "$1/" in "$2"/*) return 0 ;; esac; return 1; }

for tool in jq docker agro; do command -v "$tool" >/dev/null || stop "$tool is missing"; done
for file in /etc/agro/sandbox /etc/mifunetu-contract; do [ ! -e "$file" ] || stop "this is not the Docker host"; done
agro node --help | grep -c -- --allow-host-home >/dev/null || stop "agro is too old for a host folder"
for var in SANDBOX_NAME AGRO_SANDBOX_IMAGE AGRO_HOME_MOUNT AGRO_REPO_DIR AGRO_NODE_HOME; do [ -z "${!var+x}" ] || stop "the shell sets $var"; done

[ -f "$ENTRY/agro.json" ] || stop "no registry entry $ENTRY"
[ "$(jq -r .name "$CONFIG")" = "$NAME" ] || stop "agro.json has another name"
[ "$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$NAME")" = "$NAME" ] || stop "no compose container $NAME"
[ "$(jq '.composeOverrides // [] | length' "$CONFIG")" = 0 ] || stop "agro.json has composeOverrides"
[ "$(jq -r '.access.egress // "open"' "$CONFIG")" = open ] || stop "the sandbox limits egress and the node does not"
[ ! -e "$BACKUP" ] || stop "$BACKUP exists"
! docker volume inspect "$CHECK_VOLUME" >/dev/null 2>&1 || stop "a volume $CHECK_VOLUME exists"
[ "$PROFILE" = base ] || [ -s "$HOME/.ssh/id_ed25519.pub" ] || stop "the host has no ~/.ssh/id_ed25519.pub"

for path in "$HOME_PATH" "$CHECKOUT"; do
  [ -n "$path" ] || continue
  case $path in *,*) stop "a comma in $path" ;; /*) ;; *) stop "$path is not absolute" ;; esac
  [ -d "$path" ] || stop "no folder $path"
  ! inside "$path" "$ENTRY" || stop "$path is inside the registry entry"
  for other in "$BACKUP" "$TARGET"; do ! inside "$other" "$path" || stop "$other is inside $path"; done
done
if [ -n "$HOME_PATH" ] && [ -n "$CHECKOUT" ]; then
  ! inside "$HOME_PATH" "$CHECKOUT" && ! inside "$CHECKOUT" "$HOME_PATH" || stop "the home and the checkout overlap"
fi

MOUNTS=$(docker inspect --format '{{range .Mounts}}{{.Type}} {{.Name}} {{.Destination}}{{println}}{{end}}' "$NAME")
[ -n "$HOME_PATH" ] || grep -cE "^volume $HOME_SOURCE /home/(sandbox|mifune)$" <<<"$MOUNTS" >/dev/null || stop "$HOME_SOURCE is not the home of the container"
[ -z "$HOME_PATH" ] || grep -cE '^bind  /home/(sandbox|mifune)$' <<<"$MOUNTS" >/dev/null || stop "the home of the container is not a host folder"
[ "$(grep -c '^bind  /home/[^/]*/harness$' <<<"$MOUNTS")" = "$([ -z "$CHECKOUT" ] && echo 0 || echo 1)" ] || stop "agro.json and the container differ on the checkout"
grep -vE '^$| /home/(sandbox|mifune)(/harness)?$| (/var)?/run/docker\.sock$' <<<"$MOUNTS" | sed 's/^/STOP: unknown mount: /'
for source in "$HOME_SOURCE" "$CHECKOUT"; do
  [ -n "$source" ] || continue
  docker ps -a --filter "volume=$source" --format '{{.Names}}' | grep -vx "$NAME" | sed "s|^|STOP: $source is also in |"
done

case $TARGET in
  /*) [ ! -e "$TARGET" ] || stop "$TARGET exists"
      [[ $TARGET =~ ^/[A-Za-z0-9._/@+-]*$ ]] || stop "a character in $TARGET is not permitted"
      [ "$NEW" != "$NAME" ] || stop "a host folder needs a new node name" ;;
  *) [ -z "$HOME_PATH" ] && [ "$TARGET" = "$HOME_SOURCE" ] || stop "$TARGET is not the home volume of $NAME" ;;
esac
[[ $NEW =~ ^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$ ]] || stop "$NEW is not a node name"
if [ "$NEW" != "$NAME" ]; then
  [ -z "$(docker ps -aq --filter "name=^/$NEW\$")" ] || stop "a container $NEW exists"
  [ ! -e "${ENTRY%/*}/$NEW" ] || stop "a registry entry $NEW exists"
fi

owner=$(docker run --rm --network none --user 0 "${SOURCE[@]}" --entrypoint stat "$IMAGE" -c %u /src) || stop "docker run failed"
[ "$owner" = 1000 ] || stop "the home has uid $owner, not 1000"
if [ -n "$CHECKOUT" ]; then
  owner=$(docker run --rm --network none --user 0 "${SOURCE[@]}" --entrypoint stat "$IMAGE" -c %u /src/harness) || stop "docker run failed"
  [ "$owner" = 1000 ] || stop "the checkout has uid $owner, not 1000"
  hidden=$(docker run --rm --network none --user 0 --mount "$(mount_arg "$HOME_SOURCE" /src ,readonly)" --entrypoint ls "$IMAGE" -A /src/harness) || stop "docker run failed"
  [ -z "$hidden" ] || stop "the checkout hides files in the harness folder of the home"
fi
found=$(docker run --rm --network none --user 0 "${SOURCE[@]}" --entrypoint find "$IMAGE" /src -maxdepth 5 \
  -path /src/harness/.git -type f -print -o -path /src/harness/.git/objects/info/alternates -size +0 -print \
  -o -path /src/.local/bin/agro -print) || stop "docker run failed"
! grep -x /src/harness/.git <<<"$found" || stop "the harness folder is a linked git worktree"
! grep -x /src/harness/.git/objects/info/alternates <<<"$found" || stop "the harness repository borrows objects from another path"
! grep -x /src/.local/bin/agro <<<"$found" || echo "note: the home has its own agro"
size=$(docker run --rm --network none --user 0 "${SOURCE[@]}" --entrypoint du "$IMAGE" -sk /src) || stop "docker run failed"
echo "source KiB: ${size%%[!0-9]*}"
echo "free KiB: $(df -Pk "$HOME" | awk 'NR == 2 { print $4 }')"
jq -c '{timezone, dockerSocket: .access.dockerSocket, ssh: .access.ssh, hermes: .hermesDashboard.enabled}' "$CONFIG"
echo "preflight complete"
```

**Check:** The output has no `STOP` line and no error, and ends with
`preflight complete`. If `free KiB` is less than three times `source KiB`, stop. The
archive, the temporary extraction in step 3, and the host folder each need the size of the source.

A missing registry entry means that this procedure does not apply. `docker inspect`
can show another source path for a host folder on Docker Desktop, so the procedure
reads each path from `agro.json`.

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

One archive holds the home and the checkout. The registry entry is a folder next to it.

**Command:**

```bash
(umask 077 && mkdir -p "$BACKUP") && chmod 700 "$BACKUP" &&
printf '%s\n' "$IMAGE" > "$BACKUP/image" &&
cp -a "$ENTRY" "$BACKUP/entry" &&
manifest entry-source "$ENTRY" &&
manifest entry-copy "$BACKUP/entry" &&
manifest source "$HOME_SOURCE" "$CHECKOUT" &&
(umask 077 && docker run --rm --network none --user 0 "${SOURCE[@]}" --entrypoint tar "$IMAGE" \
  --numeric-owner -cf - -C /src . > "$BACKUP/home.tar") &&
docker run --rm -i --network none --user 0 --mount "$(mount_arg "$CHECK_VOLUME" /to)" --entrypoint tar "$IMAGE" \
  -xpf - --numeric-owner -C /to < "$BACKUP/home.tar" &&
manifest archive "$CHECK_VOLUME"
```

`tar` skips each socket and prints `socket ignored`. The last two commands extract the
archive into the new temporary volume `<name>-archive-check` and compute each checksum again.

**Check:** The command prints both `same:` lines:

```bash
same entry-source entry-copy && same source archive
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

**Command:**

```bash
mkdir -p "$TARGET" &&
docker run --rm -i --network none --user 0 --mount "$(mount_arg "$TARGET" /to)" --entrypoint tar "$IMAGE" \
  -xpf - --numeric-owner -C /to < "$BACKUP/home.tar" &&
manifest target "$TARGET"
```

**Check:** `same source target` prints the `same:` line. On a file system that ignores
case, two names that differ only in case fail this check.

**Rollback:** `docker start "$NAME"`. The new folder stays for the operator.

Continue with step 6.

### Target: the kept volume

The step saves the container file system, because step 5 removes the container. If a
checkout exists, the step also copies the checkout into the empty `harness` folder of the volume.

**Command:**

```bash
(umask 077 && docker export "$NAME" > "$BACKUP/container.tar") &&
if [ -n "$CHECKOUT" ]; then
  docker run --rm -i --network none --user 0 --mount "$(mount_arg "$TARGET" /to)" --entrypoint tar "$IMAGE" \
    -xpf - --numeric-owner -C /to ./harness < "$BACKUP/home.tar"
fi &&
manifest target "$TARGET"
```

Next, write the two files that the restore uses:

```bash
OLD_HOME=$(docker inspect --format '{{range .Mounts}}{{println .Destination}}{{end}}' "$NAME" | grep -E '^/home/[^/]+$') &&
jq -r --arg image "$IMAGE" --arg home "$OLD_HOME" '{SANDBOX_NAME: .name, TZ: .timezone,
  AGRO_REPO_DIR: (.checkout // .repo), GIT_USER_NAME: .git.userName, GIT_USER_EMAIL: .git.userEmail,
  DOCKER_SOCKET: .access.dockerSocket, SANDBOX_SSH: .access.ssh, SANDBOX_SSH_PORT: .access.sshPort,
  AGRO_SANDBOX_IMAGE: $image, AGRO_PULL_POLICY: "never", AGRO_NODE_HOME: $home}
  | to_entries[] | select(.value != null) | "\(.key)=\(.value)"' "$CONFIG" > "$BACKUP/compose.env" &&
jq -n --arg source "$CHECKOUT" --arg target "$OLD_HOME/harness" '{services: {sandbox:
  (if $source == "" then {} else {volumes: [{type: "bind", source: $source, target: $target}]} end)}}' > "$BACKUP/compose.json"
```

**Check:** `same source target` prints the `same:` line. The next command then prints the
image, and one line for each mount of the old container. The filter hides each secret.

```bash
same source target && tar -tf "$BACKUP/container.tar" >/dev/null &&
(cd "$BACKUP/entry" && bash .agro/scripts/docker-compose.sh --extra-env-file "$BACKUP/compose.env" \
  -f "$BACKUP/compose.json" config --format json) | jq -r '.services.sandbox | .image, (.volumes[] | "\(.source) \(.target)")'
```

```bash
docker inspect --format '{{range .Mounts}}{{println .Destination}}{{end}}' "$NAME"
```

**Rollback:** `docker start "$NAME"`. The old checkout mount hides the copy in the volume.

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
folder. Add `--cpus <n>` and `--memory <N>g` to set the size.

**Command:**

```bash
agro node create --provider docker --name "$NEW" --profile "$PROFILE" --volume "$TARGET"
```

If step 1 printed `note: the home has its own agro`, also run the `next:` command from the output
in the node. `<version>` is the version in the `next:` line:

```bash
docker exec --user mifune "$NEW" agro update --version <version>
```

**Check:** The commands print `mifune`, `/home/mifune`, and `/home/mifune`:

```bash
docker exec --user mifune "$NEW" id -un &&
docker exec --user mifune "$NEW" printenv HOME &&
docker exec --user mifune "$NEW" readlink /home/sandbox
```

**Rollback for a host folder:** `docker rm -f "$NEW"`, then `docker start "$NAME"`. The
folder stays.

**Rollback for the kept volume:** [Restore the old sandbox](#restore-the-old-sandbox-on-the-kept-volume).
Do not run `agro node destroy "$NEW"` without `--keep-volume`, because the command deletes the volume.

## Step 7: Compare

This step writes only to the backup folder.

**Command:**

```bash
manifest after "$TARGET" &&
for kind in content meta; do
  LC_ALL=C comm -23 "$BACKUP/source.$kind" "$BACKUP/after.$kind" > "$BACKUP/lost.$kind"
  LC_ALL=C comm -13 "$BACKUP/source.$kind" "$BACKUP/after.$kind" > "$BACKUP/new.$kind"
  echo "== $kind: missing or changed: $(wc -l < "$BACKUP/lost.$kind")"; head -n 50 "$BACKUP/lost.$kind"
  echo "== $kind: added or changed, by folder"
  sed -E 's/ -> .*//; s/^[^.]*(\.\/[^/]*(\/[^/]*)?).*$/\1/' "$BACKUP/new.$kind" | sort | uniq -c
done
```

For a host folder, also compare the old home and the old checkout with their first manifest:

```bash
manifest source-after "$HOME_SOURCE" "$CHECKOUT" && same source source-after
```

**Check:** Each line under `missing or changed` is in the table below. For a host folder,
the second command prints the `same:` line. Another line under `missing or changed` is a
stop condition. If the command fails because a program in the node deletes a file during
the read, run the command again.

| Permitted difference | List | Condition |
|---|---|---|
| A socket is absent. The manifests do not list sockets. | none | always |
| `./.zshrc` | `missing or changed` | The old file was empty. |
| `./.local/bin/agro`, `./.local/bin/cc-safety-net`, `./.agro/` | `missing or changed` | The profile is `brain`, or you ran `agro update`. |
| `./.local/lib/node_modules/@mifune/agro/`, `./.local/share/npm-cache/` | `missing or changed` | You ran `agro update`. |
| `./.local/bin/claude`, `./.local/lib/node_modules/@anthropic-ai/`, `./.npm/` | `missing or changed` | The profile is `brain`. `create` installs the harness. |
| `./.agro/`, `./.local/`, `./.npm/`, `./.cache/`, `./.zshrc` | `added or changed` | The node adds files. Report each other folder to the operator. |

Report the result, `$BACKUP`, `$TARGET`, and each permitted difference that occurred.
Do not start the old sandbox while the new node runs, because both can use the same
logins and gateways.

**Rollback:** the rollback of step 6.

## Restore the old sandbox on the kept volume

Use this section after step 5 removed the old container. The restore puts each old file
back into the volume and deletes no added file. Get the approval of the operator first,
because the restore replaces each file that the node changed. The first command saves the
current state in `$BACKUP/node-home.tar`.

`agro restart` cannot start a removed container. The current CLI also rewrites the Compose
files of a registry entry and drops the mount of `checkout`. The last command thus uses the script in
the entry with the files from step 4.

1. Remove the new node. The command keeps the volume. If step 6 did not run, skip this command.

   ```bash
   docker rm -f "$NEW"
   ```

   **Check:** `docker ps -a --filter "volume=$TARGET" --format '{{.Names}}'` prints nothing.

   **Rollback:** Run step 6 again.

2. Save the current state, then restore the volume.

   ```bash
   (umask 077 && docker run --rm --network none --user 0 --mount "$(mount_arg "$TARGET" /src ,readonly)" --entrypoint tar "$IMAGE" \
     --numeric-owner -cf - -C /src . > "$BACKUP/node-home.tar") &&
   docker run --rm -i --network none --user 0 --mount "$(mount_arg "$TARGET" /to)" --entrypoint tar "$IMAGE" \
     -xpf - --numeric-owner -C /to < "$BACKUP/home.tar" &&
   manifest restored "$TARGET"
   ```

   **Check:** The command prints nothing:

   ```bash
   for kind in content meta; do LC_ALL=C comm -23 "$BACKUP/source.$kind" "$BACKUP/restored.$kind"; done
   ```

   **Rollback:** `$BACKUP/node-home.tar` holds the state before the restore.

3. Put the registry entry back. If step 5 did not move the entry, skip this command.

   ```bash
   mv "$BACKUP/entry-retired" "$ENTRY"
   ```

   **Check:** `[ -f "$ENTRY/agro.json" ]` exits 0.

   **Rollback:** `mv "$ENTRY" "$BACKUP/entry-retired"`

4. Start the old container again from the saved files.

   ```bash
   (cd "$ENTRY" && bash .agro/scripts/docker-compose.sh --extra-env-file "$BACKUP/compose.env" \
     -f "$BACKUP/compose.json" up -d --no-build)
   ```

   **Check:** The output shows `running` and each mount from the check in step 4:

   ```bash
   docker inspect --format '{{.State.Status}}{{range .Mounts}}{{println}}{{.Destination}}{{end}}' "$NAME"
   ```

   **Rollback:** `docker rm -f "$NAME"`. The command keeps the volume.

The new container does not have the software that the old container had outside its home.
`$BACKUP/container.tar` holds those files.

## Operator work after acceptance

Only the operator does this work. Each deletion is permanent.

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

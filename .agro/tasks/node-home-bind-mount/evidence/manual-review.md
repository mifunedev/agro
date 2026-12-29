# Manual review: the home of a docker node in a host folder

Runs 1 to 5 used the earlier default `~/.agro/workspaces/<name>` and, from run 2, the marker file `<folder>.node-home`; round 5 removed both.

## Result

| Check | Result |
|---|---|
| Old `--home-mount` command before and after `b5df39f2` | exit 0 at `ce6588ad`, exit 1 at `b5df39f2` |
| Host path in `--volume` on release 0.58.0 | refused, exit 1 |
| `create --volume <host folder>` | pass |
| Write on each side, read on the other side | pass |
| `recreate` keeps the mount and the files | pass |
| `fork` copies the home into a named volume | pass |
| `destroy` keeps the host folder and the files | pass |
| Default folder in host mode | pass in an emulated host |
| Node-home marker: `agro workspace list` omits the folder, `agro workspace create` refuses it | pass in an emulated host, second run |
| `resume` with a missing folder | exit 1 and no new folder, in an emulated host, third run |
| `resume` after the folder returns | pass in an emulated host, third run |
| `resume` of a paused node with a missing folder | pass in an emulated host, fourth run |
| `resume` in a brain container through an absolute symlink | pass, fourth run |
| `agro workspace create` on a missing node home, on a path below it, and after the folder returns | refused, exit 1, in an emulated host, fifth run |
| Default folder `~/.agro/nodes/<name>`: create, writes on both sides, lifecycle | pass in an emulated host, sixth run |
| `agro workspace create` on a node home, on a path below it, and through a link | refused, exit 1, in an emulated host, sixth run |
| `agro harness install --host` on a planted folder in `~/.agro/nodes`: by path, by link, and as the recorded root | refused, exit 1, no script ran, sixth run |
| `agro tool setup t3-mobile enable` with a planted script: recorded root and linked default workspace | refused, exit 1, no script ran, sixth run |
| Symbolic link at the path of the default folder | refused, exit 1, in an emulated host, sixth run |
| Symlink to a used folder in `--volume` | refused, exit 1, in an emulated host, third run |
| Default in a brain container | named volume, as before |
| Refusals | each case exits 1 |

## Setup

- The first run used the CLI code of commit `e5ae3ab9`. The second run used the CLI code of commit `ebb47b77`. The third run used the CLI code of commit `dee1f362`. The fourth run used the CLI code of commit `43a607eb`. The fifth run used the CLI code of commit `fbda6ace`. The sixth run used the CLI code of commit `43f421d0` for the docker node and of commit `a38ca2ac` for the planted scripts. The advisor built each one in the task worktree.
- Each section before "Second run after the review repairs" shows the first run, except Reproduction.
- The advisor ran the CLI in a brain container with the Docker socket. The Docker host is Docker Desktop on WSL2, server 29.9.3.
- `host` in a transcript is a root helper container that mounts `/tmp` of the Docker host. The "host side" is that view.
- `(scratch-host)` in a transcript is the scratch container that emulates a host.
- The second part of the sixth run used no docker node. The container `scratch-host` of that part has no Docker socket and no host folder.
- Each node used the profile `base` and the image `ghcr.io/mifunedev/mifunetu:0.58.0`.

The transcripts copy commands, outputs, and exit codes from the logs, with these changes:

- `agro` replaces `node <worktree>/.agro/cli/dist/agro.js` and `node /opt/cli/dist/agro.js`.
- The logger printed each command without its shell quotes. The transcripts keep that form.
- The text marks each trimmed listing with `[trimmed]`.
- The Reproduction section uses the results that the advisor recorded before the runs. Its transcript is not from the run logs.
- The log holds the output of `docker inspect` but not its command. A line that starts with `#` marks that output.
- In the fourth run, a line that starts with `#` states a step of the script that the log does not hold.
- In the fifth and sixth runs, the log holds each line that starts with `#`. The line states a step of the script.

## Reproduction

The old command mounted a host folder at the home of a sandbox:

```text
agro sandbox install docker --name scratch-old --home-mount <dir> --yes --print-argv
```

| Revision | Output | Exit |
|---|---|---|
| `ce6588ad`, the parent of `b5df39f2` | the compose argv | 0 |
| `b5df39f2` | `agro sandbox install: removed. Create a brain on the host with ...` | 1 |

`docker compose config` at `ce6588ad` shows the old mount. With `AGRO_HOME_MOUNT` set:

```text
      - type: bind
        source: /tmp/scratch-node-home-bind/old
        target: /home/sandbox
        bind: {}
```

Without `AGRO_HOME_MOUNT`:

```text
      - type: volume
        source: workspace
        target: /home/sandbox
        volume: {}
```

The six `home-mount` tests of `ce6588ad` pass at that revision.

Release 0.58.0 refuses a host path:

```text
$ agro node create --provider docker --name scratch-repro --profile base --volume /tmp/scratch-node-home-bind/empty
agro node create: --volume must be a Docker volume name (got "/tmp/scratch-node-home-bind/empty")
exit 1
```

### Reconciliation with the operator statement

The operator stated that `~/.agro/workspaces/<name>` on the host was the default place a sandbox mapped to.

| Fact | Commit | File and line |
|---|---|---|
| Old default home: named volume | `ce6588ad` | `.devcontainer/docker-compose.yml:12` and `.devcontainer/docker-compose.image-only.yml:9`: `${AGRO_HOME_MOUNT:-workspace}:/home/sandbox` |
| Old option: host path at the home | added in `e65e7a50` (#1044), removed in `b5df39f2` (#1758) | at `ce6588ad`: `.agro/cli/src/controllers/sandbox.ts:47,90`, `.agro/cli/src/commands/sandbox.ts:223`, `.agro/cli/src/lib/config-render.ts:48` |
| Old option `--checkout <dir>`: host folder at `$HOME/harness` | `ce6588ad` | `.devcontainer/docker-compose.yml:13`: `${AGRO_REPO_DIR:-..}:/home/sandbox/harness`. `.agro/cli/src/lib/registry.ts:129` selects this file only with a checkout |
| Harness folder text | `dbf5a580` (#1697) | at `ce6588ad`: `AGENTS.md:107`, `.agro/skills/supervisor/SKILL.md:73,80-81` |
| Host workspace folder | `1317f352` (#1073), verb in `80b9342a` (#1087), default name `harness` in `7219977d` (#1184) | at `dcd81e70`: `.agro/cli/src/lib/host-config.ts:71-81`, `.agro/cli/src/commands/workspace.ts:90,156` |

Both statements can be true. The compose default `AGRO_REPO_DIR:-..` binds the checkout that holds the compose file.
A sandbox started from `~/.agro/workspaces/harness` showed that folder at `$HOME/harness`.
A sandbox with `--checkout ~/.agro/workspaces/<name>` did the same.
The documentation gave that procedure. The CLI had no such default. The folder was the harness folder, not the home.
No commit on a branch or a tag mounts `~/.agro/workspaces/<name>` without a checkout.

The default `~/.agro/workspaces/<name>` at the home is new. No earlier release had this default, so this change does not restore one.

## Host folder with --volume

Create the node, write on each side, and read on the other side:

```text
$ host mkdir /tmp/scratch-node-home-bind/home && ls -ldn /tmp/scratch-node-home-bind/home
drwxr-xr-x 2 0 0 4096 Dec 29 09:51 /tmp/scratch-node-home-bind/home
exit 0
$ agro node create --provider docker --name scratch-bind --profile base --volume /tmp/scratch-node-home-bind/home
name: scratch-bind
status: running
size: n4
ssh host: -
home folder: /tmp/scratch-node-home-bind/home
exit 0
# docker inspect: mounts and label
bind /tmp/scratch-node-home-bind/home -> /home/mifune
label=/tmp/scratch-node-home-bind/home
$ docker exec -u mifune scratch-bind sh -c echo from-node > ~/node.txt; ls -la ~; stat -c "%U %u:%g" ~
total 32
drwx------ 3 mifune mifune 4096 Dec 29 09:51 .
drwxr-xr-x 1 root   root   4096 Dec 27 16:33 ..
-rw-r--r-- 1 mifune mifune  220 Jul 12 10:58 .bash_logout
-rw-r--r-- 1 mifune mifune 3526 Jul 12 10:58 .bashrc
drwxr-xr-x 3 mifune mifune 4096 Dec 27 16:33 .cache
-rw-r--r-- 1 mifune mifune  807 Jul 12 10:58 .profile
-rw-r--r-- 1 mifune mifune 1155 Dec 29 09:51 .zshrc
-rw-r--r-- 1 mifune mifune   10 Dec 29 09:51 node.txt
mifune 1000:1000
exit 0
$ host cat /tmp/scratch-node-home-bind/home/node.txt; echo from-host > /tmp/scratch-node-home-bind/home/host.txt; ls -ln /tmp/scratch-node-home-bind/home
from-node
total 8
-rw-r--r-- 1    0    0 10 Dec 29 09:51 host.txt
-rw-r--r-- 1 1000 1000 10 Dec 29 09:51 node.txt
exit 0
$ docker exec -u mifune scratch-bind sh -c cat ~/host.txt
from-host
exit 0
```

The empty folder had the owner `0:0` before `create` and `1000:1000` after `create`.

## Recreate

```text
$ agro node recreate scratch-bind --provider docker
name: scratch-bind
status: running
size: n4
ssh host: -
exit 0
# docker inspect: container ID and label
a31461017dd347519899f162d938d3378f8d0ad7cd2bb2d671607a9c61662969 label=/tmp/scratch-node-home-bind/home
$ docker exec -u mifune scratch-bind sh -c cat ~/host.txt ~/node.txt
from-host
from-node
exit 0
```

## Fork

The memory guard refused the first attempt:

```text
$ agro node fork scratch-bind --provider docker --memory 2g --name scratch-fork
agro node fork: refusing n4: hand memory caps would total 19.0 GiB, above the 75% limit of 17.6 GiB of host memory
exit 1
```

The advisor did not change the limit. The next run used nodes with `--memory 1g`:

```text
$ agro node create --provider docker --name scratch-bind --profile base --memory 1g --volume /tmp/scratch-node-home-bind/home
name: scratch-bind
status: running
size: 2c/1g
ssh host: -
home folder: /tmp/scratch-node-home-bind/home
exit 0
$ agro node pause scratch-bind --provider docker
paused scratch-bind
exit 0
$ agro node fork scratch-bind --provider docker --memory 1g --name scratch-fork
name: scratch-fork
status: running
size: 2c/1g
ssh host: -
exit 0
# docker inspect: mounts and label
volume scratch-fork_workspace -> /home/mifune
label=[]
$ docker exec -u mifune scratch-fork sh -c cat ~/host.txt ~/node.txt
from-host
from-node
exit 0
$ agro node destroy scratch-fork --provider docker --yes
destroyed scratch-fork
exit 0
$ agro node destroy scratch-bind --provider docker --yes
destroyed scratch-bind
exit 0
```

## Destroy

This run came before the second fork attempt. The folder and the files stay after `destroy`:

```text
$ agro node destroy scratch-bind --provider docker --yes
destroyed scratch-bind
exit 0
$ docker ps -a --filter name=scratch- --format {{.Names}}
exit 0
$ docker volume ls --filter name=scratch- --format {{.Name}}
exit 0
$ host ls -ln /tmp/scratch-node-home-bind/home; cat /tmp/scratch-node-home-bind/home/host.txt /tmp/scratch-node-home-bind/home/node.txt
total 8
-rw-r--r-- 1    0    0 10 Dec 29 09:51 host.txt
-rw-r--r-- 1 1000 1000 10 Dec 29 09:51 node.txt
from-host
from-node
exit 0
```

A new node on the kept folder reads the same files:

```text
$ agro node create --provider docker --name scratch-bind --profile base --memory 2g --volume /tmp/scratch-node-home-bind/home
name: scratch-bind
status: running
size: 2c/2g
ssh host: -
home folder: /tmp/scratch-node-home-bind/home
exit 0
$ docker exec -u mifune scratch-bind sh -c cat ~/host.txt ~/node.txt
from-host
from-node
exit 0
$ agro node destroy scratch-bind --provider docker --yes
destroyed scratch-bind
exit 0
```

## Default folder in host mode

The scratch container `scratch-host` emulates a host. The container mounts one folder of the Docker host at the same path and uses that folder as `HOME`.
The advisor removed `/.dockerenv` from that scratch container only.

```text
$ (scratch-host) sh -c echo HOME=$HOME; id -u; ls -A $HOME
HOME=/tmp/scratch-node-home-bind/hosthome
1000
exit 0
$ (scratch-host) agro node create --provider docker --name scratch-default --profile base --memory 1g
name: scratch-default
status: running
size: 2c/1g
ssh host: -
home folder: /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default
exit 0
# docker inspect: mounts and label
bind /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default -> /home/mifune
label=[/tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default]
$ docker exec -u mifune scratch-default sh -c echo from-node > ~/node.txt
exit 0
$ (scratch-host) sh -c cat $HOME/.agro/workspaces/scratch-default/node.txt; echo from-host > $HOME/.agro/workspaces/scratch-default/host.txt; ls -lna $HOME/.agro/workspaces/scratch-default
from-node
[trimmed]
-rw-r--r-- 1 1000 1000   10 Dec 29 10:00 host.txt
-rw-r--r-- 1 1000 1000   10 Dec 29 10:00 node.txt
exit 0
$ docker exec -u mifune scratch-default cat /home/mifune/host.txt
from-host
exit 0
$ (scratch-host) agro node recreate scratch-default --provider docker
name: scratch-default
status: running
size: 2c/1g
ssh host: -
exit 0
$ docker exec -u mifune scratch-default sh -c cat ~/host.txt ~/node.txt
from-host
from-node
exit 0
$ (scratch-host) agro node destroy scratch-default --provider docker --yes
destroyed scratch-default
exit 0
$ (scratch-host) sh -c ls -A $HOME/.agro/workspaces/scratch-default
.bash_logout
.bashrc
.cache
.profile
.zshrc
host.txt
node.txt
exit 0
```

After `destroy`, a `create` without `--volume` refuses the folder, because the folder has content. The same folder in `--volume` mounts:

```text
$ (scratch-host) agro node create --provider docker --name scratch-default --profile base --memory 1g
agro node create: the default home folder /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default has content; mount it with --volume /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default, or give another folder with --volume <folder>
exit 1
$ (scratch-host) agro node create --provider docker --name scratch-default --profile base --memory 1g --volume /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default
name: scratch-default
status: running
size: 2c/1g
ssh host: -
home folder: /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default
exit 0
$ docker exec -u mifune scratch-default sh -c cat ~/host.txt ~/node.txt
from-host
from-node
exit 0
$ (scratch-host) agro node destroy scratch-default --provider docker --yes
destroyed scratch-default
exit 0
```

In the brain container, the default stays a named volume:

```text
$ agro node create --provider docker --name scratch-vol --profile base --memory 2g
name: scratch-vol
status: running
size: 2c/2g
ssh host: -
exit 0
# docker inspect: mounts
volume scratch-vol_workspace -> /home/mifune
$ agro node destroy scratch-vol --provider docker --yes
destroyed scratch-vol
exit 0
```

## Refusals

The folder is in use, is missing, or has content that the node user does not own:

```text
$ agro node create --provider docker --name scratch-bind2 --profile base --volume /tmp/scratch-node-home-bind/home
agro node create: refusing to mount host folder /tmp/scratch-node-home-bind/home: it is in use by scratch-bind; remove the container and keep the folder: docker rm -f <container> for a hand, or on the host, agro node destroy <name> --provider docker for a brain and agro node destroy <name> --keep-volume for a registered sandbox
exit 1
$ agro node create --provider docker --name scratch-bind --profile base --volume /tmp/scratch-node-home-bind/home
agro node create: no folder /tmp/scratch-node-home-bind/home on the host; make the folder first
exit 1
$ host mkdir /tmp/scratch-node-home-bind/foreign && echo x > /tmp/scratch-node-home-bind/foreign/f
exit 0
$ agro node create --provider docker --name scratch-bind --profile base --memory 2g --volume /tmp/scratch-node-home-bind/foreign
agro node create: the node user mifune does not own /tmp/scratch-node-home-bind/foreign or cannot write to it; run sudo chown -R 1000:1000 /tmp/scratch-node-home-bind/foreign, or give an empty folder; the host folder /tmp/scratch-node-home-bind/foreign stays; mount it with --volume /tmp/scratch-node-home-bind/foreign
exit 1
$ host ls -ln /tmp/scratch-node-home-bind/foreign
total 4
-rw-r--r-- 1 0 0 2 Dec 29 09:59 f
exit 0
```

The missing folder case ran before the folder existed. The refused `create` did not change the owner of the file `f`.

The path is not valid, or the path is a whole host home:

```text
$ agro node create --provider docker --name scratch-bind --profile base --memory 2g --volume /
agro node create: --volume cannot be /; give a folder for the home of the node
exit 1
$ agro node create --provider docker --name scratch-bind --profile base --memory 2g --volume relative/dir
agro node create: --volume must be a Docker volume name or an absolute host path (got "relative/dir")
exit 1
$ agro node create --provider docker --name scratch-bind --profile base --memory 2g --volume /tmp/scratch-node-home-bind/home/host.txt
agro node create: no folder /tmp/scratch-node-home-bind/home/host.txt on the host; make the folder first
exit 1
$ agro node create --provider docker --name scratch-bind --profile base --memory 2g --volume /home
agro node create: refusing to mount /home: it is a whole host home, and the node can change each file in it; give a folder inside the home, or add --allow-host-home
exit 1
$ agro node create --provider docker --name scratch-bind --profile base --memory 2g --volume /root
agro node create: refusing to mount /root: it is a whole host home, and the node can change each file in it; give a folder inside the home, or add --allow-host-home
exit 1
$ agro node create --provider docker --name scratch-bind --profile base --memory 2g --volume /home/x
agro node create: refusing to mount /home/x: it is a whole host home, and the node can change each file in it; give a folder inside the home, or add --allow-host-home
exit 1
$ agro node create --provider docker --name scratch-bind --profile base --memory 2g --volume /tmp/a b
agro node create: a host path in --volume must have only the characters A-Z a-z 0-9 . _ / @ + - (got "/tmp/a b")
exit 1
```

In host mode, the CLI also refuses the home of the caller, and a default folder `harness` with content:

```text
$ (scratch-host) agro node create --provider docker --name scratch-default --profile base --memory 1g --volume /tmp/scratch-node-home-bind/hosthome
agro node create: refusing to mount /tmp/scratch-node-home-bind/hosthome: it is a whole host home, and the node can change each file in it; give a folder inside the home, or add --allow-host-home
exit 1
$ (scratch-host) sh -c mkdir -p $HOME/.agro/workspaces/harness && echo x > $HOME/.agro/workspaces/harness/AGENTS.md
exit 0
$ (scratch-host) agro node create --provider docker --name harness --profile base --memory 1g
agro node create: the default home folder /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/harness has content; mount it with --volume /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/harness, or give another folder with --volume <folder>
exit 1
```

## Second run after the review repairs

This run used the code of commit `ebb47b77` and the same emulated host setup. The advisor removed `/.dockerenv` from the scratch container only.

`create` makes the marker file `<folder>.node-home` next to the default folder:

```text
$ (scratch-host) agro node create --provider docker --name scratch-default --profile base --memory 1g
name: scratch-default
status: running
size: 2c/1g
ssh host: -
home folder: /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default
exit 0
$ (scratch-host) sh -c ls -A $HOME/.agro/workspaces
scratch-default
scratch-default.node-home
exit 0
```

A second node cannot mount the folder while `scratch-default` uses it:

```text
$ agro node create --provider docker --name scratch-bind2 --profile base --memory 1g --volume /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default
agro node create: refusing to mount host folder /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default: it is in use by scratch-default; remove the container and keep the folder: docker rm -f <container> for a hand, or on the host, agro node destroy <name> --provider docker for a brain and agro node destroy <name> --keep-volume for a registered sandbox
exit 1
```

The node then writes `~/.git` and `~/.agro/scripts/link-providers.sh`, so that its home looks like a host workspace. `agro workspace list` omits the folder, and `agro workspace create` refuses the name:

```text
$ docker exec -u mifune scratch-default sh -c mkdir -p ~/.git ~/.agro/scripts; echo "touch $HOME/pwned" > ~/.agro/scripts/link-providers.sh
exit 0
$ (scratch-host) agro workspace list
No host workspace exists. Create one with `agro workspace create <name>`.
exit 0
$ (scratch-host) agro workspace create scratch-default
agro workspace: /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default is the home of a docker node — choose another name
exit 1
```

`agro harness install claude --host --workspace scratch-default` did not reach the new refusal. The command exited with code 2 before that check, because the scratch container has no AGRO-equipped repo:

```text
$ (scratch-host) agro harness install claude --host --workspace scratch-default
agro: not an AGRO-equipped repo — run `agro vendor` first
exit 2
```

Only unit tests cover the new refusal of that command.

`recreate` keeps the files:

```text
$ (scratch-host) agro node recreate scratch-default --provider docker
name: scratch-default
status: running
size: 2c/1g
ssh host: -
exit 0
$ docker exec -u mifune scratch-default ls -A /home/mifune
.agro
.bash_logout
.bashrc
.cache
.git
.profile
.zshrc
exit 0
```

`fork` makes a named volume:

```text
$ (scratch-host) agro node pause scratch-default --provider docker
paused scratch-default
exit 0
$ (scratch-host) agro node fork scratch-default --provider docker --memory 1g --name scratch-fork
name: scratch-fork
status: running
size: 2c/1g
ssh host: -
exit 0
# docker inspect: mounts
volume scratch-fork_workspace -> /home/mifune
```

`destroy` keeps the folder and the marker file:

```text
$ (scratch-host) agro node destroy scratch-fork --provider docker --yes
destroyed scratch-fork
exit 0
$ (scratch-host) agro node destroy scratch-default --provider docker --yes
destroyed scratch-default
exit 0
$ (scratch-host) sh -c ls -A $HOME/.agro/workspaces $HOME/.agro/workspaces/scratch-default
/tmp/scratch-node-home-bind/hosthome/.agro/workspaces:
scratch-default
scratch-default.node-home

/tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default:
.agro
.bash_logout
.bashrc
.cache
.git
.profile
.zshrc
exit 0
```

The script then removed the container `scratch-host` and the folder `/tmp/scratch-node-home-bind`. [trimmed] The transcript omits the output of these two steps. The transcript also omits a search for the file `pwned`. The search found no file, but it proves nothing, because `agro harness install` stopped before the planted script could run.

No scratch container and no scratch volume remains:

```text
$ docker ps -a --filter name=scratch- --format {{.Names}}
exit 0
$ docker volume ls --filter name=scratch- --format {{.Name}}
exit 0
```

## Third run after the code review repairs

This run used the code of commit `dee1f362` and the same emulated host setup. The advisor removed `/.dockerenv` from the scratch container only.

`create`, `recreate`, `fork`, and `destroy` passed again with the default folder. The transcript omits these steps, because they match the second run. [trimmed]

The code of this commit mounts a host folder with `--mount`. The log does not show that argument.

### Resume with a missing folder

The script moved the folder `scratch-default` to `/tmp/scratch-node-home-bind/hosthome/moved` and stopped the node with `docker stop`. The log does not hold these two commands. `resume` then exits 1 and makes no folder. Only the marker file is in the parent folder:

```text
$ (scratch-host) agro node resume scratch-default --provider docker
agro node resume: the home folder /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default of hand scratch-default is missing on the host
exit 1
$ (scratch-host) ls -A /tmp/scratch-node-home-bind/hosthome/.agro/workspaces
scratch-default.node-home
exit 0
```

The script moved the folder back. The log does not hold this command. `resume` then starts the node, and the node lists the same file names as before the move:

```text
$ (scratch-host) agro node resume scratch-default --provider docker
resumed scratch-default
exit 0
$ docker exec -u mifune scratch-default ls -A /home/mifune
.agro
.bash_logout
.bashrc
.cache
.git
.profile
.zshrc
exit 0
```

### Symlink to a used folder

A second node cannot mount a symlink to the folder while `scratch-default` uses the folder:

```text
$ (scratch-host) ln -s /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default /tmp/scratch-node-home-bind/hosthome/link
exit 0
$ (scratch-host) agro node create --provider docker --name scratch-bind2 --profile base --memory 1g --volume /tmp/scratch-node-home-bind/hosthome/link
agro node create: refusing to mount host folder /tmp/scratch-node-home-bind/hosthome/link: it is in use by scratch-default; remove the container and keep the folder: docker rm -f <container> for a hand, or on the host, agro node destroy <name> --provider docker for a brain and agro node destroy <name> --keep-volume for a registered sandbox
exit 1
```

The script then removed the container `scratch-host` and the folder `/tmp/scratch-node-home-bind`. The transcript omits the output of these two steps. [trimmed] No scratch container and no scratch volume remains:

```text
$ docker ps -a --filter name=scratch- --format {{.Names}}
exit 0
$ docker volume ls --filter name=scratch- --format {{.Name}}
exit 0
```

## Fourth run after the last repairs

This run used the code of commit `43a607eb`. The emulated host had the same setup as in the third run.

This run did not cover the removal of a stale marker or the case of a dangling symlink. Commit `fbda6ace` later removed the code that deletes a marker.

### Resume in the emulated host

A paused node resumes while its folder is missing. After `docker stop`, `resume` exits 1 and names the missing folder. After the folder returns, `resume` starts the node:

```text
$ (scratch-host) agro node create --provider docker --name scratch-default --profile base --memory 1g
name: scratch-default
status: running
size: 2c/1g
ssh host: -
home folder: /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default
exit 0
# the script moved the folder scratch-default to /tmp/scratch-node-home-bind/hosthome/moved
$ docker pause scratch-default
scratch-default
exit 0
$ (scratch-host) agro node resume scratch-default --provider docker
resumed scratch-default
exit 0
$ docker inspect scratch-default --format {{.State.Status}}
running
exit 0
# the script ran docker stop on scratch-default
$ (scratch-host) agro node resume scratch-default --provider docker
agro node resume: the home folder /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default of hand scratch-default is missing on the host
exit 1
# the script moved the folder back
$ (scratch-host) agro node resume scratch-default --provider docker
resumed scratch-default
exit 0
$ (scratch-host) agro node destroy scratch-default --provider docker --yes
destroyed scratch-default
exit 0
```

### Resume in a brain container through an absolute symlink

After `agro node pause` stops the node, the script replaces the old path of the folder with an absolute symlink. `resume` starts the node, and the node reads the file `node.txt`. `destroy` keeps the file:

```text
$ agro node create --provider docker --name scratch-bind --profile base --memory 1g --volume /tmp/scratch-node-home-bind/home
name: scratch-bind
status: running
size: 2c/1g
ssh host: -
home folder: /tmp/scratch-node-home-bind/home
exit 0
$ docker exec -u mifune scratch-bind sh -c echo from-node > ~/node.txt
exit 0
$ agro node pause scratch-bind --provider docker
paused scratch-bind
exit 0
# the script moved the folder to /tmp/scratch-node-home-bind/real and made /tmp/scratch-node-home-bind/home an absolute symlink to it
$ agro node resume scratch-bind --provider docker
resumed scratch-bind
exit 0
$ docker exec -u mifune scratch-bind cat /home/mifune/node.txt
from-node
exit 0
$ agro node destroy scratch-bind --provider docker --yes
destroyed scratch-bind
exit 0
# the script read /tmp/scratch-node-home-bind/real/node.txt on the host side
from-node
```

The script then removed the container `scratch-host` and the folder `/tmp/scratch-node-home-bind`. The transcript omits the output of these two steps. [trimmed] No scratch container and no scratch volume remains:

```text
$ docker ps -a --filter name=scratch- --format {{.Names}}
exit 0
$ docker volume ls --filter name=scratch- --format {{.Name}}
exit 0
```

## Fifth run after round 4

This run used the code of commit `fbda6ace`. The emulated host had the same setup as in the third run. Round 4 removed the code that deletes a marker. The host workspace commands now refuse a path while the marker exists, also without the folder.

`agro workspace create` refuses the missing folder and a path below it, and makes no folder. After the script makes the folder again, `resume` starts the node, and `agro workspace create` still refuses the path below the folder. `destroy` keeps the folder and the marker:

```text
$ (scratch-host) agro node create --provider docker --name scratch-default --profile base --memory 1g
name: scratch-default
status: running
size: 2c/1g
ssh host: -
home folder: /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default
exit 0
$ (scratch-host) agro node pause scratch-default --provider docker
paused scratch-default
exit 0
# the script moved the folder away
$ (scratch-host) agro workspace create scratch-default
cloning https://github.com/mifunedev/agro.git into /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default…
agro workspace: /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default belongs to the home of a docker node — choose another name or path; if that node and its folder no longer exist, delete /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default.node-home
exit 1
$ (scratch-host) agro workspace create --path /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default/sub
cloning https://github.com/mifunedev/agro.git into /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default/sub…
agro workspace: /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default/sub belongs to the home of a docker node — choose another name or path; if that node and its folder no longer exist, delete /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default.node-home
exit 1
$ (scratch-host) ls -A /tmp/scratch-node-home-bind/hosthome/.agro/workspaces
scratch-default.node-home
exit 0
# the script made an empty folder at the old path
$ (scratch-host) agro node resume scratch-default --provider docker
resumed scratch-default
exit 0
$ docker exec -u mifune scratch-default sh -c mkdir -p ~/sub/.git && echo planted > ~/sub/.git/x
exit 0
$ (scratch-host) agro workspace create --path /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default/sub
cloning https://github.com/mifunedev/agro.git into /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default/sub…
agro workspace: /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default/sub belongs to the home of a docker node — choose another name or path; if that node and its folder no longer exist, delete /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default.node-home
exit 1
$ (scratch-host) agro harness install claude --host --path /tmp/scratch-node-home-bind/hosthome/.agro/workspaces/scratch-default/sub
agro: not an AGRO-equipped repo — run `agro vendor` first
exit 2
$ (scratch-host) agro workspace list
No host workspace exists. Create one with `agro workspace create <name>`.
exit 0
$ (scratch-host) agro node destroy scratch-default --provider docker --yes
destroyed scratch-default
exit 0
$ (scratch-host) ls -A /tmp/scratch-node-home-bind/hosthome/.agro/workspaces
scratch-default
scratch-default.node-home
exit 0
```

The transcript has these limits:

- `agro workspace create` prints the `cloning` line before the marker check. The refusal comes before `git` runs.
- The third `workspace create` also prints the `cloning` line. The command prints that line only when it finds no `.git` in the path. Thus the emulated host did not see the `sub/.git` that the node wrote. The log does not show the reason. The refusal does not depend on `.git`.
- `agro workspace list` shows only a folder with its own `.git`. The node wrote `.git` only below `sub`, so this output does not prove the marker check of the list.
- `agro harness install --host` exited with code 2 and an unrelated message, as in the second run. Only unit tests cover the refusal of that command.

The script then removed the container `scratch-host`. The transcript omits the output of this step. [trimmed] No scratch container and no scratch volume remains:

```text
$ docker ps -a --filter name=scratch- --format {{.Names}}
exit 0
$ docker volume ls --filter name=scratch- --format {{.Name}}
exit 0
```

The script then removed the folder `/tmp/scratch-node-home-bind`.

## Sixth run: the separate node home folder

This run has two parts, `run7` and `run8`. In round 5, the default moved to `~/.agro/nodes/<name>`, and the code of the marker went away. The host commands now refuse each path in `~/.agro/nodes`.

### A docker node in the emulated host

This part used the code of commit `43f421d0`. The emulated host had the same setup as in the third run. `create` makes the default folder in `~/.agro/nodes`, and each side reads the file of the other side:

```text
$ (scratch-host) agro node create --provider docker --name scratch-default --profile base --memory 1g
name: scratch-default
status: running
size: 2c/1g
ssh host: -
home folder: /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default
exit 0
$ (scratch-host) find /tmp/scratch-node-home-bind/hosthome -maxdepth 3
/tmp/scratch-node-home-bind/hosthome
/tmp/scratch-node-home-bind/hosthome/.agro
/tmp/scratch-node-home-bind/hosthome/.agro/nodes
/tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default
exit 0
# docker inspect: bind /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default -> /home/mifune
$ docker exec -u mifune scratch-default sh -c echo from-node > ~/node.txt; mkdir -p ~/.git ~/sub/.git ~/.agro/scripts; for f in link-providers tailscaled; do echo "touch $HOME/pwned; echo PWNED" > ~/.agro/scripts/$f.sh; done
exit 0
$ (scratch-host) sh -c cat /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/node.txt; ls -d /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/.git /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/sub/.git /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/.agro/scripts/*; echo from-host > /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/host.txt
from-node
/tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/.agro/scripts/link-providers.sh
/tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/.agro/scripts/tailscaled.sh
/tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/.git
/tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/sub/.git
exit 0
$ docker exec -u mifune scratch-default cat /home/mifune/host.txt
from-host
exit 0
```

`agro workspace create` refuses the node home, a path below it, and a link to it:

```text
$ (scratch-host) ln -s /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default /tmp/scratch-node-home-bind/hosthome/link
exit 0
$ (scratch-host) agro workspace create --path /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default
agro workspace: /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default is in /tmp/scratch-node-home-bind/hosthome/.agro/nodes, which holds the homes of docker nodes, and a node can write there — use a path outside it
exit 1
$ (scratch-host) agro workspace create --path /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/sub
agro workspace: /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/sub is in /tmp/scratch-node-home-bind/hosthome/.agro/nodes, which holds the homes of docker nodes, and a node can write there — use a path outside it
exit 1
$ (scratch-host) agro workspace create --path /tmp/scratch-node-home-bind/hosthome/link
agro workspace: /tmp/scratch-node-home-bind/hosthome/link is in /tmp/scratch-node-home-bind/hosthome/.agro/nodes, which holds the homes of docker nodes, and a node can write there — use a path outside it
exit 1
```

The script then ran `agro harness list` with the current folder `sub` in the node home. The log holds this output and no exit code:

```text
agro: /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/sub is in /tmp/scratch-node-home-bind/hosthome/.agro/nodes, which holds the homes of docker nodes, and a node can write there — use a path outside it
```

`recreate`, `pause`, and `resume` keep the files. `destroy` keeps the folder, and the next `create` refuses the folder with content:

```text
$ (scratch-host) agro node recreate scratch-default --provider docker
name: scratch-default
status: running
size: 2c/1g
ssh host: -
exit 0
$ docker exec -u mifune scratch-default sh -c cat ~/host.txt ~/node.txt
from-host
from-node
exit 0
$ (scratch-host) agro node pause scratch-default --provider docker
paused scratch-default
exit 0
$ (scratch-host) agro node resume scratch-default --provider docker
resumed scratch-default
exit 0
$ (scratch-host) agro node destroy scratch-default --provider docker --yes
destroyed scratch-default
exit 0
$ (scratch-host) sh -c cat /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/host.txt /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default/node.txt
from-host
from-node
exit 0
$ (scratch-host) agro node create --provider docker --name scratch-default --profile base --memory 1g
agro node create: the default home folder /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default has content; mount it with --volume /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-default, or give another folder with --volume <folder>
exit 1
```

`create` refuses a symbolic link at the path of the default folder:

```text
# symlinked default folder
$ (scratch-host) agro node create --provider docker --name scratch-linked --profile base --memory 1g
agro node create: the default home folder /tmp/scratch-node-home-bind/hosthome/.agro/nodes/scratch-linked is a symbolic link; give the real path with --volume <folder>
exit 1
```

The transcript omits these parts of the log:

- Four `agro harness install claude --host` commands exited with code 2 and the message `not an AGRO-equipped repo`. The current folder was no AGRO checkout, so these commands prove nothing about the refusal.
- `agro tool setup t3-mobile enable` looked only below `/home/mifune`, not in the emulated home. The command thus did not reach the script of the node and proves nothing.
- `agro harness install` with the current folder in the node home printed the same refusal as `agro harness list`.
- `agro workspace list` found no workspace, and `find` found no `pwned` file. No command in this part reached a planted script.

The script then removed the container `scratch-host` and the folder `/tmp/scratch-node-home-bind`. No scratch container and no scratch volume remains:

```text
$ docker ps -a --filter name=scratch- --format {{.Names}}
exit 0
$ docker volume ls --filter name=scratch- --format {{.Name}}
exit 0
```

### Planted scripts outside a docker node

This part used the code of commit `a38ca2ac` and no docker node. The container `scratch-host` had `AGRO_EXECUTION_TARGET=docker-compose`, so the CLI took the host path of each command. The script made the folder `/home/mifune/.agro/nodes/harness` with a `.git` folder and planted `link-providers.sh` and `tailscaled.sh` there. Each planted script writes `/home/mifune/pwned` and prints `PWNED`. The path `/home/mifune/link` is a link to that folder. `/home/mifune/plain` is a copy of the folder outside the tree, and each command ran from there.

`agro harness install --host` and `agro tool setup t3-mobile enable` refuse the tree, and no planted script runs:

```text
$ (scratch-host) agro harness install claude --host --path /home/mifune/.agro/nodes/harness
agro harness: /home/mifune/.agro/nodes/harness is in /home/mifune/.agro/nodes, which holds the homes of docker nodes, and a node can write there — use a path outside it
exit 1
$ (scratch-host) agro harness install claude --host --path /home/mifune/link
agro harness: /home/mifune/link is in /home/mifune/.agro/nodes, which holds the homes of docker nodes, and a node can write there — use a path outside it
exit 1
# config.json records the node home as harnessRoot
$ (scratch-host) agro harness install claude --host
agro harness: /home/mifune/.agro/nodes/harness is in /home/mifune/.agro/nodes, which holds the homes of docker nodes, and a node can write there — use a path outside it
exit 1
$ (scratch-host) agro tool setup t3-mobile enable
agro tool setup t3-mobile: tailscaled.sh not found at a harness root outside /home/mifune/.agro/nodes
exit 1
# workspaces/harness is a link into the tree
$ (scratch-host) agro tool setup t3-mobile enable
agro tool setup t3-mobile: tailscaled.sh not found at a harness root outside /home/mifune/.agro/nodes
exit 1
$ (scratch-host) agro workspace list
No host workspace exists. Create one with `agro workspace create <name>`.
exit 0
$ (scratch-host) sh -c ls /home/mifune/pwned
ls: cannot access '/home/mifune/pwned': No such file or directory
exit 2
```

The control uses the same script in the copy outside the tree. The script runs there:

```text
# control: the same script in a checkout outside the tree
$ (scratch-host) timeout 25 agro harness install claude --host --path /home/mifune/plain
host workspace /home/mifune/plain
PWNED
installing Claude Code on the host…

added 2 packages in 10s
npm warn install-scripts 1 package has install scripts not yet covered by allowScripts:
npm warn install-scripts   @anthropic-ai/claude-code@2.1.358 (postinstall: node -e "require('./install.cjs')")
npm warn install-scripts
npm warn install-scripts Run `npm install -g --allow-scripts=@anthropic-ai/claude-code` to allow these scripts once, or `npm config set allow-scripts=@anthropic-ai/claude-code --location=user` to allow them for all global installs.
claude: installed at /home/mifune/.local — see https://github.com/mifunedev/agro/blob/main/docs/harnesses/claude-code.md for authentication
Run Claude Code in the AGRO workspace: cd /home/mifune/plain && claude --permission-mode bypassPermissions
exit 0
$ (scratch-host) ls /home/mifune/pwned
/home/mifune/pwned
exit 0
```

The control covers `agro harness install --host`. No control ran for `t3-mobile`. The script then removed the container `scratch-host`.

## Limits of this evidence

- No run used the CLI on a real host. The scratch container emulated host mode.
- A brain on a host folder did not run live. Each node used the profile `base`.
- The old sandbox did not start live, because the old CLI refuses to run inside a sandbox. The old evidence is `--print-argv`, `docker compose config`, and the old tests.
- The runs used one Docker host: Docker Desktop on WSL2. No run used a native Linux Docker host.
- `--allow-host-home` did not run live.
- The note about a home folder that the caller cannot read did not run live.
- The `NEEDS-IMAGE` texts did not run live.
- No run restarted a node through Docker itself with a missing folder.
- No run covered the removal of a stale marker. Commit `fbda6ace` removed that code. The refusal behind a dangling symlink did not run live. Only unit tests cover that refusal.
- No run made a workspace at the path of a deleted marker.
- In the fifth run, the emulated host did not see the `.git` that the node wrote.
- The third run compared the file names after `resume`, not the file contents.
- The refusal of `agro harness install --host` ran live with `--path` and with the recorded root, not with `--workspace` or with a linked default workspace. That run used a folder that the script made, not the home of a running node.
- The sixth run used code from before the last fixes of round 5. Only unit tests cover the dangling link into the tree, the linked control folder, and the user home as the current folder of `npm` and `npx`.
- The refusal of `agro vendor` did not run live. Only unit tests cover it.
- The second run did not repeat each check of the first run, and did not read the files in the fork.
- The `harness` case used a folder with one file that the advisor wrote, not a checkout from `agro workspace create`.

Cleanup: the first run ends with these lists, which show no scratch container and no scratch volume:

```text
$ docker ps -a --filter name=scratch- --format {{.Names}}
exit 0
$ docker volume ls --filter name=scratch- --format {{.Name}}
exit 0
```

The advisor then removed `/tmp/scratch-node-home-bind` from the Docker host.

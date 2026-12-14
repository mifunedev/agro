# Manual review: baselayer-shell (US-002)

Image `ltm-mifunetu:local` is built from `bug/1763-baselayer-shell` at `88fc4483` (US-001 `d9ebca91` plus task records). Container `ltm-after` runs that image. Container `ltm-before` runs `ghcr.io/mifunedev/mifunetu:0.51.1`. A pty comes from `script -qec`, because the tool shell has no tty. The advisor did not touch `agro-sbx-grad`.

## Zero-cost checks before the create

```
$ docker ps -a --filter name=ltm          # header only
$ docker volume ls --filter name=ltm      # header only
$ docker images --filter reference='ltm*' # header only
```

## Build

```
$ docker build --target mifunetu -t ltm-mifunetu:local -f .devcontainer/Dockerfile .
Successfully tagged ltm-mifunetu:local     # exit 0
$ docker run -d --name ltm-after ltm-mifunetu:local sleep infinity
$ docker run -d --name ltm-before ghcr.io/mifunedev/mifunetu:0.51.1 sleep infinity
```

## 1. SHELL in docker exec sessions

```
$ docker exec -it -u sandbox -w /home/sandbox <c> zsh -lic 'echo SHELL=$SHELL'
$ docker exec -it -u sandbox <c> bash -c 'echo bash SHELL=$SHELL'
$ docker exec -it -u sandbox <c> sh -c 'echo sh SHELL=$SHELL'
$ docker exec -it -u sandbox -e SHELL=/bin/bash <c> zsh -lic 'echo user SHELL=$SHELL'
```

| Session | `ltm-after` | `ltm-before` (0.51.1) |
|---|---|---|
| `zsh -l` | `SHELL=/bin/zsh` | `SHELL=` |
| `bash` | `SHELL=/bin/zsh` | `SHELL=/bin/zsh` (bash sets `SHELL` from passwd) |
| `sh` | `SHELL=/bin/zsh` | `SHELL=` |
| `zsh -l` with `-e SHELL=/bin/bash` | `SHELL=/bin/bash` | `SHELL=/bin/bash` |

Result: PASS.

## 2. Herdr pane started from a zsh login session

Herdr 0.7.4 is copied from the brain (`docker cp /home/sandbox/.local/bin/herdr <c>:/usr/local/bin/herdr`). The client starts from a `zsh -l` session with `TERM=xterm` and a 160x40 terminal. `timeout` ends the client, and the server stays.

```
$ script -qec "stty cols 160 rows 40; timeout 8 docker exec -it -u sandbox -w /home/sandbox -e TERM=xterm <c> zsh -lic herdr" /dev/null
$ docker exec -u sandbox <c> ps -o pid,ppid,stat,comm -u sandbox
$ docker exec -u sandbox <c> herdr pane run w1:p1 'echo PANE TERM=$TERM LANG=$LANG COLORTERM=$COLORTERM SHELL=$SHELL'
$ docker exec -u sandbox <c> herdr pane read w1:p1 --source visible --lines 40
```

`ltm-after`:

```
    399       0 Ssl+ herdr
    409     399 Ssl  herdr
    443     409 Ss+  zsh
sandbox@c6773ab1e6fd:~$ echo PANE TERM=$TERM LANG=$LANG COLORTERM=$COLORTERM SHELL=$SHELL
PANE TERM=xterm-256color LANG=C.UTF-8 COLORTERM=truecolor SHELL=/bin/zsh
sandbox@c6773ab1e6fd:~$
```

`ltm-before` (0.51.1):

```
    384       0 Ssl+ herdr
    394     384 Ssl  herdr
    428     394 Ss+  sh
$ echo PANE TERM=$TERM LANG=$LANG COLORTERM=$COLORTERM SHELL=$SHELL
PANE TERM=xterm-256color LANG=C.UTF-8 COLORTERM=truecolor SHELL=/bin/zsh
$
```

The pane process is `zsh` with the `mifunetu` prompt on `ltm-after`, and `sh` with the bare `$ ` prompt on 0.51.1. No check read `/proc/<pid>/environ`.

A first attempt started the client with no terminal size. That gave a 4-column pane and a second server. The advisor killed the Herdr and shell processes of user `sandbox` in the two `ltm` containers only, then started one client again with `stty cols 160 rows 40`.

Result: PASS.

## 3. Need check for the 0.51.1 locale and TERM block (supervisor /simplify direction)

`zsh -f` reads no rc file and stands for a shell without the block. `zsh -i` reads `/etc/zsh/mifunetu.zshrc`. File `/tmp/café` exists in `ltm-after`.

zsh itself:

```
no block, no LANG                  len=2 LC_CTYPE="POSIX"
block, no LANG                     len=1 LC_CTYPE="C.UTF-8"
no block, LANG=en_US.UTF-8         len=2 locale: Cannot set LC_CTYPE ... LC_CTYPE="en_US.UTF-8"
block, LANG=en_US.UTF-8            len=1 LC_CTYPE="C.UTF-8"
```

Other programs (`locale charmap`, `ls -b`), with `LANG=C.UTF-8` and one unsupported value:

```
no block, LC_ALL=en_US.UTF-8       charmap=ANSI_X3.4-1968 caf\303\251
block, LC_ALL=en_US.UTF-8          charmap=UTF-8 café
no block, LC_CTYPE=UTF-8           charmap=ANSI_X3.4-1968 caf\303\251
block, LC_CTYPE=UTF-8              charmap=UTF-8 café
no block, LC_TIME=en_US.UTF-8      charmap=UTF-8 caf\303\251
block, LC_TIME=en_US.UTF-8         charmap=UTF-8 café
no block, LC_MESSAGES=en_US.UTF-8  charmap=UTF-8 caf\303\251
block, LC_MESSAGES=en_US.UTF-8     charmap=UTF-8 café
```

TERM, outside Herdr (`docker exec -it` sends `TERM=xterm`; Herdr sets the pane `TERM` itself):

```
TERM=xterm          colors=8    print -P '%F{244}x%f' -> 033 [39m x      (the prompt gray is dropped)
TERM=xterm-256color colors=256  print -P '%F{244}x%f' -> 033 [38;5;244m x
```

Result: each rule of the block changes a live result. The `LANG` default, the unsupported `LANG`, `LC_ALL`, and each `LC_*` category rule, and the `TERM` rule stay. One unsupported category value makes glibc `setlocale(LC_ALL, "")` fail, so `ls` falls back to the C locale. The `SHELL` fix does not replace any rule of the block.

## Cleanup

```
$ docker rm -f -v ltm-after ltm-before
$ docker rmi ltm-mifunetu:local            # Untagged + Deleted
$ docker ps -a --filter name=ltm           # header only
$ docker volume ls --filter name=ltm       # header only
$ docker images --filter reference='ltm*'  # header only
```

The pre-existing local image `ghcr.io/mifunedev/mifunetu:0.51.1` stays. The story did not create it.

## Guard events

None in this story.

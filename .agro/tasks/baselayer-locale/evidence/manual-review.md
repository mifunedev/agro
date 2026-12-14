# Manual review: baselayer-locale (US-002)

Node: operator brain `agro-sbx-local` (not touched). Branch `bug/1760-baselayer-locale` at `c905669f`.
"after" = `ltm-mifunetu:local` built from this branch. "before" = published `ghcr.io/mifunedev/mifunetu:0.51.0` (pre-existing image, not removed).
A pty comes from `script -qec`, because the tool shell has no tty.

## Zero-cost checks before any create

```
$ docker ps -a --filter name=ltm
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
$ docker volume ls --filter name=ltm
DRIVER    VOLUME NAME
$ docker images --filter reference='ltm*'
IMAGE   ID             DISK USAGE   CONTENT SIZE   EXTRA
```

## Build

```
$ docker build --target mifunetu -t ltm-mifunetu:local -f .devcontainer/Dockerfile .
Successfully tagged ltm-mifunetu:local        # exit 0
$ docker run -d --name ltm-after ltm-mifunetu:local sleep infinity
$ docker run -d --name ltm-before ghcr.io/mifunedev/mifunetu:0.51.0 sleep infinity
```

## 1. docker exec -it login shell

```
$ docker exec -it -u sandbox ltm-after sh -c 'echo raw: TERM=$TERM LANG=$LANG'
raw: TERM=xterm LANG=
$ docker exec -it -u sandbox ltm-after zsh -lic 'print TERM=$TERM LANG=$LANG; locale'
TERM=xterm-256color LANG=C.UTF-8
LANG=C.UTF-8
LC_CTYPE="C.UTF-8"
...
LC_ALL=
$ docker exec -it -u sandbox ltm-before zsh -lic 'print TERM=$TERM LANG=$LANG; locale | grep CTYPE'
TERM=xterm LANG=
LC_CTYPE="POSIX"
```

Result: PASS. The 0.51.0 image reproduces the defect. The fix gives `C.UTF-8` and `xterm-256color`.

## 2. ssh login shell

BLOCKED. The secret-exposure guard denied the command that created a throwaway
key pair at `/home/sandbox/.ssh/id_ed25519` inside `ltm-after` (rule: command
reads a secret-laden file path, private key). The guard names one remedy: the
operator pastes a non-secret value. That remedy does not apply. The advisor did
not retry with another key path or another auth method. Need: operator direction
on how to prove the ssh path, or operator acceptance of reasoned evidence:
`agro shell` runs `ssh -t ... 'exec zsh -l'` (`HAND_LOGIN_SHELL`,
`.agro/cli/src/commands/lifecycle.ts:162`), an interactive zsh, which reads
`/etc/zsh/zshrc` and so `/etc/zsh/mifunetu.zshrc`, the same file that path 1 proves.

## 3. Herdr pane started from a session with no LANG

The Herdr client starts directly (no shell) with `TERM=xterm` and no `LANG`, so the server inherits that environment.

```
$ docker cp /home/sandbox/.local/bin/herdr ltm-after:/usr/local/bin/herdr      # herdr 0.7.4
$ docker exec -it -u sandbox -e TERM=xterm -e SHELL=/bin/zsh ltm-after herdr   # client, killed by timeout 40
$ docker exec -u sandbox ltm-after herdr pane run w1:p1 'print PANE TERM=$TERM LANG=$LANG; locale | grep CTYPE'
$ docker exec -u sandbox ltm-after herdr pane read w1:p1 --source recent-unwrapped --lines 40
PANE TERM=xterm-256color LANG=C.UTF-8
LC_CTYPE="C.UTF-8"
```

Same steps on `ltm-before`:

```
PANE TERM=xterm-256color LANG=
```

Result: PASS. Herdr 0.7.4 sets the pane `TERM` itself. The pane `LANG` is the value that the fix changes (empty before, `C.UTF-8` after).
A guard denied one read of `/proc/<pid>/environ` for the server process. The advisor did not retry it. The pane check does not need it.

## 4. User-set values stay unchanged

```
$ docker exec -it -e LANG=en_US.UTF-8 -u sandbox ltm-after zsh -lic 'print TERM=$TERM LANG=$LANG LC_ALL=$LC_ALL'
TERM=xterm-256color LANG=en_US.UTF-8 LC_ALL=
$ docker exec -it -e LC_ALL=POSIX ...
TERM=xterm-256color LANG=C.UTF-8 LC_ALL=POSIX
$ docker exec -it -e LC_ALL=POSIX -u sandbox ltm-after zsh -lic 'locale | grep -e CTYPE -e LC_ALL'
LC_CTYPE="POSIX"
LC_ALL=POSIX
$ docker exec -it -e TERM=screen-256color ...
TERM=screen-256color LANG=C.UTF-8 LC_ALL=
$ docker exec -it -e TERM=dumb ...
TERM=dumb LANG=C.UTF-8 LC_ALL=
```

Result: PASS. `LC_ALL=POSIX` stays and the effective locale stays POSIX.

## 5. Baselayer stays agro-free

`.devcontainer/Dockerfile` unchanged (`git diff ae7dd138 HEAD --quiet -- .devcontainer/Dockerfile` exit 0). `grep -ci agro .devcontainer/mifunetu/zshrc` = 0.

## Cleanup

```
$ docker rm -f -v ltm-after ltm-before
$ docker rmi ltm-mifunetu:local          # Untagged + Deleted sha256:321d04b9...
$ docker ps -a --filter name=ltm         # header only
$ docker volume ls --filter name=ltm     # header only
$ docker images --filter reference='ltm*'  # header only
```

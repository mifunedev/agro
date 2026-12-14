# Manual review: baselayer-locale (US-002)

Node: operator brain `agro-sbx-local` (not touched).
"after" = `ltm-mifunetu:local`, built from this branch at `591ef334` (round 2). "before" = the published `ghcr.io/mifunedev/mifunetu:0.51.0` image (round 1 only; the image existed before the run and stays).
A pty comes from `script -qec`, because the tool shell has no tty.

## Zero-cost checks before each create

```
$ docker ps -a --filter name=ltm
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
$ docker volume ls --filter name=ltm
DRIVER    VOLUME NAME
$ docker images --filter reference='ltm*'
IMAGE   ID             DISK USAGE   CONTENT SIZE   EXTRA
```

## Build (round 2)

```
$ docker build --target mifunetu -t ltm-mifunetu:local -f .devcontainer/Dockerfile .
Successfully tagged ltm-mifunetu:local        # exit 0
$ docker run -d --name ltm-after ltm-mifunetu:local sleep infinity
```

## 1. docker exec -it login shell

```
$ docker exec -it -u sandbox ltm-after sh -c 'echo raw: TERM=$TERM LANG=$LANG'     # round 1
raw: TERM=xterm LANG=
$ docker exec -it -u sandbox ltm-after zsh -lic 'print TERM=$TERM LANG=$LANG LC_ALL=$LC_ALL; locale 2>&1 | grep -e CTYPE -e Cannot'
TERM=xterm-256color LANG=C.UTF-8 LC_ALL=
LC_CTYPE="C.UTF-8"
```

Before (round 1, `mifunetu:0.51.0`):

```
TERM=xterm LANG=
LC_CTYPE="POSIX"
```

Result: PASS.

## 2. ssh login shell

REASONED, external (supervisor direction C on PR #1761). The secret-exposure
guard denied the command that created a throwaway key pair at
`/home/sandbox/.ssh/id_ed25519` inside the `ltm` container. The advisor did not
retry with another key path or another auth method. Reasoned evidence:
`agro shell` runs `ssh -t ... 'exec zsh -l'` (`HAND_LOGIN_SHELL`,
`.agro/cli/src/commands/lifecycle.ts:162`). That interactive zsh reads
`/etc/zsh/zshrc` and so `/etc/zsh/mifunetu.zshrc`, the same file that path 1
proves. The operator confirms the ssh path live in the post-release walkthrough.

## 3. Herdr pane started from a session with no LANG

The Herdr client (0.7.4, copied from the brain) starts directly, with no shell, `TERM=xterm`, and no `LANG`. The server inherits that environment.

```
$ docker exec -it -u sandbox -e TERM=xterm -e SHELL=/bin/zsh ltm-after herdr        # client, killed by timeout
$ docker exec -u sandbox ltm-after herdr pane run w1:p1 'print PANE TERM=$TERM LANG=$LANG'
$ docker exec -u sandbox ltm-after herdr pane read w1:p1 --source recent-unwrapped --lines 40
PANE TERM=xterm-256color LANG=C.UTF-8
```

Before (round 1, `mifunetu:0.51.0`): `PANE TERM=xterm-256color LANG=`. Herdr sets the pane `TERM` itself. The pane `LANG` is the value that the fix changes.

Result: PASS.

## 4. Supported user values stay unchanged

```
== -e LANG=C.UTF-8
TERM=xterm-256color LANG=C.UTF-8 LC_ALL=
LC_CTYPE="C.UTF-8"
== -e LANG=POSIX
TERM=xterm-256color LANG=POSIX LC_ALL=
LC_CTYPE="POSIX"
== -e LC_ALL=POSIX
TERM=xterm-256color LANG=C.UTF-8 LC_ALL=POSIX
LC_CTYPE="POSIX"
== -e TERM=screen-256color
TERM=screen-256color LANG=C.UTF-8 LC_ALL=
LC_CTYPE="C.UTF-8"
```

Round 1 also showed that `TERM=dumb` stays unchanged.

Result: PASS.

## 5. Unsupported locale from the client becomes C.UTF-8

```
== -e LANG=en_US.UTF-8
TERM=xterm-256color LANG=C.UTF-8 LC_ALL=
LC_CTYPE="C.UTF-8"
== -e LC_ALL=en_US.UTF-8
TERM=xterm-256color LANG=C.UTF-8 LC_ALL=C.UTF-8
LC_CTYPE="C.UTF-8"
$ docker exec -it -e LANG=en_US.UTF-8 -u sandbox ltm-after zsh -lic true | grep -ci "cannot\|warn\|locale"
0
```

No `Cannot set` warning. Cost: `time (repeat 20 zsh -ic exit)` = 0.318 s total, about 16 ms for each interactive shell start, including the one `locale` call. No check runs from `precmd` or `PROMPT`.

Result: PASS.

## 5b. Unsupported LC_* value from the client is unset (review repair, `89e879c8`)

Rebuilt `ltm-mifunetu:local` at `89e879c8` (zero-cost checks empty before the create).

```
== -e LC_CTYPE=UTF-8              # macOS Terminal over ssh
LANG=C.UTF-8 LC_ALL= LC_CTYPE= LC_TIME=
LC_CTYPE="C.UTF-8"
== -e LC_CTYPE=C.UTF-8
LANG=C.UTF-8 LC_ALL= LC_CTYPE=C.UTF-8 LC_TIME=
== -e LC_TIME=POSIX
LANG=C.UTF-8 LC_ALL= LC_CTYPE= LC_TIME=POSIX
LC_TIME=POSIX
== -e LANG=en_US.UTF-8
LANG=C.UTF-8 LC_ALL= LC_CTYPE= LC_TIME=
LC_CTYPE="C.UTF-8"
```

Result: PASS. An unsupported `LC_CTYPE` is unset. Supported `LC_*` values stay. Cleanup: `docker rm -f -v ltm-after`, `docker rmi ltm-mifunetu:local`, and all three `ltm` filters print headers only.

## 6. Baselayer stays agro-free

`git diff ae7dd138 HEAD --quiet -- .devcontainer/Dockerfile` exit 0. `grep -ci agro .devcontainer/mifunetu/zshrc` = 0.

## Cleanup (each round)

```
$ docker rm -f -v ltm-after [ltm-before]
$ docker rmi ltm-mifunetu:local      # Untagged + Deleted (round 1 sha256:321d04b9..., round 2 sha256:9931bfed...)
$ docker ps -a --filter name=ltm         # header only
$ docker volume ls --filter name=ltm     # header only
$ docker images --filter reference='ltm*'  # header only
```

## Guard events

- The secret-exposure guard denied the throwaway ssh key creation (see path 2). The advisor did not retry it.
- The secret-exposure guard denied a `/proc/<pid>/environ` read for the Herdr server process. The advisor did not retry it, and the pane check does not need it.
- `analysis.strict-unparseable` denied a compound command that logged the zero-cost checks. The advisor ran the three commands one at a time.

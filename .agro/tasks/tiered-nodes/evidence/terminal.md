# P2-US-012 evidence: system zsh default in mifunetu

Date: 2026-12-14. Branch `feat/1757-tier-model`. Run from the worktree.

The default is `.devcontainer/mifunetu/zshrc`. The `mifunetu` stage copies it to
`/etc/zsh/mifunetu.zshrc` and appends `source /etc/zsh/mifunetu.zshrc` to the
Debian `/etc/zsh/zshrc`. zsh reads `/etc/zsh/zshrc` only in interactive shells and
before `~/.zshrc`, so a user `~/.zshrc` wins.

All output is piped through `cat -v`, so escape codes show as `^[[`.
`^M` is the carriage return of a `-t` terminal.

## Zero-cost checks before creation

```
$ docker images --filter reference='p2tm*'
IMAGE   ID             DISK USAGE   CONTENT SIZE   EXTRA
exit=0
$ docker ps -a --filter name=p2tm
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
exit=0
```

## Build

```
$ docker build --target mifunetu -t p2tm-012-mifunetu:local -f .devcontainer/Dockerfile .
...
Successfully built 68734d64aca2
Successfully tagged p2tm-012-mifunetu:local
exit=0
```

## Run 1: login shell with a terminal shows the colored prompt, colored ls, and the aliases

```
$ docker run --rm -t --name p2tm-012-term --hostname p2tm-012 p2tm-012-mifunetu:local zsh -lic 'print -rP -- "$PROMPT"; print -r -- "$PROMPT"; echo TERM=$TERM COLORTERM=$COLORTERM; alias ls grep; ls --color=auto /' | cat -v
name: p2tm-012^M
tier: sandbox^M
volume: unknown M-bM-^FM-^R /home/sandbox^M
next: npm i -g @mifune/agro^M
^[[1m^[[32msandbox@p2tm-012^[[39m^[[0m:^[[1m^[[34m~^[[39m^[[0m$ ^M
%B%F{green}%n@%m%f%b:%B%F{blue}%~%f%b$ ^M
TERM=xterm COLORTERM=truecolor^M
ls='ls --color=auto'^M
grep='grep --color=auto'^M
^[[0m^[[01;36mbin^[[0m   ^[[01;34mdev^[[0m  ^[[01;34mhome^[[0m  ^[[01;36mlib64^[[0m  ^[[01;34mmnt^[[0m  ^[[01;34mproc^[[0m  ^[[01;34mrun^[[0m   ^[[01;34msrv^[[0m  ^[[30;42mtmp^[[0m  ^[[01;34mvar^[[0m^M
^[[01;34mboot^[[0m  ^[[01;34metc^[[0m  ^[[01;36mlib^[[0m   ^[[01;34mmedia^[[0m  ^[[01;34mopt^[[0m  ^[[01;34mroot^[[0m  ^[[01;36msbin^[[0m  ^[[01;34msys^[[0m  ^[[01;34musr^[[0m^M
exit=0
```

Docker sets `TERM=xterm` with `-t`; the default keeps it. The empty
`/home/sandbox/.zshrc` triggers no zsh-newuser-install.

## Run 2: no terminal, TERM unset, the default sets TERM and COLORTERM and dircolors sets LS_COLORS

```
$ docker run --rm --name p2tm-012-term --hostname p2tm-012 p2tm-012-mifunetu:local zsh -lic 'echo TERM=$TERM COLORTERM=$COLORTERM; echo LS_COLORS_set=${+LS_COLORS}' | cat -v
name: p2tm-012
tier: sandbox
volume: unknown M-bM-^FM-^R /home/sandbox
next: npm i -g @mifune/agro
TERM=xterm-256color COLORTERM=truecolor
LS_COLORS_set=1
exit=0
```

## Run 3: the git branch in the prompt

```
$ docker run --rm -t --name p2tm-012-term --hostname p2tm-012 p2tm-012-mifunetu:local zsh -lic 'cd /tmp && git init -q -b demo-branch r && cd r && git -c user.name=t -c user.email=t@t commit -q --allow-empty -m x && vcs_info && print -rP -- "$PROMPT$RPROMPT"' | cat -v
name: p2tm-012^M
tier: sandbox^M
volume: unknown M-bM-^FM-^R /home/sandbox^M
next: npm i -g @mifune/agro^M
^[[1m^[[32msandbox@p2tm-012^[[39m^[[0m:^[[1m^[[34m/tmp/r^[[39m^[[0m$ (^[[33mdemo-branch^[[39m ^[[39m@5945cff^[[39m)^M
exit=0
```

## Run 4: a user ~/.zshrc overrides the default

```
$ docker run --rm -t --name p2tm-012-term --hostname p2tm-012 p2tm-012-mifunetu:local zsh -lc "echo \"PROMPT='user> '\" > ~/.zshrc && zsh -ic 'print -r -- \"\$PROMPT\"; print -rP -- \"\$PROMPT\"'" | cat -v
user> ^M
user> ^M
exit=0
```

## Run 5: a non-interactive shell prints no prompt and no newuser text

```
$ docker run --rm --name p2tm-012-term --hostname p2tm-012 p2tm-012-mifunetu:local zsh -c 'echo ok' | cat -v
ok
exit=0
```

## Run 6: a non-interactive shell does not load the default

The first attempt failed on a quoting error in the probe command (zsh read
`PROMPT=[]` as a glob): `zsh:1: no matches found: PROMPT=[]`, exit=1. Corrected run:

```
$ docker run --rm --name p2tm-012-term --hostname p2tm-012 p2tm-012-mifunetu:local zsh -c 'echo "PROMPT=[$PROMPT] ls_alias=${+aliases[ls]} vcs=${+functions[vcs_info]}"' | cat -v
PROMPT=[] ls_alias=0 vcs=0
exit=0
```

## Run 7: the wiring inside the image

```
$ docker run --rm --name p2tm-012-term p2tm-012-mifunetu:local sh -c 'tail -n 2 /etc/zsh/zshrc; ls -l /etc/zsh/mifunetu.zshrc; grep -ci agro /etc/zsh/mifunetu.zshrc'
fi
source /etc/zsh/mifunetu.zshrc
-rw-r--r-- 1 root root 946 Dec 14 10:43 /etc/zsh/mifunetu.zshrc
0
exit=1
```

`grep -c` exits 1 when it counts 0 matches: the default holds no agro string.

## Removal

Every run used `--rm`, so no container stayed.

```
$ docker ps -a --filter name=p2tm --format '{{.Names}}'
exit=0
$ docker rmi p2tm-012-mifunetu:local
Untagged: p2tm-012-mifunetu:local
Deleted: sha256:68734d64aca2250d3952229c84a955a35e4180587572b4d22f377679fa12baa4
...
exit=0
$ docker images --filter reference='p2tm*' --format '{{.Repository}}:{{.Tag}}'
exit=0
$ docker ps -a --filter name=p2tm --format '{{.Names}}'
exit=0
```

No p2tm container or image remains. The build cache and other images were not pruned.

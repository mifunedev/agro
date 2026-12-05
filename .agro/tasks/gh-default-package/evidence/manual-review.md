# gh host-mode manual review (US-004)

- Date: 2026-12-05T07:30:00Z
- Node: VM host with no AGRO sandbox; `agro tool` probes the host.
- agro CLI: `.agro/cli/dist/agro.js` built from commit `a2c27195`.
- Worktree: `/home/sandbox/.agro/workspaces/harness/.worktrees/feat/gh-default-package`
- HEAD (`git rev-parse --short HEAD`): `a2c27195`
- Rebuilt first with `agro run -- pnpm -C .agro/cli build` (exit 0, `dist/agro.js 449.4kb`).
- Rerun: repair round 1, after the merge of origin/development and two fixes.

## Host gh checksum before

```console
$ sha256sum /usr/bin/gh; echo "exit=$?"
d7c84653fee9e492ca7da25ba8619635e9d7b6d6d7ce3f1f0e0dea67bb61675c  /usr/bin/gh
exit=0
```

## Help text

```console
$ node .agro/cli/dist/agro.js tool --help | grep -n -- '--host'; echo "exit=$?"
46:For example, `agro tool install gh --host` installs `gh` on the host, also while a
61:  --host           Install on the host: always for gh, else only when no sandbox runs (install)
62:  --path <dir>     Harness root outside the registry; implies --host (install)
exit=0
```

## Real home, read-only

```console
$ node .agro/cli/dist/agro.js tool list; echo "exit=$?"
TOOL           KIND                INSTALLED
agent-browser  installable         no
herdr          installable         yes
cloudflared    installable         no
docker-cli     system              yes
gh             installable         yes
tailscale      installable         yes
code-server    installable         no
ffmpeg         installable         no
docker-engine  installable (root)  no
desktop        installable (root)  no
aws            installable         no
gws            installable         no

(root) installs on the host as root through `sudo -n`.

INSTALLED reports the host prefix /home/sandbox/.local — the sandbox is not running.
exit=0
```

```console
$ node .agro/cli/dist/agro.js tool status gh; echo "exit=$?"
TOOL  KIND         INSTALLED
gh    installable  yes

INSTALLED reports the host prefix /home/sandbox/.local — the sandbox is not running.

gh — GitHub CLI
  version:    gh version 2.106.1 (2026-12-04)
  installable: yes
  on the host: yes
  see https://github.com/mifunedev/agro/blob/main/docs/installation.md
exit=0
```

```console
$ node .agro/cli/dist/agro.js tool status gh --json; echo "exit=$?"
{
  "id": "gh",
  "title": "GitHub CLI",
  "binary": "gh",
  "kind": "installable",
  "installed": true,
  "version": "gh version 2.106.1 (2026-12-04)",
  "installable": true,
  "hostCapable": true,
  "hostRoot": false,
  "location": "host",
  "docs": "https://github.com/mifunedev/agro/blob/main/docs/installation.md"
}
exit=0
```

## Temp home and gh-free PATH

```console
$ T=$(mktemp -d /tmp/claude-1001/s/741805313745/scratchpad/gh-review.XXXXXX) && mkdir -p "$T/home" "$T/shim" && echo "T=$T"; echo "exit=$?"
T=/tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai
exit=0
```

```console
$ for f in /usr/local/bin/* /usr/bin/*; do n=$(basename "$f"); [ "$n" = gh ] && continue; [ -f "$f" ] && [ -x "$f" ] && [ ! -e "$T/shim/$n" ] && ln -s "$f" "$T/shim/$n"; done; ls "$T/shim" | wc -l; echo "exit=$?"
1424
exit=0
```

```console
$ PATH=$T/shim command -v gh; echo "exit=$?"
exit=1
```

```console
$ PATH=$T/shim command -v node git tar; echo "exit=$?"
/tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/shim/node
/tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/shim/git
/tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/shim/tar
exit=0
```

```console
$ free -m; echo "exit=$?"
               total        used        free      shared  buff/cache   available
Mem:            3819        1600        1447          21        1079        2219
Swap:              0           0           0
exit=0
```

## Install, repeat install, status

```console
$ HOME=$T/home PATH=$T/shim node .agro/cli/dist/agro.js tool install gh --path /home/sandbox/.agro/workspaces/harness/.worktrees/feat/gh-default-package; echo "exit=$?"
host workspace /home/sandbox/.agro/workspaces/harness/.worktrees/feat/gh-default-package
installing GitHub CLI on the host…
/tmp/tmp.wPy6QCic9T/gh.tar.gz: OK
gh: installed at /tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/home/.local — see https://github.com/mifunedev/agro/blob/main/docs/installation.md
Add this line to your shell profile: export PATH="/tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/home/.local/bin:$PATH"
Run gh from the AGRO workspace: cd /home/sandbox/.agro/workspaces/harness/.worktrees/feat/gh-default-package
exit=0
```

```console
$ ls -la $T/home/.local/bin; echo "exit=$?"
total 40648
drwxr-xr-x 2 sandbox sandbox     4096 Dec  5 07:30 .
drwxr-xr-x 4 sandbox sandbox     4096 Dec  5 07:30 ..
-rwxr-xr-x 1 sandbox sandbox 41611424 Dec  5 07:30 gh
exit=0
```

```console
$ jq .hostTools $T/home/.agro/config.json; echo "exit=$?"
{
  "gh": {
    "prefix": "/tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/home/.local",
    "binary": "gh",
    "binPath": "/tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/home/.local/bin",
    "installedAt": "2026-12-05T07:30:09.471Z",
    "workspaceRoot": "/home/sandbox/.agro/workspaces/harness/.worktrees/feat/gh-default-package"
  }
}
exit=0
```

```console
$ HOME=$T/home PATH=$T/shim $T/home/.local/bin/gh --version; echo "exit=$?"
gh version 2.106.1 (2026-12-04)
https://github.com/cli/cli/releases/tag/v2.106.1
exit=0
```

```console
$ HOME=$T/home PATH=$T/shim node .agro/cli/dist/agro.js tool install gh --path /home/sandbox/.agro/workspaces/harness/.worktrees/feat/gh-default-package; echo "exit=$?"
host workspace /home/sandbox/.agro/workspaces/harness/.worktrees/feat/gh-default-package
gh: already installed (gh)
exit=0
```

```console
$ HOME=$T/home PATH=$T/shim node .agro/cli/dist/agro.js tool status gh; echo "exit=$?"
TOOL  KIND         INSTALLED
gh    installable  yes

INSTALLED reports the host prefix /tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/home/.local — the sandbox is not running.

gh — GitHub CLI
  version:    gh version 2.106.1 (2026-12-04)
  installable: yes
  on the host: yes
  see https://github.com/mifunedev/agro/blob/main/docs/installation.md
exit=0
```

## Uninstall and repeat uninstall

```console
$ HOME=$T/home PATH=$T/shim node .agro/cli/dist/agro.js tool uninstall gh; echo "exit=$?"
removing GitHub CLI from /tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/home/.local…
gh: removed from /tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/home/.local
gh: cleared the host install record
exit=0
```

```console
$ ls -la $T/home/.local/bin; echo "exit=$?"
total 8
drwxr-xr-x 2 sandbox sandbox 4096 Dec  5 07:30 .
drwxr-xr-x 4 sandbox sandbox 4096 Dec  5 07:30 ..
exit=0
```

```console
$ jq .hostTools $T/home/.agro/config.json; echo "exit=$?"
{}
exit=0
```

```console
$ HOME=$T/home PATH=$T/shim node .agro/cli/dist/agro.js tool uninstall gh; echo "exit=$?"
agro tool: no record of installing gh on this host.
Removing it could delete a tool you installed yourself. Re-run with `--force` to remove it from /tmp/claude-1001/s/741805313745/scratchpad/gh-review.BEa0ai/home/.local.
exit=1
```

## Host gh checksum after

```console
$ sha256sum /usr/bin/gh; echo "exit=$?"
d7c84653fee9e492ca7da25ba8619635e9d7b6d6d7ce3f1f0e0dea67bb61675c  /usr/bin/gh
exit=0
```

## Cleanup

```console
$ rm -rf "$T"; test ! -e "$T"; echo "exit=$?"
exit=0
```


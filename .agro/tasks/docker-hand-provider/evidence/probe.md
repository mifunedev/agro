# US-001 probe: sshd and sibling reach in a capped mifunetu container

Host: the brain sandbox container `agro-sbx-local` on this Docker host, 2026-12-01.
`S` is a new temp directory: `S=/tmp/claude-1000/-home-sandbox-harness/96009caa-22b6-423e-9df8-3654c7143e87/scratchpad/probe`.
The probe never read `~/.ssh` or `~/.docker/config.json`. The image was already present; no pull ran.

## 1. Throwaway key, brain network, image

```sh
mkdir -p $S && ssh-keygen -t ed25519 -N '' -f $S/key -C agro-hand-probe >/dev/null
```

```
exit=0
```

```sh
docker inspect --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' $(hostname)
```

```
agro-sbx-local_default
exit=0
```

```sh
docker image inspect --format '{{.Id}}' ghcr.io/mifunedev/mifunetu:0.41.1
```

```
sha256:dbf478c914731445f198f3ee91837a9bdd18c503016f2f2eb4f1be121d1e1d17
exit=0
```

## 2. Start the capped container with sshd

The public key reaches the container through the env var `AGRO_HAND_PUBKEY`. The start command writes `authorized_keys` and the sshd drop-in, then execs sshd.

```sh
docker volume create --label agro.hand.probe=1 agro-hand-probe
```

```
agro-hand-probe
exit=0
```

```sh
docker run -d --name agro-hand-probe --label agro.hand.probe=1 --network agro-sbx-local_default \
  --user root --init --memory 4g --memory-swap 4g --cpus 2 --pids-limit 1024 --oom-score-adj 1000 \
  -v agro-hand-probe:/home/sandbox \
  -e AGRO_HAND_PUBKEY="$(cat $S/key.pub)" \
  --entrypoint sh ghcr.io/mifunedev/mifunetu:0.41.1 -c 'install -d -m 700 -o 1000 -g 1000 /home/sandbox/.ssh && printf "%s\n" "$AGRO_HAND_PUBKEY" > /home/sandbox/.ssh/authorized_keys && chown 1000:1000 /home/sandbox/.ssh/authorized_keys && chmod 600 /home/sandbox/.ssh/authorized_keys && mkdir -p /etc/ssh/sshd_config.d && printf "PermitRootLogin no\nPubkeyAuthentication yes\nPasswordAuthentication no\n" > /etc/ssh/sshd_config.d/agro.conf && mkdir -p /run/sshd && ssh-keygen -A && exec /usr/sbin/sshd -D -e'
```

```
ce4d324df22421cc9a855ab245be2cae70c18ceccd3f5f65c6182b1d793dc308
exit=0
```

```sh
docker ps --filter name=agro-hand-probe --format '{{.Names}} {{.Status}}'; docker logs agro-hand-probe 2>&1 | tail -5
```

```
agro-hand-probe Up 3 seconds
ssh-keygen: generating new host keys: RSA ECDSA ED25519
Server listening on 0.0.0.0 port 22.
Server listening on :: port 22.
```

```sh
docker inspect --format '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NanoCpus}} {{.HostConfig.PidsLimit}} {{.HostConfig.OomScoreAdj}} {{.HostConfig.Init}} {{.Config.User}}' agro-hand-probe
```

```
4294967296 4294967296 2000000000 1024 1000 true root
exit=0
```

## 3. Brain reaches the sibling over SSH by container name

```sh
ssh -i $S/key -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=$S/known_hosts -o BatchMode=yes sandbox@agro-hand-probe bash -lc "'id -u; echo \$HOME; command -v npm'"
```

```
Warning: Permanently added 'agro-hand-probe' (ED25519) to the list of known hosts.
1000
/home/sandbox
/usr/local/bin/npm
exit=0
```

```sh
ssh -i $S/key -o UserKnownHostsFile=$S/known_hosts -o BatchMode=yes sandbox@agro-hand-probe 'ls -A ~; stat -c "%a %u %n" ~/.ssh ~/.ssh/authorized_keys; npm config get prefix'
```

```
.bash_logout
.bashrc
.cache
.profile
.ssh
.zshrc
700 1000 /home/sandbox/.ssh
600 1000 /home/sandbox/.ssh/authorized_keys
/usr/local
exit=0
```

## 4. Install agro over SSH

First attempt, the literal command from the PRD:

```sh
time ssh -i $S/key -o UserKnownHostsFile=$S/known_hosts -o BatchMode=yes sandbox@agro-hand-probe bash -lc "'npm i -g @mifune/agro@0.41.1 && agro --version'"
```

```
npm error code EACCES
npm error syscall mkdir
npm error path /usr/local/lib/node_modules/@mifune
npm error Error: EACCES: permission denied, mkdir '/usr/local/lib/node_modules/@mifune'
...
ssh ... 0.772 total
exit=243
```

Cause: sshd does not pass the image `ENV` (`NPM_CONFIG_PREFIX`, `NPM_USER_PREFIX`, `PATH`) to the session, so npm falls back to the root-owned `/usr/local` prefix.

```sh
ssh -i $S/key -o UserKnownHostsFile=$S/known_hosts -o BatchMode=yes sandbox@agro-hand-probe 'grep -nE "NPM|PATH" ~/.profile ~/.bashrc; echo PATH=$PATH; echo NPM_CONFIG_PREFIX=$NPM_CONFIG_PREFIX'
```

```
/home/sandbox/.profile:19:# set PATH so it includes user's private bin if it exists
/home/sandbox/.profile:21:    PATH="$HOME/bin:$PATH"
/home/sandbox/.profile:24:# set PATH so it includes user's private bin if it exists
/home/sandbox/.profile:26:    PATH="$HOME/.local/bin:$PATH"
PATH=/usr/local/bin:/usr/bin:/bin:/usr/games
NPM_CONFIG_PREFIX=
exit=0
```

Second attempt with an explicit user prefix:

```sh
time ssh -i $S/key -o UserKnownHostsFile=$S/known_hosts -o BatchMode=yes sandbox@agro-hand-probe bash -lc "'NPM_CONFIG_PREFIX=\$HOME/.local npm i -g @mifune/agro@0.41.1 && agro --version'"
```

```
added 1 package in 516ms
0.41.1
ssh ... 0.685 total
exit=0
```

```sh
ssh -i $S/key -o UserKnownHostsFile=$S/known_hosts -o BatchMode=yes sandbox@agro-hand-probe 'ls -la /usr/local/bin/agro ~/.local/bin/agro; readlink -f ~/.local/bin/agro; ~/.local/bin/agro --version; echo nonlogin=$(command -v agro)'
```

```
ls: cannot access '/usr/local/bin/agro': No such file or directory
lrwxrwxrwx 1 sandbox sandbox 45 Dec  1 12:45 /home/sandbox/.local/bin/agro -> ../lib/node_modules/@mifune/agro/dist/agro.js
/home/sandbox/.local/lib/node_modules/@mifune/agro/dist/agro.js
0.41.1
nonlogin=
exit=0
```

```sh
ssh -i $S/key -o UserKnownHostsFile=$S/known_hosts -o BatchMode=yes sandbox@agro-hand-probe bash -lc "'command -v agro; agro --version'"
```

```
/home/sandbox/.local/bin/agro
0.41.1
exit=0
```

```sh
ssh -i $S/key -o UserKnownHostsFile=$S/known_hosts -o BatchMode=yes sandbox@agro-hand-probe 'grep -rn "local/bin\|NPM" /etc/profile /etc/profile.d /etc/bash.bashrc /etc/environment 2>/dev/null; cat /etc/profile.d/mifunetu-path.sh'
```

```
/etc/profile:5:  PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
/etc/profile:7:  PATH="/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games"
/etc/profile.d/mifunetu-path.sh:2:  for mifunetu_dir in /home/sandbox/.local/share/pnpm /home/sandbox/.local/bin; do
if [ "$(id -un)" = sandbox ]; then
  for mifunetu_dir in /home/sandbox/.local/share/pnpm /home/sandbox/.local/bin; do
    case ":$PATH:" in *":$mifunetu_dir:"*) ;; *) PATH="$mifunetu_dir:$PATH" ;; esac
  done
  unset mifunetu_dir
  export PATH
fi
exit=0
```

## 5. Volume persistence and teardown

```sh
docker rm -f agro-hand-probe
```

```
agro-hand-probe
exit=0
```

```sh
docker run --rm --label agro.hand.probe=1 --user 1000 -v agro-hand-probe:/home/sandbox --entrypoint sh ghcr.io/mifunedev/mifunetu:0.41.1 -c 'readlink ~/.local/bin/agro; ~/.local/bin/agro --version; stat -c "%a %u %n" ~/.ssh/authorized_keys'
```

```
../lib/node_modules/@mifune/agro/dist/agro.js
0.41.1
600 1000 /home/sandbox/.ssh/authorized_keys
exit=0
```

```sh
docker volume rm agro-hand-probe
```

```
agro-hand-probe
exit=0
```

```sh
docker ps -a --filter label=agro.hand.probe=1 -q; docker volume ls --filter label=agro.hand.probe=1 -q; rm -rf $S
```

```
exit=0
```

Both listings printed nothing.

## Findings

- The brain network is `agro-sbx-local_default`. A sibling on that network resolves by container name from the brain, and SSH on port 22 works with no published port.
- `--user root --init` with `sh -c '... && exec /usr/sbin/sshd -D -e'` as `--entrypoint sh` runs sshd in the foreground. All caps apply as requested (memory 4294967296, swap 4294967296, NanoCpus 2000000000, pids 1024, oom 1000, init true).
- Passing the public key in an env var (`AGRO_HAND_PUBKEY`) that the start command writes to `authorized_keys` works. It reruns on every container start, so `docker start` rewrites the key. The env var stays visible in the container config; it holds only a public key.
- The sshd drop-in `/etc/ssh/sshd_config.d/agro.conf` with `PermitRootLogin no` and `PasswordAuthentication no` loads with no error, and pubkey login as `sandbox` succeeds.
- sshd sessions do not inherit the image `ENV`. `NPM_CONFIG_PREFIX` is empty over SSH, so plain `npm i -g` fails with EACCES on `/usr/local`. The provider must install with `NPM_CONFIG_PREFIX=$HOME/.local` (or `--prefix ~/.local`).
- `agro` lands at `/home/sandbox/.local/bin/agro`. A login shell (`bash -lc`) finds it through `/etc/profile.d/mifunetu-path.sh`, which adds `~/.local/bin` unconditionally for user `sandbox`. A plain non-login SSH command does not find it (`PATH=/usr/local/bin:/usr/bin:/bin:/usr/games`). `remoteCommand` must keep `bash -lc`.
- An empty named volume mounted at `/home/sandbox` receives the image's home contents on first mount (`.bashrc`, `.profile`, `.zshrc`, `.cache`).
- The npm install and the `authorized_keys` file persist in the volume after `docker rm -f` of the container.
- The agro install took about 0.7 s wall time (`added 1 package in 516ms`) into a fresh volume with no npm cache. The package has no dependencies.

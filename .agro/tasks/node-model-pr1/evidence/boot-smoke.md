# US-002 boot smoke

Docker server 29.9.3, image `ghcr.io/mifunedev/agro:0.42.0` (local, pull policy `missing`),
compose file `.devcontainer/docker-compose.image-only.yml`, project and container name
`agrotest-boot`. No host path and no existing volume was mounted.

Compose wrapper passed as `BOOT_SMOKE_COMPOSE`:

```bash
#!/usr/bin/env bash
set -euo pipefail
exec env -u GH_TOKEN \
  SANDBOX_NAME=agrotest-boot \
  AGRO_SANDBOX_IMAGE=ghcr.io/mifunedev/agro:0.42.0 \
  AGRO_PULL_POLICY=missing \
  docker compose --project-name agrotest-boot \
  -f /home/sandbox/harness/.worktrees/feat/1710-node-identity/.devcontainer/docker-compose.image-only.yml "$@"
```

## Before

```text
$ docker ps -a --filter name=agrotest-
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
$ docker volume ls --filter name=agrotest-
DRIVER    VOLUME NAME
$ docker network ls --filter name=agrotest-
NETWORK ID   NAME      DRIVER    SCOPE
```

## Run

```text
$ BOOT_SMOKE_COMPOSE=<scratchpad>/agrotest-compose.sh BOOT_SMOKE_UP_ARGS="up -d" BOOT_SMOKE_TIMEOUT_SECONDS=540 bash .agro/scripts/sandbox-boot-smoke.sh
 Network agrotest-boot_default Creating 
 Volume agrotest-boot_workspace Creating 
 Volume agrotest-boot_workspace Created 
 Network agrotest-boot_default Created 
 Container agrotest-boot Creating 
 Container agrotest-boot Created 
 Container agrotest-boot Starting 
 Container agrotest-boot Started 
sandbox boot smoke: hostname agrotest-boot equals the container name
sandbox boot smoke: sandbox user, bind mount, and sandbox-created files all resolve to 1000:1000
sandbox boot smoke: claude not installed at boot (claude absent from /home/sandbox/.local)
sandbox boot smoke: codex not installed at boot (codex absent from /home/sandbox/.local)
sandbox boot smoke: pi not installed at boot (pi absent from /home/sandbox/.local)
sandbox boot smoke: roder not installed at boot (roder absent from /home/sandbox/.local)
sandbox boot smoke: opencode not installed at boot (opencode absent from /home/sandbox/.local)
sandbox boot smoke: openclaw not installed at boot (openclaw absent from /home/sandbox/.local)
sandbox boot smoke: grok not installed at boot (grok absent from /home/sandbox/.local)
sandbox boot smoke: hermes not installed at boot (hermes absent from /home/sandbox/.local)
sandbox boot smoke: muse not installed at boot (muse absent from /home/sandbox/.local)
sandbox boot smoke: antigravity not installed at boot (agy absent from /home/sandbox/.local)
sandbox boot smoke: fx not installed at boot (fx absent from /home/sandbox/.local)
sandbox boot smoke: prime-agent not installed at boot (prime-agent absent from /home/sandbox/.local)
sandbox boot smoke: agent-browser not installed at boot (agent-browser absent from /home/sandbox/.local)
sandbox boot smoke: herdr not installed at boot (herdr absent from /home/sandbox/.local)
sandbox boot smoke: cloudflared not installed at boot (cloudflared absent from /home/sandbox/.local)
sandbox boot smoke: microsandbox not installed at boot (msb absent from /home/sandbox/.local)
sandbox boot smoke: tailscale not installed at boot (tailscale absent from /home/sandbox/.local)
sandbox boot smoke: code-server not installed at boot (code-server absent from /home/sandbox/.local)
sandbox boot smoke: ffmpeg not installed at boot (ffmpeg absent from /home/sandbox/.local)
sandbox boot smoke: docker-engine not installed at boot (docker absent from /home/sandbox/.local)
sandbox boot smoke: desktop not installed at boot (xrdp absent from /home/sandbox/.local)
sandbox boot smoke: aws not installed at boot (aws absent from /home/sandbox/.local)
sandbox boot smoke: gws not installed at boot (gws absent from /home/sandbox/.local)
sandbox boot smoke: Compose init (docker-init) is PID 1 and the bootstrap readiness file exists
sandbox boot smoke ok: sandbox (03197014e45f11be6fb6de488fbe89f0e7149b563ad7226081f36ffea4591490) passed bash /home/sandbox/harness/.agro/scripts/sandbox-healthcheck.sh, hostname equals container name, Compose init PID 1 with bootstrap readiness, Herdr runtime, bind-ownership, and installed no harness or tool at boot
exit=0
```

The image-only compose file has no checkout bind mount. The bind-ownership line checks
`/home/sandbox/harness` inside the `agrotest-boot_workspace` volume.

## After

```text
$ docker ps -a --filter name=agrotest-
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
$ docker volume ls --filter name=agrotest-
DRIVER    VOLUME NAME
$ docker network ls --filter name=agrotest-
NETWORK ID   NAME      DRIVER    SCOPE
```

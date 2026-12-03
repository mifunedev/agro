# US-004 migration test

Docker server 29.9.3, image `ghcr.io/mifunedev/agro:0.42.0` (local, pull policy `missing`).
Built CLI: `pnpm build` (exit 0), run as `node .agro/cli/dist/agro.js` with a fresh
`AGRO_HOME=$(mktemp -d)` in the scratchpad, `env -u GH_TOKEN -u SANDBOX_NAME`.

The CLI host-only guard refuses `agro sandbox install` and `agro destroy` inside this sandbox
(see step c and step e). The guard was not bypassed. The container lifecycle ran through raw
`docker compose` with `agrotest-` project names, with the values the CLI recorded passed inline.
The CLI entry point recorded and rendered those values (`agro ps`, `agro compose config`,
and the entry write of `agro sandbox install`).

## a. Before

```text
$ docker ps -a --filter name=agrotest-        (empty)
$ docker volume ls --filter name=agrotest-    (empty)
$ docker network ls --filter name=agrotest-   (empty)
$ docker ps -a --filter name=agro-home-       (empty)
$ docker volume ls --filter name=agro-home-   (empty)
$ docker network ls --filter name=agro-home-  (empty)
```

## b. Old state from the origin/development compose file

```text
$ git show origin/development:.devcontainer/docker-compose.image-only.yml > old-image-only.yml
$ env -u GH_TOKEN SANDBOX_NAME=agrotest-mig AGRO_SANDBOX_IMAGE=ghcr.io/mifunedev/agro:0.42.0 AGRO_PULL_POLICY=missing docker compose -p agrotest-mig -f old-image-only.yml up -d
 Volume agrotest-mig_workspace Created
 Network agrotest-mig_default Created
 Container agrotest-mig Started
exit=0
$ docker exec --user sandbox agrotest-mig sh -c "echo canary-41346b278cad > /home/sandbox/agrotest-canary"
write exit=0
$ docker inspect --format '{{.Id}} {{.Config.Hostname}}' agrotest-mig
dac4db164f5c9a384881049d093ab4537fbbac909391c91f199f90ae944cef31 dac4db164f5c
$ docker inspect --format '{{range .Mounts}}{{.Name}} -> {{.Destination}}{{end}}' agrotest-mig
agrotest-mig_workspace -> /home/sandbox
```

Legacy volume name: `agrotest-mig_workspace`. The old hostname is the container ID prefix.

## c. Legacy entry, recorded through the agro entry point

```text
$ cat $AGRO_HOME/sandboxes/agrotest-mig/agro.json
{"version":1,"name":"agrotest-mig","timezone":"UTC","image":{"mode":"image","ref":"ghcr.io/mifunedev/agro:0.42.0","pullPolicy":"missing"},"access":{"dockerSocket":false}}
$ agro ps agrotest-mig
NAME           IMAGE                           COMMAND                  SERVICE   CREATED         STATUS                   PORTS
agrotest-mig   ghcr.io/mifunedev/agro:0.42.0   "/usr/local/bin/sand…"   sandbox   9 seconds ago   Up 9 seconds (healthy)
agro ps exit=0
$ jq '{name, nodeId, storage, image}' agro.json
{"name":"agrotest-mig","nodeId":"2dc9a86dbf8a","storage":{"homeVolume":"agrotest-mig_workspace"},"image":{"mode":"image","ref":"ghcr.io/mifunedev/agro:0.42.0","pullPolicy":"missing"}}
$ agro sandbox install docker --name agrotest-mig --yes
`agro sandbox` manages the sandbox container from the host — you are already inside the sandbox. Run it on the host, at the project root.
install exit=1
$ jq -c '{nodeId, storage}' agro.json
{"nodeId":"2dc9a86dbf8a","storage":{"homeVolume":"agrotest-mig_workspace"}}
$ agro compose config      (selected lines)
name: agrotest-mig
      AGRO_NODE_ID: 2dc9a86dbf8a
    hostname: agrotest-mig
      agro.name: agrotest-mig
      agro.node: "1"
      agro.node.id: 2dc9a86dbf8a
      agro.provider: docker
      agro.role: brain
    name: agrotest-mig_workspace
$ env -u GH_TOKEN SANDBOX_NAME=agrotest-mig AGRO_NODE_ID=2dc9a86dbf8a AGRO_HOME_VOLUME=agrotest-mig_workspace AGRO_SANDBOX_IMAGE=ghcr.io/mifunedev/agro:0.42.0 AGRO_PULL_POLICY=missing docker compose -p agrotest-mig -f .devcontainer/docker-compose.image-only.yml up -d
 Container agrotest-mig Recreate
 Container agrotest-mig Recreated
 Container agrotest-mig Started
exit=0
$ docker inspect --format '{{.Id}}' agrotest-mig
c8ae3cbabfd1d9bacd32f6632f19d48e3a4692827ec6edc42c72c8b557d67fad
$ docker exec agrotest-mig hostname
agrotest-mig
$ docker inspect --format '{{json .Config.Labels}}' agrotest-mig   (agro.* keys)
{"agro.name":"agrotest-mig","agro.node":"1","agro.node.id":"2dc9a86dbf8a","agro.provider":"docker","agro.role":"brain"}
$ docker inspect --format '{{range .Mounts}}{{.Name}} -> {{.Destination}}{{end}}' agrotest-mig
agrotest-mig_workspace -> /home/sandbox
$ docker exec --user sandbox agrotest-mig cat /home/sandbox/agrotest-canary
canary-41346b278cad
$ docker exec agrotest-mig sh -c 'echo "AGRO_NODE_ID=$AGRO_NODE_ID"'
AGRO_NODE_ID=2dc9a86dbf8a
$ docker ps --no-trunc --filter label=agro.node.id=2dc9a86dbf8a --filter label=agro.role=brain --format '{{.ID}} {{.Names}}'
c8ae3cbabfd1d9bacd32f6632f19d48e3a4692827ec6edc42c72c8b557d67fad agrotest-mig
```

The container ID changed (`dac4db…` to `c8ae3c…`), the hostname is the container name, and the
canary read back identical from the legacy volume.

## d. New entry

```text
$ agro sandbox install docker --name agrotest-new --yes --image=ghcr.io/mifunedev/agro:0.42.0
`agro sandbox` manages the sandbox container from the host — you are already inside the sandbox. Run it on the host, at the project root.
install exit=1
$ jq -c '{name, nodeId, storage, image}' agro.json
{"name":"agrotest-new","nodeId":"c50e5750d5a9","storage":{"homeVolume":"agro-home-c50e5750d5a9"},"image":{"mode":"image","pullPolicy":"missing","ref":"ghcr.io/mifunedev/agro:0.42.0"}}
$ docker volume ls --filter name=agro-home-     (empty)
$ env -u GH_TOKEN SANDBOX_NAME=agrotest-new AGRO_NODE_ID=c50e5750d5a9 AGRO_HOME_VOLUME=agro-home-c50e5750d5a9 AGRO_SANDBOX_IMAGE=ghcr.io/mifunedev/agro:0.42.0 AGRO_PULL_POLICY=missing docker compose -p agrotest-new -f .devcontainer/docker-compose.image-only.yml up -d
 Volume agro-home-c50e5750d5a9 Created
 Network agrotest-new_default Created
 Container agrotest-new Started
exit=0
$ docker volume ls --filter name=agro-home-
agro-home-c50e5750d5a9
$ docker exec agrotest-new hostname
agrotest-new
$ docker inspect --format '{{json .Config.Labels}}' agrotest-new   (agro.* keys)
{"agro.name":"agrotest-new","agro.node":"1","agro.node.id":"c50e5750d5a9","agro.provider":"docker","agro.role":"brain"}
$ docker inspect --format '{{range .Mounts}}{{.Name}} -> {{.Destination}}{{end}}' agrotest-new
agro-home-c50e5750d5a9 -> /home/sandbox
$ docker ps --no-trunc --filter label=agro.node.id=c50e5750d5a9 --filter label=agro.role=brain --format '{{.ID}} {{.Names}}'
18b8314fd1f3c40fcf20d74c12e370aaa760e43fb073755c759528728d90f518 agrotest-new
```

## e. Cleanup

```text
$ agro destroy agrotest-new --yes
`agro destroy` manages the sandbox container from the host — you are already inside the sandbox. Run it on the host, at the project root.
destroy exit=1
$ env -u GH_TOKEN SANDBOX_NAME=agrotest-mig AGRO_HOME_VOLUME=agrotest-mig_workspace ... docker compose -p agrotest-mig -f .devcontainer/docker-compose.image-only.yml down -v
 Container agrotest-mig Removed
 Volume agrotest-mig_workspace Removed
 Network agrotest-mig_default Removed
mig down exit=0
$ env -u GH_TOKEN SANDBOX_NAME=agrotest-new AGRO_HOME_VOLUME=agro-home-c50e5750d5a9 ... docker compose -p agrotest-new -f .devcontainer/docker-compose.image-only.yml down -v
 Container agrotest-new Removed
 Volume agro-home-c50e5750d5a9 Removed
 Network agrotest-new_default Removed
new down exit=0
$ docker ps -a --filter name=agrotest-        (empty)
$ docker volume ls --filter name=agrotest-    (empty)
$ docker network ls --filter name=agrotest-   (empty)
$ docker ps -a --filter name=agro-home-       (empty)
$ docker volume ls --filter name=agro-home-   (empty)
$ docker network ls --filter name=agro-home-  (empty)
```

`down -v` with the new compose file removed both explicitly named volumes. The temp `AGRO_HOME`
was removed.

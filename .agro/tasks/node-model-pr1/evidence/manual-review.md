# Manual review: US-001 to US-004 through the agro entry point

Built CLI (`pnpm build`, exit 0) run as `agro` = `node .agro/cli/dist/agro.js`, with a fresh
`AGRO_HOME=$(mktemp -d)` and `env -u GH_TOKEN -u SANDBOX_NAME`. This session runs inside an AGRO
sandbox with the Docker socket mounted, so the CLI host-only guard refuses `agro sandbox install`
after it writes the entry, and refuses `agro destroy`. The guard was not bypassed; the container
steps are in `migration.md`.

## US-001: one RFC 1123 name rule

```text
$ agro sandbox install docker --name Bad_Name --yes
agro sandbox install: invalid sandbox name "Bad_Name" — use 1-63 lowercase letters, digits and dashes, starting and ending with a letter or digit
exit=1
$ agro sandbox install docker --name trailing- --yes
agro sandbox install: invalid sandbox name "trailing-" — use 1-63 lowercase letters, digits and dashes, starting and ending with a letter or digit
exit=1
$ agro hands create --provider docker --name Bad_Name
agro hands create: --name must make agro-hand-<name> 1-63 lowercase letters, digits and dashes, and the name must start and end with a letter or digit
exit=1
$ agro hands create --provider docker --name aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa   (54 characters, container name 64)
agro hands create: --name must make agro-hand-<name> 1-63 lowercase letters, digits and dashes, and the name must start and end with a letter or digit
exit=1
$ ls $AGRO_HOME/sandboxes
agrotest-mig
agrotest-new
```

No entry exists for an invalid name (the two entries are the migration entries).

## US-002: hostname equals container name

```text
$ docker exec agrotest-mig hostname
agrotest-mig
$ docker exec agrotest-new hostname
agrotest-new
```

Before the migration, the container from the origin/development compose file had the hostname
`dac4db164f5c` (its container ID prefix). The boot smoke transcript is in `boot-smoke.md`.

## US-003: brain self-discovery by AGRO_NODE_ID

```text
$ agro ps agrotest-mig      (legacy entry without nodeId)
agro ps exit=0
$ jq -c '{nodeId}' agrotest-mig/agro.json
{"nodeId":"2dc9a86dbf8a"}
$ docker inspect --format '{{json .Config.Labels}}' agrotest-mig   (agro.* keys)
{"agro.name":"agrotest-mig","agro.node":"1","agro.node.id":"2dc9a86dbf8a","agro.provider":"docker","agro.role":"brain"}
$ docker ps --no-trunc --filter label=agro.node.id=c50e5750d5a9 --filter label=agro.role=brain --format '{{.ID}} {{.Names}}'
18b8314fd1f3c40fcf20d74c12e370aaa760e43fb073755c759528728d90f518 agrotest-new
$ env -u AGRO_NODE_ID agro hands list --provider docker     (this brain predates the change)
agro hands list: this brain runs in a container without AGRO_NODE_ID; recreate the brain with the current agro: run agro sandbox install docker --name <name> on the host
exit=1
```

## US-004: explicit agro-home-<id> volume with a legacy record

```text
$ jq -c '{storage}' agrotest-mig/agro.json      (after agro ps on the legacy entry)
{"storage":{"homeVolume":"agrotest-mig_workspace"}}
$ agro sandbox install docker --name agrotest-new --yes --image=ghcr.io/mifunedev/agro:0.42.0
install exit=1   (host-only guard, after the entry write)
$ jq -c '{nodeId, storage}' agrotest-new/agro.json
{"nodeId":"c50e5750d5a9","storage":{"homeVolume":"agro-home-c50e5750d5a9"}}
$ agro destroy agrotest-new --yes
`agro destroy` manages the sandbox container from the host — you are already inside the sandbox. Run it on the host, at the project root.
destroy exit=1
```

The canary survived the recreate on the legacy volume, and the new entry created exactly
`agro-home-c50e5750d5a9`. See `migration.md`.

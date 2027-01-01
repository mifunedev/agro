---
title: "Runtimes Overview"
---

# Runtimes Overview

A **runtime** is the isolation boundary that the sandbox runs on. A **harness**
is an agent CLI that runs inside the sandbox. `agro node` creates the nodes on
the runtime. [`agro harness`](../harnesses/overview.md) owns the harness catalog.

AGRO runs on a Docker container. Docker is the only provisionable runtime.

## The commands

Run these commands on the host:

```bash
agro node create --provider docker --profile brain   # create a brain on the Docker runtime
agro node list                                       # every node
```

See [The sandbox images](../deployment-prebuilt-image.md) and
[Lifecycle commands → Removed verbs](../lifecycle-commands.md#removed-verbs).
To move a registry sandbox to a node, follow
[Move a legacy sandbox to an agro node](../node-migration.md).

## The Docker daemon

The Docker daemon runs on the machine that holds the `agro` binary, not inside
the sandbox. The sandbox does not mount the host Docker socket
(`/var/run/docker.sock`) by default.

> **Warning.** A mounted socket gives the sandbox host root.
> `agro node create` mounts the socket only with `--profile brain`.
> `agro node recreate <hand> --profile brain` graduates a hand to a brain
> and also mounts the socket. A registry
> entry records the choice in `access.dockerSocket` in its `agro.json`. The
> default is no socket. See [Security considerations](../security-considerations.md).

## The catalog

| Runtime | Isolation | State | Entry point |
|---|---|---|---|
| [Docker container](#the-docker-daemon) | shared host kernel, namespaces and cgroups | provisionable | `agro node create --provider docker` |

A registry entry does not record a runtime. The `runtime` field in
`agro.json` is a legacy field, and its only accepted value is `docker`. See
[Configuration → Identity](../configuration.md#identity).

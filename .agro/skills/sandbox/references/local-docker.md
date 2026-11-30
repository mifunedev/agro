# local/docker

## Contents

- [Choose when](#choose-when)
- [Prerequisites](#prerequisites)
- [Execute](#execute)
- [Verify](#verify)
- [Cleanup](#cleanup)
- [Failure remedies](#failure-remedies)

## Choose when

Use this route for one command on the host running `agro`.
Use Docker when the command needs services or an egress allowlist.
For persistent Docker workspaces, use the public
[lifecycle commands](https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md).

## Prerequisites

- Run on the host, not inside a sandbox. `agro run` refuses nested execution.
- Have Docker available. Inspect `agro run --help` before execution.
- Select the image: `--image <ref>` overrides `image.ref` in `agro.json`.
  Without either value, `agro run` uses the official image for the CLI version.
- Review the writable checkout for credentials. Isolation does not remove
  image environment variables or credentials already inside the mounted checkout.

## Execute

Run from the intended working directory on the host:

```bash
agro run -- pnpm test
agro run -- sh -c 'pnpm test && pnpm typecheck'
```

There is no implicit shell. Pass `sh -c` explicitly for shell operators.
The container mounts the Git repository root writable at the same path.
Outside a repository, the container mounts the current directory writable.
For a linked worktree, Docker also mounts the external Git common directory writable.
This exception lets Git resolve shared repository metadata.

The command uses the host uid/gid and the host current directory, with `HOME=/tmp`.
Temporary passwd/group files provide the host identity through read-only mounts.
The container receives no forwarded host environment, home directory, or Docker socket.

For PostgreSQL, declare this configuration in the checkout's `agro.json` before execution:

```json
{
  "run": {
    "services": {
      "postgres": {
        "image": "postgres:17-alpine",
        "env": { "POSTGRES_PASSWORD": "agro" },
        "ready": "pg_isready -U postgres"
      }
    },
    "env": {
      "TEST_DATABASE_URL": "postgres://postgres:agro@postgres:5432/postgres"
    }
  }
}
```

Keep secrets out of tracked configuration.
Each service gets a fresh container and its service name as a network alias.
The command reaches PostgreSQL at `postgres:5432` on the per-run network.
Readiness uses `sh -c` inside each service.
For services and proxy, readiness defaults to 60 attempts with 1 second between failed attempts.
Probe execution time adds to the wait. Each probe has a 10-second timeout.
The attempt limit is not a hard 60-second wall-clock limit.
Without `ready`, the service has no readiness probe.

`run.env` applies only in the service/allowlist network path.
With neither services nor an allowlist, `run.env` does not apply.
Default open egress uses Docker's default network without services.
With services and open egress, the per-run network also permits internet access.

With `access.egress: "allowlist"`, the command and services use an internal network.
A Squid proxy connects that network to a separate outbound network.
The proxy permits the hosts in `.devcontainer/egress-policy.yaml` plus `access.egressAllow`.
The command gets upper/lowercase HTTP proxy variables, `NO_PROXY`/`no_proxy`, and `NODE_USE_ENV_PROXY=1`.
`NO_PROXY` includes localhost, 127.0.0.1, and service names.
Clients that ignore the proxy cannot reach the internet.
The proxy uses the same readiness attempt limit.

Before existing-sandbox execution, confirm `--sandbox` support in `agro run --help`.
After that capability check, use `agro run --sandbox <name> -- <command...>`.
Existing-sandbox mode uses the sandbox workspace and default working directory, not the host checkout.
The command mounts no host path and applies no `run.services`, `run.env`, or `access.egress` settings.
The command does not start, stop, or remove the existing sandbox.

## Verify

Record the command and actual exit code. `agro run` propagates the command's exit code.
Inspect the checkout diff for expected writes. Disposable containers provide no rollback.

## Cleanup

`agro run` removes temporary identity files after execution and makes a best-effort attempt to remove its command container.
The service/allowlist path makes best-effort attempts to remove recorded services, proxy, networks, and temporary proxy configuration after success or failure, including interruption during setup.
`SIGINT`, `SIGTERM`, and `SIGHUP` trigger cleanup; `SIGKILL`, an OOM kill, or host failure can leave resources behind.
The next `agro run` on the same host removes the labeled resources and microVM run records of dead runs.
`agro run --prune` runs only that sweep and exits 1 when a removal fails.
Inspect cleanup errors. Remove only resources that belong to the approved run.
Each cleanup call has a 30-second timeout; further signals do not shorten cleanup.
With `--sandbox`, the CLI forwards signals to its local `docker exec` or `msb exec` client.
The client does not pass them to the process inside the sandbox, so that process can keep running.
The sandbox stays running.

## Failure remedies

Setup errors exit 1 and name the failed operation or readiness check.
Check the image, Docker access, service configuration, and proxy policy named by the error.
Before execution, the executing agent sets and records a finite deadline within the operator-approved run scope.
The agent uses a background monitor with a completion notice.
At the deadline, the agent stops the run and inspects cleanup errors and owned resources.
Do not use shell sleep loops.
Do not silently fall back to host execution or weaker isolation after a refusal.
Do not disable the allowlist to make a refused request succeed.

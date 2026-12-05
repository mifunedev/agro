# Manual review: cli-node-lifecycle

Each expected result below is copied from an observed run on 2026-12-05.
Each command captures stdout and stderr with `2>&1`.

## Setup

Location: VM host, local. The host is node 96 (`tranquil-grove-j2r76c`).
The host has no AGRO Docker sandbox. The operator approved host execution.
Commands run from the root of the `feat/1717-cli-node-lifecycle` worktree.

Prerequisites: Node 22 or newer. A brain token exists on the host. The host
has no `agro auth login` credentials.

1. Build the CLI:

   ```bash
   npm --prefix .agro/cli run build; echo "exit=$?"
   ```

   Expected output:

   ```text
   > @mifune/agro@0.43.0 build
   > node build.mjs

     dist/agro.js  489.5kb

   ⚡ Done in 85ms
   exit=0
   ```

   Expected exit status: 0.

## A. Live read as operator

Prerequisites: `agro auth login` credentials on the host. This host has none,
so each step shows the credential refusal. The CLI checks credentials before
it parses the verb arguments and sends no request.

1. Read the auto-pause setting of node 96:

   ```bash
   node .agro/cli/dist/agro.js hands lifecycle 96 --operator 2>&1; echo "exit=$?"
   ```

   Expected output:

   ```text
   not logged in to agro-console: run agro auth login
   exit=2
   ```

   Expected exit status: 2.

2. Read the same setting as JSON:

   ```bash
   node .agro/cli/dist/agro.js hands lifecycle 96 --operator --json 2>&1; echo "exit=$?"
   ```

   Expected output:

   ```text
   not logged in to agro-console: run agro auth login
   exit=2
   ```

   Expected exit status: 2.

Result: the observed run does not show the effective idle timeout of node 96.
To see it, run `agro auth login` on a host with operator credentials, then
repeat steps 1 and 2. With credentials, step 1 prints five lines: `hand`,
`tier`, `auto-pause`, `range`, and `last auto-pause`. Step 2 prints one JSON
object with `idleTimeoutMinutes`.

## B. Brain authority

Prerequisites: the brain token on the host. Runs on the VM host, local.

1. Read the setting without `--operator`:

   ```bash
   node .agro/cli/dist/agro.js hands lifecycle 96 2>&1; echo "exit=$?"
   ```

   Expected output:

   ```text
   agro hands lifecycle: lifecycle needs operator authority: rerun with --operator
   exit=1
   ```

   Expected exit status: 1.

## C. Local refusals

Each command exits before it sends a request.

1. Failure path. Give an idle timeout that is not a whole number:

   ```bash
   node .agro/cli/dist/agro.js hands lifecycle 96 --operator --idle-timeout 1.5 2>&1; echo "exit=$?"
   ```

   Expected output on this host, which has no operator credentials:

   ```text
   not logged in to agro-console: run agro auth login
   exit=2
   ```

   Expected exit status: 2. With operator credentials, the CLI refuses the
   value with `--idle-timeout must be a whole number of minutes, off, or
   default` and exit status 1. The command tests cover that path.

2. Failure path. Give no hand:

   ```bash
   node .agro/cli/dist/agro.js hands lifecycle --operator 2>&1; echo "exit=$?"
   ```

   Expected output on this host, which has no operator credentials:

   ```text
   not logged in to agro-console: run agro auth login
   exit=2
   ```

   Expected exit status: 2. With operator credentials, the CLI refuses the
   missing hand with exit status 1. The command tests cover that path.

3. Failure path. Give `--idle-timeout` to a docker hand:

   ```bash
   node .agro/cli/dist/agro.js hands --provider docker create --idle-timeout 30 2>&1; echo "exit=$?"
   ```

   Expected output:

   ```text
   agro hands create: --idle-timeout applies only to console hands
   exit=1
   ```

   Expected exit status: 1. The refusal comes before the docker preflight.

## Not covered live

Only tests cover the write path: `PATCH /api/nodes/<uuid>/lifecycle` through
`agro hands lifecycle <hand> --idle-timeout <value>`, and
`agro hands create --idle-timeout <value>` on the console provider. The
operator contract forbids commands that change a real node. This review ran
no PATCH, no create, no pause, no resume, no fork, and no destroy against a
real node.

## Cleanup

No step creates a resource. No cleanup is necessary.

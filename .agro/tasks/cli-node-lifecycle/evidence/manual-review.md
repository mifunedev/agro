# Manual review: cli-node-lifecycle

Each expected result below copies the output of an observed run on 2026-12-05.
Each command captures stdout and stderr with `2>&1`. Sections B and C used the
built CLI at commit `d2621322`, after US-005 (`499da823`) moved argument
validation before the credential lookup. Section A used the built CLI at
commit `5a9304c0`.

## Setup

Location: VM host, local. The host is node 96 (`tranquil-grove-j2r76c`).
The host has no AGRO Docker sandbox. The operator approved host execution.
Commands run from the root of the `feat/1717-cli-node-lifecycle` worktree.

Prerequisites: Node 22 or newer. A brain token exists on the host. The host
has `agro auth login` operator credentials with the admin role.

1. Build the CLI:

   ```bash
   npm --prefix .agro/cli run build 2>&1; echo "exit=$?"
   ```

   Expected output:

   ```text

   > @mifune/agro@0.43.0 build
   > node build.mjs


     dist/agro.js  489.9kb

   ⚡ Done in 178ms
   exit=0
   ```

   Expected exit status: 0.

## A. Live read as operator

Prerequisites: `agro auth login` operator credentials on the host. The
operator logged in on this host with the admin role. Build the CLI at commit
`5a9304c0` first. The build exits 0 and writes `dist/agro.js  489.3kb`.

1. Read the auto-pause setting of node 96:

   ```bash
   node .agro/cli/dist/agro.js hands lifecycle 96 --operator 2>&1; echo "exit=$?"
   ```

   Expected output:

   ```text
   hand: #96 tranquil-grove-j2r76c
   tier: paid
   auto-pause: after 30 min idle (console default)
   range: 5-1440 min, off allowed
   last auto-pause: -
   exit=0
   ```

   Expected exit status: 0.

2. Read the same setting as JSON:

   ```bash
   node .agro/cli/dist/agro.js hands lifecycle 96 --operator --json 2>&1; echo "exit=$?"
   ```

   Expected output:

   ```text
   {"id":"de78d3a1-2d17-4615-97c1-5cdcc47c7445","index":96,"alias":"tranquil-grove-j2r76c","tier":"paid","autoPauseApplies":true,"idleTimeoutMinutes":30,"storedIdleTimeoutMinutes":null,"idleMinutes":{"min":5,"max":1440,"canDisable":true,"default":30},"lastAutoPauseAt":null}
   exit=0
   ```

   Expected exit status: 0.

Result: node 96 has an effective idle timeout of 30 minutes. This value is
the console default, because the stored value is `null`. The paid range is
5 to 1440 minutes, and the console permits off.

An earlier run on the same day, before the operator login, printed
`not logged in to agro-console: run agro auth login` with exit 2 for each step.

These tests also cover this path:

- `.agro/cli/src/lib/hands/__tests__/console-provider.test.ts`, describe
  `console provider lifecycle`:
  - `resolves the ref, then reads the lifecycle by UUID`
  - `reports the effective timeout apart from the stored one`
  - `names operator authority on a brain-token refusal`
- `.agro/cli/src/commands/__tests__/hands.test.ts`, describe
  `agro hands lifecycle`:
  - Operator read and five-line output:
    `resolves the hand, reads the lifecycle by uuid, and prints five lines`
  - Five-line content: `prints the auto-pause state for %s`,
    `prints the range without off and the last auto-pause time`, and
    `prints - for a missing index and alias`
  - `--json` output: `prints one JSON line with the spec fields in order`
- `.agro/cli/src/commands/__tests__/hands.test.ts`, describe
  `agro hands argument validation without credentials`:
  - Credential refusal for a valid read:
    `exits 2 with the login message for valid %j and sends no request`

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

Each command exits before it sends a request. Each command prints its own
message and exits 1. These refusals need no credentials.

1. Failure path. Give a fractional idle timeout:

   ```bash
   node .agro/cli/dist/agro.js hands lifecycle 96 --operator --idle-timeout 1.5 2>&1; echo "exit=$?"
   ```

   Expected output:

   ```text
   agro hands lifecycle: --idle-timeout must be a whole number of minutes, off, or default
   exit=1
   ```

   Expected exit status: 1.

2. Failure path. Give no hand:

   ```bash
   node .agro/cli/dist/agro.js hands lifecycle --operator 2>&1; echo "exit=$?"
   ```

   Expected output:

   ```text
   agro hands lifecycle: no <hand> given — an unquoted #<index> starts a shell comment; write the bare index (4) or quote '#4'
   exit=1
   ```

   Expected exit status: 1.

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

These tests in `.agro/cli/src/commands/__tests__/hands.test.ts` are the
evidence for refusals 1 and 2:

- Describe `agro hands lifecycle`:
  - `refuses --idle-timeout %j and sends no request` (includes `1.5`)
  - `refuses %j with the same message as pause` (includes `lifecycle`
    with no hand)
- Describe `agro hands argument validation without credentials`:
  - `refuses %j with exit 1 before the credential lookup` (includes
    `--idle-timeout 1.5` and `lifecycle` with no hand)

The test `refuses %j before any provider command or request` in describe
`agro hands lifecycle` covers refusal 3.

## Not covered live

Only tests cover the write path: `PATCH /api/nodes/<uuid>/lifecycle` through
`agro hands lifecycle <hand> --idle-timeout <value>`, and
`agro hands create --idle-timeout <value>` on the console provider. The
operator contract forbids commands that change a real node. This review ran
no PATCH, no create, no pause, no resume, no fork, and no destroy against a
real node.

## Cleanup

No step creates a resource. No cleanup is necessary.

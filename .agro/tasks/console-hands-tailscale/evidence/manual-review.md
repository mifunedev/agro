# Manual review — console hands over Tailscale

Observed run on 2026-12-05 from branch `feat/1726-console-hands-tailscale`
(base commit `6aa9ad82`). Every command is read-only. No step creates, forks,
pauses, resumes, or destroys a hand, so no cleanup step applies.

**Setup**

Prerequisites: a checkout of the branch with dependencies installed. Runs on
the host, local. The host is console hand 96 `tranquil-grove-j2r76c`
(tailnet 100.113.1.24). It holds a brain token and an operator login
(`agro auth status`: source file).

1. Build the CLI of the branch:

   ```bash
   npm --prefix .agro/cli run build
   ```

   Output, trimmed:

   ```
     dist/agro.js  450.0kb
   ⚡ Done in 398ms
   ```

   Exit status: 0.

**A. Context: brain authority cannot see hand 96**

The brain token on this host owns no hands. Hand 96 is the host itself.

1. List hands with brain authority:

   ```bash
   node .agro/cli/dist/agro.js hands list --json
   ```

   Output: `[]`. Exit status: 0.

2. Failure path. Run a command on hand 96 with brain authority:

   ```bash
   timeout 90 node .agro/cli/dist/agro.js hands exec 96 -- hostname
   ```

   Output:

   ```
   agro hands exec: HTTP 403 BRAIN_TOKEN_TARGET_FORBIDDEN: The brain token allows only hands-node operations
   ```

   Exit status: 1. The console refuses the call before SSH starts.

**B. Operator authority: the hand 96 row**

1. List hands with operator authority:

   ```bash
   node .agro/cli/dist/agro.js hands list --json --operator
   ```

   Output: a JSON array of 96 rows. Each row has the keys `alias`, `id`,
   `index`, `name`, `profile`, `spec`, `sshHost`, `status`. No row holds an org
   id or a token. The hand 96 row:

   ```json
   {
     "id": "de78d3a1-2d17-4615-97c1-5cdcc47c7445",
     "index": 96,
     "alias": "tranquil-grove-j2r76c",
     "name": null,
     "profile": "agro",
     "status": "running",
     "spec": "n4",
     "sshHost": "tranquil-grove-j2r76c"
   }
   ```

   `sshHost` is the alias `tranquil-grove-j2r76c`, not
   `ssh-tranquil-grove-j2r76c.mifune.io`. A destroyed hand shows
   `"sshHost": null`, for example index 91 `tranquil-cedar-rhv7cn`.
   Exit status: 0.

**C. Operator authority: exec on hand 96**

1. Run `hostname` on hand 96:

   ```bash
   timeout 90 node .agro/cli/dist/agro.js hands exec 96 --operator -- hostname
   ```

   Output:

   ```
   Warning: Permanently added 'de78d3a1-2d17-4615-97c1-5cdcc47c7445' (ED25519) to the list of known hosts.
   sandbox@tranquil-grove-j2r76c: Permission denied (publickey).
   ```

   Exit status: 255. No Tailscale SSH browser check appeared.

   The CLI sends SSH to `sandbox@tranquil-grove-j2r76c` and pins the host key
   under the hand uuid `de78d3a1-2d17-4615-97c1-5cdcc47c7445`. The tailnet SSH
   server on the alias refused the public key, so the command did not run.
   This run is from the hand to itself. The run was not retried with another
   transport or flag.

## Separate-brain runs (upstream supervisor)

The upstream supervisor ran these from brain `agro-sbx-local` (100.69.254.65),
a tailnet peer separate from hand 96. Each run built the CLI from the branch
with `npm --prefix .agro/cli ci --ignore-scripts` and
`npm --prefix .agro/cli run build`.

### Run 1 at d51fe34 (before US-006)

1. `node .agro/cli/dist/agro.js hands list --json --operator`: hand 96 shows
   `sshHost` `tranquil-grove-j2r76c`.
2. `timeout 90 node .agro/cli/dist/agro.js hands exec 96 --operator -- hostname`:
   exit 255.

   ```
   WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!
   The fingerprint for the ED25519 key sent by the remote host is
   SHA256:L1mAOMRyIfeV/au1ou9cBohrzdT7pxXU3O8Au/bCuRg.
   Offending ED25519 key in ~/.ssh/known_hosts:306
   Host key for de78d3a1-2d17-4615-97c1-5cdcc47c7445 has changed and you have requested strict checking.
   Host key verification failed.
   ```

   An earlier released-CLI run had pinned the console SSH host key under the
   uuid. Tailscale SSH presents another key. US-006 fixes this.

### Run 2 at 1cfe3c8 (after US-006)

The old console-host pin under the uuid stayed in `known_hosts`. Nobody edited
the file.

1. `node .agro/cli/dist/agro.js hands list --json --operator`: hand 96 shows
   `sshHost` `tranquil-grove-j2r76c`.
2. `timeout 90 node .agro/cli/dist/agro.js hands exec 96 --operator -- hostname`:
   exit 0.

   ```
   Warning: Permanently added 'de78d3a1-2d17-4615-97c1-5cdcc47c7445.tailscale' (ED25519) to the list of known hosts.
   tranquil-grove-j2r76c
   ```

   The command ran over Tailscale SSH from a separate brain. The brain pinned
   the Tailscale host key under `<uuid>.tailscale` and left the old pin unused.
   This run also covers the US-006 pre-existing pin case.

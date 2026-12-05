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

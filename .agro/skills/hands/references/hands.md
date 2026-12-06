# hands

## Contents

- [Choose when](#choose-when)
- [Prerequisites](#prerequisites)
- [Execute](#execute)
- [Verify](#verify)
- [Cleanup](#cleanup)
- [Failure remedies](#failure-remedies)

## Choose when

A brain is an AGRO node that holds the operator's projects and history.
A hand is a node that a brain creates and manages through `agro hands`.
The hand does heavy or parallel work. The brain keeps the history.
Choose a hand for more CPU, memory, or disk, isolated parallel work, or potentially damaging commands.
For application runs, follow the default order in [Select a route](../SKILL.md#select-a-route). These steps support steps 2 and 3:

- A hand holds a project when `agro hands exec <hand> -- git -C projects/<owner>/<repo> rev-parse HEAD` exits 0.
- To push the current branch, follow [Put a project on an existing hand](#put-a-project-on-an-existing-hand) steps 2 and 3.
- Compare `git -C <harness-root>/projects/<owner>/<repo> rev-parse HEAD` on the brain with the hand result. If the values differ, stop and report.
- Commit uncommitted edits before the push. The push moves commits, not workspace changes.
- Parallel agents on the same project use separate hands, because `agro hands` has no worktree support on a hand.

A console or exe.dev hand uses paid provider resources from creation until destruction.
A docker hand uses local host resources and no paid provider.
Get explicit operator authority before a billable create.

One brain uses one provider. `hands.provider` in the host config `${AGRO_HOME:-~/.agro}/config.json` selects the provider:

| | `console` (default) | `exedev` | `docker` |
|---|---|---|---|
| `<hand>` | index, alias, or uuid | exe.dev VM name | hand name |
| Credential | brain token | brain SSH key on the exe.dev account | Docker socket of the brain |
| Enrollment | `create` only | `create`, or the tag `agro-hand` on an existing VM | `create` only |
| Brain remote | `hand-<index>` | `hand-<vm>` | `hand-<name>` |
| SSH destination | `sandbox@<alias>` over Tailscale | `<vm>.exe.xyz`, login shell | `sandbox@agro-hand-<name>` or `sandbox@127.0.0.1` on the recorded port, login shell |
| Authority fence | console token scope | tag guard and brain guard in the CLI | label guard `agro.hand=1` and brain guard in the CLI |

`<harness-root>` is the brain harness root. `agro hands --help` states how the CLI resolves it.
Do not guess the provider from the host. Read `hands.provider` in the host config.
To select exe.dev on an exe.dev brain, run `agro config set hands.provider exedev`.
To select docker hands on a brain with Docker access, run `agro config set hands.provider docker`.

These operator requests select this route:

- "Offload the current branch of mifunedev/<repo> to hand sbx-dev-001, run pnpm test, commit, and fetch it here."
- "Run <command> on hand sbx-dev-001 in mifunedev/<repo>."
- "List my hands."
- "Pause hand sbx-dev-001" and "Resume hand sbx-dev-001".
- "Make agro-sbx-dev-001 a hand." This request enrolls an existing exe.dev VM.
- "Create a new hand for mifunedev/<repo>. I authorize creating it and destroying it after you accept the result."
- "Fork hand sbx-dev-001; its credentials may go to the copy."
- "Destroy hand sbx-dev-001 — it's task-owned and accepted."

`agro hands` owns this route: hand selection, SSH transport, and git movement between the brain and the hand.
The hand is the isolation boundary. Application work runs directly in `projects/<owner>/<repo>` on the hand.

This route uses `agro hands` for project offload.
The validation driver's `console` adapter also uses `agro hands`, with `--provider console --operator` and the `agro auth login` credentials.
The adapter calls `agro hands check`, `agro hands create --json`, `agro hands list --json`, and `agro hands destroy <id> --yes`.
A console node from `agro hands create --operator` is not a hand unless a brain manages it.

## Prerequisites

- Get explicit operator authority for billable create/fork operations and the teardown scope.
- Confirm brain context and inspect `agro hands --help` on the installed CLI.
  Check each subcommand's help before using its flags.
- Before application build, test, or install work, inspect the hand's tools through `agro hands exec`.
- Never read, print, or copy the brain token. `agro hands` reads the token.
- A console brain reads the brain token, then the `agro auth login` credentials.
  `AGRO_CONSOLE_TOKEN` overrides both. If neither exists, `agro hands` prints `no console token`.
  Then ask the operator to run `agro auth login`. Do not sign in yourself: those credentials carry operator authority.
- For `exedev`, the brain SSH key must be on the exe.dev account. `agro hands` checks it with `ssh exe.dev whoami`.
  Send no token, `.env` file, or private key to a hand.
- For `docker`, the brain needs the Docker daemon. If `docker version` fails, `agro hands` exits 2.
  A docker hand gets only the brain SSH public key.
  The brain container needs a user-defined Docker network without `internal: true`. The docker provider refuses a brain in egress mode.
  The docker provider runs each docker hand on the network `agro-hands`. The provider connects the brain container to `agro-hands` before a verb uses a hand.
  Every hand and the brain container share `agro-hands`, so a hand can reach ports that the brain container or another hand listens on.
  The brain container needs its default host name. The docker provider refuses a brain container with a custom `--hostname`.
- A fork copies the hand disk, including credentials.
  Fork only when every credential on the source hand can go to the new hand.
- Use `/worktrees` for checkout isolation.
- To install a coding agent on the brain, use the approved
  `agro harness install <name> --host` procedure.

## Execute

Run these commands on the brain.
Write a console hand index without `#`; an unquoted `#7` starts a shell comment.

1. Get a hand for the project.
   To create an approved hand, run:

   ```bash
   agro hands create --project <owner>/<repo>
   ```

   `--project` pushes the current branch of the existing brain project and adds the brain remote there.
   Record the returned hand, SSH host, and ownership.
   `--spec` applies only to console hands and docker hands. The `exedev` provider refuses `--spec`.
   On a docker hand, `--spec nN` gives N CPUs and 2N GiB memory. The default is `n2`.
   The docker provider refuses a create or fork above 75% of the host memory.
   If the console free tier does not offer the requested spec, the CLI creates `n4`.
   The CLI then prints `spec <spec> is not in the free tier; creating n4`.
   If `n4` is too small for the task, report the fallback to the operator.

   To enroll an existing exe.dev VM, get operator authority for that exact VM. Then run:

   ```bash
   ssh exe.dev tag <vm> agro-hand
   ```

   Enrollment changes no AGRO state. Tag a VM only on operator request.

2. Use `agro hands exec` for each command on the hand:

   ```bash
   agro hands exec <hand> --project <owner>/<repo> -- <command>
   ```

   `agro hands exec` is SSH transport, not a container or runtime boundary.
   The hand itself is the isolation boundary.
   The command follows `--`. The exec exit status is the command exit status.
   With `--project`, the command runs in `projects/<owner>/<repo>` on the hand.
   On exe.dev and docker hands, the command runs in a login shell, so `agro` resolves on `PATH`.
   Use the same form for application work, such as tests, builds, and installs.
   Keep interactive processes in Herdr and headless gateways/tunnels in named tmux sessions.

3. Commit the result on the hand with `agro hands exec` before fetching.
   Fetch transfers commits, not uncommitted workspace changes:

   ```bash
   agro hands fetch <hand> --project <owner>/<repo>
   ```

### Put a project on an existing hand

`agro hands create --project` is the only CLI path that pushes a branch.
For an existing hand, such as an enrolled exe.dev VM or an existing console or docker hand, do these steps on the brain:

1. Prepare the project folder on the hand:

   ```bash
   agro hands exec <hand> -- git init -q projects/<owner>/<repo>
   agro hands exec <hand> -- git -C projects/<owner>/<repo> config receive.denyCurrentBranch updateInstead
   ```

2. Inspect the brain remote. If an existing remote differs, stop for advisor review; do not overwrite it.
   If the remote is missing, add it with the hand's SSH destination.
   For an exe.dev hand, run:

   ```bash
   git -C <harness-root>/projects/<owner>/<repo> remote add hand-<vm> <vm>.exe.xyz:projects/<owner>/<repo>
   ```

   For a console hand, use `hand-<index>` and `sandbox@<alias>:projects/<owner>/<repo>`.
   For a docker hand, use `hand-<name>` and `sandbox@<recorded-ssh-host>:projects/<owner>/<repo>`.

3. Push the current branch. `agro hands fetch` pins the host key alias, but no `agro hands` verb pushes to an existing hand.
   Pin the alias in `GIT_SSH_COMMAND` yourself.
   The alias is the VM name for an exe.dev hand and the hand uuid for a console hand.
   For a docker hand, the alias is the full container id.
   The port of a docker hand changes after `pause` and `resume`. Read the port again before each push.
   For a docker hand with an SSH port, add `-o Port=<ssh-port>` from `agro hands list --json`:

   ```bash
   GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=<vm>" git -C <harness-root>/projects/<owner>/<repo> push hand-<vm> HEAD
   ```

4. Continue with `agro hands exec <hand> --project <owner>/<repo> -- <command>`, the commit, and `agro hands fetch`.

### Clone on the hand

For a GitHub source, `agro hands create --clone <owner>/<repo>` clones only on the hand.
Before fetching clone results, the matching brain checkout and brain remote must exist.
If the brain checkout is missing, complete the approved `/worktrees` project-clone workflow first.
The brain checkout is `<harness-root>/projects/<owner>/<repo>`; the hand checkout is `~/projects/<owner>/<repo>`.
On the brain, inspect the checkout and remote:
```bash
git -C <harness-root>/projects/<owner>/<repo> status --short
git -C <harness-root>/projects/<owner>/<repo> remote get-url hand-<index>
```
If only the remote is missing, add it with the SSH destination recorded at creation.
For a console hand, run:
```bash
git -C <harness-root>/projects/<owner>/<repo> remote add hand-<index> sandbox@<alias>:projects/<owner>/<repo>
```
For an exe.dev hand, use `hand-<vm>` and the destination `<vm>.exe.xyz:projects/<owner>/<repo>`.
If an existing remote differs, stop for advisor review; do not overwrite it.
Then fetch committed results with `agro hands fetch <hand> --project <owner>/<repo>`.
Do not inspect credentials or bypass lifecycle, guard, or HTTP 403 refusals for this setup.

For an approved fork, use `agro hands fork <hand>` with flags from installed help.
Do not infer fork authority from permission to create a different hand.

## Verify

Inspect the execution exit code and fetched commits on the brain.
The advisor, not the hand, accepts the result.
Run `agro hands list` before finishing.
Account for each hand created, forked, or enrolled for this task.

## Cleanup

Within the approved scope, destroy a completed hand:

```bash
agro hands destroy <hand> --yes
```

If the same task needs the hand again, use `agro hands pause <hand>`.
Use `agro hands resume <hand>` before continuing that task.
All three providers support `pause` and `resume`.
To read the auto-pause setting of a console hand, run `agro hands lifecycle <hand> --operator`.
The `lifecycle` subcommand needs operator authority. `--operator` selects operator authority.
To set the idle timeout, run `agro hands lifecycle <hand> --idle-timeout <minutes|off|default> --operator`.
`<minutes>` is a whole number greater than 0. `off` turns auto-pause off. `default` removes the stored value, so the console default applies.
Any other value exits 1 with `--idle-timeout must be a whole number of minutes, off, or default` and sends no request.
The console refuses a value outside the range of the hand tier.
Only console hands support `lifecycle`.
Confirm the resulting state with `agro hands list`.
Never destroy an unrelated hand or a borrowed VM.

## Failure remedies

| Failure | Remedy |
|---|---|
| `no console token` | Ask the operator to run `agro auth login`, then run the command again. |
| A hand without status `running` | Without an operator request to resume the hand, do not resume the hand. Report the status to the operator, and offer the host. |
| The brain HEAD and the hand HEAD differ | Stop. Report both HEAD values to the operator. |
| The `docker` provider refuses a write | Stop. Do not add the label `agro.hand=1` or change the brain container. Report the refusal to the operator. |
| The console returns HTTP 403 | If the console returns HTTP 403, stop. Do not retry. Report `BRAIN_TOKEN_FORBIDDEN` or `BRAIN_TOKEN_TARGET_FORBIDDEN` to the operator. Do not inspect the token or switch credentials to bypass the refusal. |
| A provider guard refuses a write | The `exedev` provider refuses a write to a VM without the tag `agro-hand` and to the brain itself. The `docker` provider refuses a write to a container without the label `agro.hand=1` and to the brain container. If a guard refuses, stop and report the refusal. Do not tag a VM or rename a target to pass the guard. |
| A docker hand needs the brain container on `agro-hands` | The operator allows two brain container changes: `docker network connect agro-hands <brain>` and `docker network disconnect agro-hands <brain>`. The provider runs only `docker network connect agro-hands <brain>`. `agro-hands` stays after the last hand is gone. |
| `ssh exe.dev whoami` fails | If `ssh exe.dev whoami` fails, `agro hands` exits 2. Ask the operator to register the brain SSH key with the exe.dev account. |
| Installed help lacks the requested command | If installed help lacks the requested command, report the capability gap. |
| The hand lacks a tool | If the hand lacks a tool that the command needs, stop and report the capability gap. Do not silently move isolated work to the host or use a raw provider fallback. |

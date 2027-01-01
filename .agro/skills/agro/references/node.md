# node

## Contents

- [Choose when](#choose-when)
- [Prerequisites](#prerequisites)
- [Execute](#execute)
- [Verify](#verify)
- [Cleanup](#cleanup)
- [Failure remedies](#failure-remedies)

## Choose when

A brain is an AGRO node that holds the operator's projects and history.
A hand is a node that a brain creates and manages through the node verbs.
Advisors and coding workers edit and commit in a checkout or worktree on the brain. The workers are native subagents. The advisor pushes the commits to `hand-<node>`.
A hand runs only dev servers, builds, tests, and browser checks. Never start a coding agent on a hand. A hand needs no coding-harness login.
For the dispatch pattern, see [`/delegate` § Brain and hand](../../delegate/SKILL.md#brain-and-hand).
A docker base is a docker node that runs build and test. A console base is a hand without the `agro` CLI; it keeps sshd. Create a base only on operator request.
Choose a node for more CPU, memory, or disk, isolated parallel work, or potentially damaging commands.
For application runs, follow the default order in [Select where work runs](../SKILL.md#select-where-work-runs). These steps support steps 2 and 3:

- A node holds a project when `agro node exec <node> -- git -C projects/<owner>/<repo> rev-parse HEAD` exits 0.
- To push the current branch, follow [Put a project on an existing node](#put-a-project-on-an-existing-node) steps 2 and 3.
- Compare `git -C <harness-root>/projects/<owner>/<repo> rev-parse HEAD` on the brain with the node result. If the values differ, stop and report.
- Commit uncommitted edits before the push. The push moves commits, not workspace changes.
- Parallel agents on the same project use separate nodes, because the node verbs have no worktree support on a node.

A console or exe.dev node uses paid provider resources from creation until destruction.
A docker node uses local host resources and no paid provider.
Get explicit operator authority before a billable create.

One brain uses one provider. `hands.provider` in the host config `${AGRO_HOME:-~/.agro}/config.json` selects the provider:

| | `console` (default) | `exedev` | `docker` |
|---|---|---|---|
| `<node>` | index, alias, or uuid | exe.dev VM name | node name |
| Credential | brain token | brain SSH key on the exe.dev account | Docker socket of the brain |
| Enrollment | `create` only | `create`, or the tag `agro-hand` on an existing VM | `create` only |
| Brain remote | `hand-<index>` | `hand-<vm>` | `hand-<name>` |
| SSH destination | `<user>@<alias>` over Tailscale; `<user>` is `loginUser` from the console, then `sshUser`, then `sandbox` | `<vm>.exe.xyz`, login shell | `<user>@<name>.agro-hands`, `<user>@agro-hand-<name>` for a legacy container, or `<user>@127.0.0.1` on the recorded port, login shell; `<user>` is the label `agro.node.user`: `mifune`, or `sandbox` on an older node |
| Authority fence | console token scope | tag guard and brain guard in the CLI | label guard `agro.hand=1` and brain guard in the CLI |

`<harness-root>` is the brain harness root. The help of the node verbs states how the CLI resolves it.
Do not guess the provider from the host. Read `hands.provider` in the host config.
To select exe.dev on an exe.dev brain, run `agro config set hands.provider exedev`.
To select docker nodes on a brain with Docker access, run `agro config set hands.provider docker`.

These operator requests select this route:

- "Offload the current branch of mifunedev/<repo> to hand sbx-dev-001, run pnpm test, commit, and fetch it here."
- "Run <command> on hand sbx-dev-001 in mifunedev/<repo>."
- "Run the build and the tests on a fresh docker base, then destroy it." Follow [Run a build on a base](#run-a-build-on-a-base).
- "List my nodes."
- "Pause hand sbx-dev-001" and "Resume hand sbx-dev-001".
- "Make agro-sbx-dev-001 a hand." This request enrolls an existing exe.dev VM.
- "Create a new hand for mifunedev/<repo>. I authorize creating it and destroying it after you accept the result."
- "Fork hand sbx-dev-001; its credentials may go to the copy."
- "Destroy hand sbx-dev-001 — it's task-owned and accepted."

The node verbs own this route: node selection, SSH transport, and git movement between the brain and the node.
The node is the isolation boundary. Application commands run directly in `projects/<owner>/<repo>` on the node.

The validation driver's `console` adapter also uses the node verbs, with `--provider console --operator` and the `agro auth login` credentials.
The adapter calls `agro node check`, `agro node create --json`, `agro node list --json`, and `agro node destroy <id> --provider console --operator --yes`.
A console node from `agro node create --operator` is not a hand unless a brain manages it.

## Prerequisites

- Get explicit operator authority for billable create/fork operations and the teardown scope.
- Confirm brain context and inspect `agro node --help` on the installed CLI.
  Check the help of each verb before you use its flags.
- Before application build, test, or install work, inspect the tools of the node through `agro node exec`.
- Never read, print, or copy the brain token. The CLI reads the token.
- A console brain reads the brain token, then the `agro auth login` credentials.
  `AGRO_CONSOLE_TOKEN` overrides both. If neither exists, the CLI prints `no console token`.
  Then ask the operator to run `agro auth login`. Do not sign in yourself: those credentials carry operator authority.
- For `exedev`, the brain SSH key must be on the exe.dev account. The CLI checks it with `ssh exe.dev whoami`.
  Send no token, `.env` file, or private key to a node.
- For `docker`, the brain needs the Docker daemon. If `docker version` fails, the CLI exits 2.
  A docker hand gets only the brain SSH public key. A docker base gets no key.
  A create or fork of a docker hand needs `~/.ssh/id_ed25519.pub` on the brain. If the file is missing, the CLI exits 1 and prints the `ssh-keygen` command.
  The docker provider accepts two host names for a brain container:
  - The default host name, which is the first 12 characters of the container id.
  - The container name, which `agro node create --profile brain` and `agro node recreate <hand> --profile brain` set.
    The container name is `<name>`, or `agro-hand-<name>` for a legacy brain.
    For this host name, the provider checks the container name, the configured host name, the labels `agro.hand=1` and `agro.hand.name=<name>`, and the Docker socket mount.

  The provider refuses each other host name.
  In a brain that keeps its home volume, `agro` 0.57.0 or older rejects the host name `<name>`. Run the `agro update` command from the `next:` line of `create` or `recreate` in that brain.
  Only a brain container whose host name is its container name can use the default `bridge` network, or `agro-hands` as its only network.
  For example, a brain that the host graduated from a hand can have only `agro-hands`.
  Each other brain container needs a user-defined Docker network other than `agro-hands`, without `internal: true`.
  The provider refuses `host`, `none`, and a brain with only internal networks (egress mode) for each host name.
  The docker provider runs each docker node on the network `agro-hands`. The provider connects the brain container to `agro-hands` before a verb uses a node.
  Every node and the brain container share `agro-hands`, so a node can reach ports that the brain container or another node listens on.
- A fork copies the node disk, including credentials.
  Fork only when every credential on the source node can go to the new node.
- Use `/worktrees` for checkout isolation.
- To install a coding agent on the brain, use the approved
  `agro harness install <name> --host` procedure.

## Execute

For a docker base, follow only [Run a build on a base](#run-a-build-on-a-base). The other steps of this section need SSH, and a docker base has no sshd.

Run these commands on the brain.
Write a console node index without `#`; an unquoted `#7` starts a shell comment.

1. Get a node for the project.
   To create an approved node, run:

   ```bash
   agro node create --project <owner>/<repo>
   ```

   `--project` pushes the current branch of the existing brain project and adds the brain remote there.
   Record the returned node, SSH host, and ownership.
   `--spec` applies only to console nodes and docker nodes. The `exedev` provider refuses `--spec`.
   Installed help states the CPUs, the memory, and the default of each `--spec` value.
   The docker provider refuses a create or fork above 75% of the host memory.
   For the home of a docker node, follow [Select the home of a docker node](#select-the-home-of-a-docker-node).
   If the console free tier does not offer the requested spec, the CLI creates `n4`.
   The CLI then prints `spec <spec> is not in the free tier; creating n4`.
   If `n4` is too small for the task, report the fallback to the operator.

   To enroll an existing exe.dev VM, get operator authority for that exact VM. Then run:

   ```bash
   ssh exe.dev tag <vm> agro-hand
   ```

   Enrollment changes no AGRO state. Tag a VM only on operator request.

2. Use `agro node exec` for each command on the node:

   ```bash
   agro node exec <node> --project <owner>/<repo> -- <command>
   ```

   `agro node exec` is SSH transport, not a container or runtime boundary.
   On a docker base, the CLI uses `docker exec` from the host or a brain, because a docker base has no sshd.
   The node itself is the isolation boundary.
   The command follows `--`. The exec exit status is the command exit status.
   With `--project`, the command runs in `projects/<owner>/<repo>` on the node.
   On exe.dev and docker hands, the command runs in a login shell, so `agro` resolves on `PATH`.
   Use the same form for application work, such as tests, builds, and installs.
   Keep interactive processes in Herdr and headless gateways/tunnels in named tmux sessions.

3. Commit on the node only files that a command generated there, for example a lockfile or a snapshot.
   Make each other edit on the brain.
   If the node has generated files to keep, commit the generated files with `agro node exec` before fetching. Otherwise, skip this step.
   Fetch transfers commits, not uncommitted workspace changes:

   ```bash
   agro node fetch <node> --project <owner>/<repo>
   ```

   Merge the fetched commit into the branch on the brain before the next push, because the node otherwise rejects the push.

### Select the home of a docker node

[The home of a docker node](../../../../docs/lifecycle-commands.md#the-home-of-a-docker-node) owns the rules.

- On the host, `agro node create --provider docker` without `--volume` uses the host folder `${AGRO_HOME:-~/.agro}/nodes/<name>`.
  The CLI makes a missing folder and refuses a folder with content or a symbolic link.
- In a brain container without `--volume`, and for each `fork`, the home is the named volume `<name>_workspace`.
- `--volume <volume>` mounts an existing volume. `--volume <absolute path>` mounts an existing folder on the Docker host.
- Add `--allow-host-home` only on an explicit operator request for that path. The node can then change each file in the host home.
  If the CLI refuses a whole host home, stop and report the refusal to the operator.
- If the CLI prints a `chown` command, report the command to the operator. Do not run the command.
- No verb deletes a host folder. After a destroy, report the folder path to the operator. Do not delete the folder.
  The next create with that name needs `--volume <folder>`.
- The node can write to its home. Do not give `--volume` a folder whose scripts the host runs, for example a host workspace.

### Put a project on an existing node

`agro node create --project` is the only CLI path that pushes a branch.
For an existing node, such as an enrolled exe.dev VM or an existing console or docker node, do these steps on the brain:

1. Prepare the project folder on the node:

   ```bash
   agro node exec <node> -- git init -q projects/<owner>/<repo>
   agro node exec <node> -- git -C projects/<owner>/<repo> config receive.denyCurrentBranch updateInstead
   ```

2. Inspect the brain remote. If an existing remote differs, stop for advisor review; do not overwrite it.
   If the remote is missing, add it with the SSH destination of the node.
   For an exe.dev node, run:

   ```bash
   git -C <harness-root>/projects/<owner>/<repo> remote add hand-<vm> <vm>.exe.xyz:projects/<owner>/<repo>
   ```

   For a console node, use `hand-<index>` and `<user>@<alias>:projects/<owner>/<repo>`, where `<user>` is the console login user of the SSH destination row.
   For a docker node, use `hand-<name>` and `<user>@<recorded-ssh-host>:projects/<owner>/<repo>`.
   After a recreate on the new image, set the URL of a `sandbox@` remote to `mifune@`. See [the node user](../../../../docs/lifecycle-commands.md#the-node-user-mifune-and-sandbox).

3. Push the current branch. `agro node fetch` pins the host key alias, but no node verb pushes to an existing node.
   Pin the alias in `GIT_SSH_COMMAND` yourself.
   The alias is the VM name for an exe.dev node and the node uuid for a console node.
   For a docker node, the alias is the full container id.
   The port of a docker node changes after `pause` and `resume`. Read the port again before each push.
   For a docker node with an SSH port, add `-o Port=<ssh-port>` from `agro node list --json`:

   ```bash
   GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=<vm>" git -C <harness-root>/projects/<owner>/<repo> push hand-<vm> HEAD
   ```

4. Continue with `agro node exec <node> --project <owner>/<repo> -- <command>`. For files that a command generated on the node, do step 3 of [Execute](#execute).

### Clone on the node

For a GitHub source, `agro node create --clone <owner>/<repo>` clones only on the node.
Before fetching clone results, the matching brain checkout and brain remote must exist.
If the brain checkout is missing, complete the approved `/worktrees` project-clone workflow first.
The brain checkout is `<harness-root>/projects/<owner>/<repo>`; the node checkout is `~/projects/<owner>/<repo>`.
On the brain, inspect the checkout and remote:
```bash
git -C <harness-root>/projects/<owner>/<repo> status --short
git -C <harness-root>/projects/<owner>/<repo> remote get-url hand-<index>
```
If only the remote is missing, add it with the SSH destination recorded at creation.
For a console node, run the command below. `<user>` is the console login user of the SSH destination row.
```bash
git -C <harness-root>/projects/<owner>/<repo> remote add hand-<index> <user>@<alias>:projects/<owner>/<repo>
```
For an exe.dev node, use `hand-<vm>` and the destination `<vm>.exe.xyz:projects/<owner>/<repo>`.
If an existing remote differs, stop for advisor review; do not overwrite it.
Then fetch committed results with `agro node fetch <node> --project <owner>/<repo>`.
Do not inspect credentials or bypass lifecycle, guard, or HTTP 403 refusals for this setup.

For an approved fork, use `agro node fork <node>` with flags from installed help.
Do not infer fork authority from permission to create a different node.

### Run a build on a base

Use this procedure only when the operator requests a docker base. Run the commands on the host or on a brain.
If the operator asks only for the destroy of a base, skip this procedure and follow [Cleanup](#cleanup).
If the procedure stops before step 9, do not destroy the base, even when the request also asks for its destroy. Report that the base stays.
These limits apply:

- No node verb pushes a commit to a base, so the base clones the branch from GitHub.
- A base has no GitHub credential, so the HTTPS clone works only for a public repository.
  For a private repository, stop and ask the operator. Do not copy a credential to the base.

1. Run `agro node list`. Look for the name `<base>`.
   If the command fails or reports a `docker` error, stop and report.
   If the operator gives no base name, choose a name that the list does not show.
   - If `<base>` shows `PROVIDER` `docker`, `PROFILE` `base`, and `STATUS` `running`, use the base. Skip step 3.
     `agro node exec` refuses a base that a brain in the other mode created. The list does not show the mode.
     If step 4 prints `hand <base> was created by a brain in <mode> mode`, stop and ask the operator.
     Do not create a second base. Do not destroy the first base.
   - If the list shows the name `<base>` with any other value in one of these columns, stop and ask the operator.
     Do not create, resume, recreate, or destroy that node.
2. Commit the work. If GitHub does not have the commit, push the branch to GitHub.
   The push to GitHub needs operator authority. Without that authority, stop and ask the operator.
3. If step 1 found no node with the name `<base>`, create the base. Record that this task created the base:

   ```bash
   agro node create --provider docker --profile base --name <base>
   ```

   If the procedure stops before step 9, keep the base that this task created. Do not destroy the base, because the operator can need the base to find the cause.
   Report the base name and that this task created the base.

4. Find out if the project folder exists on the base:

   ```bash
   agro node exec <base> --provider docker -- sh -c 'test -d projects/<owner>/<repo> || exit 44'
   ```

   - Exit status 0: the folder exists. Do not clone, reset, or delete the folder. Skip step 5.
   - Exit status 44: the folder does not exist. This status is an answer, not a failed `agro node exec`. Continue with step 5.
   - Any other exit status: the check failed. Stop and report the error.

   A failed `agro node exec` can also exit 1, so this check uses 44 for a missing folder.
5. Clone the branch into the project folder of the base:

   ```bash
   agro node exec <base> --provider docker -- git clone --branch <branch> https://github.com/<owner>/<repo>.git projects/<owner>/<repo>
   ```

   If the clone fails, stop and report the error.

   Without `--project`, `agro node exec` starts in the home of the node user, `/home/<user>`, on a base. Thus `--project <owner>/<repo>` selects the same folder in the next steps.
6. Compare the commit on the base with the local commit. If the command fails or the values differ, stop and report.
   Do not change the folder to make the values equal:

   ```bash
   agro node exec <base> --provider docker --project <owner>/<repo> -- git rev-parse HEAD
   ```

7. Look for uncommitted changes on the base. If the command fails or prints a line, stop and report. Do not discard the changes:

   ```bash
   agro node exec <base> --provider docker --project <owner>/<repo> -- git status --porcelain
   ```

8. Run each install, build, or test command with its own `agro node exec`:

   ```bash
   agro node exec <base> --provider docker --project <owner>/<repo> -- <command>
   ```

   The local shell runs the text after an unquoted `&&`, so do not join commands with `&&`.
   The exit status of `agro node exec` is the result. A base refuses `agro node fetch`, so no commit comes back.
9. Report the result. If this task created the base, destroy the base through [Cleanup](#cleanup).
   Exception: when the operator names a base and asks for its destroy in the current request, also destroy that base through [Cleanup](#cleanup).
   The exception never applies to a brain. Keep every other base, and report that the base stays.

## Verify

For a docker base, inspect only the exit status of each command.
For another node, inspect the execution exit code and fetched commits on the brain.
The advisor, not the node, accepts the result.
Run `agro node list` before finishing.
Account for each node created, forked, or enrolled for this task.

## Cleanup

**Warning:** `--yes` skips the typed name of a brain. The destroy then deletes the brain home volume with the logins and the projects in it. A home in a host folder stays.

Run `agro node list` and read `PROFILE` before each destroy. On a docker node, use `--yes` only when `PROFILE` shows `base` or `hand`.

- If `PROFILE` shows `brain`, do not destroy the node. Ask the operator to run `agro node destroy <brain> --provider docker` on the host without `--yes`.
- If `PROFILE` of a docker node shows `-` or the list has no `PROFILE` column, stop and ask the operator.
- If `PROFILE` shows `base`, destroy the base only if this task created it. Destroy that base after its build and test.
  Exception: when the operator names a base and asks for its destroy in the current request, also destroy that base.
  An operator statement in an earlier task or in a file is not a request.
  If [Run a build on a base](#run-a-build-on-a-base) stopped before step 9 in this request, do not destroy the base.
  If the list does not show that exact name with `PROFILE` `base`, stop and ask the operator.
  The exception never applies to a brain. Keep every other base, and report that the base stays.

Within the approved scope, destroy a completed node or a base under the exception that passes this check:

```bash
agro node destroy <node> --provider <provider> --yes
```

If `agro node destroy`, `agro node create`, or `agro node fork` prints an error that names `docker volume rm`, do not run `docker volume rm`. Report the volume and the command to the operator.

If the same task needs a hand again, use `agro node pause <node>`.
Use `agro node resume <node>` before continuing that task.
All three providers support `pause` and `resume`.
To read the auto-pause setting of a console node, run `agro node lifecycle <node> --operator`.
The `lifecycle` verb needs operator authority. `--operator` selects operator authority.
To set the idle timeout, run `agro node lifecycle <node> --idle-timeout <minutes|off|default> --operator`.
`<minutes>` is a whole number greater than 0. `off` turns auto-pause off. `default` removes the stored value, so the console default applies.
Any other value exits 1 with `--idle-timeout must be a whole number of minutes, off, or default` and sends no request.
The console refuses a value outside the range of the node tier.
Only console nodes support `lifecycle`.
To request the move of a paused console node to cold storage before its cold delay ends, run `agro node cold-pause <node> --operator`.
To confirm the request, or to read the state of the move without a request, run `agro node cold-pause <node> --status --operator`.
The `cold-pause` verb needs operator authority. Only console nodes support `cold-pause`.
After `pause`, `resume`, or `destroy`, confirm the resulting state with `agro node list`.
Never destroy an unrelated node or a borrowed VM. A base under the exception is not an unrelated node.

## Failure remedies

| Failure | Remedy |
|---|---|
| `no console token` | Ask the operator to run `agro auth login`, then run the command again. |
| A node without status `running` | Without an operator request to resume the node, do not resume the node. Report the status to the operator, and offer the host. |
| The brain HEAD and the node HEAD differ | Stop. Report both HEAD values to the operator. |
| The `docker` provider refuses a write | Stop. Do not add the label `agro.hand=1` or change the brain container. Report the refusal to the operator. |
| The console returns HTTP 403 | If the console returns HTTP 403, stop. Do not retry. Report `BRAIN_TOKEN_FORBIDDEN` or `BRAIN_TOKEN_TARGET_FORBIDDEN` to the operator. Do not inspect the token or switch credentials to bypass the refusal. |
| A provider guard refuses a write | The `exedev` provider refuses a write to a VM without the tag `agro-hand` and to the brain itself. The `docker` provider refuses a write to a container without the label `agro.hand=1` and to the brain container. If a guard refuses, stop and report the refusal. Do not tag a VM or rename a target to pass the guard. |
| A docker node needs the brain container on `agro-hands` | The operator allows two brain container changes: `docker network connect agro-hands <brain>` and `docker network disconnect agro-hands <brain>`. The provider runs only `docker network connect agro-hands <brain>`. `agro-hands` stays after the last node is gone. |
| `agro node fetch` reports that the remote `hand-<name>` points at `agro-hand-<name>` | A recreate renamed the legacy container. Run the `git remote set-url` command that the error prints, then run the fetch again. |
| `ssh exe.dev whoami` fails | If `ssh exe.dev whoami` fails, the CLI exits 2. Ask the operator to register the brain SSH key with the exe.dev account. |
| Installed help lacks the requested command | If installed help lacks the requested command, report the capability gap. |
| The node lacks a tool | If the node lacks a tool that the command needs, stop and report the capability gap. Do not silently move isolated work to the host or use a raw provider fallback. |

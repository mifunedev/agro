---
title: "Quickstart"
---

# Quickstart

This guide takes you from a bare host to an authenticated agent in a sandbox.
The host needs Docker with the Compose plugin, Git, and Node.js ≥ 22. See
[Installation → Prerequisites](./installation.md#prerequisites).

## 1. Get `agro`

Install the CLI from npm when Node is present:

```bash
npm install -g @mifune/agro
```

Without Node, use the bootstrap script. It installs `agro` to
`~/.local/bin/agro` and offers to install Node:

```bash
curl -fsSL https://mifune.dev/install.sh | bash
```

Review-first install, PATH rules, and upgrades are in
[Installation → Get the CLI](./installation.md#get-the-cli-agro).

## 2. Create the sandbox

Run `agro node create --provider docker --profile brain` on the host:

```bash
agro node create --provider docker --name <name> --profile brain
```

The brain runs the published image and needs no project checkout. Its home is the
host folder `~/.agro/nodes/<name>`. See
[Installation → Create the sandbox](./installation.md#create-the-sandbox).

## 3. Enter the sandbox

```bash
agro node list           # every node
agro node shell <name>   # zsh in the container, as the node user
```

![The editor terminal shows the agro node shell banner and the zsh prompt in the sandbox.](img/quickstart-shell.png)
Callouts: 1 is the sandbox name. 2 is the next step. 3 is the shell in the sandbox.

Omit `<name>` when the registry holds one sandbox. The working directory is
`/home/mifune/harness` on the new image. An older sandbox keeps
`/home/sandbox/harness`; see
[the node user](./lifecycle-commands.md#the-node-user-mifune-and-sandbox). To attach VS Code or connect from another machine, see
[Connecting to the sandbox](./connecting.md).

## Start Herdr first

A fresh sandbox has no `herdr`. Nothing installs at boot. Run these two commands
first:

```bash
agro tool install herdr
herdr
```

Herdr is the persistent workspace for agents, tests, and development servers.
Run every later step in a Herdr pane. Detach with `Ctrl-b q`. Run `herdr` again
to reattach. The container keeps running after you detach. See
[Herdr](./integrations/herdr.md).

## 4. Install a harness

The image contains no agent CLI. Install one harness, then authenticate it:

```bash
agro harness install claude
claude auth login
claude auth status
```

![A Herdr pane in the sandbox runs agro harness install claude.](img/quickstart-harness-install.png)
Callouts: 1 is the command in a **Herdr** pane. 2 is the install result.

Each install lands in `~/.local` in the persistent home. Run
`agro harness list` for every harness id. Each
[harness guide](./harnesses/overview.md) gives its login command.

On a remote or headless sandbox, use device login. Start the agent, run
`/login`, and choose device mode. Open the printed URL on any device.

The sandbox now works. The next sections are optional.

## Authenticate GitHub before any repository work

Local sandbox use needs no GitHub account. A push, a new repository, and a pull
request need one. Provider login does not give repository access.

If Console connects this computer to GitHub, do not run the commands below. Follow
[A computer that Console connects](./integrations/github.md#a-computer-that-console-connects).

On each other computer, do these steps in a Herdr pane, in this order:

1. Run `gh auth login`.
2. Run `gh auth setup-git`.
3. Run `gh auth status`.
4. Confirm that the output names the intended account.
5. Send one optional prompt below to the authenticated agent.

```bash
gh auth login
gh auth setup-git
gh auth status
```

If you set `GH_TOKEN` before install, the entrypoint runs the login and the
credential setup for you. Run `gh auth status` to confirm. Protocol choice, SSH
keys, and recovery are in [GitHub auth](./integrations/github.md).

### Optional prompt — version-control this sandbox privately

> I have completed `gh auth login` and verified the intended GitHub account inside this sandbox.
> Help me version-control this sandbox workspace in my own private GitHub repository.
> Recheck GitHub authentication before acting, then inspect existing Git history and remotes.
> Preserve my files and existing repository configuration.
> Review ignore rules and the proposed tracked files for credentials, runtime state, logs, and unrelated projects.
> Ask me to confirm the account, repository name, and private visibility before creating the repository.
> Show me the proposed commit contents and ask before pushing.
> Do all work inside this sandbox; do not create a host-side source checkout.

### Optional prompt — prepare an AGRO contribution

> I have completed `gh auth login` and verified the intended GitHub account inside this sandbox.
> Help me prepare an AGRO contribution from this sandbox.
> Recheck GitHub authentication before acting.
> Inspect existing remotes and check whether this checkout shares history with the canonical AGRO repository.
> If the histories share ancestry, help me configure an upstream remote and a contribution branch without changing my private origin.
> Otherwise, use a separate ordinary upstream checkout inside this sandbox and transfer only the changes I select.
> Keep private configuration, credentials, and unrelated files out of the contribution.
> Confirm the fork, target branch, and diff with me before pushing or opening a pull request.
> Do not replace the live workspace or create a host-side source checkout.

The branch, commit, and pull-request rules are in [Contributing](./contributing.md).

## Configure

Settings live in `agro.json`, and secrets live in a gitignored `.env`. Change
them on the host:

```bash
agro config set --sandbox <name> <field> <value>
agro secret set --sandbox <name> <KEY>
agro node recreate <name>
```

`agro node recreate <name>` applies the config or secret change and keeps the
image of the node. A registry sandbox moves to a node before `agro node recreate`; see
[Removed verbs](./lifecycle-commands.md#removed-verbs).

The field reference and the secret allow-list are in
[Configuration](./configuration.md). Slack setup is in
[Slack](./integrations/slack.md).

## Tear down

Run these commands on the host.

Stop the sandbox and keep its home, logins included:

```bash
agro node pause <name>
agro node resume <name>   # start it again
```

Warning: `agro node destroy` deletes a home volume, with every agent login and
every install in it. The command has no undo. The command keeps a home in a host
folder. The next `create` with the same name then needs `--volume <folder>`. See
[The home of a docker node](./lifecycle-commands.md#the-home-of-a-docker-node).
To remove the sandbox:

```bash
agro node destroy <name>
```

See [Lifecycle commands](./lifecycle-commands.md).

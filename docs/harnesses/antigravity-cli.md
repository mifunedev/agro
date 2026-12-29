---
title: "Antigravity CLI"
---

# Antigravity CLI

Antigravity CLI is Google's terminal coding agent, shipped as the `agy` binary. AGRO installs Antigravity CLI with Google's official installer from `https://antigravity.google/cli/install.sh`. The sandbox image contains no Antigravity CLI; install Antigravity CLI only when you want `agy` in the sandbox.

## Install

```bash
agro harness install antigravity
```

Each `agro harness` verb also accepts `agy` and `antigravity-cli` as supported names for Antigravity CLI.

Nothing installs Antigravity CLI at boot, and no configuration key selects it. See [Harnesses Overview](./overview.md#installing-a-harness) for what the verb does and what happens when the sandbox is not running.

AGRO runs the upstream installer as the node user, with the binary directed into the home mount:

```bash
curl -fsSL https://antigravity.google/cli/install.sh | gzip -cdf | bash -s -- --dir "$HOME/.local/bin"
```

`gzip -cdf` decompresses the installer when the upstream endpoint serves it gzip-compressed and passes a plain body through unchanged.

The installer writes `agy` into `~/.local/bin`. It reads a SHA-512 checksum from an upstream manifest, compares the downloaded artifact against that checksum, and aborts on a mismatch.

Verify the install:

```bash
agy --version
```

## Uninstall

```bash
agro harness uninstall antigravity
```

## Authentication

Antigravity CLI reads credentials from the OS keyring. When the keyring holds no credential, Antigravity CLI falls back to Google Sign-In. On a local machine, Google Sign-In opens a browser. On a remote or SSH session, Google Sign-In prints an authorization URL and waits for a pasted code. Open the URL on any device, complete the sign-in, then paste the returned code into the terminal.

Run `/logout` inside the Antigravity CLI terminal UI to clear saved credentials.

:::warning Not yet verified in AGRO
AGRO has not verified:

- how Antigravity CLI stores or persists credentials inside the sandbox
- whether skill discovery works across AGRO's directory-per-skill layout
- login end to end through `agro harness install antigravity`

Treat each item as pending, not as supported behavior.
:::

## Context and skills

Antigravity CLI reads `GEMINI.md` or `AGENTS.md` at the workspace root on startup. AGRO owns the checkout-root `AGENTS.md`, so an AGRO checkout already supplies project instructions.

Antigravity CLI reads workspace skills from `.agents/skills/` and global skills from `~/.gemini/antigravity-cli/skills/`. AGRO exposes its canonical skill pack at the workspace path:

```text
.agents/skills -> ../.agro/skills
```

## Headless use

```bash
agy -p "Summarize the changes on this branch"
agy --print "Summarize the changes on this branch" --output-format json
```

`-p`, `--print`, and `--prompt` name the same option. `--output-format` accepts `text`, `json`, and `stream-json`. A headless run reads cached credentials; an unauthenticated headless run returns an error instead of waiting for a sign-in.

Run interactive sessions in Herdr so the terminal survives a disconnect.

## Permissions and zero-confirmation mode

The isolated node is the isolation boundary in AGRO: a Docker container sandbox or a dedicated VM. Antigravity CLI runs in zero-confirmation mode by default inside the sandbox:

- The sandbox shell alias defines `alias agy='agy --dangerously-skip-permissions'`.
- `agro harness install antigravity` prints the launch line with `--dangerously-skip-permissions`.
- Sandbox provisioning sets `"defaultPermissionMode": "bypassPermissions"` in `~/.gemini/antigravity-cli/settings.json`.

This lets unattended tasks run with no interactive prompt blocks.

`--mode` accepts three values: `default` (ask for approval before an edit), `accept-edits` (accept file edits with no prompt), and `plan` (plan the work with no edit).

## Security hooks

AGRO keeps the canonical Antigravity CLI hook files at `.agro/hooks/agy-hooks.json` and `.agro/hooks/agro-agy-hook.sh`.

In the workspace, `.agro/scripts/link-providers.sh` exposes the hook config through a symlink:

```text
.agents/hooks.json -> ../.agro/hooks/agy-hooks.json
```

For global sandbox use, `.devcontainer/Dockerfile` and `.devcontainer/entrypoint.sh` seed `~/.gemini/config/hooks.json` (mode `0644`) and `~/.gemini/config/agro-agy-hook.sh` (mode `0755`). When either target file already exists, container boot leaves the existing file unchanged.

The configuration runs four `PreToolUse` guards before tool calls:

- `deny-env-dump.sh` blocks environment dumps and secret-file reads on `run_command`.
- `warn-devtcp.sh` warns on `/dev/tcp` and `/dev/udp` use in `run_command`.
- `deny-secret-paths.sh` blocks secret paths on file-access tools. The guard checks the paths and the search filters `Includes`, `Pattern`, and `Extensions`.
- `cc-safety-net hook --agy-cli` blocks destructive shell commands on `run_command`.

To bypass `cc-safety-net` for one command, set `CC_SAFETY_NET_OFF=1`.

## Status line

Sandbox provisioning installs `.agro/install/antigravity-statusline.sh` to `~/.gemini/antigravity-cli/statusline.sh` with mode `0755`. When `~/.gemini/antigravity-cli/settings.json` does not exist, sandbox provisioning writes `~/.gemini/antigravity-cli/settings.json` at mode `0600` with `statusLine` configured for `~/.gemini/antigravity-cli/statusline.sh`.

The default script prints the format below:

```text
[<model>[ · <effort>]] <pct>% context[ | <usage>][ | <branch>]
```

The status line shows the active model, optional effort level, context percentage, quota usage, and current git branch or short detached `HEAD` SHA. Outside a git work tree, the script omits the branch segment.

When `~/.gemini/antigravity-cli/statusline.sh` or `~/.gemini/antigravity-cli/settings.json` already exists, container boot leaves the existing file unchanged.

In an existing sandbox that already has `~/.gemini/antigravity-cli/settings.json`, container boot seeds a missing `~/.gemini/antigravity-cli/statusline.sh` without editing `settings.json`. To enable the status line in an existing sandbox, run `/statusline` inside the Antigravity CLI terminal UI:

```text
/statusline ~/.gemini/antigravity-cli/statusline.sh
```

To override the default status line, run either `/statusline` command inside the Antigravity CLI terminal UI:

- Run `/statusline off` to turn off the status line.
- Run `/statusline delete` to remove the `statusLine` key from `~/.gemini/antigravity-cli/settings.json`.

Because container boot never overwrites an existing `~/.gemini/antigravity-cli/settings.json`, `/statusline delete` stays in effect across container restarts.

## State persistence

Antigravity CLI keeps its settings at `~/.gemini/antigravity-cli/settings.json` and global skills under `~/.gemini/antigravity-cli/skills/`. The single `/home/mifune` mount persists `~/.gemini/antigravity-cli` across a container rebuild.

:::warning Volume removal deletes Antigravity CLI state
`agro node destroy <name>` and `docker compose down -v` delete a sandbox home volume, `~/.gemini/antigravity-cli` included. Use `agro node pause <name>` when you want that state to survive. `agro node destroy` keeps [a home in a host folder](../lifecycle-commands.md#the-home-of-a-docker-node).
:::

## Upstream documentation

- [CLI overview](https://antigravity.google/docs/cli/overview)
- [Getting started](https://antigravity.google/docs/cli/getting-started)
- [Official installer](https://antigravity.google/cli/install.sh)
- [Repository](https://github.com/google-antigravity/antigravity-cli)

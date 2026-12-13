# @mifune/agro

The **AGRO CLI** (`agro`) — create an [AGRO](https://github.com/mifunedev/agro)
Docker sandbox for coding agents and drive its lifecycle from the command line.

AGRO is a portable harness for running coding agents (Claude Code, Codex, Pi,
and others) in an isolated Docker sandbox, with the agent's identity and skills
versioned in git. This package is the standalone `agro` CLI that creates sandboxes and
manages their lifecycle.

## Install

```bash
npm install -g @mifune/agro
```

Then run it as `agro`:

```bash
agro --help
```

Or run it once without installing:

```bash
npx @mifune/agro sandbox install docker
```

Prefer a `curl | bash` bootstrap (also installs Node when missing)? `install.sh`
installs the prebuilt `agro` artifact from the latest GitHub release — it never
clones or builds on your machine:

```bash
curl -fsSL https://github.com/mifunedev/agro/releases/latest/download/install.sh | bash
```

### Requirements

- **Node.js ≥ 22** (24 recommended) on your `PATH`. Unlike the `install.sh` bootstrap,
  npm will not install Node for you.
- **Docker** and **git** for the sandbox lifecycle commands (`agro sandbox install`, `agro shell`).

## Quick start

Create a sandbox from any directory — no project checkout needed:

```bash
agro sandbox install docker   # wizard, then boot; writes ~/.agro/sandboxes/<name>/
agro sandbox list             # name, status, checkout
agro shell <name>             # open a zsh shell in the running container
```

To bind one of your own checkouts into the sandbox, equip it and pass `--checkout`:

```bash
cd your-project
agro vendor                                       # vendor .agro/ — and nothing else (compatibility window)
agro sandbox install docker --checkout "$PWD" --name your-project
```

`--repo` remains a supported alias for `--checkout`.

Add an agent harness or a tool at any point — this needs no rebuild. The verb is
the only door; nothing installs at boot:

```bash
agro harness list                 # what exists, and what is installed
agro harness install opencode     # install into the running sandbox
agro tool install herdr           # a fresh sandbox has no herdr
```

Everything else the sandbox ships — a headless browser, the GitHub CLI:

```bash
agro tool list                    # what is present, and what is installable
agro tool install agent-browser   # asks before the ~1 GB Chromium download
```

`agro harness` and `agro tool` also run **inside** the sandbox, where they install
into the current environment instead of driving the container over Docker
Compose. Detection is automatic (`/.dockerenv` plus `SANDBOX_NAME`); override it
with `AGRO_EXECUTION_TARGET=local` or `AGRO_EXECUTION_TARGET=docker-compose`.
`agro sandbox install` and `agro sandbox upgrade` remain host-only and say so.

## Commands

| Command | What it does |
|---|---|
| `agro sandbox install docker` | Create a sandbox: run the wizard, write the registry entry under `${AGRO_HOME:-~/.agro}/sandboxes/<name>/`, materialise the compose files and wrapper into it, and boot the container. Flags: `--name`, `--checkout <dir>` (alias `--repo <dir>`), `--home-mount <dir>`, `--yes`, `--image[=<ref>]`, `--no-build`, `--print-argv`. Any runtime other than `docker` exits 1 as an unknown runtime. |
| `agro sandbox list [--json]` | List the registry entries with name, container status, and bound checkout. |
| `agro sandbox upgrade <name> --version <X.Y.Z>` | Recreate one image-mode sandbox immediately with the specified official release image. Keep the home mount, named volumes, checkout, `.env`, and unrelated settings. |
| `agro shell [name]` | Open a `zsh` shell in the running sandbox container. When `name` is not a registered sandbox, open an SSH login shell on the hand with that name from `agro hands list`. |
| `agro stop [name]` | Stop the sandbox, preserving volumes. |
| `agro restart [name]` | Restart the sandbox service. |
| `agro logs [name]` | Tail the sandbox compose logs. |
| `agro ps [name]` | Show sandbox service status. |
| `agro destroy [name] [--yes]` | Remove the sandbox, wipe its named volumes (`docker compose down -v`), then delete the registry entry. Names the volumes, then requires you to type the sandbox name; refuses without a TTY unless `--yes` is passed. |
| `agro update [--dry-run]` | Upgrade the installed `agro` executable and nothing else, through the mechanism that installed it. npm-managed: when the owning prefix is the global npm prefix (`npm prefix -g`), run `npm i -g @mifune/agro@latest`; refuse any other prefix. Standalone (a regular `agro` file from `install.sh`): download `AGRO_JS_URL` (default: the latest `agro.js` release asset), verify its shebang and SemVer `--version`, and rename it over the file. Refuses image-shipped, source-checkout, symbolic-link, unresolvable, unwritable-directory, and downgrade cases; never uses `sudo`; a no-op when current. Project payload vendoring is `agro vendor` — see the compatibility note below. |
| `agro config show [--sandbox <name>]` | Print the resolved `agro.json` — every non-secret setting. |
| `agro config set <field> <value> [--sandbox <name>]` | Set one dotted `agro.json` field (`access.sshPort 2200`), validated against the schema. A secret key is refused with a pointer at `agro secret set`. |
| `agro config repo` | Create a repo on your GitHub account, keep the cloned-from upstream as the `agro` remote, point `origin` at yours, and push. Asks first and defaults to no; never runs without an interactive yes. |
| `agro config <integration>` | Configure an integration via an interactive wizard. |
| `agro secret set <KEY> [--sandbox <name>]` | Prompt for the value with the input hidden and write it to the gitignored `.env` (mode `0600`). The value is never taken from the command line, where shell history would keep it. |
| `agro secret list [--sandbox <name>]` | List the allow-listed keys that hold a value, with the values redacted. |
| `agro compose config` | Print the resolved compose configuration. |
| `agro harness <list\|install\|status>` | Install and inspect agent CLI harnesses. `install` is the only door: it probes the running sandbox, installs into the persistent home volume, and reports. It reads and writes no `agro.json` field, and needs no rebuild. |
| `agro tool <list\|install\|status>` | Install and inspect non-agent sandbox tools. Optional tools include `herdr`, `cloudflared`, `agent-browser`, `tailscale`, `code-server`, `ffmpeg`, `aws`, and `gws`. The image includes `gh` and the Docker CLI; `agro tool install` refuses both tools. Nothing installs at boot. The installer asks before a large download; `--yes` accepts the prompt. |
| `agro clipboard start [--port <port>]` · `agro clipboard stop` | Manage the detached file upload service inside the sandbox; default port 3500. |
| `agro gateway <args…>` | Manage a messaging client session (Slack bridge for `pi`/`hermes`, or the `openclaw` gateway). |
| `agro --version` | Print the CLI version. |
| `agro --help` | Show help; every subcommand also accepts `--help`. |

`agro.json` and the `.env` beside it are the only two configuration surfaces: `agro.json`
holds every non-secret setting, `.env` holds only the allow-listed secrets. Each has
two homes — a sandbox's registry entry (`--sandbox <name>`) and the project root
(no flag). See
[configuration](https://github.com/mifunedev/agro/blob/main/docs/configuration.md)
for the field reference.

`agro` is the only lifecycle door, on the host and in the sandbox, and every verb
runs `.agro/scripts/docker-compose.sh` — see
[lifecycle commands](https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md), which also
states the confirmation policy `agro destroy` carries.

`agro sandbox upgrade <name> --version X.Y.Z` runs only on the host. The command
requires an explicit release version and accepts a leading `v` or prerelease
suffix. The command refuses `latest`, absent entries, and build-mode entries.
The immediate container recreation interrupts active sessions, servers, and jobs.
The command keeps the home mount and named volumes; it never uses `down -v`.
A successful start records `image.ref`. On failure, the command keeps the prior
`image.ref` and attempts to restore the prior image. The command reports a failed
restoration. The command locks the entry during an upgrade. The command refuses
conflicting `AGRO_SANDBOX_IMAGE` values in the host shell or entry `.env` before recreation. See [lifecycle commands](https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md#upgrading-a-sandbox-image-agro-sandbox-upgrade).

`agro update` upgrades only the installed CLI. It does not recreate the sandbox
or change its image. During the compatibility window `agro vendor` vendors
`.agro/` into the current directory, equipping an empty checkout and upgrading an
equipped one (`--from <dir>` / `--from-remote [--ref <ref>]`, `--dry-run`, `--force`); it
writes nothing else and never prompts. `agro update` rejects those flags and points at
`agro vendor`. `agro vendor` prefers the payload bundled into the CLI itself; with `--from-remote`
(or no payload at all) it shallow-clones the public AGRO repo into a temp dir and
removes it after the run (`--ref <ref>` pins it). Root `docs/` remains project-owned and is
not part of that payload. Catalog and help output therefore links to the AGRO source
documentation instead of a path inside the equipped project.

The CLI writes no scaffold. It creates no `AGENTS.md`, no provider configuration, and no
`.gitignore` line beyond the `.env` line `agro secret set` adds inside a git checkout.

## Clipboard file handoff

Inside the existing sandbox, run `agro clipboard start` from the project directory.
Use `--port <port>` to select a port other than 3500.
The service needs tmux and binds only to loopback. Configure private forwarding
or an authenticated proxy for browser access. Treat the printed URL fragment as
a credential; never commit or share the full URL.

Paste images, or drop and select arbitrary files, including empty generic files.
Add distinct per-file captions, then select **Upload files**.
Only PNG, JPEG, and WebP receive previews; the server checks their signatures.
Other formats, including SVG and HTML, show inert metadata.
Limits are 10 files, 10 MiB per file, and 2000 characters per caption.
Names permit 1 to 1024 characters; MIME metadata permits at most 255 characters.
The 50 MiB raw JSON request limit includes base64 overhead.
Total file bytes can be lower.

Default private state, logs, and batches live under `~/.agro/clipboard/<project-id>/`.
`AGRO_HOME` optionally overrides the AGRO state home.
Completed batches use `${AGRO_HOME:-$HOME/.agro}/clipboard/<project-id>/batches/<batch-id>/`.
Directories use mode `0700`; attachments and manifests use mode `0600`.
Each schema-version-1 manifest has ordered `files[]` entries with absolute paths, captions, and image/file kinds.
The server generates filenames with bounded safe suffixes for generic files.
Copy the prompt to an agent with file-reading tools.
The agent must read every attachment and use image-capable tools for image entries.
Isolated workers need explicit file and manifest transfer, or an accessible shared mount with target-valid paths.
The service never serves, executes, extracts, converts, or scans uploaded content.

Run `agro clipboard stop` before manually deleting unwanted batch directories.
Repeated start and stop are safe; stop preserves uploaded files.
The service provides no automatic publication, file history browser, or agent dispatch.
See the [clipboard command reference](https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md#clipboard-files-agro-clipboard)
and [access setup](https://github.com/mifunedev/agro/blob/main/docs/connecting.md#clipboard-access).

## Documentation

- **Docs:** https://github.com/mifunedev/agro/tree/main/docs
- **Installation guide:** https://github.com/mifunedev/agro/blob/main/docs/installation.md
- **Source & issues:** https://github.com/mifunedev/agro

## License

[Apache-2.0](./LICENSE)

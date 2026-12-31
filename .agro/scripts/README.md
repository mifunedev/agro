# Control-plane scripts

These scripts support host lifecycle operations, sandbox runtime work, and CI.
Use `agro` for lifecycle operations; each script's callers determine its execution location.

| Scripts | Purpose |
| --- | --- |
| `install.sh` | Standalone `agro` CLI installer. |
| `docker-compose.sh`, `paths.sh`, `check-host-port.sh`, `agro-path` | Lifecycle execution, compatibility, and path resolution. |
| `link-providers.sh` | Create or check canonical provider links. |
| `gateway.sh` | Named messaging sessions. |
| `tailscaled.sh` | Start `tailscaled` once when the daemon is down, through systemd or the `agent-tailscaled` tmux session. |
| `provision-python.sh` | Sandbox Python defaults and kernel environment. |
| `sandbox-healthcheck.sh`, `sandbox-boot-smoke.sh`, `sandbox-upgrade-smoke.sh` | Runtime health, boot, and upgrade checks. |
| `verify-sandbox-image.sh`, `node-pnpm-parity.sh`, `check-pnpm-pin.sh` | Image and dependency parity checks. |
| `release-reservation.mjs`, `reserve-github-release.mjs`, `promote-release-latest.sh` | Release reservation and `latest` promotion after the `ghcr.io/mifunedev/agro:<version>` and `:sha-<sha>` image tags publish. |
| `npm-wait-version.sh` | Release artifact checks. |
| `git-maintenance.sh`, `locked-append.sh`, `closing-keywords.mjs` | Git maintenance, serialized appends, and issue-closing parsing. |
| `registry-portability.sh`, `registry-portability.md` | Portable-skill lint and its exception list. |
| `cli-first-install-smoke.sh`, `hermes-install-smoke.sh` | Installer smoke checks. |
| `migrate-harness-yaml.sh` | Legacy configuration migration. |
| `__tests__/` | Script tests. `pnpm run eval:routing` grades the [routing replay](https://github.com/mifunedev/agro/blob/main/docs/contributing.md#routing-replay). |

Source references:
[Python provisioning](https://github.com/mifunedev/agro/blob/main/docs/sandbox-python.md),
[release operations](https://github.com/mifunedev/agro/blob/main/docs/contributing.md#releases),
and [lifecycle commands](https://github.com/mifunedev/agro/blob/main/docs/lifecycle-commands.md).
Root `docs/` does not ship in the control-plane payload.

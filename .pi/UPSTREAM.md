# Upstream Tracking

## Provenance

| Property | Value |
|----------|-------|
| **Capability** | Messenger bridge (Telegram / WhatsApp / Slack / Discord / Matrix) |
| **Package** | `pi-messenger-bridge` ([tintinweb/pi-messenger-bridge](https://github.com/tintinweb/pi-messenger-bridge)) |
| **License** | MIT |
| **Install / load** | `npm install "github:ryaneggz/pi-messenger-bridge#468f02c8fc4a53779bb5dc737b3ecd63e7e24c21"` into gitignored `.pi/bridge/` (TEMPORARY exact-commit fork pin carrying Slack thread replies, delayed monitor replies, admin slash-command handlers, and deterministic Markdown-to-Slack `mrkdwn` formatting from [bridge #4](https://github.com/ryaneggz/pi-messenger-bridge/pull/4); the fork's `prepare` script builds `dist/` on install); loaded via `--extension` by `agro gateway slack` (foreground in Herdr by default, or opt-in `--headless` in the `client-slack-pi` tmux session under the self-healing supervisor `.devcontainer/client-slack-supervise.sh`, interactive on the pane TTY, no `--mode rpc`), together with `--append-system-prompt .pi/slack-prompt.md` and the sibling in-tree `.pi/bridge-recovery/` extension for Codex retry-recovery |
| **Vendored** | No — npm package dependency, not a port |

## Relationship Model

The Slack (and other transport) capability is now provided by the community
npm package **pi-messenger-bridge**. This is a **package dependency**, not a
vendored or hand-ported in-tree extension:

- The package is installed via npm into a gitignored `.pi/bridge/` directory and loaded via `--extension` by `agro gateway slack` (foreground in Herdr by default, or opt-in `--headless` in the `client-slack-pi` tmux session under the self-healing supervisor `.devcontainer/client-slack-supervise.sh` that restarts pi on the stale-ctx error and on crashes). pi runs interactive on the pane TTY (no `--mode rpc`), with `--append-system-prompt .pi/slack-prompt.md` and a sibling in-tree `.pi/bridge-recovery/` extension — NOT part of the npm package — co-loaded as a second `--extension` for Codex `previous_response_not_found` retry-recovery. It is **not** pinned in `.pi/settings.json` `packages[]`, so other Pi sessions do not load it — only the `agro gateway slack` session holds the Slack Socket-Mode connection.
- The pin in `.agro/scripts/gateway.sh`'s `FORK_PIN` **is** the review/bump artifact. It currently points at exact merged commit `github:ryaneggz/pi-messenger-bridge#468f02c8fc4a53779bb5dc737b3ecd63e7e24c21` (deterministic Markdown-to-Slack `mrkdwn` formatting from [bridge #4](https://github.com/ryaneggz/pi-messenger-bridge/pull/4), delayed Slack replies from [bridge #3](https://github.com/ryaneggz/pi-messenger-bridge/pull/3), plus thread replies and admin commands from [bridge #1](https://github.com/ryaneggz/pi-messenger-bridge/pull/1)); once upstream publishes a release, re-pin it to `pi-messenger-bridge@<release>`.
- Source lives upstream at `tintinweb/pi-messenger-bridge`; the harness consumes it as published, never edits it locally.
- Track the package by version pin only. The one current exception is the **temporary fork pin** above, authorized to ship deterministic Markdown-to-Slack `mrkdwn` formatting, Slack thread replies, delayed monitor replies, and admin slash-command handlers ahead of an upstream release; it reverts to a published `pi-messenger-bridge@<release>` as soon as the upstream PR lands. Do **not** vendor the package source into the tree.

This model keeps the integration thin: upstream maintains the multi-transport
bridge, the harness just pins which release it runs.

### Historical note

The harness previously shipped a **hand-built in-tree Slack extension** at
`.pi/extensions/slack/` (ported lineage from `earendil-works/pi-mono`, carried
as a one-way reviewed port). It was **removed in #481** in favor of the
maintained `pi-messenger-bridge` package after recurring reliability problems:
idle-death (the bridge process exiting at idle) and Codex
`previous_response_not_found` turn failures. The old port's sibling-dependency
table and customization log retired with it.

## Review Cadence

**Owner**: `@ryaneggz`
**Schedule**: Quarterly (check for a newer `pi-messenger-bridge` release)
**Last reviewed**: 2026-06-21

On each review:
1. Check whether `tintinweb/pi-messenger-bridge` has published a newer release.
2. If the release includes the fork fixes, set `FORK_PIN` in `.agro/scripts/gateway.sh` to `pi-messenger-bridge@<release>` and validate.
3. Verify the Slack transport still loads and bridges turns after the bump.

# US-013 Evidence: Restart Persistence and Isolated `--headless` Fallback

- **Tested commit:** `982b3ab3b84cf6319a138a28d7e1c68d54fa385d`
- **Location:** sandbox (`/home/sandbox/harness`)
- **Checks executed:**
  1. **Foreground restart persistence:**
     - Recorded SHA-256 of `{trustedUsers: .auth.trustedUsers, channels: .auth.channels}` in `~/.pi/msg-bridge.json` before stop (`trustedCount: 1`, `channelCount: 1`).
     - Stopped initial foreground session (`SIGTERM`); verified `slack.owner.lock` removed (`lock_exists=no`) and `gateway.sh status` reported `stopped`.
     - Restarted foreground `agro gateway slack`; verified `settings_hash_match=true` (`trustedCount: 1`, `channelCount: 1` preserved byte-for-byte without re-pairing).
     - Stopped restarted foreground session (`SIGTERM`); verified `lock_exists_after_fg_stop=no` and `gateway.sh status` reported `stopped`.
  2. **Isolated `--headless` tmux fallback:**
     - Ran `HARNESS=/home/sandbox/harness bash .agro/scripts/gateway.sh slack --headless` → `[gateway] client-slack-pi started` (exit `0`), `tmux ls` confirmed `client-slack-pi` live (`tmux_session=live`).
     - Ran `HARNESS=/home/sandbox/harness bash .agro/scripts/gateway.sh slack --headless --stop` → `[gateway] stopped client-slack-pi` (exit `0`), `lock_exists_after_headless_stop=no`, `gateway.sh status` reported `stopped`.
  3. **Docs & changelog:**
     - All 10 docs listed in Key Integration Points and `CHANGELOG.md` (`## [Unreleased]`) updated at `982b3ab3`, plus `docs/integrations/slack.md` leading-space DM troubleshooting note.
     - `pnpm typecheck` (exit `0`) and `pnpm test .agro/scripts/__tests__/gateway.test.ts .agro/cli/src/__tests__/lifecycle.test.ts .agro/scripts/__tests__/sandbox-routing.test.ts` (exit `0`, 162/162 passed).

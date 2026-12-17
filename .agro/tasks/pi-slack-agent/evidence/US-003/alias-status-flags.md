# US-003 Evidence: Alias, Status, and Headless Flag Compatibility

- **Tested commit:** `528237aac708ad08cfcb0e1c58ad2c9487712817`
- **Commands:**
  - `pnpm typecheck` → exit `0`
  - `pnpm test .agro/cli/src/__tests__/lifecycle.test.ts .agro/scripts/__tests__/gateway.test.ts` → exit `0` (`Test Files  2 passed (2)`, `Tests  110 passed (110)`)
  - `bash -n .agro/scripts/gateway.sh && shellcheck -S warning .agro/scripts/gateway.sh` → exit `0`
- **Verified matrix:**
  - `agro gateway pi` → prints deprecation notice naming `agro gateway slack` to `stderr` and routes to `slack`.
  - `agro gateway msg-bridge` / `msgbridge` → `open_msg_bridge` collapsed; prints deprecation notice naming `agro gateway slack` to `stderr` and routes directly to `slack`.
  - `agro gateway status` → live `foreground`/`headless` `$HOME/.pi/gateway/slack.owner.lock/meta` prints `mode`, `pid`, `owner`, `started_at` (exit `0`); absent or dead-PID stale lock reports `stopped` with no active owner (exit `0`); live `hermes` and `openclaw` tmux sessions still reported.
  - `--attach`, `--restart`, `--stop` on `slack`/`pi`/`msg-bridge` without `--headless` → prints guidance to `stderr`, exits `2`, touches no process; with `--headless` while live `mode=foreground` lock exists → prints guidance to `stderr`, exits `1`, leaves foreground PID and lock untouched; `hermes`/`openclaw` explicit flags unchanged.

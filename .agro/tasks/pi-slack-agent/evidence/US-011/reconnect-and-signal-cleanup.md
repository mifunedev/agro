# US-011 Evidence: Session Continuity Across Reconnects and Signal Cleanup

- **Tested commit:** `ca74c69507f2f3ff07735b8e5a134d97a69d85cd`
- **Commands:**
  - `pnpm typecheck` → exit `0`
  - `pnpm test .agro/scripts/__tests__/gateway.test.ts .agro/scripts/__tests__/slack-lock.test.ts .agro/scripts/__tests__/slack-wizard.test.ts` → exit `0` (`Test Files  3 passed (3)`, `Tests  153 passed (153)`)
  - `bash -n .agro/scripts/gateway.sh .agro/scripts/slack-lock.sh && shellcheck -S warning .agro/scripts/gateway.sh .agro/scripts/slack-lock.sh` → exit `0`
- **Verified checks:**
  - Persistent foreground session keeps the same Pi PID and single `slack.owner.lock` across client disconnect/reconnect; duplicate `gateway.sh slack` launch is rejected with owner metadata without starting a second Pi process; stdin/TTY reaches foreground `pi`.
  - `agro gateway status` reports identical `mode=foreground`, `pid`, `owner` (`herdr:...` via `HERDR_TAB`/`HERDR_PANE`/`HERDR_TAB_ID`/`HERDR_PANE_ID`), and `started_at` both before and after reconnect.
  - Clean exit (`0`), error exit (`7`), `SIGINT` (`130`), and `SIGTERM` (`143`) terminate child `pi` without orphans, verify owned `pid`, release `slack.owner.lock`, and allow immediate clean restart of `agro gateway slack`.

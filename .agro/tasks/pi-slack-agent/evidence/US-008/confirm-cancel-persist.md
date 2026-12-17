# US-008 Evidence: Confirmation, Cancellation, Persistence, and Direct Launch

- **Tested commit:** `bfb66dbdafb38eb54819b1a946b56a628bb762bd`
- **Commands:**
  - `pnpm typecheck` → exit `0`
  - `pnpm test .agro/scripts/__tests__/slack-wizard.test.ts .agro/scripts/__tests__/gateway.test.ts` → exit `0` (`Test Files  2 passed (2)`, `Tests  115 passed (115)`)
  - `bash -n .agro/scripts/gateway.sh && shellcheck -S warning .agro/scripts/gateway.sh` → exit `0`
- **Verified checks (real PTY):**
  - Displays resolved `agro_env_file` path and key names (zero token values) and requests explicit `[y/N]` confirmation.
  - Canceling (`n`, Enter, Ctrl-C, Esc) exits `0` with zero writes to `.env` and zero writes to `~/.pi/msg-bridge.json`, and does not launch Pi.
  - Confirming (`y`) persists validated keys via `agro secret set <KEY>` (verified against real `.agro/cli/dist/agro.js` backed by `setSecret`) with mode `0600` while preserving unrelated `.env` keys.
  - End-to-end `gateway.sh slack` confirm -> direct Pi launch in the same invocation -> second `gateway.sh slack` run skips wizard without prompting.
  - `agro secret set` write failure prints redacted error to `stderr`, exits nonzero, and does not launch Pi.

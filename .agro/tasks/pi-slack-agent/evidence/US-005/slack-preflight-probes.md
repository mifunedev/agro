# US-005 Evidence: Pre-Launch Slack Probes, Error Classification, and Redaction

- **Tested commit:** `72de87469cb4de8329cb99f0104549429f688b1a`
- **Commands:**
  - `pnpm typecheck` → exit `0`
  - `pnpm test .agro/scripts/__tests__/slack-preflight.test.ts .agro/scripts/__tests__/gateway.test.ts` → exit `0` (`Test Files  2 passed (2)`, `Tests  100 passed (100)`)
  - `bash -n .agro/scripts/gateway.sh && shellcheck -S warning .agro/scripts/gateway.sh` → exit `0`
- **Verified checks:**
  - `auth.test` probe (`10s` default timeout) classifies `invalid_auth`, `token_revoked`, `account_inactive` as rejected credentials and compares `x-oauth-scopes` against `.pi/install/slack-manifest.yaml` bot scopes.
  - `apps.connections.open` probe (`10s` default timeout) classifies `invalid_auth`/`not_authed` as rejected credentials and `socket_mode_not_enabled`/missing `connections:write` as unavailable Socket Mode.
  - Timeout and refused-connection failures classified as network errors; unexpected Slack API error codes (`ratelimited`, `internal_error`) report the error code and a generic diagnostic remedy.
  - Full redaction verified: zero `xapp-` or `xoxb-` substrings appear in `stdout` or `stderr` even when the mock Slack API echoes tokens in error payloads.
  - No-launch guard verified: `gateway.sh slack` blocks `npm` bridge install, `tmux`, and `pi` launch when preflight fails.

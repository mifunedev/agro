# US-001 Evidence: CLI Help and Dispatch

- **Tested commit:** `465543e6fedd436f24718f174aad426a61ca3a34`
- **Command:** `pnpm run build && node .agro/cli/dist/agro.js gateway --help && pnpm test .agro/cli/src/__tests__/cli-first-help.test.ts .agro/cli/src/__tests__/lifecycle.test.ts .agro/scripts/__tests__/gateway.test.ts`
- **Expected:** `agro --help`, `agro gateway --help`, and `gateway.sh --help` list `slack` and `--headless`; `agro gateway slack` routes to Pi.
- **Observed:**
  - `agro gateway --help` prints `agro gateway slack [--headless]                start the Pi Slack agent (--headless for tmux)`.
  - `agro --help` prints `agro gateway <args...>      Manage a messaging client session (slack [--headless]|hermes|openclaw|status)`.
  - Vitest: `Test Files  3 passed (3)`, `Tests  101 passed (101)`.
- **Exit code:** `0`

# US-006 Evidence: TTY, Non-TTY, and `--headless` Prompt Guard

- **Tested commit:** `311e5688234ee2cce8fd88614dad442f6d5a2901`
- **Commands:**
  - `pnpm typecheck` → exit `0`
  - `pnpm test .agro/scripts/__tests__/slack-wizard.test.ts .agro/scripts/__tests__/gateway.test.ts` → exit `0` (`Test Files  2 passed (2)`, `Tests  97 passed (97)`)
  - `bash -n .agro/scripts/gateway.sh && shellcheck -S warning .agro/scripts/gateway.sh` → exit `0`
- **Verified checks:**
  - Foreground real PTY with missing tokens starts `.agro/scripts/slack-wizard.mjs` with `--env-file "$SLACK_ENV"`.
  - Non-TTY (stdin or stdout not a TTY) with missing tokens prints each missing key name and `agro secret set <KEY>` remedy to `stderr`, exits nonzero, and reads nothing from stdin.
  - `agro gateway slack --headless` in a real PTY never prompts, prints missing key names and `agro secret set` remedy to `stderr`, and exits nonzero.
  - Both tokens present and valid skip the wizard without prompting in both TTY and non-TTY sessions.
  - Both tokens present in a real PTY and failing US-005 preflight skip the wizard, print the failed check and remedy via US-005, exit nonzero without launching Pi, and leave stored secrets byte-for-byte unchanged.

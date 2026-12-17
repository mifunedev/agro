# US-007 Evidence: Guided First-Time Interactive Setup Wizard

- **Tested commit:** `fa20896fb73389f9ba8a54656fba80268f8e3d62`
- **Commands:**
  - `pnpm typecheck` → exit `0`
  - `pnpm test .agro/scripts/__tests__/slack-wizard.test.ts` → exit `0` (`Test Files  1 passed (1)`, `Tests  21 passed (21)`)
- **Verified checks (real PTY):**
  - First-run setup prompts for both missing keys with step progress (`Step 1 of 2`, `Step 2 of 2`) and exact Slack settings paths (`Basic Information -> App-Level Tokens` for `xapp-`; `OAuth & Permissions -> Bot User OAuth Token` for `xoxb-`).
  - Partial setup prompts only for the single missing key (`Step 1 of 1`).
  - Masked input prints `*` and never echoes raw `xapp-` or `xoxb-` token values to stdout or stderr.
  - US-005 validation runs per key; retrying a failed key (`r`) re-prompts only the failed key without re-entering already-validated keys.
  - Keyboard navigation verified: backspace (`\x7f`), retry selection (`r`/`c`), cancel via Ctrl-C (`\x03`), Escape (`\x1b`), and retry cancel (`c`) exiting `0`.
  - `NO_COLOR=1` emits plain text with zero ANSI escape sequences (`/\x1b\[/`).

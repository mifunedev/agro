# US-010 Evidence: Foreground Pi Launch, Pin Check, and Failure-Path Lock Traps

- **Tested commit:** `138fd1f7b98b7c76498c175f35ec174a2caf6b0d`
- **Commands:**
  - `pnpm typecheck` → exit `0`
  - `pnpm test .agro/scripts/__tests__/gateway.test.ts .agro/scripts/__tests__/slack-lock.test.ts .agro/scripts/__tests__/slack-wizard.test.ts` → exit `0` (`Test Files  3 passed (3)`, `Tests  142 passed (142)`)
  - `bash -n .agro/scripts/gateway.sh .agro/scripts/slack-lock.sh && shellcheck -S warning .agro/scripts/gateway.sh .agro/scripts/slack-lock.sh` → exit `0`
- **Verified checks:**
  - Bridge install at `FORK_PIN` skipped when `$bridge_entry` exists and `.agro-pin` matches; installed/updated when absent or mismatched.
  - Foreground mode executes `pi --extension "$BRIDGE_ENTRY" --extension "$RECOVERY_ENTRY" --approve` directly without creating any tmux session.
  - `EXIT`, `INT`, `TERM`, and `HUP` traps release `slack.owner.lock` only when recorded `pid` matches owning PID.
  - Install failure (`npm install` error) and foreground `pi` nonzero exit print failure to `stderr`, release `slack.owner.lock`, exit nonzero, and print no readiness message.

# US-009 Evidence: Atomic Ownership Lock, Boot No-Autostart, and Headless Supervision

- **Tested commit:** `c59d5d5abf0d4cdc8af0659cea18151f6e423d49`
- **Commands:**
  - `pnpm typecheck` → exit `0`
  - `pnpm test .agro/scripts/__tests__/slack-lock.test.ts .agro/scripts/__tests__/gateway.test.ts .agro/scripts/__tests__/entrypoint.test.ts .agro/scripts/__tests__/sandbox-healthcheck.test.ts .agro/cli/src/lib/hands/__tests__/docker-provider.test.ts .agro/scripts/__tests__/slack-wizard.test.ts` → exit `0` (`Test Files  6 passed (6)`, `Tests  467 passed (467)`)
  - `bash -n .agro/scripts/slack-lock.sh .agro/scripts/gateway.sh .devcontainer/entrypoint.sh .devcontainer/client-slack-supervise.sh .agro/scripts/sandbox-healthcheck.sh && shellcheck -S warning .agro/scripts/slack-lock.sh .agro/scripts/gateway.sh .devcontainer/client-slack-supervise.sh` → exit `0`
- **Verified checks:**
  - Removed `gateway.sh pi` boot autostart (`.devcontainer/entrypoint.sh`), default `client-slack-pi` tmux healthcheck requirement (`.agro/scripts/sandbox-healthcheck.sh`), and `pi` from `GATEWAY_RESTORE_SCRIPT` (`.agro/cli/src/lib/hands/docker-provider.ts`); updated `docs/lifecycle-commands.md`.
  - Named tmux session `client-slack-pi` starts only with explicit `agro gateway slack --headless`.
  - Atomic `mkdir` lock `$HOME/.pi/gateway/slack.owner.lock` verified under 8-way concurrent contention and 6-way concurrent stale-PID reclaim; `$HOME/.pi/msg-bridge.lock` removed only after acquiring `slack.owner.lock`; live owner preserves both locks and prints owner metadata (`mode`, `pid`, `owner`, `started_at`) to `stderr` with nonzero exit.
  - Headless `client-slack-supervise.sh` records supervisor PID with `EXIT`/`INT`/`TERM`/`HUP` traps; `--headless --stop` and `--headless --restart` explicitly release `slack.owner.lock`.

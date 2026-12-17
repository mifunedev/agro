# US-002 Evidence: Bare `hermes` and `openclaw` Native Setup Guidance

- **Tested commit:** `8faecba67b5fb3848393f6c4872b3f0bef47f580`
- **Commands:**
  1. `bash .agro/scripts/gateway.sh hermes`
     - **Expected:** Print `hermes gateway setup` with resolved `HERMES_HOME` and `HERMES_GATEWAY_CWD`, exit `0`, zero side effects.
     - **Observed:**
       ```text
       Hermes gateway setup is managed natively by Hermes.
         HERMES_HOME=/home/sandbox/harness/.hermes
         HERMES_GATEWAY_CWD=/home/sandbox/harness

       Run:
         HERMES_HOME=/home/sandbox/harness/.hermes HERMES_GATEWAY_CWD=/home/sandbox/harness hermes gateway setup
       ```
     - **Exit code:** `0`
  2. `bash .agro/scripts/gateway.sh openclaw`
     - **Expected:** Print `openclaw configure` with resolved `OPENCLAW_STATE_DIR`, exit `0`, zero side effects.
     - **Observed:**
       ```text
       OpenClaw setup is managed natively by OpenClaw.
         OPENCLAW_STATE_DIR=/home/sandbox/harness/.openclaw

       Run:
         OPENCLAW_STATE_DIR=/home/sandbox/harness/.openclaw openclaw configure
       ```
     - **Exit code:** `0`
  3. `pnpm typecheck && pnpm test .agro/scripts/__tests__/gateway.test.ts`
     - **Expected:** Zero side effects on bare runs (no tmux, npm, package install, or file writes) and preserved `--attach`/`--restart`/`--stop` tmux lifecycle handling.
     - **Observed:** `tsc --noEmit` exit `0`; `gateway.test.ts` 52/52 passed (exit `0`).

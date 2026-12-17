# US-001 Evidence: Unknown Provider Exit 2 and Missing `pi` Error

- **Tested commit:** `465543e6fedd436f24718f174aad426a61ca3a34`
- **Commands:**
  1. `bash .agro/scripts/gateway.sh foo`
     - **Expected:** Usage guidance on `stderr`, exit `2`, no process started.
     - **Observed:** `[gateway] unknown client/command: foo` + usage on `stderr`; exit `2`. Verified no `npm` or `tmux` invocation in `gateway.test.ts`.
  2. `PATH="/usr/bin:/bin" bash .agro/scripts/gateway.sh slack`
     - **Expected:** Error naming `pi` on `stderr`, nonzero exit before bridge install or launch.
     - **Observed:** `[gateway] 'pi' not found on PATH — run inside the sandbox` on `stderr`; exit `1`. Verified no `npm` or `tmux new-session` invocation in `gateway.test.ts`.
- **Typecheck:** `pnpm typecheck` exited `0`.

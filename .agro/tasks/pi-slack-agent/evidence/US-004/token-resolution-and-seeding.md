# US-004 Evidence: Independent Token Resolution and `msg-bridge.json` Seeding

- **Tested commit:** `2382f909e0a2712388e4f45ed6e7cfb8028ed5e3`
- **Commands:**
  - `pnpm typecheck` → exit `0`
  - `pnpm test .agro/scripts/__tests__/gateway.test.ts .agro/scripts/__tests__/seed-msg-bridge.test.ts` → exit `0` (`Test Files  2 passed (2)`, `Tests  86 passed (86)`)
  - `bash -n .agro/scripts/gateway.sh .devcontainer/seed-msg-bridge.sh && shellcheck -S warning .agro/scripts/gateway.sh .devcontainer/seed-msg-bridge.sh` → exit `0`
- **Verified checks:**
  - Independent `PI_SLACK_APP_TOKEN` / `PI_SLACK_BOT_TOKEN` resolution across process env and `agro_env_file` (mixed env+file, per-key env override, quoted/CR values).
  - Absent `~/.pi/msg-bridge.json` created atomically with mode `0600`.
  - Existing `auth.trustedUsers`, `auth.channels`, and custom keys preserved on merge with mode `0600`.
  - Malformed or non-object JSON in `~/.pi/msg-bridge.json` prints error naming the file to `stderr`, exits nonzero, writes zero files, and blocks Pi launch.

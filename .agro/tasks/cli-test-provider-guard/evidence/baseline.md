# cli-test-provider-guard baseline

Head: `development` at `36e1abff`. Location: sandbox.

| Command | Exit |
|---|---|
| `pnpm typecheck` | 0 |
| `pnpm build:harness` | 0 |
| `npx vitest run` | 1 (3 failed, 5223 passed, 3 skipped; 146 files) |

Baseline failures:

- `slack-lock.test.ts` > US-009: the SIGINT and SIGTERM cases. This is a signal flake.
- `bundle-identity.test.ts` > standalone clipboard inside the actual sandbox. Another process holds port 3500.

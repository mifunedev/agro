# Baseline at `b4de696d`

- `pnpm run typecheck`: exit 0.
- `pnpm exec vitest run .agro/cli`: exit 1. 2906 tests passed, and 1 test failed.

Failing test: `.agro/cli/src/__tests__/bundle-identity.test.ts > standalone clipboard inside the actual sandbox > serves, uploads, isolates, refuses collisions, and cleans only owned sessions`.

The test expects the clipboard server on `127.0.0.1:3500` in this sandbox. The test also fails when it runs alone.

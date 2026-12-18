# Baseline: node-sizes

Branch `feat/1796-node-sizes` at the plan commit, based on `development` at `aa54327c`. Run in the sandbox on 2026-12-18.

- `pnpm typecheck`: exit 0.
- `npx vitest run`: 1 failed, 4963 passed, 3 skipped.

Baseline failures:

1. `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox > serves, uploads, isolates, refuses collisions, and cleans only owned sessions. The test needs port 3500, which a process of another session holds. Do not stop that process.
2. `.agro/scripts/__tests__/slack-lock.test.ts`: the SIGINT, SIGHUP, and SIGTERM cases of US-009 are flaky. This run passed them. A failure of one of these cases is a baseline failure.

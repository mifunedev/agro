# Baseline: banner-wording

Branch `feat/1798-banner-wording` at the plan commit, based on `development` at `6a45682d`. Run in the sandbox on 2026-12-18.

- `pnpm typecheck`: exit 0.
- `npx vitest run`: 2 failed, 5059 passed, 3 skipped.

Baseline failures:

1. `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox. The test needs port 3500, which a process of another session holds. Do not stop that process.
2. `.agro/scripts/__tests__/slack-lock.test.ts` > US-009 SIGTERM case. The SIGINT, SIGHUP, and SIGTERM cases of US-009 are flaky. A failure of one of these cases is a baseline failure.

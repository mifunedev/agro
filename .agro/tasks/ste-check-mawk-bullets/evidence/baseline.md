# Baseline: ste-check-mawk-bullets

Branch `bug/1358-ste-check-mawk-bullets` at `e5c6ecec`, in the sandbox.

- `pnpm typecheck`: exit 0.
- `npx vitest run .agro/skills`: 5 files, 217 tests passed.
- Known baseline failures of the full `npx vitest run`: the standalone clipboard case of `bundle-identity.test.ts`, and the intermittent US-009 SIGINT and SIGTERM cases of `slack-lock.test.ts`.
- Probe under `mawk 1.3.4 20250131`: the line `- Maybe it is good.` gets no finding, and the line `text maybe.` gets `HEDGE`.

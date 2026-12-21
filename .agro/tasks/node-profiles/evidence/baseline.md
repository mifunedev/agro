# Baseline (node-profiles)

- Commit: `e231350a` on `feat/1794-node-profiles`, from `origin/development` at `f3e62350`.
- Location: sandbox, `/home/sandbox/harness/.worktrees/task/node-profiles`.
- `pnpm typecheck`: exit 0.
- `npx vitest run`: exit 1. Test Files 1 failed, 145 passed (146). Tests 1 failed, 4909 passed, 3 skipped (4913).

Baseline failures:

- `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox > serves, uploads, isolates, refuses collisions, and cleans only owned sessions. The test needs port 3500, which a process of another session holds. Never stop that process.
- Known flake, not seen in this run: two cases of `slack-lock.test.ts`.

# Baseline

The base is `origin/development` at `f3a8e00a`, the merge of #1862.

The full suite ran on the same tree content at the head of #1862, `6ca40e78`:

- Typecheck: exit 0.
- Build: exit 0.
- `pnpm test`: 5540 passed, 1 failed, 6 skipped.

The one failure is the standalone clipboard test in `.agro/cli/src/__tests__/bundle-identity.test.ts`. The test failed because port 3500 was busy.

The slack-lock US-009 signal tests are also a known flake under load.

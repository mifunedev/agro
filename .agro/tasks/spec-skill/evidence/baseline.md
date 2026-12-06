# Baseline

Branch `skill/1731-spec-skill` at `1e1bced9`, host checkout, before the first wave.

- `pnpm test:scripts`: exit 1. 127 of 128 test files pass. 4003 tests pass, 7 fail, 9 skip.
- The 7 failures are all in `.agro/scripts/__tests__/herdr-default.test.ts` ("Pi clipboard defaults in the canonical zshrc"). This host has no `zsh` on `PATH`. The failures are not part of this task.
- `pnpm lint`: no root lint configured.

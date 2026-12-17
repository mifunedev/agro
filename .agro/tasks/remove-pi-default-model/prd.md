# PRD: Remove Project Default Model from Pi Harness

## Summary

Remove `defaultProvider` and `defaultModel` from `.pi/settings.json` so Pi defers to the operator's own Pi configuration or model selection on startup while keeping `"defaultThinkingLevel": "medium"` and all other settings unchanged. Update `.pi/extensions/__tests__/settings.test.ts`, `docs/harnesses/pi.md`, and `CHANGELOG.md` to match.

## User Stories

### US-001: Remove project default model from Pi settings, tests, docs, and changelog

Remove `defaultProvider` and `defaultModel` from `.pi/settings.json`, update `.pi/extensions/__tests__/settings.test.ts` to assert both are `undefined` while `defaultThinkingLevel` remains `"medium"`, update `docs/harnesses/pi.md` to state no project default provider or model is pinned, and add an `[Unreleased]` entry to `CHANGELOG.md` citing `#1774`.

**Acceptance Criteria**

- `jq '{defaultProvider, defaultModel, defaultThinkingLevel}' .pi/settings.json` outputs `defaultProvider: null`, `defaultModel: null`, `defaultThinkingLevel: "medium"`, and no other keys in `.pi/settings.json` change.
- `npx vitest run .pi/extensions/__tests__/settings.test.ts` passes (0 failures), and the updated test explicitly asserts `defaultProvider` and `defaultModel` are `undefined` and `defaultThinkingLevel` is `"medium"`.
- `pnpm test` and `pnpm typecheck` pass in the task worktree.
- `docs/harnesses/pi.md` reflects no pinned project default provider/model (no `openai-codex/gpt-6.3-astra` reference) while keeping `medium` thinking.
- `CHANGELOG.md` has a concise entry under `## [Unreleased]` citing `#1774`.
- `rg 'gpt-6\.3-astra' .pi/ docs/` returns no matches (historical `CHANGELOG.md` entries stay untouched).

## Acceptance Criteria

- **D1 (Settings):** `jq '{defaultProvider, defaultModel, defaultThinkingLevel}' .pi/settings.json` outputs `defaultProvider: null`, `defaultModel: null`, `defaultThinkingLevel: "medium"`, and no other keys in `.pi/settings.json` changed unexpectedly.
- **D2 (Unit tests — settings):** `npx vitest run .pi/extensions/__tests__/settings.test.ts` passes (0 failures), and the updated test explicitly asserts `defaultProvider` and `defaultModel` are `undefined`.
- **D3 (Full test suite & typecheck):** `pnpm test` and `pnpm typecheck` pass in the task worktree.
- **D4 (Docs & Changelog):** `docs/harnesses/pi.md` reflects no pinned project default provider/model (no stale `openai-codex/gpt-6.3-astra` reference) and `CHANGELOG.md` has an `[Unreleased]` entry citing the issue/PR.
- **D5 (No stale references):** `rg 'gpt-6\.3-astra' .pi/ docs/` returns no matches (historical `CHANGELOG.md` entries stay untouched).
- **D6 (PR & CI):** PR is open against `development` on `mifunedev/agro`, PR body includes D1–D6 evidence and a Lessons section, and GitHub Actions CI checks on the PR head are green.

## Lessons

- **Pre-existing port 3500 collision in `bundle-identity.test.ts`:** `pnpm test` in this sandbox failed on `.agro/cli/src/__tests__/bundle-identity.test.ts` (`serves, uploads, isolates, refuses collisions, and cleans only owned sessions`) on both the unmodified `origin/development` baseline (`af14ad06`) and after `US-001` (`888d0822`) because an unrelated process (`MainThread`, pid 3028562) already listens on port `3500` (`ss -tlnp | grep 3500`). Outcome: **dropped** (pre-existing environment collision outside this PR's scope; full test suite verified on GitHub Actions CI).


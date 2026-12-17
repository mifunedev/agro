# Plan: Restore `agro gateway pi` as Canonical Verb & Support Session Reattachment

## User Stories

- **US-001**: Restore `agro gateway pi` as canonical verb and add Pi session reattachment flags (`--session`, `--resume`/`-r`, `--continue`/`-c`) in `.agro/scripts/gateway.sh` and `.devcontainer/client-slack-supervise.sh`, with full test coverage in `.agro/scripts/__tests__/gateway.test.ts` and `.agro/scripts/__tests__/entrypoint.test.ts`.
- **US-002**: Update `.agro/cli/src/cli.ts` (`printAgroHelp`, `printGatewayHelp`, verify `parseGatewayArgs`) and CLI tests (`.agro/cli/src/__tests__/cli-first-help.test.ts`, `.agro/cli/src/__tests__/lifecycle.test.ts`) to lead with `agro gateway pi` and pass session flags verbatim.
- **US-003**: Update documentation (`docs/integrations/slack.md`, `docs/harnesses/overview.md`, `docs/harnesses/pi.md`, `docs/harnesses/hermes.md`, `docs/lifecycle-commands.md`, `README.md`, `.pi/UPSTREAM.md`, `.agro/skills/t3/references/sandbox-processes.md`) and `CHANGELOG.md` to use `agro gateway pi` as canonical and document `--session <id|path>`, `--resume [id|path]`, and `--continue`.

## Summary

Restore `agro gateway pi` as the canonical Pi Slack gateway verb alongside `hermes` and `openclaw`, keeping `slack` and `msg-bridge`/`msgbridge` working as deprecated aliases pointing to `agro gateway pi`. Add Pi session reattachment flags (`--session <path|id>`, `--session=<path|id>`, `--resume [path|id]`, `--resume=<path|id>`, `-r`, `--continue`, `-c`) in both foreground and `--headless` modes, with full argument validation (exit `2` on invalid/conflicting combinations) and restart-safe argument preservation in `.devcontainer/client-slack-supervise.sh`.

## Acceptance Criteria

- **D1 (Shell syntax & lint):** `bash -n .agro/scripts/gateway.sh .devcontainer/client-slack-supervise.sh` and `shellcheck` exit `0`.
- **D2 (Targeted gateway, supervisor & CLI tests):** `npx vitest run .agro/scripts/__tests__/gateway.test.ts .agro/scripts/__tests__/entrypoint.test.ts .agro/cli/src/__tests__/cli-first-help.test.ts .agro/cli/src/__tests__/lifecycle.test.ts` passes with 0 failures.
- **D3 (CLI build & full test suite):** `pnpm typecheck`, `pnpm build`, and `pnpm test` pass in the task worktree (disclosing any pre-existing sandbox port-3500 `bundle-identity.test.ts` baseline failure if present) and full suite passes on GitHub Actions CI.
- **D4 (Docs & Changelog):** `docs/integrations/slack.md`, `docs/harnesses/overview.md`, `docs/harnesses/pi.md`, `docs/lifecycle-commands.md`, and `CHANGELOG.md` updated cleanly; `docs-reference.test.ts` passes.
- **D5 (PR body & Manual review):** `manual-review-check.sh` exits `0`; PR body includes D1–D6 evidence, Manual review, and Lessons.
- **D6 (PR open & CI green):** PR is open and ready (`isDraft: false`) against `development` on `mifunedev/agro`, and all GitHub Actions CI checks on the PR head are green.

## Lessons

- **Updating `docs/lifecycle-commands.md` invalidates `sandbox-routing.test.ts` provenance hash.** Evidence: full `pnpm test` failed `.agro/scripts/__tests__/sandbox-routing.test.ts` with `Error: stale source: instructionSha256` because `docs/lifecycle-commands.md` is listed in `instructionFiles` in `.agro/scripts/__tests__/helpers/sandbox-routing.ts`. Outcome: fixed in this PR (refreshed `provenance.instructionSha256` in `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` via a bounded repair on US-003; `sandbox-routing.test.ts` passed 33/33).
- **Full-suite CPU load can trigger a timing flake in `slack-lock.test.ts` and port-3500 sandbox collision in `bundle-identity.test.ts`.** Evidence: both failed in the pre-edit baseline `pnpm test` run; `slack-lock.test.ts` passed 28/28 when run standalone (`npx vitest run .agro/scripts/__tests__/slack-lock.test.ts`). Outcome: dropped (pre-existing sandbox baseline behavior; verified on GitHub Actions CI).


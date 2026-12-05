# PRD: Reach console hands over Tailscale by alias

Status: DRAFT

## User Stories

### US-001: Console hand SSH host defaults to the alias

**Description:** As an operator on a brain in the tailnet, I want `agro hands` to reach a console hand at its alias. Then `exec`, `fetch`, and the `hand-<index>` push remote work through Tailscale SSH without a brain key in agro-console.

**Acceptance Criteria:**

- [ ] `toHand` in `.agro/cli/src/lib/hands/console-provider.ts` sets `sshHost` to the node alias when the node has an alias and a console `sshHost`. `sshDest` is `sandbox@<alias>`.
- [ ] When the node alias is null, `sshHost` is the console `sshHost`. When the console `sshHost` is null, `sshHost` and `sshDest` are null.
- [ ] `hostKeyAlias` stays the node uuid.
- [ ] A test proves that `agro hands exec <hand> -- <cmd>` on a console hand runs `ssh` with `sandbox@<alias>` and `HostKeyAlias=<uuid>`, and that the SSH options do not contain `BatchMode`.
- [ ] A test proves that `create --project` on a console hand points the remote `hand-<index>` at `sandbox@<alias>:projects/<owner>/<repo>`.
- [ ] A test proves that `list --json` and `create --json` print the alias as `sshHost` and `ssh sandbox@<alias>` as `ssh`.
- [ ] A test proves the alias-null fallback to the console `sshHost`.
- [ ] `npx vitest run .agro/cli/src/commands/__tests__/hands.test.ts .agro/cli/src/commands/__tests__/hands-project.test.ts` exits 0.
- [ ] `npm --prefix .agro/cli run typecheck` exits 0.

### US-002: Document console hands over Tailscale

**Description:** As an operator, I want the help text, the docs, and the sandbox skill reference to say how console hands connect. Then I know that the brain must join the tailnet, and I expect a one-time Tailscale SSH check.

**Acceptance Criteria:**

- [ ] The `agro hands --help` text in `.agro/cli/src/commands/hands.ts` states three facts for console hands. SSH connects to `sandbox@<alias>` over Tailscale. The brain must be in the same tailnet. The first connection can ask for a one-time Tailscale SSH check in a browser.
- [ ] `docs/lifecycle-commands.md` states the same three facts in the console hands section and no longer says `sandbox@<sshHost>` for console hands.
- [ ] The console column of the SSH destination row in `.agro/skills/sandbox/references/hands.md` reads `sandbox@<alias>` over Tailscale, and the console remote examples use `sandbox@<alias>`.
- [ ] `CHANGELOG.md` has one `### Changed` entry under `## [Unreleased]` that links issue #1726.
- [ ] `npx vitest run .agro/cli/src/commands/__tests__/hands.test.ts` exits 0.

### US-003: Manual review transcript

**Description:** As the advisor, I want a command transcript from a real brain so that the PR shows the change against a live console hand.

**Acceptance Criteria:**

- [ ] `.agro/tasks/console-hands-tailscale/evidence/manual-review.md` records `agro hands list --json` from the built CLI of the branch, and the console hand 96 row shows `sshHost` `tranquil-grove-j2r76c`.
- [ ] The transcript records `agro hands exec 96 -- hostname` from the built CLI of the branch, with its exit status. If Tailscale SSH asks for the browser check, the transcript records the prompt text and the status.
- [ ] The transcript runs only read-only commands and creates no hand.

## Summary

Console hands report `sshHost` `ssh-<alias>.mifune.io`. SSH to that host needs the brain public key in agro-console. On 2026-12-05, `agro hands exec` to hand 96 (`tranquil-grove-j2r76c`) failed with `Permission denied (publickey)` for that reason. The same hand is a tailnet peer named by its alias, and `ssh sandbox@tranquil-grove-j2r76c` works through Tailscale SSH.

The change sets the console hand `sshHost` to the alias in one place, `toHand`. Every consumer reads `sshHost` or `sshDest`: `exec`, `fetch` through `GIT_SSH_COMMAND`, the `hand-<index>` remote URL, and the printed connection info of `create`, `list`, and `--json`. So one mapping changes every surface.

A keyscan on 2026-12-05 showed the same ed25519 host key on `ssh-tranquil-grove-j2r76c.mifune.io` and on `tranquil-grove-j2r76c`. So the host key pin by uuid stays valid, and a brain that pinned the key before sees no mismatch.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/console-provider.ts` | `toHand` | Maps a console node to a `Hand`; sets `sshHost` and `sshDest` |
| `.agro/cli/src/commands/hands.ts` | `sshOptions`, `runSsh`, `gitEnv`, `pushProject`, `printRunning`, help text | Consume `sshHost` and `sshDest`; help text documents the destination |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | console fixtures with `sshHost` | Pin printed and JSON connection info |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts` | `RUNNING` fixture | Pins the remote URL and the fetch path |
| `docs/lifecycle-commands.md` | console hands section | Public reference |
| `.agro/skills/sandbox/references/hands.md` | provider table, remote examples | Agent reference |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro hands exec`, `fetch`, `create --project` | Behavior | SSH and git connect to `sandbox@<alias>` for console hands |
| `agro hands list`, `create` output and `--json` | Output | `sshHost` and `ssh` show the alias |
| `agro hands --help` | Text | Documents Tailscale, the tailnet requirement, and the one-time check |

## Storage

N/A: the change adds no persisted state. An existing brain remote `hand-<index>` keeps its old URL until `create --project` sets it again.

## Architectural Decisions

- The alias is the Tailscale host. The console names each tailnet peer by the hand alias, and MagicDNS resolves that name.
- The fallback to the console `sshHost` applies only when the node has no alias.
- No new config field. The operator scope is "hands over Tailscale" with the alias as the default host; a second transport knob has no current user (YAGNI).
- SSH stays interactive. The options do not add `BatchMode`, so the first Tailscale SSH check can show its browser link on the terminal.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/commands/__tests__/hands.test.ts` | exec destination and options; list and create JSON; alias-null fallback | US-001 |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts` | `create --project` remote URL; fetch | US-001 |

## Design Principles

- Change the one mapping that every consumer reads.
- Keep the host key pin by uuid.
- Do not assume non-interactive success on the first Tailscale SSH connection.

## Out of Scope

- Changes to exe.dev and docker hands.
- Rewriting an existing `hand-<index>` remote URL on a brain.
- Joining the brain to a tailnet. `agro tool install tailscale` owns that step.
- Registering brain keys in agro-console.

## Open Questions

None.

## Acceptance Criteria

- [ ] Each story passes with its evidence in the PR body under its story ID.
- [ ] CI is green on the PR against `main`.

## Lessons

# PRD: Reach console hands over Tailscale by alias

Status: DRAFT

## User Stories

### US-001: Console hand SSH host defaults to the alias

**Description:** As an operator on a brain in the tailnet, I want `agro hands` to reach a console hand at its alias. Then `exec`, `fetch`, and the `hand-<index>` push remote work through Tailscale SSH without a brain key in agro-console.

**Acceptance Criteria:**

- [ ] `toHand` in `.agro/cli/src/lib/hands/console-provider.ts` sets `sshHost` to the node alias when the node has an alias and a console `sshHost`. `sshDest` is `sandbox@<alias>`.
- [ ] When the node alias is null, `sshHost` is the console `sshHost`. When the console `sshHost` is null, `sshHost` and `sshDest` are null.
- [ ] `hostKeyAlias` stays the node uuid. (Superseded by US-006 for the alias path.)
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
- [ ] `.agro/scripts/__tests__/sandbox-skill.test.ts` expects `sandbox@<alias>:projects/<owner>/<repo>` for the console remote examples.
- [ ] `npx vitest run .agro/cli/src/commands/__tests__/hands.test.ts .agro/scripts/__tests__/sandbox-skill.test.ts` has no failure except the baseline failure "keeps validation contracts without teaching shell polling".

### US-003: Record the sandbox routing replay

**Description:** As a maintainer, I want the routing replay fixture recorded against the final instruction files. Then `sandbox-routing.test.ts` stays green after the docs change.

**Acceptance Criteria:**

- [ ] `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` holds the decisions for every case in `cases.json`. Fresh decision-only agents make the decisions against the final instruction files. The provenance equals `sourceProvenance()`.
- [ ] `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.

### US-004: Update the public console docs on mifune.dev

**Description:** As an operator who reads mifune.dev/docs, I want the console guide to say how `agro hands` reaches a console hand. Then the public docs match the CLI.

**Acceptance Criteria:**

- [ ] In `mifunedev/website`, `content/docs/console/connect.md` has a section that states four facts. From a brain in the same tailnet, `agro hands` connects to a console hand at `sandbox@<alias>` over Tailscale SSH. The alias is the tailnet name of the hand. This path needs no SSH key in the Console. The first connection can ask for a one-time Tailscale SSH check in a browser.
- [ ] The files `connect.md`, `getting-started.md`, `snapshots.md`, and `nodes.md` under `content/docs/console/` keep no unconditional claim of two kinds. One claim says that the `agro` CLI needs an SSH key. The other says that a node with no SSH key accepts no SSH connection.
- [ ] In the website worktree, `npm test`, `npm run lint`, `npm run check:docs-drift`, `npm run check:ste`, and `npm run build` exit 0.
- [ ] A PR against `master` of `mifunedev/website` is open, and its body names the URL of the agro PR.

### US-005: Manual review transcript

**Description:** As the advisor, I want a command transcript from a real brain so that the PR shows the change against a live console hand.

**Acceptance Criteria:**

- [ ] `.agro/tasks/console-hands-tailscale/evidence/manual-review.md` records `agro hands list --json` from the built CLI of the branch, and the console hand 96 row shows `sshHost` `tranquil-grove-j2r76c`.
- [ ] The transcript records `agro hands exec 96 -- hostname` from the built CLI of the branch, with its exit status. If Tailscale SSH asks for the browser check, the transcript records the prompt text and the status.
- [ ] The transcript runs only read-only commands and creates no hand.

### US-006: Pin the Tailscale host key under its own alias

**Description:** As an operator, I want a brain that pinned the console SSH host key to reach the hand over Tailscale, so that the upgrade does not fail strict host key checking.

**Acceptance Criteria:**

- [ ] `toHand` in `.agro/cli/src/lib/hands/console-provider.ts` sets `hostKeyAlias` to `<uuid>.tailscale` when `sshHost` is the alias, and to `<uuid>` when `sshHost` is the console `sshHost`.
- [ ] A test proves that `agro hands exec <hand> -- <cmd>` on a console hand with an alias runs `ssh` with `StrictHostKeyChecking=accept-new` and `HostKeyAlias=<uuid>.tailscale`, and that `fetch` and `create --project` put the same options in `GIT_SSH_COMMAND`.
- [ ] A test proves the pre-existing pin case: a `known_hosts` file that pins a key under `<uuid>` has no entry for the `HostKeyAlias` of the alias path, and the alias-null fallback still uses `HostKeyAlias=<uuid>`.
- [ ] `docs/lifecycle-commands.md` states that the brain pins the Tailscale host key under `<uuid>.tailscale` and the console SSH host key under `<uuid>`.
- [ ] `npx vitest run .agro/cli/src/commands/__tests__/ .agro/cli/src/lib/hands` exits 0, and `npm --prefix .agro/cli run typecheck` exits 0.

## Summary

Console hands report `sshHost` `ssh-<alias>.mifune.io`. SSH to that host needs the brain public key in agro-console. On 2026-12-05, `agro hands exec` to hand 96 (`tranquil-grove-j2r76c`) failed with `Permission denied (publickey)` for that reason. The same hand is a tailnet peer named by its alias, and `ssh sandbox@tranquil-grove-j2r76c` works through Tailscale SSH.

The change sets the console hand `sshHost` to the alias in one place, `toHand`. Every consumer reads `sshHost` or `sshDest`: `exec`, `fetch` through `GIT_SSH_COMMAND`, the `hand-<index>` remote URL, and the printed connection info of `create`, `list`, and `--json`. So one mapping changes every surface.

Tailscale SSH presents the host key of `tailscaled`, not the key of the console SSH host. A run from a separate brain (`agro-sbx-local`) on 2026-12-05 failed with `REMOTE HOST IDENTIFICATION HAS CHANGED` because that brain had pinned the console SSH host key under the uuid. An earlier keyscan from hand 96 to itself reached the local sshd and showed one key on both names; that result was wrong for other peers. So each transport pins its host key under its own alias: `<uuid>.tailscale` for the alias, `<uuid>` for the console SSH host.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/hands/console-provider.ts` | `toHand` | Maps a console node to a `Hand`; sets `sshHost` and `sshDest` |
| `.agro/cli/src/commands/hands.ts` | `sshOptions`, `runSsh`, `gitEnv`, `pushProject`, `printRunning`, help text | Consume `sshHost` and `sshDest`; help text documents the destination |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | console fixtures with `sshHost` | Pin printed and JSON connection info |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts` | `RUNNING` fixture | Pins the remote URL and the fetch path |
| `docs/lifecycle-commands.md` | console hands section | Public reference |
| `.agro/skills/sandbox/references/hands.md` | provider table, remote examples | Agent reference |
| `.agro/scripts/__tests__/sandbox-skill.test.ts` | clone retrieval assertions | Pins the console remote example text |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json` | provenance `instructionSha256` | Hashes `hands.md` and `docs/lifecycle-commands.md` |
| `mifunedev/website` `content/docs/console/connect.md` | SSH section | Public console guide |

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
- Each transport has its own `HostKeyAlias`: `<uuid>.tailscale` for the alias, `<uuid>` for the console SSH host. Strict checking stays `accept-new`. A pin made over one transport is never compared with the key of the other. The uuid base, not the alias, keys the pin, so a reused alias does not inherit a key.
- SSH stays interactive. The options do not add `BatchMode`, so the first Tailscale SSH check can show its browser link on the terminal.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/commands/__tests__/hands.test.ts` | exec destination and options; list and create JSON; alias-null fallback | US-001 |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts` | `create --project` remote URL; fetch | US-001 |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | alias-path `HostKeyAlias`; pre-existing uuid pin | US-006 |

## Design Principles

- Change the one mapping that every consumer reads.
- Pin each transport's host key under its own uuid-based alias.
- Do not assume non-interactive success on the first Tailscale SSH connection.

## Out of Scope

- Changes to exe.dev and docker hands.
- The `/docs/agro/*` pages of the website. A sync script copies them from `docs/` of this repository at each release tag.
- Blog posts under `posts/` of the website. Each post records one date.
- Rewriting an existing `hand-<index>` remote URL on a brain.
- Joining the brain to a tailnet. `agro tool install tailscale` owns that step.
- Registering brain keys in agro-console.

## Open Questions

None.

## Acceptance Criteria

- [ ] Each story passes with its evidence in the PR body under its story ID.
- [ ] CI is green on the PR against `main`.
- [ ] The companion PR on `mifunedev/website` is open, and CI is green on it.
- [ ] Each PR body names the URL of the other PR.

## Lessons

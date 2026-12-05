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

**Description:** As an operator, I want a brain with an old console host key pin to reach the hand over Tailscale. The upgrade must pass strict host key checking.

**Acceptance Criteria:**

- [ ] `toHand` in `.agro/cli/src/lib/hands/console-provider.ts` sets `hostKeyAlias` to `<uuid>.tailscale` when `sshHost` is the alias, and to `<uuid>` when `sshHost` is the console `sshHost`.
- [ ] A test proves that `agro hands exec <hand> -- <cmd>` on a console hand with an alias runs `ssh` with `StrictHostKeyChecking=accept-new` and `HostKeyAlias=<uuid>.tailscale`. It also proves that `fetch` and `create --project` put the same options in `GIT_SSH_COMMAND`.
- [ ] A test proves the pre-existing pin case. A `known_hosts` file pins a key under `<uuid>` and has no entry for the alias-path `HostKeyAlias`. The alias-null fallback still uses `HostKeyAlias=<uuid>`.
- [ ] `docs/lifecycle-commands.md` states that the brain pins the Tailscale host key under `<uuid>.tailscale` and the console SSH host key under `<uuid>`.
- [ ] `agro hands fetch <hand> --project <owner>/<repo>` reads the URL of the remote `hand-<index>`. When the URL does not start with `<sshDest>:`, `fetch` runs no `git fetch`, exits 1, and prints the `git remote set-url` command that points the remote at `<sshDest>:projects/<owner>/<repo>`. A test proves this for a remote at the console SSH host.
- [ ] The pre-existing pin test looks up the `HostKeyAlias` value from the built `ssh` arguments, not a constant.
- [ ] The `agro hands --help` text states that the brain pins a console hand host key under `<uuid>.tailscale` over Tailscale and under `<uuid>` at the console SSH host.
- [ ] The `CHANGELOG.md` entry states that `sshHost` in `list --json` and `create --json` is the alias for a console hand.
- [ ] `docs/lifecycle-commands.md` states the `fetch` refusal for a remote at another host.
- [ ] `fetch` compares the host of the remote URL with `sshHost`. It reads the host from `[user@]host:path` and from `ssh://[user@]host[:port]/path`. A remote at the same host fetches. A remote at another host gets the refusal. A URL of another form fetches as before. Tests prove the `ssh://` form at the same host and at another host.
- [ ] The `fetch` host comparison ignores case and accepts a host that starts with `<sshHost>.`, such as the tailnet FQDN. A bracketed IPv6 host does not parse, so `fetch` runs as before. Tests prove the FQDN form, an uppercase host, and the IPv6 form.
- [ ] `npx vitest run .agro/cli/src/commands/__tests__/ .agro/cli/src/lib/hands` exits 0, and `npm --prefix .agro/cli run typecheck` exits 0.

## Summary

Console hands report `sshHost` `ssh-<alias>.mifune.io`. SSH to that host needs the brain public key in agro-console. On 2026-12-05, `agro hands exec` to hand 96 (`tranquil-grove-j2r76c`) failed with `Permission denied (publickey)` for that reason. The same hand is a tailnet peer named by its alias, and `ssh sandbox@tranquil-grove-j2r76c` works through Tailscale SSH.

The change sets the console hand `sshHost` to the alias in one place, `toHand`. Every consumer reads `sshHost` or `sshDest`: `exec`, `fetch` through `GIT_SSH_COMMAND`, the `hand-<index>` remote URL, and the printed connection info of `create`, `list`, and `--json`. So one mapping changes every surface.

Tailscale SSH presents the host key of `tailscaled`, not the key of the console SSH host. On 2026-12-05, a run from a separate brain (`agro-sbx-local`) failed with `REMOTE HOST IDENTIFICATION HAS CHANGED`. That brain had pinned the console SSH host key under the uuid. An earlier keyscan from hand 96 to itself reached the local sshd. It showed one key on both names, which is wrong for other peers. So each transport pins its host key under its own alias: `<uuid>.tailscale` for the alias, `<uuid>` for the console SSH host.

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

- **Operator-approved sandbox-boundary exception.** This session ran directly on the VM `tranquil-grove-j2r76c` (hand 96), not in a sandbox. The operator approved that exception for this task. Outcome: dropped; an operator-approved exception for this task, with no rule change.
- **A self-connection proves nothing about Tailscale SSH.** A keyscan and an `exec` from hand 96 to its own alias reached the local sshd, not `tailscaled`. The keyscan showed one host key on both names, and the PRD first concluded that the uuid pin stayed valid. A separate brain then failed with `REMOTE HOST IDENTIFICATION HAS CHANGED`. Outcome: fixed in this PR (US-006, per-transport `HostKeyAlias`).
- **Upgrade path for brains with an old pin.** A brain that reached a console hand through the console SSH host holds a pin under `<uuid>`. The Tailscale path now pins under `<uuid>.tailscale`, so the first Tailscale contact accepts a new key and the old pin stays unused. Outcome: fixed in this PR (US-006, with a test that uses a real `known_hosts` file).
- **US-005 authority.** The brain token owns no hands: `hands list` returned `[]`, and `exec 96` returned HTTP 403 `BRAIN_TOKEN_TARGET_FORBIDDEN`. The advisor approved `--operator` for read-only commands. The CLI read its own login, and no agent read the credentials file. Outcome: dropped; a process observation, and every `--operator` run used read-only commands.
- **Owned files missed dependent tests and fixtures.** US-001 omitted `hands-docker.test.ts`, which failed CI on `d51fe348`. US-002 omitted `sandbox-skill.test.ts` and the routing replay fixture. Outcome: fixed in this PR (46478bde, the reopened US-002, and US-003).
- **A doc edit invalidates the routing replay.** `decisions.json` hashes `hands.md` and `lifecycle-commands.md`. Each edit needs fresh decision-only replays. Outcome: fixed in this PR (workers re-recorded the replay at 070e3deb, b436a1e2, and 02fea046).
- **Path guard.** A hook denied a command that referenced `~/.config`. The advisor dropped the command and used no workaround. Outcome: dropped; the guard held, and no workaround exists to fix.
- **Tooling.** `pnpm` is not installed on this VM, so the session used `npx -y pnpm@10.33.0`. Locally, 14 tests fail on a missing `zsh` and on umask 0077, and `sandbox-skill.test.ts` "keeps validation contracts without teaching shell polling" fails on `main` too. CI passes all of them. Outcome: dropped; tooling friction on this VM, and CI passes.
- **No override knob.** The PR adds no config field to pick the transport. The alias is the default, and the console SSH host is the fallback when a hand has no alias (YAGNI). Outcome: dropped; a judgment decision (YAGNI).
- **Upstream supervisor lesson (Duty 2 two-step send).** `herdr pane send-keys Enter` can arrive before Claude Code finishes ingesting a multi-line `herdr agent send`. The text then sits unsubmitted as "[Pasted text #N]" while both commands exit 0. A successful send proves nothing. After Enter, confirm submission: the agent goes to working, or the prompt line no longer shows the pasted text. If the prompt still shows "[Pasted text", press Enter again. Outcome: dropped; a process observation outside the changed surface, recorded as the supervisor directed.
- **R12 routing replay is borderline.** R12 returned `host` in two rounds. In round 3 it returned `hands` once, then `host` on one disclosed rerun. The docs delta was the `fetch` refusal only. Outcome: dropped; a test flake. The advisor authorized one rerun and kept the mismatch as evidence. A single-sample replay cannot separate a regression from model variance on this case.
- **Code review findings not changed.** `/code-review 1727` raised four findings this PR does not change. A brain outside the tailnet loses the console SSH path. The operator asked for the alias default, and the advisor added no override knob (YAGNI). The first Tailscale SSH check can block an unattended run. The operator confirms the Tailscale SSH browser check as the expected path for Tailscale. This PR treats the check as expected behavior, not as a finding. The PR adds no non-interactive workaround. A desktop hand may join the tailnet only after `tailscale up`, so `create --desktop --project` can fail. The alias may differ from the tailnet name (slug fallback, collision renames). Outcome: dropped. The operator confirmed the browser check as expected behavior. The other three wait for an operator decision on the transport design, and nobody has verified the last two.
- **Production branch for a test stub rejected.** A worker added an empty-URL skip to the `fetch` check to suit a fake runner. The advisor rejected it, and the fake runner now answers `get-url`. Outcome: fixed in this PR (2e16227a).
- **Review pass 2.** `/code-review 1727` at `1cfe3c8a` repeated the findings in the entry above. It also raised three new points. First, the `fetch` check matched a string prefix and refused an `ssh://` URL at the same host; US-006 round 3 fixed this (7f8fa6ec). Second, an old console remote needs one `git remote set-url`, and `fetch` prints that command; the PR does not rewrite remotes. Third, `hands.md` teaches `sandbox@<alias>` and does not name the alias-null fallback; the `fetch` refusal prints the right destination. The advisor left the last two unchanged, because a `hands.md` edit forces a new routing replay with a borderline case (R12). Outcome: fixed in this PR for the `ssh://` form (7f8fa6ec). The advisor dropped the other two: the refusal prints the fix, and a `hands.md` edit would force a new replay for a nit.
- **Review pass 3.** `/code-review 1727` at `765afdce` raised one fix and two new unverified risks. The fix: the `fetch` host check was case-sensitive, refused the tailnet FQDN, and misread a bracketed IPv6 host; US-006 round 4 fixed it (9febe985). Unverified risk 1: `.agro/scripts/tailscaled.sh` starts tailscaled with `--tun=userspace-networking`, so plain `ssh` from a sandbox brain may not resolve the alias. A `ProxyCommand` through `tailscale nc` would add a transport dependency, so the operator decides. Unverified risk 2: `create --project` may SSH before a new hand joins the tailnet. The advisor recorded two nits. The `hands.md` remote advice predates the `fetch` refusal, and the host check ignores user and port. Outcome: fixed in this PR for the host check (9febe985). The advisor dropped the two risks pending an operator decision, because a fix changes the transport design. The advisor dropped the two nits as judgment calls.
- **Review pass 4.** `/code-review 1727` at `43c3dcc9` raised no new finding to repair. It repeated the recorded items: the alias as the tailnet name, desktop hands, brains outside the tailnet, the operator-confirmed browser check, and old console remotes. It also raised three nits. First, the `fetch` check covers every provider; the advisor kept that, because a wrong-host fetch corrupts a pin for any provider. Second, `sameHost` accepts any `<sshHost>.` suffix, so it accepts the tailnet FQDN, and unparsed URL forms fetch as before. Third, the JSON `sshHost` change is in `CHANGELOG.md`. Outcome: dropped; every finding repeats an entry above or is a judgment call. The advisor wrote `reviewed`.

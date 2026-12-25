# PRD: console nodes use the login user from the console

Status: DRAFT

## User Stories

### US-001: The console provider reaches a node as its login user

**Description:** As an operator, I want the CLI to reach a console node as the login user that the console returns. Then a node with the user `mifune` works, and an older node stays `sandbox`.

**Acceptance Criteria:**

- [ ] `toNode` in `.agro/cli/src/lib/console-api.ts` reads `loginUser`. If `loginUser` is absent, `toNode` reads `sshUser`. If both are absent, the user is `sandbox`.
- [ ] A user value that does not match `^[a-z_][a-z0-9_-]{0,31}$` is malformed. The provider still resolves the node, and a node behind `sshProxy` keeps its proxy destination. For a node without a proxy, each verb that opens SSH (`exec`, `shell`, `fetch`, `create --project`, `update`) exits 1 with `hand <ref>: the console returned an invalid login user <value>`, where `<value>` is the JSON-escaped value. `create` and `describe` succeed, and `create` prints `ssh -` (`"ssh": null` with `--json`). `node list` and `node list --json` keep the row and its keys; `node list` has no `ssh` field.
- [ ] `toHand` in `.agro/cli/src/lib/hands/console-provider.ts` builds `sshDest` as `<user>@<alias>` over Tailscale and `<user>@<sshHost>` without an alias. A node with `sshProxy` keeps `<proxy.user>@<proxy.host>`.
- [ ] A test reaches a node with `loginUser: "mifune"` as `mifune@<alias>`, a node with only `sshUser: "sandbox"` as `sandbox@<alias>`, and a node with neither field as `sandbox@<alias>`.
- [ ] Failure environment, fresh `known_hosts`: the ssh argv for a `mifune` node still has `-o StrictHostKeyChecking=accept-new -o HostKeyAlias=<id>` (or `<id>.tailscale`) and `-- mifune@<host>`.
- [ ] Failure environment, stored git remote: with a remote `hand-<index>` at `sandbox@<alias>:projects/<owner>/<repo>` and `loginUser: "mifune"`, `node fetch` exits 1 and prints `git -C <project> remote set-url hand-<index> mifune@<alias>:projects/<owner>/<repo>`. `node create --project` sets the URL only of a remote that the CLI marked, and prints the previous URL. For an unmarked remote that differs only in the user, `node create --project` exits 1, prints the same `git remote set-url` command, and adds no mark.
- [ ] When `create --project` refuses a new hand for its login user, the error states that the hand exists and names `agro node destroy <name> --provider console`.
- [ ] The desktop next step and the help name the login user of the hand, not the fixed user `sandbox`.
- [ ] When `create --project` refuses a stale unmarked remote after it creates the hand, the error states that the hand exists and names `agro node destroy <name> --provider <provider>`.
- [ ] Failure environment, `--json` caller: `node create --provider console --json` and `node list --provider console --json` keep each key and its type; the `ssh` value is `ssh mifune@<alias>` for a running `mifune` node.
- [ ] Every test uses the fake console deps. No test and no command makes a live console call.
- [ ] `pnpm exec vitest run .agro/cli/src/lib/hands/__tests__/console-provider.test.ts .agro/cli/src/commands/__tests__` exits 0, and `pnpm run typecheck` exits 0.

### US-002: The help and the docs name the console login user

**Description:** As an operator, I want the help and the docs to state how the CLI picks the console login user. Then I can predict the SSH destination and fix a stored remote.

**Acceptance Criteria:**

- [ ] The `agro node` help in `.agro/cli/src/commands/hands.ts` says that SSH connects to `<user>@<alias>` for console hands, where `<user>` is `loginUser` from the console, then `sshUser`, then `sandbox`. The create line reads `ssh <user@host or ->`.
- [ ] `docs/lifecycle-commands.md` replaces "Console nodes keep the user `sandbox` until agro-console adopts the new image" with the console rule, and its console SSH lines use `<user>@<alias>`.
- [ ] `.agro/skills/agro/references/node.md` uses `<user>@<alias>` in the console SSH row and in the console remote lines, and names the rule.
- [ ] `CHANGELOG.md` has one `### Changed` entry under `## [Unreleased]`, at most 250 characters, that links the PR.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` reports no finding on the changed lines.

### US-003: Routing replay

**Description:** As a maintainer, I want the routing fixture to match the changed instructions so that `sandbox-routing.test.ts` stays green.

**Acceptance Criteria:**

- [ ] If no hashed routing file changes, the story records that no replay ran.
- [ ] Otherwise, one replay runs on `claude-opus-5-5` at a cost of 13 USD or less, 17 of 17 cases match, and `fixtures/sandbox-routing/decisions.json` is rebuilt.
- [ ] `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` exits 0.

### US-004: Manual review transcript

**Description:** As a reviewer, I want a command transcript so that I can check the console login user without a live console call.

**Acceptance Criteria:**

- [ ] `.agro/tasks/console-login-user/evidence/manual-review.md` records the built CLI help lines for the console SSH user (`node .agro/cli/dist/agro.js node --help`) and one run of the US-001 tests with its exit status.
- [ ] The transcript makes no live console call and starts no server. It passes each environment value inline on the command.

## Summary

agro-console PR #1088 (merged as `c8c065f9`) adds `loginUser` to each node response and each brain-token list entry. `sshUser` stays with the same value. A new console node gets `mifune` only when the console switch `features.mifuneLoginUser` is on; an existing node is `sandbox` (brief section 35a).

Verified current state: `toHand` in `.agro/cli/src/lib/hands/console-provider.ts:199` builds `sandbox@<host>` for every console node. `ConsoleNode` and `toNode` in `.agro/cli/src/lib/console-api.ts:51-193` read no user field. The `ssh` value of the `--json` row (`createdLine`, `sshCommand` in `hands.ts`), the git remote URL (`pushProject`, `${sshDest}:${folder}`), and the stored-remote check (`otherUser`) all derive from `sshDest`. Project paths on the hand are relative to the home (`projects/<owner>/<repo>`), so the home follows the login user. No console verb copies files; file copy uses git over the same `sshDest`.

Approach: read the user in `toNode`, validate it with the user-name rule of `node-user.ts`, and build `sshDest` from it in `toHand`. Every consumer then follows.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/lib/console-api.ts` | `ConsoleNode`, `toNode` | Read `loginUser`, then `sshUser`, then `sandbox` |
| `.agro/cli/src/lib/hands/console-provider.ts` | `toHand`, `readNode`, `awaitRunning` | Build `sshDest`; reject a malformed user for one-node verbs |
| `.agro/cli/src/lib/node-user.ts` | `USER_NAME`, `LEGACY_NODE_USER` | One user-name rule for docker and console |
| `.agro/cli/src/commands/hands.ts` | `createdLine`, `sshCommand`, `pushProject`, `otherUser`, help text | Read `sshDest` for the `--json` row, the git remote, and the stored-remote check; hold the help text |
| `docs/lifecycle-commands.md`, `.agro/skills/agro/references/node.md` | console SSH lines | Docs; the routing replay hashes both files |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro node ssh/exec/shell/fetch/create` (console) | Behavior | SSH destination uses the console login user |
| `agro node list/create --json` (console) | Value | `ssh` value names the login user; keys unchanged |
| Console API response | Read | New optional field `loginUser`; fallback `sshUser` |

## Storage

N/A. The CLI stores no user. The console stores it in `nodes.ssh_user`.

## Architectural Decisions

- The console response is the one source of the user. The CLI does not guess from the image or the node age.
- A malformed value fails one-node verbs, because an SSH connection as a wrong user fails later with a less clear error. `node list` keeps the row so that one bad node does not hide the others.
- The proxy destination keeps `sshProxy.user`, because the proxy contract owns that user.

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/lib/hands/__tests__/console-provider.test.ts` | `loginUser`, `sshUser` only, neither, malformed, proxy | User resolution and `sshDest` |
| `.agro/cli/src/commands/__tests__/hands.test.ts` | ssh argv, `--json` keys, malformed exit 1 | Verb behavior |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts` | stored `sandbox@` remote, `create --project` rewrite | Git remotes |
| `.agro/scripts/__tests__/sandbox-routing.test.ts` | replayed decisions | Routing fixture |

## Design Principles

- One source of truth: the console response.
- One user-name rule shared with the docker provider.
- No live console call in tests or in the manual review.

## Out of Scope

- The console switch `features.mifuneLoginUser` and console provisioning.
- exe.dev hands.
- A release.

## Open Questions

None.

## Acceptance Criteria

- [ ] The CLI reaches a console node as `loginUser`, then `sshUser`, then `sandbox`, and rejects a malformed value with a clear error.
- [ ] ssh, exec, shell, git remotes, and `--json` use the login user.
- [ ] The help, the docs, and `CHANGELOG.md` state the rule.
- [ ] If a hashed routing file changes, the replay matches 17 of 17 cases at 13 USD or less.
- [ ] CI: Harness and CI: Sandbox Boot Guard are green on the PR head, where they apply.

## Lessons

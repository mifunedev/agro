# Manual review: US-004

- Date: 2026-12-25 (06:26 UTC).
- Branch: `feat/1845-console-login-user`.
- Commit: `85198a04e3726757d0e468a2720920c1c1d96f9e`.
- Execution location: the sandbox, in the worktree `/home/sandbox/harness/.worktrees/task/console-login-user`.

Each command runs from the worktree root with stdin from `/dev/null`. No command needs an environment value. The review wrote no env file. The review made no console call, made no network call to a console, and started no server. Each block shows the observed output. The exit status follows each block.

## Build

```console
$ pnpm run build:harness

> @mifune/agro@0.55.0 build
> node build.mjs


  dist/agro.js  556.1kb

⚡ Done in 25ms
```

Exit status: 0. The build writes `.agro/cli/dist/agro.js` (556.1kb).

## Help

`node .agro/cli/dist/agro.js node --help` prints the full `agro node` help (372 lines). Exit status: 0. These lines name the console login user.

The SSH destination of a console hand (lines 358 to 362):

```text
runs `git fetch hand-<index>` in the brain project. For console hands, SSH
connects to <user>@<alias> over Tailscale. The user is loginUser from the
console, else sshUser, else sandbox. The alias is the tailnet name of the
hand. If the hand has no alias, SSH connects to <user>@<sshHost>, the console
SSH host. The brain must be in the same tailnet as the hand. The first
```

The `create` row of each hand (line 147):

```text
`hand <index> alias <alias> status <status> ssh <user@host or ->`. With
```

The desktop next steps (lines 127 to 129):

```text
exits with the placement status. The next steps: `tailscale up` and
`sudo passwd <user>` on the hand, where <user> is the login user of the hand,
then the .rdp file from the Connect card of the hand in the console. With `--json`,
```

The help names `<user>@<alias>`, the order loginUser, then sshUser, then sandbox, the row form `ssh <user@host or ->`, and `sudo passwd <user>` with `<user>` as the login user of the hand.

## US-001 tests

```console
$ pnpm exec vitest run .agro/cli/src/lib/hands/__tests__/console-provider.test.ts .agro/cli/src/commands/__tests__/hands.test.ts .agro/cli/src/commands/__tests__/hands-project.test.ts .agro/cli/src/commands/__tests__/shell-hand.test.ts
...
 Test Files  4 passed (4)
      Tests  571 passed (571)
   Start at  23:26:55
   Duration  1.24s (transform 1.12s, setup 32ms, import 1.55s, tests 917ms, environment 0ms)
```

Exit status: 0. A second run of the same files with `--reporter=verbose` gives the test names below. That run also reports 4 files and 571 tests passed, and exits 0.

| Case | Test file | Test name |
|---|---|---|
| loginUser mifune | `console-provider.test.ts` | `console provider login user > reaches a node with loginUser mifune as the resolved user over Tailscale` |
| loginUser mifune | `console-provider.test.ts` | `console provider login user > reaches a node with loginUser ahead of sshUser as the resolved user over Tailscale` |
| loginUser mifune | `hands-project.test.ts` | `console login user > runs exec as mifune with accept-new and the Tailscale host key alias` |
| loginUser mifune | `hands-project.test.ts` | `console login user > runs exec as mifune at the console SSH host without an alias` |
| loginUser mifune | `shell-hand.test.ts` | `agro shell <name> across sandboxes and hands > reaches a console hand with login user mifune through the console list` |
| sshUser only | `console-provider.test.ts` | `console provider login user > reaches a node with only sshUser sandbox as the resolved user over Tailscale` |
| sshUser only | `hands-project.test.ts` | `console login user > runs exec as sandbox for a node with only sshUser sandbox` |
| neither field | `console-provider.test.ts` | `console provider login user > reaches a node with neither field as the resolved user over Tailscale` |
| malformed user, resolution | `console-provider.test.ts` | `console provider login user > resolves a node with the malformed login user Mifune without an SSH destination` (also `1mifune`, `mi fune`, `root;rm`, and 33 `a` characters) |
| malformed user, resolution | `console-provider.test.ts` | `console provider login user > resolves a node with a malformed sshUser and no loginUser without an SSH destination` |
| malformed user, exec | `hands-project.test.ts` | `console login user > refuses exec on a malformed login user before any SSH call` |
| malformed user, shell | `shell-hand.test.ts` | `agro shell <name> across sandboxes and hands > reaches a console hand with login user Bad User through the console list` (exit 1, no SSH call) |
| malformed user, fetch | `hands-project.test.ts` | `console login user > refuses fetch on a malformed login user before any git call` |
| malformed user, create --project | `hands-project.test.ts` | `console login user > fails create --project on a malformed login user and touches no remote` |
| malformed user, update | `hands.test.ts` | `agro node console login user --json > refuses update without --provider on a malformed node before any SSH call` |
| proxy node | `console-provider.test.ts` | `console provider login user > reaches a proxy node as the proxy user whatever its login user is` |
| proxy node | `console-provider.test.ts` | `console provider login user > keeps the proxy user for a node with sshProxy` |
| proxy node | `hands-project.test.ts` | `console login user > runs exec on a proxy node as the proxy user whatever its login user is` |
| escaped control characters | `console-provider.test.ts` | `console provider login user > escapes control characters of a malformed login user` |
| escaped control characters | `console-provider.test.ts` | `console provider login user > escapes DEL, C1 controls, bidi overrides, and astral characters of a malformed login user` |
| escaped control characters | `hands-project.test.ts` | `console login user > escapes a control character of a malformed login user in the exec refusal` |
| stored sandbox@ remote, fetch | `hands-project.test.ts` | `console login user > refuses fetch from a stored sandbox remote and prints the mifune set-url command` |
| stored sandbox@ remote, create --project | `hands-project.test.ts` | `console login user > refuses an unmarked stored sandbox remote on create --project, prints the set-url command, and adds no mark` |
| --json keys | `hands.test.ts` | `agro node console login user --json > keeps each create key and its type and prints ssh mifune@<alias>` |
| --json keys | `hands.test.ts` | `agro node console login user --json > keeps each list key and its type for a mifune node and a malformed node` |
| --json keys | `hands.test.ts` | `agro node console login user --json > creates a malformed node and prints the create JSON line with ssh null` |

## Result

- The build exits 0. The built `agro node --help` exits 0 and names the console login user: `<user>@<alias>`, loginUser, then sshUser, then sandbox, `ssh <user@host or ->`, and `sudo passwd <user>`.
- The four US-001 test files pass: 4 files, 571 tests, exit status 0.
- The review made no console call, started no server, and wrote no env file.

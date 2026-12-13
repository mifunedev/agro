# PRD: Clipboard on any node behind a private proxy host

Status: APPROVED

## User Stories

### US-001: Probe the exe.dev private proxy

**Description:** As the advisor, I want measured facts about the exe.dev private proxy so that the design stories use real headers and bind rules.

**Acceptance Criteria:**

- [ ] The worker runs a throwaway Node HTTP listener on this VM at port `<probe port>` in the range 3000 to 9999. The listener logs the `Host`, `Origin`, `X-Forwarded-Host`, `X-Forwarded-Proto`, and remote address of each request.
- [ ] The worker runs `ss -ltn` before the listener starts and confirms that no listener holds the probe port. The worker sets `blocked` and stops no process when a listener holds the probe port.
- [ ] The probe runs the listener two times: one time bound to `127.0.0.1`, one time bound to `0.0.0.0`. For each bind, the operator opens `https://<vm>.exe.xyz:<probe port>/` in a signed-in browser. (external)
- [ ] `.agro/tasks/clipboard-proxy-host/evidence/proxy-probe.md` records, for each bind, whether the request arrived and the exact header values.
- [ ] The probe record states whether a browser `fetch` POST from the proxied page sends an `Origin` header, and its exact value.
- [ ] The worker stops each probe listener. No probe process remains in `ss -ltn` output.

### US-002: Remove the sandbox-only guard

**Description:** As an operator on an exe.dev VM without Docker, I want `agro clipboard start` and `agro clipboard stop` to run on the current node. Then clipboard needs no sandbox container.

**Acceptance Criteria:**

- [ ] `runClipboard` in `.agro/cli/src/commands/clipboard.ts` calls no sandbox detection. The worker deletes the `insideSandbox` dependency.
- [ ] With no `/etc/agro/sandbox`, no `/.dockerenv`, and no `AGRO_EXECUTION_TARGET`, `agro clipboard start` starts the service and prints the credential URL.
- [ ] The worker replaces the test `refuses the host before accessing project state` in `.agro/cli/src/__tests__/clipboard.test.ts`. The new test starts and stops the service on a node with no sandbox marker.
- [ ] `printClipboardHelp` and the `clipboard` line in `.agro/cli/src/cli.ts` contain no text that limits clipboard to the sandbox.
- [ ] `pnpm test` exits 0 and `pnpm typecheck` exits 0.

### US-003: Accept an allowed proxy host

**Description:** As an operator, I want `agro clipboard start --allow-host <hostname>` so that the service accepts requests through a private proxy host and still requires the token.

**Acceptance Criteria:**

- [ ] `parseClipboardArgs` accepts `--allow-host <hostname>` one or more times, in any order with `--port`.
- [ ] `parseClipboardArgs` rejects a value that holds a scheme, a port, a path, a wildcard, or whitespace. The error names the bad value and says "exact hostname".
- [ ] `State` in `clipboard.ts` stores `allowedHosts` as a string array. `readState` rejects a state file whose `allowedHosts` is not an array of exact hostnames.
- [ ] A repeated `start` with a different `--allow-host` set exits 1 and tells the operator to stop the service first.
- [ ] `trustedRequest` in `.agro/cli/src/lib/clipboard/server.ts` accepts a `Host` equal to an allowed host, with or without a port. The function accepts an `Origin` equal to `https://<Host>` or `http://<Host>` for that request.
- [ ] `trustedRequest` keeps the loopback rule unchanged. A request with a `Host` outside loopback and outside `allowedHosts` returns HTTP 403.
- [ ] Each `/api/*` request through an allowed host without a valid bearer token returns HTTP 401.
- [ ] The bind address follows the US-001 evidence. If the proxy reaches a `127.0.0.1` bind, the service keeps the `127.0.0.1` bind. If the proxy reaches only a `0.0.0.0` bind, `listenClipboardServer` binds `0.0.0.0` only when `allowedHosts` is not empty.
- [ ] With one allowed host, `start` prints `https://<host>:<port>/#token=<token>` in addition to the loopback URL.
- [ ] `.agro/cli/src/lib/clipboard/__tests__/server.test.ts` covers four cases. An allowed Host with a matching `https` Origin returns 201. An allowed Host with a foreign Origin returns 403. An unlisted Host returns 403. An allowed Host without a token returns 401.
- [ ] `.agro/cli/src/__tests__/clipboard.test.ts` covers the parse rules and the state validation for `allowedHosts`.
- [ ] `pnpm test` exits 0 and `pnpm typecheck` exits 0.

### US-004: Update docs and changelog

**Description:** As an operator, I want the docs to describe clipboard on any node and the allowed-host option so that the docs match the CLI.

**Acceptance Criteria:**

- [ ] Four doc sections contain no "sandbox-only" or "inside the sandbox" limit on clipboard. The sections are `docs/connecting.md` § Clipboard access, `docs/lifecycle-commands.md` § Clipboard files, `docs/security-considerations.md` § Clipboard upload boundary, and `.agro/cli/README.md` § Clipboard file handoff.
- [ ] The same four sections document `--allow-host <hostname>`. Each section tells the operator to list only a host behind access control, such as an exe.dev private proxy host.
- [ ] `docs/connecting.md` gives an exe.dev example: `agro clipboard start --allow-host <vm>.exe.xyz`, then open `https://<vm>.exe.xyz:3500/#token=<token>`.
- [ ] The row for `agro clipboard` in `docs/lifecycle-commands.md` line 53 and in `.agro/cli/README.md` line 108 shows `--allow-host`.
- [ ] `CHANGELOG.md` `## [Unreleased]` has one `### Changed` entry for the removed guard and the new `--allow-host` option, with the issue link [#1704](https://github.com/mifunedev/agro/issues/1704).
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` exits 0 for each changed doc section.

### US-005: Record manual review evidence

**Description:** As the advisor, I want a command transcript and a proxy upload record so that Close can fill the PR manual review section.

**Acceptance Criteria:**

- [ ] `.agro/tasks/clipboard-proxy-host/evidence/manual-review.md` records `agro clipboard start --port <free port> --allow-host <vm>.exe.xyz` on this VM with no sandbox marker, and the exit status. The transcript redacts the token.
- [ ] Before start, the transcript shows `ss -ltn` output that proves `<free port>` is free. If the port is busy, the story sets `blocked` and stops no process.
- [ ] The run sets `AGRO_HOME` inline to a new temp path. The temp path does not exist before the run. The story deletes no existing data.
- [ ] The operator opens the printed `https://<vm>.exe.xyz:<free port>/` URL and uploads one PNG with a caption. The transcript records the batch path and the manifest. (external)
- [ ] The transcript records `curl -s -o /dev/null -w '%{http_code}' -H 'Host: evil.example' http://127.0.0.1:<free port>/` and its output `403`.
- [ ] The transcript records `agro clipboard stop`, its exit status, and the removal of the temp `AGRO_HOME` path.

## Summary

`agro clipboard` starts a token-protected upload page in a named tmux session. Two rules block use on an exe.dev VM:

1. `runClipboard` refuses to run unless `runningInsideSandbox` returns true (`.agro/cli/src/commands/clipboard.ts:147`). Detection needs `/etc/agro/sandbox`, or `/.dockerenv` with `SANDBOX_NAME` (`.agro/cli/src/lib/execution/detect.ts:19-30`). An exe.dev VM has neither file, so the operator must set `AGRO_EXECUTION_TARGET=local`.
2. `trustedRequest` accepts only a loopback `Host` and an `Origin` equal to `http://<Host>` (`.agro/cli/src/lib/clipboard/server.ts:67-71`). `listenClipboardServer` binds only loopback (`server.ts:114-119`). A request through `https://<vm>.exe.xyz:3500/` returns HTTP 403 with `Loopback Host and matching Origin required`.

The service writes no Docker-specific state, so the sandbox guard protects nothing on a VM. Selected approach: delete the guard, and add an explicit allow list of proxy hostnames. Token authentication, private storage, and the loopback rule stay. The agro-console key `AUTH_DEV_LOGIN_HOSTS` uses the same exact-hostname allow list.

## Key Integration Points

| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/cli/src/commands/clipboard.ts` | `runClipboard`, `parseClipboardArgs`, `printClipboardHelp`, `State`, `readState`, `serve` | Guard removal, flag parse, state persistence |
| `.agro/cli/src/lib/clipboard/server.ts` | `ClipboardServerOptions`, `trustedRequest`, `listenClipboardServer` | Host and Origin policy, bind address |
| `.agro/cli/src/lib/clipboard/page.ts` | `readToken` | Keys the session token by `location.origin`; works unchanged for an `https` origin |
| `.agro/cli/src/lib/execution/detect.ts` | `runningInsideSandbox` | Import removed from `clipboard.ts`; other callers keep it |
| `.agro/cli/src/cli.ts` | help line 155, dispatch line 1300 | Help text |

## Interface Integration Points

| Surface | Change Type | Description |
|---|---|---|
| `agro clipboard start` | New flag | `--allow-host <hostname>`, repeatable |
| `agro clipboard start` / `stop` | Behavior | Runs on any node; no sandbox refusal |
| HTTP Host and Origin policy | Extended | Allowed hosts join loopback |
| `docs/connecting.md`, `docs/lifecycle-commands.md`, `docs/security-considerations.md`, `.agro/cli/README.md` | Docs | Remove sandbox limit; document flag |

## Storage

The private state file `${AGRO_HOME:-$HOME/.agro}/clipboard/<project-id>/state.json` gains the field `allowedHosts`. The file keeps mode `0600` and the 4096-byte cap. Batch storage does not change.

## Architectural Decisions

- The CLI flag is the only source of allowed hosts. No env key and no `agro.json` field hold the list.
- The bearer token stays the authentication for each `/api/*` request. The allow list only widens the `Host` and `Origin` check.
- The service binds `0.0.0.0` only when US-001 proves that the proxy cannot reach a loopback bind, and only when `allowedHosts` is not empty.
- Surfaces: host and sandbox, applied (clipboard runs on either). Lifecycle door, applied (`agro clipboard`). Canonical and provider surfaces, not applicable (no skill or hook change). Root and scaffold, applied (vendored CLI). Interactive and headless, applied (named tmux, unchanged). Local and remote, applied (proxy access). Parallel operation, not applicable (one service per project path, unchanged). Public documentation, applied (US-004). Verification, applied (US-002, US-003, US-005).

## Test Plan (TDD)

| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/cli/src/__tests__/clipboard.test.ts` | start and stop with no sandbox marker | US-002 guard removal |
| `.agro/cli/src/__tests__/clipboard.test.ts` | `--allow-host` parse accept and reject cases; state `allowedHosts` validation | US-003 input rules |
| `.agro/cli/src/lib/clipboard/__tests__/server.test.ts` | allowed Host with `https` Origin 201; foreign Origin 403; unlisted Host 403; no token 401 | US-003 HTTP policy |
| `.agro/cli/src/lib/clipboard/__tests__/server.test.ts` | `refuses non-loopback listen wrapper before binding`, updated per US-001 | US-003 bind rule |

## Design Principles

- Keep the smallest change: one flag, one state field, one widened check.
- Keep one source of truth for allowed hosts: the start command.
- Keep the token as the security boundary. A hostname is not a credential.
- Write no explanatory comments in tracked code.

## Out of Scope

- Public tunnels and `ssh exe.dev share set-public`.
- A proxy host list in `agro.json` or an env key.
- Changes to batch storage, upload limits, or the page layout.

## Open Questions

1. Does the exe.dev proxy reach a service bound to `127.0.0.1`? US-001 answers this question.
2. Which `Host` header does the exe.dev proxy forward: the public hostname or the upstream address? US-001 answers this question.

## Acceptance Criteria

- [ ] On an exe.dev VM without Docker, the operator runs `agro clipboard start --allow-host <vm>.exe.xyz`. The operator opens the printed URL through the private proxy. An upload stores one batch.
- [ ] A request with an unlisted `Host` returns HTTP 403, and an `/api/*` request without the token returns HTTP 401.
- [ ] `pnpm test` exits 0 and `pnpm typecheck` exits 0.

## Lessons

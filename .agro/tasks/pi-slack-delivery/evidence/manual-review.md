# US-002: Local and published bridge review

Sandbox directory: `/home/sandbox/harness/.worktrees/bug/pi-slack-delivery`.

## Command transcript

```text
$ mktemp -d /tmp/agro-local-bridge.XXXXXXXX
/tmp/agro-local-bridge.bGZcnxNg
exit 0
$ AGRO_LOCAL_BRIDGE_ENTRY=/tmp/agro-local-bridge.bGZcnxNg/dist/index.js pnpm test .agro/scripts/__tests__/gateway.test.ts -t 'routes delayed Slack replies'
Error: Expected an absolute path to a local bridge build: /tmp/agro-local-bridge.bGZcnxNg/dist/index.js
1 failed | 42 skipped (43)
exit 1 (expected; no fallback)
$ rmdir /tmp/agro-local-bridge.bGZcnxNg
exit 0
$ AGRO_LOCAL_BRIDGE_ENTRY=/home/sandbox/harness/projects/ryaneggz/pi-messenger-bridge/.worktrees/bug/pi-slack-delivery/dist/index.js pnpm test .agro/scripts/__tests__/gateway.test.ts
43 passed (43)
exit 0
$ pnpm test .agro/scripts/__tests__/gateway.test.ts
42 passed | 1 skipped (43)
exit 0
$ pnpm typecheck
tsc --noEmit
exit 0
$ git diff --check
exit 0
```

## Mock Slack results

Each request chained two monitors. The test checked the acknowledgment before the second monitor and all posts after an unrelated local turn.

| Destination | Thread ID | Posts in order | Count |
|---|---|---|---:|
| `C123` | `100.001` | `ack`, `success` | 2 |
| `C123` | `100.001` | `ack`, `blocked` | 2 |
| `D123` | none | `ack`, `success` | 2 |
| `D123` | none | `ack`, `blocked` | 2 |

The mock recorded eight posts and no internal or unrelated messages.
The initial run used the local worktree build before the pin changed.

## Published bridge

The advisor installed the merge commit from bridge PR #3 and verified the lock file.

```text
$ npm install --prefix /tmp/agro-delivery-pin.ajVNUYbR --no-fund --no-audit github:ryaneggz/pi-messenger-bridge#2a543d15235656aa2321310c1a0378df8dd3a6fa
exit 0
```

The worker tested that installation directly before and after the gateway pin change.

```text
$ AGRO_LOCAL_BRIDGE_ENTRY=/tmp/agro-delivery-pin.ajVNUYbR/node_modules/pi-messenger-bridge/dist/index.js pnpm test .agro/scripts/__tests__/gateway.test.ts
43 passed (43)
exit 0 (both runs)
$ pnpm test .agro/scripts/__tests__/gateway.test.ts
42 passed | 1 skipped (43)
exit 0
$ pnpm typecheck
tsc --noEmit
exit 0
```

Each explicit run matched the eight posts above. Vitest warned about missing source files for three source maps. The mocks loaded without a fixture copy. No test contacted Slack, changed installed files or restarted the gateway.

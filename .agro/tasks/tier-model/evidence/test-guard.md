# P2-US-011 step 0: vitest guard against real Docker calls

Execution directory: `.worktrees/feat/1757-tier-model`, base HEAD `45d1043c`.

## Design

- `vitest.config.ts` is the only vitest configuration (`git ls-files | grep -i vitest`
  lists `vitest.config.ts` and `.agro/cli/vitest.global-setup.mjs`). `package.json`
  `test`, `test:scripts`, and `test:coverage` all run `vitest run` with it.
- `test.env` sets, for every test worker:
  - `DOCKER_HOST=unix:///nonexistent/agro-vitest-guard.sock`: a real docker binary
    called by absolute path (`/usr/bin/docker`) reaches no daemon.
  - `DOCKER_CONFIG=.agro/scripts/__tests__/helpers/docker-guard`: no `config.json`,
    so no stored context can redirect the CLI.
  - `PATH=<docker-guard>:$PATH`: the shim `docker` prints
    `agro vitest guard: unstubbed docker call` to stderr and exits 97.
- `docker compose ...` resolves `docker` through PATH. `.agro/scripts/docker-compose.sh`
  ends in `exec docker compose "${args[@]}" "$@"` (line 193) and probes with
  `command -v docker` / `docker ps` (lines 162-163): all resolve to the shim.
- Permanent probe: `.agro/scripts/__tests__/vitest-docker-guard.test.ts`. It calls only
  `docker version` and `docker ps --filter name=p2tm-guard-none`.

## 1. Probe with the guard

`npx vitest run .agro/scripts/__tests__/vitest-docker-guard.test.ts` exit 0:

```
 Test Files  1 passed (1)
      Tests  3 passed (3)
```

Direct read-only check of the absolute binary with the guard socket:
`DOCKER_HOST=unix:///nonexistent/agro-vitest-guard.sock /usr/bin/docker version` exit 1:

```
failed to connect to the docker API at unix:///nonexistent/agro-vitest-guard.sock; check if the path is correct and if the daemon is running: dial unix /nonexistent/agro-vitest-guard.sock: connect: no such file or directory
```

## 2. Probe without the guard (uncommitted revert, then restored)

`git show HEAD:vitest.config.ts > vitest.config.ts`, then
`npx vitest run --reporter=verbose .agro/scripts/__tests__/vitest-docker-guard.test.ts` exit 1:

```
 × points DOCKER_HOST at the unreachable guard socket   → expected undefined to be 'unix:///nonexistent/agro-vitest-guard…'
 × refuses docker on PATH with the guard message        → expected +0 to be 97
 × reaches no daemon through the absolute docker path   → expected +0 not to be +0
 Test Files  1 failed (1)
      Tests  3 failed (3)
```

Without the guard the real `docker version` reached the host daemon (exit 0). The
guarded config was then restored from a scratch copy; `git diff --stat` showed the 4
added lines again.

## 3. Gates (guard in place)

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm typecheck` | 0 | `tsc --noEmit` clean |
| `pnpm build` | 0 | `dist/agro.js 538.0kb` |
| `pnpm test` | 0 | 140 files passed; 4601 tests passed, 3 skipped; 0 guard messages in output |
| `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` | 0 | 33 passed |

## 4. Behavior change and uncovered paths

- New skip: `compose-config-path-parity.test.ts` > "resolves the same service through
  the wrapper and the VS Code path" is `it.skipIf(!dockerComposeAvailable)`, and
  `docker compose version` now hits the shim (exit 97), so the test skips (baseline 2
  skipped, now 3). It ran the real `docker compose config` (daemonless, read-only).
- Uncovered: a test that spawns a real docker binary by absolute path with an env that
  drops `DOCKER_HOST` (or sets `DOCKER_CONTEXT`/`DOCKER_HOST` itself) reaches the
  default `/var/run/docker.sock`. A grep of `env: {` literals without a spread in
  tests found no such real docker call: the docker-provider, hands, and t3 tests pass
  those env objects to injected fake runners; the clean-env spawns (`boot-banner`,
  `entrypoint`, `install`, `tool-catalog`) start no docker.
- Uncovered: code that talks to `/var/run/docker.sock` directly (HTTP over the socket)
  without the docker CLI. None was found in the tests.

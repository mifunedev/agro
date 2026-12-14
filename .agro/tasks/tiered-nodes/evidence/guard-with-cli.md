# P2-US-013: Install the guard with the agro CLI

Story P2-US-013 of task tier-model (issue #1757). Date: 2026-12-14.
Execution location: the sandbox, against the host Docker daemon through the socket.
The CLI under test is the build of this checkout (`pnpm build`, then
`node .agro/cli/dist/agro.js`, which prints `0.50.0`). The `agro` on PATH was not used.
Each command lists its output and its exit status. The only created resources
have the prefix `p2tm`. The story did not touch `agro-sbx-local`, its volume, or any
resource in `pre-docker.txt`.

## Design

- Pin: `SAFETY_NET_VERSION` moved from `docker-provider.ts` to
  `.agro/cli/src/lib/install-set.ts`. It is still one constant. The drift test
  "cc-safety-net wiring" in `.agro/scripts/__tests__/hooks.test.ts` requires the pin in
  `install-set.ts`. It also requires each CLI install path (`docker-provider.ts`,
  `self-upgrade.ts`) to name the constant and to hold no literal pin.
- `agro hands create` (hand, brain with `--docker-socket`, and a moved home with
  `--volume` and no CLI) runs `installSteps`. The install step runs one npm install
  into the per-version prefix: `npm i --prefix ~/.agro/cli/<v> --save-exact
  @mifune/agro@<v> cc-safety-net@<pin>`. Verify checks that the staged guard is at
  the pin and is executable, before the CLI version line. Link adds
  `~/.local/bin/cc-safety-net -> ../../.agro/cli/current/node_modules/.bin/cc-safety-net`.
- `agro update` (staged user-space mode) installs the guard in the same npm call,
  verifies it in `stageAndVerify`, and links it in `makeLive`. A rollback moves the
  guard with `current`.
- The brain root install of P2-US-004 (`BRAIN_START_SCRIPT`, `/usr/local`, managed
  settings) is unchanged.
- Out of scope: npm-global `agro update` (operator-chosen prefix), the standalone
  artifact and `install.sh` (no npm prefix, host or no-node fallback), and
  `recreate --docker-socket` (no CLI install).

## Tests

- Tests committed unrun at `5d8dcf15`.
- Red: `npx vitest run docker-provider.test.ts self-upgrade.test.ts hooks.test.ts`:
  `Tests 15 failed | 751 passed (766)`.
- Green after the implementation `36b96e10`: `Tests 766 passed (766)`.
- Gates: `pnpm typecheck` exit 0, `pnpm build` exit 0, `pnpm test` exit 1 with only
  `sandbox-routing.test.ts` failing on `stale source: instructionSha256` (expected
  until the P2-US-006 replay): `Tests 1 failed | 4498 passed | 2 skipped (4501)`.

## Live proof

Zero-cost check before the create:

```
$ docker ps -a --filter name=p2tm
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
# exit 0
$ docker volume ls --filter name=p2tm
DRIVER    VOLUME NAME
# exit 0
```

Create a plain hand (no `--docker-socket`):

```
$ node .agro/cli/dist/agro.js hands create --provider docker --name p2tm-013
name: p2tm-013
status: running
spec: n2
ssh host: agro-hand-p2tm-013
# exit 0
```

Read the guard inside the hand, with no separate install step:

```
$ node .agro/cli/dist/agro.js hands exec --provider docker p2tm-013 -- sh -c 'readlink ~/.local/bin/cc-safety-net; ~/.local/bin/cc-safety-net --version; command -v cc-safety-net; ~/.local/bin/agro --version; ls /usr/local/bin/cc-safety-net 2>&1'
Warning: Permanently added '6ae751b9...' (ED25519) to the list of known hosts.
../../.agro/cli/current/node_modules/.bin/cc-safety-net
2.6.8
/home/sandbox/.local/bin/cc-safety-net
0.50.0
ls: cannot access '/usr/local/bin/cc-safety-net': No such file or directory
# exit 2
```

The exit 2 comes from the last `ls`: a plain hand has no root guard. The
user-space guard resolves on PATH and prints the pin `2.6.8`.

## Cleanup

```
$ node .agro/cli/dist/agro.js hands destroy --provider docker p2tm-013 --yes
destroyed p2tm-013
# exit 0
$ docker ps -a --filter name=p2tm
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
# exit 0
$ docker volume ls --filter name=p2tm
DRIVER    VOLUME NAME
# exit 0
```

No `p2tm` container or volume remains, so no `docker volume rm` ran. The create
pulled no image: `ghcr.io/mifunedev/mifunetu:0.50.0` was already present. No image
tag or network was created.

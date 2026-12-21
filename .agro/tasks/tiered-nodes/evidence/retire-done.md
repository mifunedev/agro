# Retire done: P2-US-011

## Chunk B: scripts, CI, validate-agro

Commits: `d159bc42` (tests, unrun), `583638f5` (stub every smoke-test process, unrun), then the implementation commit.

### Callers changed to their door

| File | Change |
|---|---|
| `.agro/install/banner.sh` | Compose-init recovery text `agro logs (on the host)` -> `docker logs <name> (on the host)` (no door; `docker logs` on the host is the recovery path). |
| `.agro/scripts/install.sh` | Help `Then:` line and the next-steps block name `agro hands create --provider docker --docker-socket` (on the host). |
| `.agro/scripts/provision-python.sh` | Missing-`uv` remedy `agro sandbox` -> `agro hands recreate <name>` (change the baselayer on the host). |
| `.example.env` | Line 27: a change applies when Compose next creates the container; `agro compose config` shows the values (G4: no door re-applies a registry entry). Line 50: removed the claim that `agro sandbox install docker` generates `SANDBOX_PASSWORD`; chunk A removed that generator. |
| `.github/ISSUE_TEMPLATE/bug.md` | `agro ps` -> `agro hands list`. |
| `.agro/scripts/README.md` | No change: its rows name no retired verb, and both smoke scripts stay. |
| `.agro/scripts/sandbox-upgrade-smoke.sh` and its test | No change: no retired-verb call. |

### G2 choices

| Item | Choice | Reason |
|---|---|---|
| `cli-first-install-smoke.sh` | Keep `pack` and `bootstrap`. Drop `seed`, `recreate`, `all`, `--image`, `--name-prefix`, `--require-docker`, every docker helper, and the `sandbox`/`volume`/`container` manifest kinds. The CI step `--phase all --image --require-docker` becomes `--phase pack`. | Only `seed` and `recreate` called retired verbs; `pack` runs in no other CI step, and `bootstrap` already runs in the Debian step. Keeping the script keeps the `ci-status` path list and `ci-workflow-contract.test.ts` valid. |
| validate-agro R05 (host mode) | `agro hands create --provider docker --name "$SBX" --docker-socket`; container `agro-hand-$SBX`; then `agro workspace create` in the brain (the verb exists: `WORKSPACE_SUBCOMMANDS` in `command-table.ts`). The healthcheck path is `/home/sandbox/.agro/workspaces/harness` in host mode. | Decision 10 door for `sandbox install`. |
| validate-agro R15 | `agro stop` -> `agro hands pause "$SBX"`; `agro restart` -> `agro hands resume "$SBX"`; the wait reads `.State.Status`. | Decision 10 door for `stop` on a node that `agro hands create` made. |
| validate-agro R14 (host mode) | `SKIPPED` with "hermes-install-smoke refuses a Docker-socket brain". | `hermes-install-smoke.sh` refuses `/var/run/docker.sock`. |
| `SANDBOX_IMAGE` | Removed from `run.sh` and `validation.md`. | `agro hands create` takes no `--image`. |
| `checks/docker-egress.sh` | Deleted, with its `SKILL.md` description and link, the `validation.md` fourth scenario and Contents line, and the `rationale.md` row. Trigger case `validate-agro-05` now asks for the hosting matrix summary. | No door creates a registry sandbox with `access.egress allowlist`; a rewrite is not small. |

The validate-agro rows are rewritten but not executed: they run only on approved provider VMs. Host-mode R06 and R07 now run `sandbox-healthcheck.sh` from the brain workspace; whether that healthcheck passes on a `mifunetu` brain is unproven until a provider run.

### Parity test

`compose-config-path-parity.test.ts` no longer probes `docker compose version`, so no test skips. Each test writes a fake `docker` to a temp directory first on PATH, ahead of the vitest guard directory; the guard is unchanged. The fake follows the compose env-file rule (`--env-file`, else `.env` beside the first `-f` file), logs each call, and prints the resolved keys. The test drives the wrapper's real `exec docker compose ... config`. A drifted-copy case proves the fake resolves different files to different values.

### Gates

| Command | Exit | Result |
|---|---|---|
| `pnpm typecheck` | 0 | clean |
| `pnpm build` | 0 | `dist/agro.js` 509.0kb |
| `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` | 1 | `stale source: instructionSha256` in the observed replay test; the hashed validate-agro `SKILL.md`, `rationale.md`, and `validation.md` changed (G2, G8: the replay regenerates `decisions.json`) |
| `pnpm test` | 1 | 141 files, 4475 tests: 4471 passed, 2 failed, 2 skipped. Failures: `docs-reference.test.ts` (chunk C) and the sandbox-routing replay above. |

`git grep -nE 'agro (sandbox|stop|logs|ps)\b'` on the chunk B paths lists only `decisions.json:205,206,213` (G8) and two negative assertions in `boot-banner.test.ts`.

## Chunk C: docs and skills

### Callers changed to their door

| File | Change |
|---|---|
| `docs/lifecycle-commands.md` | Removed the retired rows of the verb table, the "Creating a sandbox" and "Upgrading a sandbox image" sections, the `--json` list paragraph, the two host-only rows, and the screenshot. Added `## Removed verbs`: the Decision 10 door table, the G3 registry stop and log paths, and the G4 move. `agro logs -- --tail 50` -> `agro restart -- --timeout 5`. |
| `docs/deployment-prebuilt-image.md` | Title -> "The sandbox images"; intro names `agro hands create --provider docker --docker-socket`. Removed the install flags and the "Checkout mode" section. Pin list keeps `AGRO_SANDBOX_IMAGE`, `image.ref`, and the default. `agro logs` -> `docker logs <name>` on the host. |
| `docs/configuration.md` | Dropped the install sentences from the registry table and from the `runtime`, `checkout`, `storage.homePath`, `image.ref`, and `image.mode` rows. "Apply a change" -> `agro hands recreate <name>` with the G4 link. `SANDBOX_PASSWORD` -> `agro secret set SANDBOX_PASSWORD --sandbox <name>`. |
| `docs/installation.md`, `docs/quickstart.md`, `docs/intro.md`, `README.md`, `.agro/cli/README.md` | Create step -> `agro hands create --provider docker --docker-socket`; list -> `agro hands list`; stop -> `agro hands pause`/`resume`; re-apply -> `agro hands recreate` with the G4 link. Removed the wizard and `--checkout`/`--home-mount` text and the CLI README `sandbox upgrade` paragraph. |
| `docs/connecting.md`, `docs/integrations/sshd.md` | Overlay re-apply: "applies when Compose next creates the container; `agro compose config` shows the merged file" (G4). Port preflight runs at `docker-compose.sh up`. sshd prerequisite uses `docker ps` on the host (G1: `agro hands list` lists no registry overlay sandbox). |
| `docs/integrations/{github,herdr,slack}.md`, `docs/harnesses/{antigravity-cli,grok-build}.md`, `docs/security-considerations.md`, `docs/runtimes/overview.md`, `docs/README.md` | Each retired verb -> its door. |
| `docs/img/lifecycle-commands-ps.png`, `docs/img/quickstart-sandbox-install.png` | Deleted with their image lines (G7). |
| `AGENTS.md` | Step 1 -> `agro hands create --provider docker --docker-socket` on the host; step 5 -> `agro hands list`. |
| `.agro/skills/delegate/SKILL.md` | Safety rule: never run `agro destroy`, `agro restart`, `docker stop`, or raw `docker compose` for the current project. `docker stop` replaces `agro stop` so that the rule keeps its strength. |
| `.agro/skills/release/SKILL.md` | Pre-release pin -> `agro config set --sandbox <name> image.ref ...`; GHCR note names a registry sandbox. |
| `.agro/skills/ste/SKILL.md` | Example verb -> `agro restart`. |

### Gates

| Command | Exit | Result |
|---|---|---|
| `pnpm typecheck` | 0 | clean |
| `pnpm build` | 0 | `dist/agro.js` 509.0kb |
| `pnpm test` | 1 | 141 files, 4475 tests: 4472 passed, 1 failed, 2 skipped. The failure is the sandbox-routing observed replay: `stale source: instructionSha256` (G8; P2-US-006 regenerates `decisions.json`). `docs-reference.test.ts` passes. |

`git grep -nE 'agro (sandbox|stop|logs|ps)\b' | grep -vE '^(CHANGELOG\.md|\.agro/tasks/)'` lists only `retired-verbs.test.ts`, the negative assertions in `harness.test.ts`, `tool.test.ts`, and `boot-banner.test.ts`, and `decisions.json:205,206,213`. The `## Removed verbs` table names `sandbox install`, `sandbox list`, and `sandbox upgrade` without the `agro` prefix by design. No doc, README, or skill links a removed anchor.

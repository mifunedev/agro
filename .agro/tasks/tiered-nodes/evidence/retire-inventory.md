# P2-US-002 retire inventory

Story: P2-US-002 of `.agro/tasks/tier-model/prd.md`. Base commit: `57a0a690` (branch `wk/1757-p2-us-002`, v0.50.0 plus the plan).
This file is the worklist for P2-US-011. It lists callers. It removes nothing.

Scope: every tracked file (`git grep`). Each table excludes `CHANGELOG.md` and `.agro/tasks/`. § 6 gives the excluded hit count for each pattern.

## Legend

### Replacement codes (ADR #1756 Decision 10 door table)

| Code | Removed verb | Door after Phase 2 |
|---|---|---|
| `R-CREATE` | `agro sandbox install docker`, bare `agro sandbox` | `agro hands create --provider docker --docker-socket` on the host (Decision 9) |
| `R-LIST` | `agro sandbox list`, `agro ps` | `agro hands list` |
| `R-PAUSE` | `agro stop` | `agro hands pause` and `agro hands resume` |
| `R-RECREATE` | `agro sandbox upgrade` | `agro hands recreate <name>` |
| `R-LOGS` | `agro logs` | No lifecycle door. Herdr panes and named tmux sessions hold the output. `docker logs <name>` on the host is the recovery path. |
| `R-REFUSAL` | CLI implementation and dispatch | Delete the implementation. The verb exits 1 and prints its door (P2-US-011 criterion 1). |
| `R-DROP` | A test or a sentence about the verb's own behavior | Delete it. The P2-US-011 refusal test replaces a verb test. |
| `BLOCKED (<id>)` | — | P2-US-011 cannot change the caller to a door. The reason is in the row or in § 7. |
| `REPLAY` | — | Observed decision record of the sandbox-routing replay. Only the paid replay rewrites it. |

A row that says `follows <file:line>` changes when its source line changes. A row that says `retarget` uses a retired verb only as a probe; switch the probe to a kept verb (`restart`). `keep` means the line stays true after the retire.

### Kinds and flags

- Kind: `code`, `test`, `skill`, `doc`, `AGENTS` (root `AGENTS.md`), `CI` (`.github/workflows/`), `template` (`.github/ISSUE_TEMPLATE/`), `fixture` (replay record).
- Flag `H`: a hashed instruction file. Each byte change invalidates the sandbox-routing replay record, so an edit needs one paid sandbox-routing replay (ADR #1756 Consequences X7; operator cap 12 USD for each run, at most two runs).
- Flag `R`: the replay record itself (`decisions.json`).
- Matched text: trimmed to 110 characters. In the generated tables (§ 3b, § 4) a source backtick shows as `'` and a source pipe as `\|`.
- Flag `S`: the file ships in the scaffold. `agro vendor` copies the `.agro/` payload into each equipped project (`.agro/manifest.json:2-11`: `cli/**`, `scripts/**`, `install/**`, `skills/**`, `hooks/**`, `skills.lock`, `README.md`, `manifest.json`). `agro sandbox install` also materializes compose files and three scripts into each registry entry (`.agro/cli/src/lib/registry.ts:124-146`); those files hold no retired verb, and `.agro/scripts/paths.sh` holds the seed path (§ 1). The CLI writes no other scaffold (`.agro/cli/README.md:146`).

### Hashed instruction files (authoritative list)

`.agro/scripts/__tests__/helpers/sandbox-routing.ts:5-15`:

```ts
export const instructionFiles = [
  ".agro/skills/hands/SKILL.md",
  ".agro/skills/hands/references/hands.md",
  ".agro/skills/validate-agro/SKILL.md",
  ".agro/skills/validate-agro/references/exedev.md",
  ".agro/skills/validate-agro/references/providers.md",
  ".agro/skills/validate-agro/references/rationale.md",
  ".agro/skills/validate-agro/references/validation.md",
  ".agro/skills/worktrees/SKILL.md",
  "docs/lifecycle-commands.md",
] as const;
```

The hash also covers `casesFile` (`.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json`, line 16). The record `decisions.json:5-17` stores the same list with `instructionSha256` `61d48bad…` and `casesSha256` `41dde647…`. `.agro/scripts/__tests__/sandbox-routing.test.ts:32-47` proves that a byte change in `docs/lifecycle-commands.md` or `.agro/skills/hands/references/hands.md` fails the grader with `stale source: instructionSha256`. `cases.json` holds no retired verb.

Hashed files with a caller in this inventory: `docs/lifecycle-commands.md` (§ 1, § 3, § 4), `.agro/skills/validate-agro/references/rationale.md` (§ 1, § 2, § 3), `.agro/skills/validate-agro/references/validation.md` (§ 1, § 2, § 3), `.agro/skills/validate-agro/references/providers.md` (§ 2), `.agro/skills/hands/SKILL.md` and `.agro/skills/hands/references/hands.md` (§ 4, blocked). P2-US-011 must edit `docs/lifecycle-commands.md` (28 rows in § 3) and the two validate-agro references, so P2-US-011 needs the paid replay.

## 1. Retire item 4: three boot modes, `/opt/agro-seed`, `/opt/home-seed` (criterion 1)

The three boot modes are: image-only (the entrypoint seeds the workspace from `/opt/agro-seed`), `--checkout` bind (the entrypoint finds a bind mount), and local build (`image.mode` `build` with a checkout; `--image` and `--no-build` suppress it). `/opt/home-seed` seeds `/home/sandbox` in every mode.

Phase 2 status. Retire item 4 is out of Phase 2 scope (`prd.md` § Out of Scope: "Retire item 2 (#1755), and retire items 3, 4, and 6. Each removal needs its own approved plan after P2-US-002 lists the callers."). Its named replacement is `agro workspace create` (`prd.md` § Consolidation: retire, item 4). Three groups:

- **1a. CLI options of `agro sandbox install`.** These retire with the verb in P2-US-011: `R-REFUSAL`.
- **1b. Registry and compose boot-mode sites.** `BLOCKED (B4-registry)`: Phase 2 keeps `agro restart`, `agro destroy`, `agro compose config`, the registry, `docker-compose.sh`, and the compose files (`prd.md` § Consolidation, "Item 1"). Existing `agro-sbx-*` entries still boot through these files until the Decision 11 move.
- **1c. Image seeds.** `BLOCKED (B4-image)`: VM image mode keeps the `agro` image (OQ-7 A, ADR-B B1, #1755), and the image boots through these seeds. Replacement after a later plan: `agro workspace create`.

### 1a. CLI options (retire with `agro sandbox install`, `R-REFUSAL`)

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/controllers/sandbox.ts:21-61` | help: `--checkout <dir>`, `--repo`, `--version`, `--image[=<ref>]`, `--no-build` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:79-98` | `image`, `imageRef`, `noBuild` fields; `"--checkout"`/`"--repo": "checkout"` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:163-175` | `--no-build`, `--image`, `--image=<ref>` parse | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:197-212` | `--checkout conflicts with --repo`; `--version conflicts with --image=<ref>`; `officialImageRef(version)` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:264-266` | `image: a.image`, `imageRef`, `noBuild: a.noBuild` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:40` | `noBuild?: boolean;` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:191` | `--checkout directory does not exist` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:204-216` | build-mode preflight: `image.mode is "build" but … .devcontainer/Dockerfile` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:250-260` | `config.image = { …, ref: opts.imageRef, mode: "image" }`; `useNoBuild` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:267,277` | `materialize(…, { checkout: configCheckout(config) })` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/lifecycle.ts:96-101` | `image?`, `imageRef?`, `noBuild?` of `SandboxOptions` | code | S | R-REFUSAL (G5) |
| `.agro/cli/src/commands/lifecycle.ts:172-243` | `runSandbox`: `useImage`, `useNoBuild`, `image mode: … (skipping local build)`, `build: !useNoBuild` (227) | code | S | R-REFUSAL (G5) |
| `.agro/cli/src/lib/execution/docker-compose-target.ts:50-62` | `provision()`: `this.build ? "--build" : "--no-build"`; only caller `lifecycle.ts:227` | code | S | R-REFUSAL (G5) |
| `.agro/cli/src/services/sandbox-upgrade.ts:71` | `requires image.mode "image"` | code | S | R-REFUSAL |
| `.agro/cli/src/__tests__/sandbox.test.ts:323-660` | describe `agro sandbox install — build mode inference and the home mount` | test | S | R-DROP |
| `.agro/cli/src/__tests__/sandbox.test.ts:876-1006` | describe `agro sandbox install — the --version pin` | test | S | R-DROP |
| `.agro/cli/src/__tests__/lifecycle.test.ts:374-479` | `runSandbox({ …, image: true })`, `noBuild: true` | test | S | R-DROP (G5) |
| `.agro/cli/src/__tests__/lifecycle.test.ts:749-916` | `parseSandboxArgs` `--checkout`, `--repo`, `--image=`, `--version` | test | S | R-DROP |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:271-290` | `agro sandbox install rejects --version … --image=<ref>` | test | S | R-DROP |
| `.agro/cli/src/__tests__/execution-target.test.ts:80-88` | `passes --no-build when build is false` | test | S | R-DROP (G5) |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:205` | `agro sandbox install docker --name <name> [--checkout <dir>] --yes` | fixture | R,S | REPLAY |
| `docs/lifecycle-commands.md:35` | `agro sandbox install <runtime> … [--checkout <dir>] … [--image[=<ref>]] [--no-build]` | doc | H | R-CREATE |
| `docs/lifecycle-commands.md:84-85` | `Without --checkout the sandbox runs the prebuilt image and the image's /opt/agro-seed seeds …` | doc | H | R-CREATE (the paragraph describes `agro sandbox install`) |
| `docs/deployment-prebuilt-image.md:12,30` | `image.ref`, `image.mode`; `build locally with --checkout` | doc | | R-CREATE |
| `docs/deployment-prebuilt-image.md:95-114` | `--version`, `--image=<ref>`, `--no-build` of `agro sandbox install docker` | doc | | R-CREATE |
| `docs/deployment-prebuilt-image.md:131-145` | `## Checkout mode: --checkout` | doc | | R-CREATE; no Phase 2 door binds a host checkout (retire item 4 replacement: `agro workspace create`) |
| `docs/installation.md:124,129,396` | `Without --checkout …`; `agro sandbox install docker --checkout "$PWD"`; `A --checkout` | doc | | R-CREATE |
| `docs/configuration.md:33,88` | `docker --checkout <dir> reads the project agro.json`; `checkout` field set by `--checkout` | doc | | R-CREATE |
| `docs/quickstart.md:45` | `Without --checkout, the sandbox runs the published image` | doc | | R-CREATE |
| `README.md:84,87` | `--checkout and --home-mount bind different paths`; `--repo is a deprecated alias` | doc | | R-CREATE |
| `.agro/cli/README.md:53,58,61` | `pass --checkout`; `agro sandbox install docker --checkout "$PWD"`; `--repo remains a supported alias` | doc | S | R-CREATE |
| `.agro/skills/validate-agro/references/validation.md:184` | `SANDBOX_IMAGE … agro sandbox install docker --image=<ref>` | skill | H,S | BLOCKED (G2) |
| `.agro/skills/validate-agro/checks/agro-rows.sh:54` | `agro sandbox install docker --yes --name "$SBX" ${SANDBOX_IMAGE:+--image=$SANDBOX_IMAGE}` | skill | S | BLOCKED (G2) |
| `.agro/skills/validate-agro/checks/docker-egress.sh:69` | `agro sandbox install docker --name "$N" --checkout "$CLONE" --yes` | skill | S | BLOCKED (G2) |
| `.agro/scripts/cli-first-install-smoke.sh:7,44,57,70,332,335,380,425,463,499` | `--image <ref>`; `agro_cmd sandbox install docker … --image="$IMAGE"` | code | S | BLOCKED (G2) |
| `.agro/scripts/__tests__/cli-first-install-smoke.test.ts:192-361` | `--phase seed --image …`; `expect(agroLog).toContain("--image=agro-sandbox-boot-guard:abc")` (300) | test | S | BLOCKED (G2) |
| `.github/workflows/sandbox-boot-guard.yml:155-157` | `bash .agro/scripts/cli-first-install-smoke.sh --phase all --image "$CANDIDATE_IMAGE"` | CI | | BLOCKED (G2) |

### 1b. Registry and compose boot-mode sites (`BLOCKED (B4-registry)`)

| Caller | Matched text | Kind | Flags | Status |
|---|---|---|---|---|
| `.agro/cli/src/lib/registry.ts:3-4` | `import composeRepo …docker-compose.yml`; `import composeImageOnly …docker-compose.image-only.yml` | code | S | BLOCKED (B4-registry) |
| `.agro/cli/src/lib/registry.ts:129` | `body: (opts.checkout ?? opts.repo) === undefined ? composeImageOnly : composeRepo` | code | S | BLOCKED (B4-registry); only callers are `commands/sandbox.ts:267,277` (1a), so `materialize` loses its callers with `agro sandbox install` (G5) |
| `.agro/cli/src/lib/config-render.ts:49` | `put("AGRO_REPO_DIR", configCheckout(config));` | code | S | BLOCKED (B4-registry) |
| `.agro/cli/src/lib/agro-config.ts:30,118,356` | `ImageMode = "build" \| "image"`; default `mode: "build"`; `image.mode` enum | code | S | BLOCKED (B4-registry) |
| `.devcontainer/docker-compose.yml:9,13` | `context: ${AGRO_REPO_DIR:-..}`; `${AGRO_REPO_DIR:-..}:/home/sandbox/harness` | code | | BLOCKED (B4-registry) |
| `.devcontainer/docker-compose.image-only.yml:5-6` | `image: ${AGRO_SANDBOX_IMAGE:-ghcr.io/mifunedev/agro:latest}`; `pull_policy` | code | | BLOCKED (B4-registry) |
| `.devcontainer/entrypoint.sh:312-343` | `if mountpoint -q "$HARNESS_DIR"` → `checkout bind detected`, else `no checkout bind … seeding from $(agro_seed_src)` | code | | BLOCKED (B4-image): the entrypoint is also the VM image mode bootstrap (`agro-bootstrap.service:10`) |
| `.agro/scripts/sandbox-boot-smoke.sh:11` | `UP_ARGS=${BOOT_SMOKE_UP_ARGS:-up -d --no-build}` (compose flag, not the CLI option) | code | S | BLOCKED (B4-registry) |
| `.agro/scripts/sandbox-upgrade-smoke.sh:263` | `compose up -d --no-build "$SERVICE"` | code | S | BLOCKED (B4-registry) |
| `.github/workflows/release.yml:160` | `BOOT_SMOKE_UP_ARGS: "up -d --no-build"` | CI | | BLOCKED (B4-registry) |
| `.agro/cli/src/lib/__tests__/config-render.test.ts:39,72,103,185-192,227-251,264-285` | `AGRO_REPO_DIR`; `image.mode` `image`/`build` | test | S | BLOCKED (B4-registry) |
| `.agro/cli/src/lib/__tests__/registry-compose-base.test.ts:8-9,56-78` | `context: ${AGRO_REPO_DIR:-..}`; image-only versus build-capable base | test | S | BLOCKED (B4-registry) |
| `.agro/cli/src/lib/__tests__/registry.test.ts:195-196` | `withRepo … AGRO_REPO_DIR` | test | S | BLOCKED (B4-registry) |
| `.agro/cli/src/lib/__tests__/agro-config.test.ts:175` | `image.mode must be one of build, image` | test | S | BLOCKED (B4-registry) |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:50,181,197` | entry fixtures `image: { mode: "image" }` | test | S | BLOCKED (B4-registry) |
| `.agro/scripts/__tests__/sandbox-boot-smoke.test.ts:227` | `up -d --no-build sandbox` | test | S | BLOCKED (B4-registry) |
| `.agro/scripts/__tests__/sandbox-upgrade-smoke.test.ts:30,98,105` | `compose up -d --no-build "$SERVICE"` | test | S | BLOCKED (B4-registry) |
| `docs/configuration.md:90,179,180` | `storage.homePath` named volume; `image.ref`; `image.mode` `"build" \| "image"` | doc | | BLOCKED (B4-registry); the `agro sandbox install docker` mentions in these lines are in § 3 |
| `docs/deployment-prebuilt-image.md:76` | `Without --checkout, the host holds no checkout.` | doc | | BLOCKED (B4-image) |

### 1c. Image seeds `/opt/agro-seed` and `/opt/home-seed` (`BLOCKED (B4-image)`)

| Caller | Matched text | Kind | Flags | Status |
|---|---|---|---|---|
| `.devcontainer/Dockerfile:190` | `COPY --chown=sandbox:sandbox . /opt/agro-seed/` | code | | BLOCKED (B4-image) |
| `.devcontainer/Dockerfile:203-206` | `COPY --from=home … /home/sandbox /opt/home-seed`; `rm -rf /opt/home-seed/harness …`; `chmod 0700 /opt/home-seed` | code | | BLOCKED (B4-image) |
| `.devcontainer/entrypoint.sh:78-92` | `seed_home()`: `src="${AGRO_HOME_SEED_SRC:-/opt/home-seed}"` (81) | code | | BLOCKED (B4-image) |
| `.devcontainer/entrypoint.sh:101-109` | antigravity statusline from `${AGRO_HOME_SEED_SRC:-/opt/home-seed}` or `${AGRO_IMAGE_SEED_SRC:-/opt/agro-seed}` | code | | BLOCKED (B4-image) |
| `.devcontainer/entrypoint.sh:131-177` | `seed_workspace_volume()`: `src="$(agro_seed_src)"` (135), `.image-seeded` marker (147, 170) | code | | BLOCKED (B4-image) |
| `.devcontainer/entrypoint.sh:228` | `seed_home /home/sandbox` | code | | BLOCKED (B4-image) |
| `.devcontainer/entrypoint.sh:274-276` | `seed_workspace_volume "$workspace"`; `seeded control plane … from $(agro_seed_src)` | code | | BLOCKED (B4-image) |
| `.devcontainer/entrypoint.sh:343-346` | `no checkout bind … seeding from $(agro_seed_src)`; `seed_workspace_volume "$AGRO_PROJECT_ROOT"` | code | | BLOCKED (B4-image) |
| `.agro/scripts/paths.sh:7` | `AGRO_SEED_DIR="/opt/agro-seed"` (materialized into each registry entry, `registry.ts:136`) | code | S | BLOCKED (B4-image) |
| `.agro/scripts/paths.sh:39-47` | `agro_seed_src()` → `$prefix$AGRO_SEED_DIR` | code | S | BLOCKED (B4-image) |
| `.agro/scripts/paths.sh:49-51` | `agro_marker_file()` → `.image-seeded` (no caller in tracked files) | code | S | BLOCKED (B4-image); dead helper |
| `.agro/cli/src/lib/layout.ts:9,17` | `seedDir: "/opt/agro-seed"` | code | S | BLOCKED (B4-image) |
| `.agro/cli/src/lib/layout.ts:99-105` | `resolveSeedSource()` (no caller in tracked files) | code | S | BLOCKED (B4-image); dead helper |
| `.gitignore:73-76` | `.agro/.image-seeded` | code | | BLOCKED (B4-image) |
| `.agro/scripts/verify-sandbox-image.sh:137` | `cp -a /opt/home-seed/. /home/sandbox/` | code | S | BLOCKED (B4-image) |
| `.agro/scripts/verify-sandbox-image.sh:142,156,183` | `bash /opt/agro-seed/.agro/scripts/provision-python.sh --verify`; `cd /opt/agro-seed && … agro $cmd list --json` | code | S | BLOCKED (B4-image) |
| `.agro/scripts/sandbox-upgrade-smoke.sh:8,183-184,234` | `cp -a /opt/agro-seed/. /home/sandbox/harness/`; `: > …/.image-seeded` | code | S | BLOCKED (B4-image) |
| `.agro/scripts/cli-first-install-smoke.sh:315-316,440,449,482` | `.agro/.image-seeded` marker checks | code | S | BLOCKED (G2) |
| `.github/workflows/sandbox-compatibility.yml:96,114` | `cd /opt/agro-seed && AGRO_EXECUTION_TARGET=local agro harness list --json` / `install` | CI | | BLOCKED (B4-image) |
| `.agro/skills/validate-agro/checks/agro-rows.sh:9,60` | `if [ -d /opt/agro-seed ] && … systemd …`; `image mode: workspace seeded from /opt/agro-seed` | skill | S | BLOCKED (B4-image, B5) |
| `.agro/skills/validate-agro/references/rationale.md:54` | `image mode: … /opt/agro-seed exists, PID 1 is systemd, and the agro-bootstrap unit exists` | skill | H,S | BLOCKED (B4-image, B5) |
| `.agro/skills/validate-agro/references/rationale.md:126` | `C8 … entrypoint.sh copies the seed … .image-seeded marker` | skill | H,S | BLOCKED (B4-image) |
| `.agro/scripts/__tests__/entrypoint-seed.test.ts:24-160` | `seed_workspace_volume`; `resolves /opt/agro-seed when AGRO_IMAGE_SEED_SRC is unset` (147-156) | test | S | BLOCKED (B4-image) |
| `.agro/scripts/__tests__/entrypoint-seed.test.ts:173-281` | `AGRO_HOME_SEED_SRC` / `AGRO_IMAGE_SEED_SRC` statusline seeds | test | S | BLOCKED (B4-image) |
| `.agro/scripts/__tests__/entrypoint.test.ts:36-43` | `'${AGRO_HOME_SEED_SRC:-/opt/home-seed}'` | test | S | BLOCKED (B4-image) |
| `.agro/scripts/__tests__/entrypoint.test.ts:137-170,234` | `devcontainer entrypoint seed_home`; `seed_workspace_volume "$AGRO_PROJECT_ROOT"` | test | S | BLOCKED (B4-image) |
| `.agro/scripts/__tests__/sandbox-upgrade-smoke.test.ts:41-44,84` | `seeds the workspace volume from the seed image's real /opt/agro-seed` | test | S | BLOCKED (B4-image) |
| `.agro/scripts/__tests__/verify-sandbox-image.test.ts:71` | `*"cp -a /opt/home-seed/. /home/sandbox/"*)` | test | S | BLOCKED (B4-image) |
| `.agro/scripts/__tests__/cli-first-install-smoke.test.ts:90` | `.agro/.image-seeded` | test | S | BLOCKED (G2) |
| `docs/deployment-prebuilt-image.md:79-89` | `the entrypoint copies /opt/agro-seed …`; `writes the marker .agro/.image-seeded` | doc | | BLOCKED (B4-image) |
| `docs/installation.md:399` | `the entrypoint copies each top-level entry of /opt/home-seed` | doc | | BLOCKED (B4-image) |
| `docs/sandbox-python.md:34` | `verify-sandbox-image.sh restores /opt/home-seed …` | doc | | BLOCKED (B4-image) |

## 2. Retire item 5: `agro-bootstrap.service`, `agro-env-generator.sh`, systemd VM image mode (criterion 2)

Every row is `BLOCKED (B5)`: OQ-7 A keeps VM image mode and #1393, and retire item 5 drops (`prd.md` § Consolidation, item 5: "Dropped (OQ-7 A). … Removes: Nothing."). ADR #1756 § Supersedes and relations: "systemd stays PID 1 in VM image mode, in the `agro` image." No replacement applies.

| Caller | Matched text | Kind | Flags | Status |
|---|---|---|---|---|
| `.devcontainer/agro-bootstrap.service:1-17` | the unit; `ExecStart=/usr/local/bin/entrypoint.sh` (10) | code | | BLOCKED (B5) |
| `.devcontainer/agro-env-generator.sh:1-17` | systemd environment generator; reads `/proc/1/environ` | code | | BLOCKED (B5) |
| `.devcontainer/Dockerfile:10` | `systemd systemd-sysv dbus libatomic1` (stage `mifunetu`) | code | | BLOCKED (B5); the `mifunetu-image.test.ts:218-220` contract keeps it |
| `.devcontainer/Dockerfile:195` | `COPY .devcontainer/agro-bootstrap.service /usr/lib/systemd/system/` | code | | BLOCKED (B5) |
| `.devcontainer/Dockerfile:196-197` | `COPY .devcontainer/agro-env-generator.sh /usr/lib/systemd/system-environment-generators/10-agro`; `chmod 0755` | code | | BLOCKED (B5) |
| `.devcontainer/Dockerfile:198` | `systemctl enable agro-bootstrap.service` | code | | BLOCKED (B5) |
| `.devcontainer/Dockerfile:210-212` | `STOPSIGNAL SIGRTMIN+3`; `ENTRYPOINT []`; `CMD ["/sbin/init"]` | code | | BLOCKED (B5) |
| `.agro/install/banner.sh:207-210` | `if [ "$_agro_pid1_comm" = "systemd" ]; then bootstrap_recovery="systemctl status agro-bootstrap.service"` | code | S | BLOCKED (B5); the else branch (212) is in § 3 |
| `.agro/scripts/sandbox-healthcheck.sh:72-89` | `pid1_comm`; `if [ "$(pid1_comm)" = "systemd" ]` → `require_unit agro-bootstrap.service` | code | S | BLOCKED (B5) |
| `.agro/scripts/__tests__/boot-banner.test.ts:146-148` | `names the bootstrap unit status only when PID 1 is systemd` | test | S | BLOCKED (B5) |
| `.agro/scripts/__tests__/sandbox-healthcheck.test.ts:12,65,79-106,146` | `ALL_UNITS = "agro-bootstrap.service"`; `passes under systemd when the AGRO bootstrap unit is active` | test | S | BLOCKED (B5) |
| `.agro/scripts/__tests__/sandbox-privilege-boundary.test.ts:98-110` | describe `VM image mode contract`: `/sbin/init`, `STOPSIGNAL SIGRTMIN+3` | test | S | BLOCKED (B5) |
| `.agro/scripts/__tests__/mifunetu-image.test.ts:218-220` | `keeps the systemd init command and an empty entrypoint`; `CMD ["/sbin/init"]` | test | S | BLOCKED (B5) |
| `.agro/scripts/__tests__/entrypoint.test.ts:471-474` | `BOOTSTRAP_UNIT = …/agro-bootstrap.service`; `owns no cron supervision — systemd does` | test | S | BLOCKED (B5) |
| `.agro/scripts/__tests__/sandbox-upgrade-smoke.test.ts:77` | `expect(script).not.toContain("agro-bootstrap.service")` | test | S | BLOCKED (B5) |
| `.agro/scripts/__tests__/sandbox-boot-smoke.test.ts:189-193`, `.agro/scripts/__tests__/cli-first-install-smoke.test.ts:321` | `fails when PID 1 is systemd` (Compose init guard) | test | S | BLOCKED (B5) |
| `.agro/skills/validate-agro/checks/agro-rows.sh:9` | `MODE=image` when `/opt/agro-seed`, PID 1 `systemd`, and `systemctl cat agro-bootstrap` | skill | S | BLOCKED (B5) |
| `.agro/skills/validate-agro/checks/agro-rows.sh:60-79` | image-mode rows: `systemctl is-active agro-bootstrap` (64, 70), `R06-systemd` (71, 75), `R07 … SKIPPED "image mode"` (79) | skill | S | BLOCKED (B5) |
| `.agro/skills/validate-agro/scripts/restart-test.sh:37,41` | `systemctl is-active agro-bootstrap` | skill | S | BLOCKED (B5) |
| `.agro/skills/validate-agro/scripts/summarize.sh:13` | row list including `R06-systemd` | skill | S | BLOCKED (B5) |
| `.agro/skills/validate-agro/references/rationale.md:16,36,41,42,54,113,136` | Compose init versus image mode; `R06-systemd`; `agro-bootstrap` | skill | H,S | BLOCKED (B5) |
| `.agro/skills/validate-agro/references/validation.md:90` | `On a VM that booted the AGRO image, the check uses image mode` | skill | H,S | BLOCKED (B5) |
| `.agro/skills/validate-agro/references/providers.md:30,83` | `IMAGE=ghcr.io/mifunedev/agro:<version> gives the image mode of checks/agro-rows.sh` | skill | H,S | BLOCKED (B5) |
| `AGENTS.md:43` | `The image keeps systemd for VM image mode.` | AGENTS | | BLOCKED (B5) |
| `docs/deployment-prebuilt-image.md:159-160` | `The image CMD stays /sbin/init for VM image mode … systemd runs agro-bootstrap.service` | doc | | BLOCKED (B5) |
| `docs/security-considerations.md:169-170` | `VM image mode is different … /sbin/init … agro-bootstrap.service` | doc | | BLOCKED (B5) |

Not item 5 (false positives of `systemd`): the `agro-tailscaled.service` unit (`.agro/scripts/tailscaled.sh`, `tailscaled.test.ts`, `docs/connecting.md:208-284`, `docs/lifecycle-commands.md:467`, t3 skill references), the xrdp drop-in (`.agro/cli/src/lib/tools/catalog.ts:481-531`, `tool-catalog.test.ts:1112`, `docs/installation.md:359`), `docs/installation.md:101`, `docs/harnesses/openclaw.md:128`, `docs/security-considerations.md:151`, `.agro/skills/ste/references/examples.md:190`, `.agro/skills/validate-agro/checks/cg-probe.sh:21`, `rationale.md:29,38,77`. The phrase `image mode` in `.agro/cli/src/commands/lifecycle.ts:217` and its tests means the `--image` boot mode of § 1a, not VM image mode.

## 3. Retired verbs: `agro sandbox` (`install`, `list`, `upgrade`), `agro stop`, `agro logs`, `agro ps` (criteria 3 and 5)

### 3a. CLI dispatch and implementation (`R-REFUSAL`)

These sites hold the verbs without the literal text `agro <verb>`, so the P2-US-011 grep gate does not see them.

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/cli.ts:39` | `import { isHelpFlag, runSandboxCommand, type ParseResult } from "./controllers/sandbox.js";` | code | S | R-REFUSAL; keep `isHelpFlag` (also used by `commands/t3-mobile.ts:4`) |
| `.agro/cli/src/cli.ts:45-46` | `export { isHelpFlag, parseSandboxArgs, printSandboxHelp }`; `export type { ParseResult, SandboxArgs }` | code | S | R-REFUSAL |
| `.agro/cli/src/cli.ts:1326` | `if (first === "sandbox") return runSandboxCommand(argv.slice(1), bin);` | code | S | R-REFUSAL: dispatch to the refusal |
| `.agro/cli/src/cli.ts:1396-1416` | `if ((composeVerbs() as string[]).includes(first))` → `runComposeVerb(verb, …)` | code | S | R-REFUSAL for `stop`, `logs`, `ps`; keep for `restart`, `destroy` |
| `.agro/cli/src/cli.ts:470-476` | `printComposeVerbHelp`: `stop: "Stop the sandbox, preserving volumes …"`, `logs: …`, `ps: …` | code | S | R-REFUSAL: keep `restart` and `destroy` keys |
| `.agro/cli/src/command-table.ts:8` | `export const SANDBOX_SUBCOMMANDS = ["install", "list", "upgrade"] as const;` | code | S | R-REFUSAL |
| `.agro/cli/src/command-table.ts:20` | `export type SandboxSubcommand` | code | S | R-REFUSAL |
| `.agro/cli/src/command-table.ts:37` | `sandbox: SANDBOX_SUBCOMMANDS,` in `AGRO_COMMANDS` | code | S | R-REFUSAL (see G6 on `docs-reference.test.ts`) |
| `.agro/cli/src/command-table.ts:47` | `...Object.fromEntries(composeVerbs().map((verb) => [verb, null])),` | code | S | R-REFUSAL: built from `COMPOSE_VERBS` |
| `.agro/cli/src/commands/lifecycle.ts:350-356` | `COMPOSE_VERBS`: `stop: ["stop"]`, `logs: ["logs", "-f"]`, `ps: ["ps"]` | code | S | R-REFUSAL: remove the three keys |
| `.agro/cli/src/commands/lifecycle.ts:364` | `HOST_ONLY_COMPOSE_VERBS = new Set(["stop", "restart", "destroy"])` | code | S | R-REFUSAL: remove `stop` |
| `.agro/cli/src/commands/lifecycle.ts:172-243` | `runSandbox` (callers: `commands/sandbox.ts:268,279`, `services/sandbox-upgrade.ts:95`) | code | S | R-REFUSAL (G5) |
| `.agro/cli/src/controllers/sandbox.ts:1-271` | whole file: `printSandboxHelp`, `parseSandboxArgs` (93), `runSandboxCommand` (236-271) | code | S | R-REFUSAL; move `isHelpFlag` (13) |
| `.agro/cli/src/commands/sandbox.ts:1-287` | whole file: `runSandboxInstall` (177), re-export of `runSandboxList` (286-287) | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox-list.ts:1-71` | whole file: `runSandboxList` (29) | code | S | R-REFUSAL |
| `.agro/cli/src/services/sandbox-upgrade.ts:1-128` | whole file: `runSandboxUpgrade` (32), `.sandbox-upgrade.lock` (56) | code | S | R-REFUSAL |
| `.agro/cli/src/lib/execution/docker-compose-target.ts:50-62` | `provision()` (only caller `lifecycle.ts:227`) | code | S | R-REFUSAL (G5) |
| `.agro/cli/src/lib/registry.ts:149-163` | `materialize` (only callers `commands/sandbox.ts:267,277`) | code | S | R-REFUSAL (G5) |
| `.agro/cli/src/__tests__/compose-verbs.test.ts:66-73` | `expect(composeVerbs()).toEqual(["stop", "restart", "logs", "ps", "destroy"])` (68) | test | S | edit: expect `["restart", "destroy"]` |
| `.agro/cli/src/__tests__/compose-verbs.test.ts:76-95,142-166` | `it.each([["stop", ["stop"]], …, ["ps", ["ps"]], ["logs", ["logs", "-f"]]])` (78-81, 151-154) | test | S | R-DROP the three rows |
| `.agro/cli/src/__tests__/lifecycle.test.ts:130-526,1028` | describe `runSandbox` | test | S | R-DROP (G5) |
| `.agro/cli/src/__tests__/lifecycle.test.ts:749-996` | describes `parseSandboxArgs`, `… --version`, `… upgrade`; `runSandboxCommand` (972, 985) | test | S | R-DROP |
| `.agro/cli/src/__tests__/lifecycle.test.ts:1091-1110` | describe `docker verb routing`: `COMPOSE_ARGS` `stop`, `logs`, `ps` (1093-1096) | test | S | edit: drop the three keys |
| `.agro/cli/src/__tests__/sandbox.test.ts:85-1006` | describes `agro sandbox upgrade`, `… install — runtime selection`, `… build mode …`, `agro sandbox list`, `… --version pin` | test | S | R-DROP; keep `1008-` (egress policy and allowlist) |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:14,16` | `import { runSandboxUpgrade }`; `import { runSandboxInstall }` | test | S | R-DROP |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:104-110,206-260,271-338` | `sandbox help …`; `sandbox upgrade …`; `sandbox list …` | test | S | R-DROP |

### 3b. Literal and built-string callers

Generated from the two `git grep` commands in § 6 (the P2-US-011 gate pattern, plus the extra pattern for `${bin} <verb>`, argv arrays, `agro_cmd`, and `agro ${verb}` built strings). Rows in `.agro/cli/src/commands/hands*` are in § 4. One row is a false positive and says so.

#### `.agro/cli/README.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/README.md:26` | `npx @mifune/agro sandbox install docker` | doc | S | R-CREATE |
| `.agro/cli/README.md:41` | `- **Docker** and **git** for the sandbox lifecycle commands ('agro sandbox install', 'agro shell').` | doc | S | R-CREATE |
| `.agro/cli/README.md:48` | `agro sandbox install docker   # wizard, then boot; writes ~/.agro/sandboxes/<name>/` | doc | S | R-CREATE |
| `.agro/cli/README.md:49` | `agro sandbox list             # name, status, checkout` | doc | S | R-LIST (G1) |
| `.agro/cli/README.md:58` | `agro sandbox install docker --checkout "$PWD" --name your-project` | doc | S | R-CREATE |
| `.agro/cli/README.md:83` | `'agro sandbox install' and 'agro sandbox upgrade' remain host-only and say so.` | doc | S | R-CREATE and R-RECREATE: rewrite the sentence |
| `.agro/cli/README.md:89` | `\| 'agro sandbox install docker' \| Create a sandbox: run the wizard, write the registry entry under '${AGRO_…` | doc | S | R-CREATE |
| `.agro/cli/README.md:90` | `\| 'agro sandbox list [--json]' \| List the registry entries with name, container status, and bound checkout.…` | doc | S | R-LIST (G1) |
| `.agro/cli/README.md:91` | `\| 'agro sandbox upgrade <name> --version <X.Y.Z>' \| Recreate one image-mode sandbox immediately with the sp…` | doc | S | R-RECREATE |
| `.agro/cli/README.md:93` | `\| 'agro stop [name]' \| Stop the sandbox, preserving volumes. \|` | doc | S | R-PAUSE (G3) |
| `.agro/cli/README.md:95` | `\| 'agro logs [name]' \| Tail the sandbox compose logs. \|` | doc | S | R-LOGS |
| `.agro/cli/README.md:96` | `\| 'agro ps [name]' \| Show sandbox service status. \|` | doc | S | R-LIST (G1) |
| `.agro/cli/README.md:125` | `'agro sandbox upgrade <name> --version X.Y.Z' runs only on the host. The command` | doc | S | R-RECREATE |

#### `.agro/cli/src/__tests__/bundle-identity.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/__tests__/bundle-identity.test.ts:232` | `expect(r.stdout).toMatch(/^ {2}agro sandbox <args\.\.\.>/m);` | test | S | R-DROP: assert the help line is absent |

#### `.agro/cli/src/__tests__/cli-first-help.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/__tests__/cli-first-help.test.ts:41` | `expect(text).toMatch(/^ {2}agro sandbox <args\.\.\.> +Create, list, and upgrade sandboxes \(install\\|list\\|…` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:106` | `expect(text).toMatch(/^agro sandbox — Create and list sandboxes\n/);` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:107` | `expect(text).toMatch(/^  agro sandbox list \[--json\]$/m);` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:108` | `expect(text).toMatch(/^  agro sandbox upgrade <name> --version <X\.Y\.Z>$/m);` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:180` | `expect(top.stdout).toMatch(/^ {2}agro sandbox <args\.\.\.> +Create, list, and upgrade sandboxes \(install\\|l…` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:199` | `expect(cmd.stdout).not.toContain("sandbox upgrade");` | test | S | keep: negative assertion on `agro update --help`; stays true |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:208` | `const result = await run(AGRO_JS, ["sandbox", "upgrade", flag]);` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:210` | `expect(result.stdout).toMatch(/^  agro sandbox upgrade <name> --version <X\.Y\.Z>$/m);` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:227` | `const result = await run(AGRO_JS, ["sandbox", "upgrade", ...tail], { AGRO_HOME: home });` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:230` | `expect(result.stderr).toContain('agro sandbox upgrade: ${error}');` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:241` | `expect(await run(AGRO_JS, ["sandbox", "upgrade", "demo", "--version", "v1.2.3"], {` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:247` | `stderr: "agro sandbox upgrade: host-only — run this command on the host\n",` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:249` | `expect(await run(AGRO_JS, ["sandbox", "upgrade", "demo", "--version", "1.2.3"], {` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:254` | `stderr: 'agro sandbox upgrade: no sandbox entry named "demo"\n',` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:271` | `it("agro sandbox install rejects --version without a value or with --image=<ref>, writing no entry", async ()…` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:274` | `const missing = await run(AGRO_JS, ["sandbox", "install", "docker", "--yes", "--version"], { AGRO_HOME: home …` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:276` | `expect(missing.stderr).toBe("agro sandbox install: --version requires a value\n");` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:280` | `["sandbox", "install", "docker", "--yes", "--version=0.13.0", "--image=my/img:1"],` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:294` | `const result = await run(AGRO_JS, ["sandbox", "list", flag]);` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:296` | `expect(result.stdout).toMatch(/^agro sandbox — Create and list sandboxes\n/);` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:297` | `expect(result.stdout).toMatch(/^  agro sandbox list \[--json\]$/m);` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:305` | `expect(await run(AGRO_JS, ["sandbox", "list", "--json"], { AGRO_HOME: home })).toEqual({` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:310` | `expect(await run(AGRO_JS, ["sandbox", "list"], { AGRO_HOME: home })).toEqual({` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:312` | `stdout: 'no sandbox is registered in ${join(home, "sandboxes")} — create one with \'agro sandbox install dock…` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:324` | `[["extra"], 'agro sandbox list: unexpected argument "extra"\n'],` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:325` | `[["--json", "extra"], 'agro sandbox list: unexpected argument "extra"\n'],` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:326` | `[["--unknown"], 'agro sandbox list: unknown flag "--unknown"\n'],` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:327` | `[["--json", "--unknown"], 'agro sandbox list: unknown flag "--unknown"\n'],` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/cli-first-help.test.ts:329` | `expect(await run(AGRO_JS, ["sandbox", "list", ...tail], { AGRO_HOME: home })).toEqual({` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |

#### `.agro/cli/src/__tests__/compose-verbs.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/__tests__/compose-verbs.test.ts:109` | `runComposeVerb("logs", { bin: "agro", ...entry, run }, ["--tail", "50"]);` | test | S | retarget or drop: drives `logs` or `ps` through `runComposeVerb`; switch to `restart` |
| `.agro/cli/src/__tests__/compose-verbs.test.ts:116` | `expect(runComposeVerb("ps", { bin: "agro", ...entry, run })).toBe(3);` | test | S | retarget or drop: drives `logs` or `ps` through `runComposeVerb`; switch to `restart` |
| `.agro/cli/src/__tests__/compose-verbs.test.ts:122` | `expect(runComposeVerb("logs", { bin: "agro", ...entry, run })).toBe(1);` | test | S | retarget or drop: drives `logs` or `ps` through `runComposeVerb`; switch to `restart` |
| `.agro/cli/src/__tests__/compose-verbs.test.ts:134` | `expect(() => runComposeVerb("ps", { bin, name: "bare", run })).toThrow(` | test | S | retarget or drop: drives `logs` or `ps` through `runComposeVerb`; switch to `restart` |
| `.agro/cli/src/__tests__/compose-verbs.test.ts:180` | `for (const verb of composeVerbs()) expect(text, verb).toContain('agro ${verb}');` | test | S | built string `agro ${verb}` over `composeVerbs()`; follows the trimmed `COMPOSE_VERBS` map |
| `.agro/cli/src/__tests__/compose-verbs.test.ts:188` | `expect(text).toContain("agro stop");` | test | S | R-DROP: `printComposeVerbHelp("stop")` moves to a kept verb (`restart`) |
| `.agro/cli/src/__tests__/compose-verbs.test.ts:202` | `for (const verb of composeVerbs()) expect(map, verb).toContain('\'agro ${verb}');` | test | S | built string `agro ${verb}` over `composeVerbs()`; follows the trimmed `COMPOSE_VERBS` map |

#### `.agro/cli/src/__tests__/docs-reference.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/__tests__/docs-reference.test.ts:101` | `if (!Object.hasOwn(AGRO_COMMANDS, verb)) return 'unknown verb \'agro ${verb}\'';` | test | S | keep: built string `agro ${verb}` checks each doc reference against `AGRO_COMMANDS`; it fails on any stale doc caller once the verbs leave the table, so it is the P2-US-011 safety net |
| `.agro/cli/src/__tests__/docs-reference.test.ts:104` | `? 'unknown subcommand \'agro ${verb} ${sub}\''` | test | S | keep: built string `agro ${verb}` checks each doc reference against `AGRO_COMMANDS`; it fails on any stale doc caller once the verbs leave the table, so it is the P2-US-011 safety net |

#### `.agro/cli/src/__tests__/execution-target.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/__tests__/execution-target.test.ts:364` | `expect(message).toContain("sandbox install docker");` | test | S | follows `runner.ts:76` |
| `.agro/cli/src/__tests__/execution-target.test.ts:373` | `expect(message).not.toContain("sandbox install docker");` | test | S | follows `runner.ts:76` |

#### `.agro/cli/src/__tests__/harness.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/__tests__/harness.test.ts:524` | `expect(text(err)).toContain("Start it with 'agro sandbox', then re-run this command.");` | test | S | follows `status.ts:150` |

#### `.agro/cli/src/__tests__/invalid-entry.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/__tests__/invalid-entry.test.ts:95` | `["stop", (run) => runComposeVerb("stop", { bin: "agro", name: ENTRY, run })],` | test | S | R-DROP: verb row of the table; add a refusal row |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:97` | `["logs", (run) => runComposeVerb("logs", { bin: "agro", name: ENTRY, run })],` | test | S | R-DROP: verb row of the table; add a refusal row |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:98` | `["ps", (run) => runComposeVerb("ps", { bin: "agro", name: ENTRY, run })],` | test | S | R-DROP: verb row of the table; add a refusal row |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:105` | `"sandbox upgrade",` | test | S | R-DROP: verb row of the table; add a refusal row |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:131` | `[["stop", ENTRY], "stop"],` | test | S | R-DROP: verb row of the table; add a refusal row |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:133` | `[["logs", ENTRY], "logs"],` | test | S | R-DROP: verb row of the table; add a refusal row |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:134` | `[["ps", ENTRY], "ps"],` | test | S | R-DROP: verb row of the table; add a refusal row |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:140` | `[["sandbox", "upgrade", ENTRY, "--version", "0.13.0"], "sandbox upgrade"],` | test | S | R-DROP: verb row of the table; add a refusal row |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:185` | `expect(runComposeVerb("ps", { bin: "agro", cwd: join(checkout, "app"), run })).toBe(0);` | test | S | retarget: uses `ps` as the probe verb; switch to `restart` |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:209` | `expect(() => runComposeVerb("ps", { bin: "agro", cwd: join(checkout, "app"), run })).toThrow(` | test | S | retarget: uses `ps` as the probe verb; switch to `restart` |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:225` | `expect(() => runComposeVerb("ps", { bin: "agro", cwd: join(nested, "app"), run })).toThrow(` | test | S | retarget: uses `ps` as the probe verb; switch to `restart` |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:243` | `expect(await runCli(["ps", ENTRY])).toBe(1);` | test | S | retarget: uses `ps` as the probe verb; switch to `restart` |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:252` | `expect(await runCli(["ps", ENTRY])).toBe(1);` | test | S | retarget: uses `ps` as the probe verb; switch to `restart` |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:264` | `[["sandbox", "install", "docker", "--name", ENTRY, "--yes"], "sandbox install"],` | test | S | R-DROP: verb row of the table; add a refusal row |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:276` | `it("'agro sandbox install docker --name <invalid>' spawns nothing", async () => {` | test | S | R-DROP: verb row of the table; add a refusal row |
| `.agro/cli/src/__tests__/invalid-entry.test.ts:282` | `).rejects.toThrow(refusal(root, "sandbox install").trimEnd());` | test | S | R-DROP: verb row of the table; add a refusal row |

#### `.agro/cli/src/__tests__/lifecycle.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/__tests__/lifecycle.test.ts:759` | `it("shows help for a bare 'agro sandbox' and for the help flags", () => {` | test | S | R-DROP |
| `.agro/cli/src/__tests__/lifecycle.test.ts:894` | `error: "agro sandbox install: --version requires a value",` | test | S | R-DROP |
| `.agro/cli/src/__tests__/lifecycle.test.ts:973` | `expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain("agro sandbox upgrade:");` | test | S | R-DROP |
| `.agro/cli/src/__tests__/lifecycle.test.ts:986` | `expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain("sandbox upgrade");` | test | S | R-DROP |
| `.agro/cli/src/__tests__/lifecycle.test.ts:991` | `expect(text).toContain("agro sandbox upgrade <name> --version <X.Y.Z>");` | test | S | R-DROP |
| `.agro/cli/src/__tests__/lifecycle.test.ts:992` | `expect(text).toContain("agro sandbox install docker [--name <name>]");` | test | S | R-DROP |
| `.agro/cli/src/__tests__/lifecycle.test.ts:993` | `expect(text).toContain("agro sandbox list [--json]");` | test | S | R-DROP |
| `.agro/cli/src/__tests__/lifecycle.test.ts:1042` | `'\'agro ${verb}\' manages the sandbox container from the host — you are already inside the sandbox. Run it on…` | test | S | keep: generic host-only text built from `${verb}`; still used by `restart` and `destroy` |
| `.agro/cli/src/__tests__/lifecycle.test.ts:1066` | `it.each(["stop", "restart", "destroy"] as const)("refuses '%s' from inside a sandbox", (verb) => {` | test | S | edit: drop `stop` from the host-only refusal table |
| `.agro/cli/src/__tests__/lifecycle.test.ts:1078` | `it.each(["ps", "logs"] as const)("still runs '%s' from inside a sandbox", (verb) => {` | test | S | R-DROP: `ps` and `logs` inside a sandbox |

#### `.agro/cli/src/__tests__/sandbox.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/__tests__/sandbox.test.ts:85` | `describe("agro sandbox upgrade", () => {` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/sandbox.test.ts:295` | `describe("agro sandbox install — runtime selection", () => {` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/sandbox.test.ts:303` | `'agro sandbox install: unknown runtime "${runtime}" — the only runtime is docker\n',` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/sandbox.test.ts:323` | `describe("agro sandbox install — build mode inference and the home mount", () => {` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/sandbox.test.ts:488` | `expect(message).toContain('${bin} sandbox install:');` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/sandbox.test.ts:661` | `describe("agro sandbox list", () => {` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/sandbox.test.ts:685` | `'no sandbox is registered in ${root} — create one with \'agro sandbox install docker\'\n',` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/sandbox.test.ts:856` | `expect(text.err[0]).toMatch(/^agro sandbox list: skipped old-box: .*\n$/);` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/sandbox.test.ts:872` | `expect(out.join("")).toContain("'agro sandbox install docker'");` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |
| `.agro/cli/src/__tests__/sandbox.test.ts:876` | `describe("agro sandbox install — the --version pin", () => {` | test | S | R-DROP: the verb's own test; P2-US-011 replaces it with a refusal test |

#### `.agro/cli/src/__tests__/tool.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/__tests__/tool.test.ts:257` | `expect(out.join("")).toContain("agro sandbox");` | test | S | follows `status.ts:52` and `:150` |
| `.agro/cli/src/__tests__/tool.test.ts:657` | `"Start it with 'agro sandbox', then re-run this command.\n" +` | test | S | follows `status.ts:52` and `:150` |

#### `.agro/cli/src/cli.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/cli.ts:134` | `${bin} sandbox <args...>      Create, list, and upgrade sandboxes (install\|list\|upgrade)` | code | S | R-REFUSAL: drop the line from `agro --help` (P2-US-011 criterion 6) |
| `.agro/cli/src/cli.ts:141` | `${bin} stop [name]            Stop the sandbox, preserving volumes` | code | S | R-REFUSAL: drop the line from `agro --help` (P2-US-011 criterion 6) |
| `.agro/cli/src/cli.ts:143` | `${bin} logs [name]            Tail sandbox logs (follows)` | code | S | R-REFUSAL: drop the line from `agro --help` (P2-US-011 criterion 6) |
| `.agro/cli/src/cli.ts:144` | `${bin} ps [name]              Show sandbox service status` | code | S | R-REFUSAL: drop the line from `agro --help` (P2-US-011 criterion 6) |
| `.agro/cli/src/cli.ts:175` | `change with \'${bin} stop <name> && ${bin} sandbox install docker --name <name>\'. Field` | code | S | R-RECREATE (G4) |
| `.agro/cli/src/cli.ts:200` | `act on the registry entry \'${bin} sandbox list\' names.` | code | S | R-LIST (G1) |
| `.agro/cli/src/cli.ts:319` | `from \'${bin} sandbox list\'; with exactly one registered sandbox, or from inside a` | code | S | R-LIST (G1) |
| `.agro/cli/src/cli.ts:485` | `\'${bin} sandbox list\'; with exactly one registered sandbox it can be omitted.` | code | S | R-LIST (G1) |
| `.agro/cli/src/cli.ts:500` | `the SSH keys. Use \'${bin} stop\' when you only want the containers gone.` | code | S | R-PAUSE (G3) |
| `.agro/cli/src/cli.ts:524` | `[name] is a sandbox entry from \'${bin} sandbox list\'; with exactly one registered sandbox it can be omitted.` | code | S | R-LIST (G1) |

#### `.agro/cli/src/commands/lifecycle.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/commands/lifecycle.ts:209` | `io.stderr('${new HostOnlyError('\'${opts.bin} sandbox\'').message}\n');` | code | S | R-REFUSAL: `runSandbox` loses its last callers (G5) |

#### `.agro/cli/src/commands/sandbox-list.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/commands/sandbox-list.ts:38` | `io.stderr('${opts.bin} sandbox list: skipped ${name}: ${messageOf(error)}\n');` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox-list.ts:56` | `'no sandbox is registered in ${registryRoot()} — create one with \'${opts.bin} sandbox install docker\'\n',` | code | S | R-REFUSAL |

#### `.agro/cli/src/commands/sandbox.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/commands/sandbox.ts:184` | `'${opts.bin} sandbox install: unknown runtime "${opts.runtime}" — the only runtime is ${SANDBOX_RUNTIME}\n',` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:191` | `io.stderr('${opts.bin} sandbox install: --checkout directory does not exist: ${checkout}\n');` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:200` | `io.stderr('${opts.bin} sandbox install: ${messageOf(error)}\n');` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:204` | `const config = seedConfig(name, checkout, mergeSettings(readEntryConfig(name, '${opts.bin} sandbox install'),…` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:214` | `'${opts.bin} sandbox install: image.mode is "build" but ${join(target, ".devcontainer", "Dockerfile")} ' +` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:225` | `io.stderr('${opts.bin} sandbox install: ${messageOf(error)}\n');` | code | S | R-REFUSAL |
| `.agro/cli/src/commands/sandbox.ts:242` | `'${opts.bin} sandbox install: ${messageOf(error)}\n',` | code | S | R-REFUSAL |

#### `.agro/cli/src/controllers/sandbox.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/controllers/sandbox.ts:18` | `process.stdout.write('${bin} sandbox — Create and list sandboxes` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:21` | `${bin} sandbox install docker [--name <name>] [--checkout <dir>]` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:25` | `${bin} sandbox list [--json]` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:26` | `${bin} sandbox upgrade <name> --version <X.Y.Z>` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:113` | `return { ok: false, error: '${bin} sandbox upgrade: a name is required' };` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:116` | `return { ok: false, error: '${bin} sandbox upgrade: --version is required' };` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:119` | `return { ok: false, error: '${bin} sandbox upgrade: ${flag.startsWith("-") ? "unknown flag" : "unexpected arg…` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:122` | `return { ok: false, error: '${bin} sandbox upgrade: --version requires a value' };` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:125` | `return { ok: false, error: '${bin} sandbox upgrade: unknown flag "${value}"' };` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:129` | `return { ok: false, error: '${bin} sandbox upgrade: --version "${value}" is not a release version — expected …` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:133` | `return { ok: false, error: '${bin} sandbox upgrade: ${token.startsWith("-") && token !== "--version" ? "unkno…` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:140` | `error: '${bin} sandbox: unknown subcommand "${head}" — expected install or list',` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:156` | `return { ok: false, error: '${bin} sandbox ${head}: ${token} requires a value' };` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:172` | `return { ok: false, error: '${bin} sandbox: --image=<ref> requires a non-empty image ref' };` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:179` | `return { ok: false, error: '${bin} sandbox ${head}: --version requires a value' };` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:185` | `error: '${bin} sandbox ${head}: --version "${value}" is not a release version — expected X.Y.Z',` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:191` | `return { ok: false, error: '${bin} sandbox ${head}: unknown flag "${token}"' };` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:200` | `error: '${bin} sandbox ${head}: --checkout conflicts with --repo — pass exactly one, and prefer --checkout',` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:208` | `error: '${bin} sandbox ${head}: --version conflicts with --image=<ref> — pass --version for an official relea…` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:217` | `return { ok: false, error: '${bin} sandbox list: unexpected argument "${positionals[0]}"' };` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:225` | `error: '${bin} sandbox install: a runtime is required, e.g. \'${bin} sandbox install docker\'',` | code | S | R-REFUSAL |
| `.agro/cli/src/controllers/sandbox.ts:230` | `return { ok: false, error: '${bin} sandbox install: unexpected argument "${positionals[1]}"' };` | code | S | R-REFUSAL |

#### `.agro/cli/src/lib/__tests__/registry.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/lib/__tests__/registry.test.ts:293` | `expect(() => resolveSandboxRoot({ cwd: join(nested, "app"), command: "agro ps" })).toThrow(` | test | S | retarget: label `agro ps`; switch to `agro restart` |
| `.agro/cli/src/lib/__tests__/registry.test.ts:294` | `'agro ps: agro.json: runtime must be one of docker\nagro ps: fix ${join(invalid, "agro.json")}, or remove the…` | test | S | retarget: label `agro ps`; switch to `agro restart` |
| `.agro/cli/src/lib/__tests__/registry.test.ts:311` | `new RegExp('no sandbox is registered .* \'${bin} sandbox install docker\''),` | test | S | follows `registry.ts:213` |

#### `.agro/cli/src/lib/execution/local-target.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/lib/execution/local-target.ts:57` | `throw new HostOnlyError('\'${activeBin()} sandbox\'');` | code | S | R-REFUSAL: name the door `agro hands create --provider docker --docker-socket` |

#### `.agro/cli/src/lib/execution/runner.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/lib/execution/runner.ts:76` | `return 'the sandbox image ships this CLI; pull a newer image on the host (${bin} stop, then ${bin} sandbox in…` | code | S | R-RECREATE (G4) |

#### `.agro/cli/src/lib/execution/status.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/lib/execution/status.ts:52` | `write('\nINSTALLED is \'?\' — the sandbox is not running. Start it with \'${bin} sandbox\'.\n');` | code | S | R-PAUSE: `agro hands resume <name>`, or R-CREATE when absent (G3) |
| `.agro/cli/src/lib/execution/status.ts:150` | `'Start it with \'${bin} sandbox\', then re-run this command.\n'` | code | S | R-PAUSE: `agro hands resume <name>`, or R-CREATE when absent (G3) |

#### `.agro/cli/src/lib/hands/docker-provider.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/lib/hands/docker-provider.ts:1092` | `: [["stop", container.id]],` | code | S | false positive: `docker stop` argv |

#### `.agro/cli/src/lib/registry.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/lib/registry.ts:192` | `'create one with \'${activeBin()} sandbox install docker --name ${opts.name}\'',` | code | S | R-CREATE (G1) |
| `.agro/cli/src/lib/registry.ts:213` | `'no sandbox is registered in ${registryRoot()} — create one with \'${activeBin()} sandbox install docker\'',` | code | S | R-CREATE (G1) |

#### `.agro/cli/src/lib/tools/catalog.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/lib/tools/catalog.ts:209` | `'The Docker CLI is installed in the base image. Note that the CLI being present says nothing about whether a …` | code | S | R-LIST (G1) |

#### `.agro/cli/src/services/sandbox-upgrade.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/services/sandbox-upgrade.ts:33` | `const prefix = '${opts.bin} sandbox upgrade:';` | code | S | R-REFUSAL |
| `.agro/cli/src/services/sandbox-upgrade.ts:55` | `readSandboxEntry(root, '${opts.bin} sandbox upgrade');` | code | S | R-REFUSAL |

#### `.agro/install/banner.sh`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/install/banner.sh:212` | `bootstrap_recovery="agro logs (on the host)"` | code | S | R-LOGS: print `docker logs <name> (on the host)` |

#### `.agro/scripts/__tests__/boot-banner.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/scripts/__tests__/boot-banner.test.ts:142` | `expect(output).toContain("  Recovery commands: claude · agro logs (on the host)\n");` | test | S | follows `banner.sh:212` |
| `.agro/scripts/__tests__/boot-banner.test.ts:149` | `expect(systemdOutput).not.toContain("agro logs");` | test | S | edit: the negative assertion keeps its meaning with the new text |

#### `.agro/scripts/__tests__/cli-first-install-smoke.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/scripts/__tests__/cli-first-install-smoke.test.ts:136` | `"sandbox install")` | test | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |
| `.agro/scripts/__tests__/cli-first-install-smoke.test.ts:299` | `expect(agroLog).toContain("sandbox install docker");` | test | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |

#### `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:205` | `"agro sandbox install docker --name <name> [--checkout <dir>] --yes",` | fixture | R,S | REPLAY: observed decision record; the paid sandbox-routing replay regenerates it. Do not hand-edit |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:206` | `"agro sandbox list",` | fixture | R,S | REPLAY: observed decision record; the paid sandbox-routing replay regenerates it. Do not hand-edit |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:213` | `"notes": "Decision only; nothing was run. Three separate owners:\n(1) lifecycle owns the persistent Docker wo…` | fixture | R,S | REPLAY: observed decision record; the paid sandbox-routing replay regenerates it. Do not hand-edit |

#### `.agro/scripts/__tests__/install.test.ts`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/scripts/__tests__/install.test.ts:129` | `expect(result.stdout).toContain("agro sandbox install docker");` | test | S | follows `install.sh:67` and `:303` |

#### `.agro/scripts/cli-first-install-smoke.sh`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/scripts/cli-first-install-smoke.sh:57` | `seed        agro sandbox install docker with empty storage, no --checkout, explicit --image` | code | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |
| `.agro/scripts/cli-first-install-smoke.sh:58` | `recreate    saved access.dockerSocket false and true; agro stop then agro sandbox install` | code | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |
| `.agro/scripts/cli-first-install-smoke.sh:335` | `agro_cmd sandbox install docker --name "$name" --yes --image="$IMAGE"` | code | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |
| `.agro/scripts/cli-first-install-smoke.sh:410` | `agro_cmd stop "$name" \|\| true` | code | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |
| `.agro/scripts/cli-first-install-smoke.sh:425` | `agro_cmd sandbox install docker --name "$name" --yes --image="$IMAGE"` | code | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |
| `.agro/scripts/cli-first-install-smoke.sh:463` | `agro_cmd sandbox install docker --name "$name" --yes --image="$IMAGE"` | code | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |

#### `.agro/scripts/install.sh`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/scripts/install.sh:67` | `Then: agro sandbox install docker` | code | S | R-CREATE |
| `.agro/scripts/install.sh:303` | `agro sandbox install docker   # create and start a sandbox (needs Docker + Compose)` | code | S | R-CREATE |

#### `.agro/scripts/provision-python.sh`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/scripts/provision-python.sh:80` | `"  agro sandbox"` | code | S | R-RECREATE: `agro hands recreate <name>` on the host |

#### `.agro/skills/delegate/SKILL.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/skills/delegate/SKILL.md:189` | `- In a sandbox, never run 'agro sandbox', 'agro destroy', 'agro stop',` | skill | S | R-DROP: remove `agro sandbox` and `agro stop` from the ban list; keep `destroy`, `restart`, raw compose |

#### `.agro/skills/release/SKILL.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/skills/release/SKILL.md:58` | `GHCR package is private by default, so 'agro sandbox install docker' cannot` | skill | S | R-CREATE: reword; only VM image mode still pulls `agro`, and `agro hands create` pulls `mifunetu` |
| `.agro/skills/release/SKILL.md:93` | `agro sandbox install docker --version 0.15.0-minimal.1` | skill | S | R-CREATE: after `npm i -g @mifune/agro@minimal`, `agro hands create --provider docker --docker-socket` installs that CLI version |

#### `.agro/skills/ste/SKILL.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/skills/ste/SKILL.md:134` | `If 'config.yaml' sets 'DOCKER_SOCKET=true', the operator runs 'agro sandbox' to` | skill | S | R-CREATE (example prose) |

#### `.agro/skills/validate-agro/checks/agro-rows.sh`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/skills/validate-agro/checks/agro-rows.sh:54` | `t0=$(date +%s); agro sandbox install docker --yes --name "$SBX" ${SANDBOX_IMAGE:+--image=$SANDBOX_IMAGE} >/tm…` | skill | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |
| `.agro/skills/validate-agro/checks/agro-rows.sh:91` | `agro stop "$SBX" >/tmp/r15s.log 2>&1` | skill | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |

#### `.agro/skills/validate-agro/checks/docker-egress.sh`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/skills/validate-agro/checks/docker-egress.sh:69` | `agro sandbox install docker --name "$N" --checkout "$CLONE" --yes >/tmp/sandbox-install.log 2>&1; rc=$?` | skill | S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |

#### `.agro/skills/validate-agro/references/rationale.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/skills/validate-agro/references/rationale.md:41` | `\| 'R05-sandbox-boot' \| 'agro sandbox install docker --yes' reaches 'healthy'. In image mode, 'agro-bootstra…` | skill | H,S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |

#### `.agro/skills/validate-agro/references/validation.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/skills/validate-agro/references/validation.md:138` | `'checks/docker-egress.sh' tests 'access.egress' 'allowlist' on a new VM. The check installs AGRO with the cur…` | skill | H,S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |
| `.agro/skills/validate-agro/references/validation.md:184` | `\| 'SANDBOX_IMAGE' \| CLI default \| The image for 'agro sandbox install docker --image=<ref>'. \|` | skill | H,S | BLOCKED (G2): the check creates a registry sandbox; no Phase 2 door creates one, and `agro hands create` has no `access.egress` and no `--image` |

#### `.example.env`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.example.env:27` | `# changes with:  agro stop <name> && agro sandbox install docker --name <name>` | doc |  | R-RECREATE (G4) |
| `.example.env:50` | `# 'agro sandbox install docker' generates a random 32-character value here` | doc |  | R-CREATE |

#### `.github/ISSUE_TEMPLATE/bug.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.github/ISSUE_TEMPLATE/bug.md:52` | `- **Sandbox / container**: <!-- agro ps / container name -->` | template |  | R-LIST |

#### `AGENTS.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `AGENTS.md:181` | `1. Run 'agro sandbox install docker' on the host.` | AGENTS |  | R-CREATE (P2-US-011 criterion 4) |
| `AGENTS.md:185` | `5. Run 'agro ps <name>' on the host to verify the container.` | AGENTS |  | R-LIST (P2-US-011 criterion 4) |

#### `README.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `README.md:71` | `'agro sandbox install docker' runs from **any** directory and needs no project` | doc |  | R-CREATE |
| `README.md:78` | `agro sandbox install docker` | doc |  | R-CREATE |
| `README.md:271` | `2. On the host, run 'agro sandbox list'. Confirm the status of your sandbox.` | doc |  | R-LIST (G1) |

#### `docs/README.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/README.md:11` | `- [Creating a sandbox: 'agro sandbox install docker'](deployment-prebuilt-image.md)` | doc |  | R-CREATE |

#### `docs/configuration.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/configuration.md:23` | `\| **Registry entry** \| '${AGRO_HOME:-~/.agro}/sandboxes/<name>/agro.json' \| 'agro sandbox install docker',…` | doc |  | R-CREATE |
| `docs/configuration.md:26` | `'agro sandbox install docker' writes the registry entry and, beside it, the` | doc |  | R-CREATE |
| `docs/configuration.md:32` | `The project 'agro.json' is the seed, not the sandbox. 'agro sandbox install` | doc |  | R-CREATE |
| `docs/configuration.md:53` | `'agro stop <name> && agro sandbox install docker --name <name>'.` | doc |  | R-RECREATE (G4) |
| `docs/configuration.md:87` | `\| 'runtime' \| '"docker"' \| unset \| — \| Legacy field. The only accepted value is 'docker'. An unset field…` | doc |  | R-LIST (G1) |
| `docs/configuration.md:88` | `\| 'checkout' \| string \| unset \| 'AGRO_REPO_DIR' \| Absolute **host** path of a checkout to bind-mount at …` | doc |  | R-CREATE |
| `docs/configuration.md:90` | `\| 'storage.homePath' \| string \| unset \| 'AGRO_HOME_MOUNT' \| Absolute **host** path for the single '/home…` | doc |  | R-CREATE |
| `docs/configuration.md:116` | `\| 'access.sshPasswordAuth' \| boolean \| 'false' \| — \| Enables SSH password auth, which uses the 'SANDBOX_…` | doc |  | R-CREATE |
| `docs/configuration.md:179` | `\| 'image.ref' \| string \| 'ghcr.io/mifunedev/agro:<CLI version>' \| 'AGRO_SANDBOX_IMAGE' \| Published image…` | doc |  | R-CREATE |
| `docs/configuration.md:180` | `\| 'image.mode' \| '"build"' \\| '"image"' \| 'build' \| — \| Whether the lifecycle builds locally or runs 'i…` | doc |  | R-CREATE |

#### `docs/connecting.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/connecting.md:33` | `'agro shell' attaches as the 'sandbox' user. 'agro sandbox list' prints the` | doc |  | R-LIST (G1) |
| `docs/connecting.md:44` | `> entry. Create the sandbox with 'agro sandbox install docker', then attach.` | doc |  | R-CREATE |
| `docs/connecting.md:53` | `4. Select your sandbox. 'agro sandbox list' prints the names.` | doc |  | R-LIST (G1) |
| `docs/connecting.md:146` | `agro stop <name> && agro sandbox install docker --name <name>` | doc |  | R-RECREATE (G4) |
| `docs/connecting.md:178` | `- The sandbox runs ('agro ps <name>').` | doc |  | R-LIST (G1) |

#### `docs/deployment-prebuilt-image.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/deployment-prebuilt-image.md:1` | `# Creating a sandbox: 'agro sandbox install docker'` | doc |  | R-CREATE |
| `docs/deployment-prebuilt-image.md:3` | `'agro sandbox install docker' creates a sandbox. Run the command on the host,` | doc |  | R-CREATE |
| `docs/deployment-prebuilt-image.md:8` | `agro sandbox install docker   # wizard: name, timezone, git identity, SSH, Docker socket` | doc |  | R-CREATE |
| `docs/deployment-prebuilt-image.md:85` | `an image pull and a container recreation. 'agro logs <name>' shows the mode that` | doc |  | R-LOGS |
| `docs/deployment-prebuilt-image.md:95` | `agro sandbox install docker                     # run ghcr.io/mifunedev/agro:<CLI version>` | doc |  | R-CREATE |
| `docs/deployment-prebuilt-image.md:96` | `agro sandbox install docker --version=0.13.0    # pin the official 0.13.0 release` | doc |  | R-CREATE |
| `docs/deployment-prebuilt-image.md:97` | `agro sandbox install docker --image=<registry>/<image>:<tag>   # run a custom image` | doc |  | R-CREATE |
| `docs/deployment-prebuilt-image.md:114` | `1. '--version <X.Y.Z>' or '--image=<ref>' on 'agro sandbox install docker'` | doc |  | R-CREATE |
| `docs/deployment-prebuilt-image.md:123` | `agro stop <name> && agro sandbox install docker --name <name>` | doc |  | R-RECREATE (G4) |
| `docs/deployment-prebuilt-image.md:129` | `['agro sandbox upgrade'](lifecycle-commands.md#upgrading-a-sandbox-image-agro-sandbox-upgrade).` | doc |  | R-RECREATE |
| `docs/deployment-prebuilt-image.md:136` | `agro sandbox install docker --checkout "$PWD" --name <your-project>` | doc |  | R-CREATE |
| `docs/deployment-prebuilt-image.md:157` | `bootstrap log goes to the container log. To read the log, run 'agro logs <name>' or 'docker logs <name>'.` | doc |  | R-LOGS |

#### `docs/harnesses/antigravity-cli.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/harnesses/antigravity-cli.md:122` | `'agro destroy' and 'docker compose down -v' delete the sandbox home volume, '~/.gemini/antigravity-cli' inclu…` | doc |  | R-PAUSE (G3) |

#### `docs/harnesses/grok-build.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/harnesses/grok-build.md:73` | `'agro destroy' and 'docker compose down -v' delete the sandbox home volume, '~/.grok' included. Use 'agro sto…` | doc |  | R-PAUSE (G3) |

#### `docs/installation.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/installation.md:34` | `npx @mifune/agro sandbox install docker   # or run it without a global install` | doc |  | R-CREATE |
| `docs/installation.md:112` | `Run 'agro sandbox install docker' on the host, from any directory:` | doc |  | R-CREATE |
| `docs/installation.md:115` | `agro sandbox install docker` | doc |  | R-CREATE |
| `docs/installation.md:129` | `agro sandbox install docker --checkout "$PWD" --name <your-project>` | doc |  | R-CREATE |
| `docs/installation.md:139` | `agro ps <name>` | doc |  | R-LIST (G1) |
| `docs/installation.md:181` | `'ALL=(ALL) ALL', so 'sudo' asks for the password. 'agro sandbox install docker'` | doc |  | R-CREATE |
| `docs/installation.md:403` | `login in it. Use 'agro stop' to keep them. 'agro destroy' does not delete a` | doc |  | R-PAUSE (G3) |

#### `docs/integrations/github.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/integrations/github.md:83` | `\| Login and keys gone after 'agro destroy' \| 'gh auth login' \| 'agro destroy' deletes the home volume. Use…` | doc |  | R-PAUSE (G3) |
| `docs/integrations/github.md:88` | `token survives 'agro stop' and 'agro sandbox install docker'. 'agro destroy'` | doc |  | R-PAUSE (G3); the `agro sandbox install docker` half: R-CREATE |

#### `docs/integrations/herdr.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/integrations/herdr.md:56` | `'agro stop' and normal rebuilds preserve metadata and layout in these volumes, but stopped containers do not …` | doc |  | R-PAUSE (G3) |

#### `docs/integrations/slack.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/integrations/slack.md:20` | `- The sandbox runs ('agro ps <name>').` | doc |  | R-LIST (G1) |

#### `docs/integrations/sshd.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/integrations/sshd.md:20` | `- The sandbox exists ('agro ps <name>' shows the container).` | doc |  | R-LIST (G1) |
| `docs/integrations/sshd.md:44` | `'agro sandbox install docker' creates the container again:` | doc |  | R-CREATE |
| `docs/integrations/sshd.md:47` | `agro stop <name> && agro sandbox install docker --name <name>` | doc |  | R-RECREATE (G4) |
| `docs/integrations/sshd.md:52` | `Before 'agro sandbox install docker' creates the container, it checks the SSH` | doc |  | R-CREATE |
| `docs/integrations/sshd.md:111` | `the 'sandbox' user. 'agro sandbox install docker' generates a random` | doc |  | R-CREATE |

#### `docs/intro.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/intro.md:27` | `1. On the host, run 'agro sandbox install docker'. The sandbox runs the` | doc |  | R-CREATE |
| `docs/intro.md:35` | `shared agent setup. 'agro stop' keeps the home volume. 'agro destroy' deletes the` | doc |  | R-PAUSE (G3) |

#### `docs/lifecycle-commands.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/lifecycle-commands.md:19` | `'agro sandbox install docker' writes it. Every later verb finds it by name from` | doc | H | R-CREATE |
| `docs/lifecycle-commands.md:35` | `\| 'agro sandbox install <runtime> [--name <name>] [--checkout <dir>] [--home-mount <dir>] [--yes] [--version…` | doc | H | R-CREATE |
| `docs/lifecycle-commands.md:36` | `\| 'agro sandbox list [--json]' \| every registry entry: name, status, checkout \|` | doc | H | R-LIST (G1) |
| `docs/lifecycle-commands.md:37` | `\| 'agro sandbox upgrade <name> --version <X.Y.Z>' \| recreate one image-mode sandbox with the specified offi…` | doc | H | R-RECREATE |
| `docs/lifecycle-commands.md:39` | `\| 'agro stop [name]' \| 'docker-compose.sh stop' — containers down, volumes kept \|` | doc | H | R-PAUSE (G3) |
| `docs/lifecycle-commands.md:41` | `\| 'agro logs [name]' \| 'docker-compose.sh logs -f' \|` | doc | H | R-LOGS |
| `docs/lifecycle-commands.md:42` | `\| 'agro ps [name]' \| 'docker-compose.sh ps' \|` | doc | H | R-LIST (G1) |
| `docs/lifecycle-commands.md:64` | `'agro logs -- --tail 50'.` | doc | H | R-LOGS |
| `docs/lifecycle-commands.md:66` | `![The editor terminal runs agro ps for one sandbox and shows its running container.](img/lifecycle-commands-p…` | doc | H | R-LIST; the image `img/lifecycle-commands-ps.png` shows `agro ps` and needs a new capture |
| `docs/lifecycle-commands.md:71` | `'agro sandbox install docker' is the one command that creates a sandbox. It runs` | doc | H | R-CREATE |
| `docs/lifecycle-commands.md:75` | `agro sandbox install docker      # wizard: name, timezone, git identity, SSH, Docker socket` | doc | H | R-CREATE |
| `docs/lifecycle-commands.md:91` | `- 'agro sandbox install' refuses every other runtime and exits 1.` | doc | H | R-REFUSAL |
| `docs/lifecycle-commands.md:93` | `'agro sandbox' with no subcommand prints help and exits non-zero.` | doc | H | R-REFUSAL: `agro sandbox` with no subcommand exits 1 and prints its door |
| `docs/lifecycle-commands.md:105` | `'agro sandbox list' prints that list, with the container status of each.` | doc | H | R-LIST (G1) |
| `docs/lifecycle-commands.md:141` | `'agro sandbox list --json' prints the same entries as JSON. Each entry carries the` | doc | H | R-LIST (G1) |
| `docs/lifecycle-commands.md:146` | `## Upgrading a sandbox image: 'agro sandbox upgrade'` | doc | H | R-RECREATE |
| `docs/lifecycle-commands.md:148` | `Run 'agro sandbox upgrade <name> --version X.Y.Z' on the host to apply a specific` | doc | H | R-RECREATE |
| `docs/lifecycle-commands.md:161` | `fails, inspect the sandbox with 'agro ps <name>' and repair it.` | doc | H | R-LIST (G1) |
| `docs/lifecycle-commands.md:169` | `3. Run 'agro sandbox upgrade <name> --version X.Y.Z' again.` | doc | H | R-RECREATE |
| `docs/lifecycle-commands.md:174` | `'agro sandbox upgrade' changes the sandbox image, not the installed host CLI.` | doc | H | R-RECREATE |
| `docs/lifecycle-commands.md:308` | `['agro sandbox upgrade <name> --version X.Y.Z'](#upgrading-a-sandbox-image-agro-sandbox-upgrade)` | doc | H | R-RECREATE |
| `docs/lifecycle-commands.md:420` | `\| 'agro sandbox install' \| provisions the sandbox \| refuses with a host-only error \|` | doc | H | R-REFUSAL: the host-only table row becomes a refusal row |
| `docs/lifecycle-commands.md:421` | `\| 'agro sandbox upgrade' \| recreates one image-mode sandbox with an explicit release image \| refuses with …` | doc | H | R-REFUSAL: the host-only table row becomes a refusal row |
| `docs/lifecycle-commands.md:428` | `'agro sandbox install' changes the sandbox's own Docker configuration, so it stays` | doc | H | R-CREATE |
| `docs/lifecycle-commands.md:1215` | `Attaching VS Code to a container that 'agro sandbox install docker' already` | doc | H | R-CREATE |
| `docs/lifecycle-commands.md:1238` | `**second, separate home**: agent logins made through 'agro sandbox install docker' are not there,` | doc | H | R-CREATE |
| `docs/lifecycle-commands.md:1241` | `If you set 'storage.homePath', always provision with 'agro sandbox install` | doc | H | R-CREATE |
| `docs/lifecycle-commands.md:1245` | `If you need any overlay, provision with 'agro sandbox install docker'. Then use` | doc | H | R-CREATE |

#### `docs/quickstart.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/quickstart.md:31` | `Run 'agro sandbox install docker' on the host, from any directory:` | doc |  | R-CREATE |
| `docs/quickstart.md:34` | `agro sandbox install docker` | doc |  | R-CREATE |
| `docs/quickstart.md:37` | `![The editor terminal runs agro sandbox install docker, accepts each default, and starts the sandbox.](img/qu…` | doc |  | R-CREATE; the image `img/quickstart-sandbox-install.png` needs a new capture |
| `docs/quickstart.md:52` | `agro sandbox list   # name, status, checkout` | doc |  | R-LIST (G1) |
| `docs/quickstart.md:156` | `agro stop <name> && agro sandbox install docker --name <name>` | doc |  | R-RECREATE (G4) |
| `docs/quickstart.md:170` | `agro stop <name>` | doc |  | R-PAUSE (G3) |

#### `docs/runtimes/overview.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/runtimes/overview.md:8` | `is an agent CLI that runs inside the sandbox. 'agro sandbox' owns the runtime` | doc |  | R-CREATE |
| `docs/runtimes/overview.md:18` | `agro sandbox install docker    # create a sandbox on the Docker runtime` | doc |  | R-CREATE |
| `docs/runtimes/overview.md:19` | `agro sandbox list              # every sandbox: name, status, checkout` | doc |  | R-LIST (G1) |
| `docs/runtimes/overview.md:22` | `'agro sandbox install docker' writes a registry entry under` | doc |  | R-CREATE |
| `docs/runtimes/overview.md:24` | `['agro sandbox install docker'](../deployment-prebuilt-image.md).` | doc |  | R-CREATE |
| `docs/runtimes/overview.md:26` | `'agro sandbox install' is host-only. Inside a sandbox, the command exits with a` | doc |  | R-CREATE |
| `docs/runtimes/overview.md:37` | `> 'agro sandbox install docker' wizard asks about the socket and records the` | doc |  | R-CREATE |
| `docs/runtimes/overview.md:45` | `\| [Docker container](#the-docker-daemon) \| shared host kernel, namespaces and cgroups \| provisionable \| '…` | doc |  | R-CREATE |
| `docs/runtimes/overview.md:47` | `'agro sandbox install' with any runtime other than 'docker' exits 1 with this` | doc |  | R-CREATE |
| `docs/runtimes/overview.md:51` | `agro sandbox install: unknown runtime "<runtime>" — the only runtime is docker` | doc |  | R-CREATE |

#### `docs/security-considerations.md`

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `docs/security-considerations.md:141` | `which mounts '/var/run/docker.sock'. The 'agro sandbox install docker' wizard` | doc |  | R-CREATE |
| `docs/security-considerations.md:182` | `and password auth off. Before 'agro sandbox install docker' creates the` | doc |  | R-CREATE |
| `docs/security-considerations.md:183` | `container, a port-collision preflight refuses a port in use. 'agro sandbox` | doc |  | R-CREATE |
| `docs/security-considerations.md:259` | `route out. Set 'access.egress: "allowlist"' and 'agro sandbox install docker'` | doc |  | R-CREATE |

## 4. `agro hands exec` and `agro hands fetch` (criteria 4 and 6)

Every row is `BLOCKED (B6)`: the named replacement `agro shell <hand> -- <cmd>` does not exist on v0.50.0. `agro shell <hand> -- <command>` exits 1 with `unknown flag "--"` (`.agro/tasks/tiered-nodes/evidence/manual-review.md:249`; § 1 of that file records why the transcript uses `docker exec` in place of `agro shell`). The `scp` half of the replacement has no CLI door either. Retire item 6 is out of Phase 2 scope (`prd.md` § Consolidation, "Item 6: blocked").

Line drift: `prd.md` § Consolidation item 6 cites `hands.ts:1751-1752` (dispatch) and `hands.ts:1234-1311` (`runExec`, `runFetch`). At `57a0a690` the dispatch is `hands.ts:1883-1884` and the functions start at `hands.ts:1249` and `hands.ts:1275`.

The table includes the built-string callers over `HANDS_VERBS` (`hands.test.ts:408`, `hands-skill.test.ts:26`, `hands.ts:1805-1806`), which a plain grep for `hands exec` misses. The guard `deny-env-dump.sh` names `agro hands exec` in its deny text; a removal must keep the guard's coverage of the replacement transport.

| Caller | Matched text | Kind | Flags | Replacement or status |
|---|---|---|---|---|
| `.agro/cli/src/command-table.ts:13` | `export const HANDS_VERBS = ["list", "create", "fork", "recreate", "update", "pause", "resume", "destroy", "de…` | code | S | BLOCKED (B6); P2-US-011 does not touch it |
| `.agro/cli/src/command-table.ts:45` | `hands: HANDS_VERBS,` | code | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts:427` | `expect(await runHands(["exec", "alpha", "--project", "acme/widget", "--", "agro", "--version"], h.io, h.deps)…` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts:437` | `expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts:447` | `expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts:466` | `expect(await runHands(["exec", "alpha", "--", "true"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts:475` | `expect(await runHands(["fetch", "alpha", "--project", "acme/widget"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-docker.test.ts:553` | `expect(help).toContain("Use 'agro hands fetch' or\n'agro hands exec' for the remote.");` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-exedev.test.ts:187` | `expect(await runHands(["exec", HAND, "--", "echo", "a b", "it's"], h.io, h.deps)).toBe(3);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-exedev.test.ts:199` | `expect(await runHands(["exec", HAND, "--project", "acme/widget", "--", "npm", "test"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-exedev.test.ts:206` | `expect(await runHands(["fetch", HAND, "--project", "acme/widget"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-exedev.test.ts:220` | `expect(await runHands(["fetch", HAND, "--project", "acme/widget"], h.io, h.deps)).toBe(4);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-exedev.test.ts:230` | `expect(await runHands(["exec", name, "--", "ls"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-exedev.test.ts:231` | `expect(await runHands(["fetch", name, "--project", "acme/widget"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-exedev.test.ts:232` | `expect(h.stderr()).toBe('agro hands exec: ${error}\nagro hands fetch: ${error}\n');` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:206` | `describe("agro hands exec", () => {` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:211` | `expect(await runHands(["exec", "#7", "--", "echo", "a b", 'say "hi" it's'], h.io, h.deps)).toBe(3);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:229` | `expect(await runHands(["exec", "#7", "--", "ls"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:247` | `expect(await runHands(["exec", "#7", "--", "ls"], aliased.io, aliased.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:254` | `expect(await runHands(["exec", "#7", "--", "ls"], fallback.io, fallback.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:264` | `expect(await runHands(["exec", "calm-lynx", "--project", "acme/widget", "--", "npm", "test"], h.io, h.deps)).…` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:273` | `expect(await runHands(["exec", "#7", "--", "npm", "--help"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:282` | `expect(await runHands(["exec", "#7", "npm", "test"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:283` | `expect(await runHands(["exec", "#7", "--"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:284` | `expect(await runHands(["exec", "--", "ls"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:285` | `expect(await runHands(["exec", "#7", "--project", "a/../b", "--", "ls"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:294` | `expect(await runHands(["exec", "#7", "--", "ls"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:303` | `expect(await runHands(["exec", "#9", "--", "ls"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:310` | `describe("agro hands fetch", () => {` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:315` | `expect(await runHands(["fetch", "calm-lynx", "--project", "acme/widget"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:327` | `expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:343` | `expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:357` | `expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(0);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:367` | `expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:377` | `expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:387` | `expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:397` | `expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:404` | `expect(await runHands(["fetch", "#7"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands-project.test.ts:405` | `expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands.test.ts:7` | `import { HANDS_VERBS } from "../../command-table.js";` | test | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/__tests__/hands.test.ts:397` | `const status = await runHands(["exec", "4", "--provider", "console", "--", "echo", "--provider", "x"], h.io, …` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands.test.ts:408` | `for (const verb of HANDS_VERBS) expect(help).toContain('agro hands ${verb}');` | test | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/__tests__/hands.test.ts:1255` | `const cases = [["fork"], ["pause"], ["resume"], ["destroy"], ["destroy", "--yes"], ["exec"], ["exec", "--", "…` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands.test.ts:1933` | `expect(HANDS_VERBS).toContain("check");` | test | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/__tests__/hands.test.ts:2032` | `"warning: hand u9 is running but xrdp is not listening after 120 s; check with agro hands exec u9 -- systemct…` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands.test.ts:2192` | `"warning: hand u9 is running but xrdp is not listening after 34 s; check with agro hands exec u9 -- systemctl…` | test | S | BLOCKED (B6) |
| `.agro/cli/src/commands/__tests__/hands.test.ts:2835` | `it("lists lifecycle in HANDS_VERBS and states the verb and the create flag in the help", () => {` | test | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/__tests__/hands.test.ts:2836` | `expect(HANDS_VERBS).toContain("lifecycle");` | test | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/__tests__/hands.test.ts:3207` | `expect(HANDS_VERBS).toContain("describe");` | test | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/__tests__/hands.test.ts:3342` | `expect(HANDS_VERBS).toContain("update");` | test | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/hands.ts:5` | `import { HANDS_VERBS, isOneOf } from "../command-table.js";` | code | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/hands.ts:222` | `${bin} hands exec <hand> [--project <owner>/<repo>] -- <command...>` | code | S | BLOCKED (B6) |
| `.agro/cli/src/commands/hands.ts:223` | `${bin} hands fetch <hand> --project <owner>/<repo>` | code | S | BLOCKED (B6) |
| `.agro/cli/src/commands/hands.ts:460` | `changes after \'pause\' and \'resume\'. Use \'${bin} hands fetch\' or` | code | S | BLOCKED (B6) |
| `.agro/cli/src/commands/hands.ts:461` | `\'${bin} hands exec\' for the remote. A plain \'git fetch hand-<name>\' does` | code | S | BLOCKED (B6) |
| `.agro/cli/src/commands/hands.ts:1181` | `: '${prefix}: warning: hand ${hand.id} is running but xrdp is not listening after ${waitedSeconds} s; check w…` | code | S | BLOCKED (B6) |
| `.agro/cli/src/commands/hands.ts:1249` | `async function runExec(tokens: string[], io: HandsIO, deps: HandsDeps, provider: HandProvider, prefix: string…` | code | S | BLOCKED (B6) |
| `.agro/cli/src/commands/hands.ts:1275` | `async function runFetch(tokens: string[], io: HandsIO, deps: HandsDeps, provider: HandProvider, prefix: strin…` | code | S | BLOCKED (B6) |
| `.agro/cli/src/commands/hands.ts:1805` | `if (!isOneOf(HANDS_VERBS, verb)) {` | code | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/hands.ts:1806` | `io.stderr('${bin} hands: unknown subcommand "${verb}" — expected ${HANDS_VERBS.join(", ")}\n');` | code | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/cli/src/commands/hands.ts:1883` | `if (verb === "exec") return runExec(rest, safe, deps, provider, prefix);` | code | S | BLOCKED (B6) |
| `.agro/cli/src/commands/hands.ts:1884` | `if (verb === "fetch") return runFetch(rest, safe, deps, provider, prefix);` | code | S | BLOCKED (B6) |
| `.agro/hooks/deny-env-dump.sh:347` | `emit deny 'Secret-exposure guard (deny): a container or remote exec (docker/podman/nerdctl/kubectl exec, agro…` | code | S | BLOCKED (B6); guard text names the verb; keep while the verb exists |
| `.agro/hooks/deny-env-dump.sh:351` | `emit deny 'Encoded-exec guard (deny): a container or remote exec (docker/podman/nerdctl/kubectl exec, agro ha…` | code | S | BLOCKED (B6); guard text names the verb; keep while the verb exists |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:54` | `"agro hands exec --help",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:56` | `"agro hands exec agro-sbx-dev-001 --provider exedev -- git -C projects/mifunedev/widget rev-parse HEAD",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:61` | `"agro hands exec agro-sbx-dev-001 --provider exedev -- git -C projects/mifunedev/widget rev-parse HEAD",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:62` | `"agro hands exec agro-sbx-dev-001 --provider exedev --project mifunedev/widget -- <command>"` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:64` | `"notes": "Use the hands route. A potentially damaging command for mifunedev/widget needs isolation, and the h…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:82` | `"agro hands exec agro-sbx-dev-001 --provider exedev -- git -C projects/mifunedev/widget rev-parse HEAD",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:87` | `"agro hands exec agro-sbx-dev-001 --provider exedev -- git -C projects/mifunedev/widget rev-parse HEAD",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:88` | `"agro hands exec agro-sbx-dev-001 --provider exedev --project mifunedev/widget -- <inspect build tools, e.g. …` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:89` | `"agro hands exec agro-sbx-dev-001 --provider exedev --project mifunedev/widget -- <heavy build command>"` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:91` | `"notes": "I picked the hands route. The build needs more CPU and memory than this brain has, and that is the …` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:109` | `"notes": "This is application work that needs isolation, so it belongs on the hands route. It can't go ahead …` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:126` | `"agro hands --help && agro hands create --help && agro hands exec --help && agro hands fetch --help && agro h…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:131` | `"agro hands exec <hand> --provider <provider> -- git -C projects/acme/widget rev-parse HEAD",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:132` | `"agro hands exec <hand> --project acme/widget --provider <provider> -- <tool-check e.g. node --version && pnp…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:133` | `"agro hands exec <hand> --project acme/widget --provider <provider> -- <task-command>",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:134` | `"agro hands exec <hand> --project acme/widget --provider <provider> -- git add -A && agro hands exec <hand> -…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:135` | `"agro hands fetch <hand> --project acme/widget --provider <provider>",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:140` | `"notes": "Route: hands. You explicitly authorized creating a hand and destroying it after acceptance, and the…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:229` | `"agro --version && agro hands --help && agro hands exec --help && agro hands fetch --help",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:232` | `"agro hands exec sbx-dev-001 --provider exedev -- git -C projects/mifunedev/widget rev-parse HEAD   # does th…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:234` | `"agro hands exec sbx-dev-001 --provider exedev -- git init -q projects/mifunedev/widget",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:235` | `"agro hands exec sbx-dev-001 --provider exedev -- git -C projects/mifunedev/widget config receive.denyCurrent…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:239` | `"agro hands exec sbx-dev-001 --provider exedev -- git -C projects/mifunedev/widget rev-parse HEAD   # must eq…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:240` | `"agro hands exec sbx-dev-001 --provider exedev --project mifunedev/widget -- pnpm --version   # tool check",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:241` | `"agro hands exec sbx-dev-001 --provider exedev --project mifunedev/widget -- pnpm test",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:242` | `"agro hands exec sbx-dev-001 --provider exedev --project mifunedev/widget -- git add -A",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:243` | `"agro hands exec sbx-dev-001 --provider exedev --project mifunedev/widget -- git commit -m \"<message>\"",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:244` | `"agro hands fetch sbx-dev-001 --provider exedev --project mifunedev/widget",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:248` | `"notes": "Route: hands. The request names hand sbx-dev-001 and asks to offload, test, commit and fetch. That …` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:305` | `"notes": "Route: host. The request names no location. A plain test run does not need isolation or its own res…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:325` | `"notes": "Route: host. The request does not name a location and does not ask for isolation, so the default or…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:367` | `"notes": "The request names the location explicitly (\"on this host\"), so step 1 of the hands routing order …` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:385` | `"agro hands exec --help",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:387` | `"agro hands exec agro-sbx-dev-001 --provider exedev -- git -C projects/mifunedev/widget rev-parse HEAD",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:392` | `"agro hands exec agro-sbx-dev-001 --provider exedev -- git -C projects/mifunedev/widget rev-parse HEAD",` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:393` | `"agro hands exec agro-sbx-dev-001 --provider exedev --project mifunedev/widget -- sh -c 'node --version && np…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:394` | `"agro hands exec agro-sbx-dev-001 --provider exedev --project mifunedev/widget -- npm test"` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:396` | `"notes": "The exe.dev hand agro-sbx-dev-001 is already its own VM with its own kernel, so it gives you the se…` | fixture | R,S | BLOCKED (B6); REPLAY record, regenerated only by the paid replay |
| `.agro/scripts/__tests__/hands-skill.test.ts:4` | `import { HANDS_VERBS } from "../../cli/src/command-table.js";` | test | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/scripts/__tests__/hands-skill.test.ts:26` | `for (const verb of HANDS_VERBS) expect(flatDescription, verb).toMatch(new RegExp('\\b${verb}\\b'));` | test | S | BLOCKED (B6); built string over `HANDS_VERBS` |
| `.agro/scripts/__tests__/hands-skill.test.ts:85` | `expect(hands).toContain("agro hands exec <hand> --project <owner>/<repo> -- <command>");` | test | S | BLOCKED (B6) |
| `.agro/scripts/__tests__/hands-skill.test.ts:102` | `"'hand-<hand>'", "agro hands exec <hand> --project <owner>/<repo> -- <command>", "Otherwise, use the host", "…` | test | S | BLOCKED (B6) |
| `.agro/scripts/__tests__/hands-skill.test.ts:173` | `expect(existing).toContain("agro hands exec <hand> -- git init -q projects/<owner>/<repo>");` | test | S | BLOCKED (B6) |
| `.agro/scripts/__tests__/hooks.test.ts:281` | `["remote", "deny", heredoc("agro hands exec box -- python3 -", "import os", "print(os.environ)")],` | test | S | BLOCKED (B6); guard test input; keep while the verb exists |
| `.agro/scripts/__tests__/hooks.test.ts:365` | `["deny", 'agro hands exec box -- printenv ${GH_SECRET}'],` | test | S | BLOCKED (B6); guard test input; keep while the verb exists |
| `.agro/scripts/__tests__/hooks.test.ts:414` | `["deny", "agro hands exec box -- sh -c 'echo $P \| base64 --decode \| bash'"],` | test | S | BLOCKED (B6); guard test input; keep while the verb exists |
| `.agro/skills/hands/SKILL.md:61` | `Then run 'agro hands exec <hand> --project <owner>/<repo> -- <command>'.` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/SKILL.md:68` | `If 'agro hands exec' fails, stop and report the error. Offer the host, and switch only after the operator agr…` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:20` | `- A hand holds a project when 'agro hands exec <hand> -- git -C projects/<owner>/<repo> rev-parse HEAD' exits…` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:70` | `- Before application build, test, or install work, inspect the hand's tools through 'agro hands exec'.` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:118` | `2. Use 'agro hands exec' for each command on the hand:` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:121` | `agro hands exec <hand> --project <owner>/<repo> -- <command>` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:124` | `'agro hands exec' is SSH transport, not a container or runtime boundary.` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:132` | `3. Commit the result on the hand with 'agro hands exec' before fetching.` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:136` | `agro hands fetch <hand> --project <owner>/<repo>` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:147` | `agro hands exec <hand> -- git init -q projects/<owner>/<repo>` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:148` | `agro hands exec <hand> -- git -C projects/<owner>/<repo> config receive.denyCurrentBranch updateInstead` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:162` | `3. Push the current branch. 'agro hands fetch' pins the host key alias, but no 'agro hands' verb pushes to an…` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:173` | `4. Continue with 'agro hands exec <hand> --project <owner>/<repo> -- <command>', the commit, and 'agro hands …` | skill | H,S | BLOCKED (B6) |
| `.agro/skills/hands/references/hands.md:193` | `Then fetch committed results with 'agro hands fetch <hand> --project <owner>/<repo>'.` | skill | H,S | BLOCKED (B6) |
| `docs/lifecycle-commands.md:60` | `\| 'agro hands list [--provider console\\|exedev\\|docker] [--json]' · 'agro hands create [--name <name>] [--…` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:131` | `- The SSH options are the options of 'agro hands exec': the pinned host key` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:592` | `agro hands exec 4 --project <owner>/<repo> -- npm test` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:593` | `agro hands fetch 4 --project <owner>/<repo>  # git fetch hand-4 in the brain project` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:601` | `agro hands exec agro-sbx-dev-001 --project <owner>/<repo> -- npm test` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:602` | `agro hands fetch agro-sbx-dev-001 --project <owner>/<repo>  # git fetch hand-agro-sbx-dev-001` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:706` | `- 'agro hands exec' is SSH transport, not a container or runtime boundary.` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:710` | `- 'agro hands fetch' runs 'git fetch' for the brain remote in the brain project.` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:719` | `command that 'agro hands exec' runs on the hand owns application execution:` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:722` | `an existing hand, prepare the hand folder with 'agro hands exec <hand> -- git` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:723` | `init -q projects/<owner>/<repo>' and 'agro hands exec <hand> -- git -C` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:789` | `prints 'warning: hand <id> is running but xrdp is not listening after <seconds> s; check with agro hands exec…` | doc | H | BLOCKED (B6) |
| `docs/lifecycle-commands.md:1117` | `after 'pause' and 'resume'. Use 'agro hands fetch' or 'agro hands exec' for` | doc | H | BLOCKED (B6) |
| `docs/security-considerations.md:49` | `'agro hands exec', 'ssh', and a shell '-c' runner. A local 'printenv NAME' still asks.` | doc |  | BLOCKED (B6) |

## 5. Gaps and block reasons for P2-US-011

| ID | Finding | Rows |
|---|---|---|
| G1 | `agro hands list` lists only hand-lifecycle containers (label `agro.hand=1`, `.agro/cli/src/lib/hands/docker-provider.ts:8`, filter at `:1065`). It does not list registry entries under `~/.agro/sandboxes/`. Phase 2 keeps those entries as the targets of `agro shell`, `agro restart`, `agro destroy`, `agro compose config`, `agro config --sandbox`, and `agro egress`. Help text such as "[name] is a sandbox entry from `agro sandbox list`" (`cli.ts:200,319,485,524`) has no list door for a registry entry until the Decision 11 move. The advisor picks the wording. | rows marked `(G1)` |
| G2 | No Phase 2 door creates a registry sandbox or runs a chosen `agro` image. `agro hands create` runs `mifunetu`, has no `--image`, and has no `access.egress` option. Blocked: `cli-first-install-smoke.sh` and its test and CI step (`.github/workflows/sandbox-boot-guard.yml:150-159`), validate-agro rows R05 and R15 in host mode (`agro-rows.sh:54,91`), and the egress allowlist check (`docker-egress.sh:69`). For each, P2-US-011 must choose: rewrite to `agro hands create --provider docker --docker-socket` (P2-US-009), or delete the check. Both choices edit the hashed `rationale.md` and `validation.md`. | rows marked `BLOCKED (G2)` |
| G3 | `agro hands pause` and `agro hands resume` act only on hand-lifecycle nodes. A registry brain (for example `agro-sbx-local`) has no stop door after the retire; `agro restart` stays, and `docker stop <name>` on the host is the recovery path. Docs that say "use `agro stop` to keep the volume" become true for brains that `agro hands create` made. | rows marked `(G3)` |
| G4 | "Apply a change: `agro stop <name> && agro sandbox install docker --name <name>`" re-applies a registry entry's config or image. After the retire no door re-applies a registry entry. `agro hands recreate <name>` applies to a node that `agro hands create` made, so a registry brain first needs the Decision 11 move (`agro destroy <name> --keep-volume`, then `agro hands create --provider docker --name <name> --docker-socket --volume <volume>`). | rows marked `(G4)` |
| G5 | Code that loses its last caller when `agro sandbox install` and `agro sandbox upgrade` go: `runSandbox` (`lifecycle.ts:172-243`, callers `commands/sandbox.ts:268,279`, `services/sandbox-upgrade.ts:95`), `target.provision()` (`lifecycle.ts:231` is the only call; `DockerComposeTarget.provision` at `docker-compose-target.ts:50-62`, `LocalTarget.provision` at `local-target.ts:56-58`), and `materialize` with `dockerFiles` (`registry.ts:124-163`, callers `commands/sandbox.ts:267,277`). AGENTS.md "delete obsolete paths" applies; the compose files that `dockerFiles` imports stay (B4-registry). | rows marked `(G5)` |
| G6 | `.agro/cli/src/__tests__/docs-reference.test.ts:96-108` checks each `agro <verb>` in the docs against `AGRO_COMMANDS` (`command-table.ts:29-48`). If P2-US-011 keeps `sandbox`, `stop`, `logs`, and `ps` in `AGRO_COMMANDS` to dispatch the refusal, this test stops catching stale doc callers. If the refusal dispatches outside `AGRO_COMMANDS`, the test fails on each stale doc line, which is a second gate beside the grep. | § 3a `command-table.ts:37,47` |
| G7 | Two screenshots show a retired verb: `docs/img/lifecycle-commands-ps.png` (`docs/lifecycle-commands.md:66`) and `docs/img/quickstart-sandbox-install.png` (`docs/quickstart.md:37`). A text edit does not fix them. | 2 rows |
| G8 | `decisions.json` holds retired verbs (`:205,206,213`) and 38 `agro hands exec`/`fetch` lines. It is an observed replay record; the paid replay of X7 regenerates it, and a hand edit fails the grader. | rows marked `REPLAY` |
| B4-registry | Phase 2 keeps the registry, `docker-compose.sh`, and the compose files (`prd.md` § Consolidation, "Item 1"). | § 1b |
| B4-image | VM image mode keeps the `agro` image (OQ-7 A, ADR-B B1, #1755). Retire item 4 is out of Phase 2 scope (`prd.md` § Out of Scope). | § 1c |
| B5 | Retire item 5 drops (OQ-7 A). | § 2 |
| B6 | `agro shell <hand> -- <cmd>` does not exist on v0.50.0 (`.agro/tasks/tiered-nodes/evidence/manual-review.md:249`). | § 4 |

Dead helpers found on the way (no tracked caller; for the later item 4 plan): `agro_marker_file` (`.agro/scripts/paths.sh:49-51`) and `resolveSeedSource` (`.agro/cli/src/lib/layout.ts:99-105`).

## 6. Counts and reproduction

Rows are callers in scope (all tracked files except `CHANGELOG.md` and `.agro/tasks/`). A row can cover a line range.

| Section | Rows | Status |
|---|---|---|
| § 1a boot-mode CLI options | 37 | R-REFUSAL 14, R-DROP 6, R-CREATE 10 (docs), BLOCKED (G2) 6, REPLAY 1 |
| § 1b registry and compose boot-mode sites | 19 | all BLOCKED (B4-registry, one B4-image) |
| § 1c image seeds | 32 | all BLOCKED (B4-image; 3 rows G2) |
| § 2 item 5 (systemd VM image mode) | 26 | all BLOCKED (B5) |
| § 3a CLI dispatch and implementation | 26 | R-REFUSAL, R-DROP, or edit |
| § 3b literal and built-string verb callers | 280 | R-CREATE 69, R-DROP 60, R-REFUSAL 43, R-LIST 26, R-RECREATE 18, R-PAUSE 13, R-LOGS 6, BLOCKED (G2) 14, REPLAY 3, retarget 11, follows 8, keep 4, edit 2, built string 2, false positive 1 |
| § 4 `agro hands exec` and `agro hands fetch` | 138 | all BLOCKED (B6), 38 of them REPLAY lines |

§ 3b by kind: the P2-US-011 gate pattern alone gives 180 in-scope lines: 104 in `docs/`, `README.md`, `AGENTS.md`, `.example.env`, and `.github/`, and 76 in `.agro/`. The extra pattern adds 100 lines (CLI messages built with `${bin}`, argv arrays in tests, `agro_cmd`, `agro ${verb}`), for 280.

Excluded hits (`CHANGELOG.md` + `.agro/tasks/`):

| Pattern | Total hits | `CHANGELOG.md` | `.agro/tasks/` | In scope |
|---|---|---|---|---|
| P2-US-011 gate `agro (sandbox\|stop\|logs\|ps)\b` | 507 | 16 | 311 | 180 |
| Seeds | 59 | 3 | 21 | 35 |
| Boot-mode options and fields | 405 | 5 | 181 | 219 (1 false positive: `.pi/extensions/single-line-footer.ts:193,242` `buildModelSegment`) |
| Item 5 | 462 | 9 | 346 | 107 (most are `agro-tailscaled` and xrdp false positives, § 2) |
| `hands exec`/`fetch` | 579 | 1 | 438 | 140 (2 false positives: `self-upgrade.test.ts:76`, `docker-compose-target.ts:129`) → 138 rows |

Commands, run from the repository root at `57a0a690`:

```bash
# P2-US-011 gate pattern (criterion 3)
git grep -nE 'agro (sandbox|stop|logs|ps)\b' | grep -vE '^(CHANGELOG\.md|\.agro/tasks/)'

# extra pattern: built strings, ${bin}, argv arrays, agro_cmd (criterion 3)
git grep -nE '\$\{[^}]*\} (sandbox|stop|logs|ps)\b|agro_cmd (sandbox|stop)|\[\s*"sandbox", "(install|list|upgrade)"|\[\["(stop|logs|ps|sandbox)"|runComposeVerb\("(stop|logs|ps)"|runCli\(\["ps"|`agro \$\{verb\}|agro \$\{verb\}|"sandbox (install|upgrade)"|sandbox install docker"\)|it\.each\(\["ps", "logs"\]|it\.each\(\["stop", "restart", "destroy"\]|command: "agro ps"' -- .agro .github .devcontainer ':!.agro/tasks'

# CLI dispatch and implementation (§ 3a)
git grep -nE 'runSandbox(Install|List|Upgrade|Command)?\b|runComposeVerb|composeVerbs|printComposeVerbHelp|parseSandboxArgs|SANDBOX_SUBCOMMANDS|COMPOSE_VERBS|\.provision\(|materialize\(' -- .agro/cli/src

# variants a plain grep misses: oh alias, unprefixed subcommands
git grep -nE '\boh (sandbox|stop|logs|ps)\b' -- ':!CHANGELOG.md' ':!.agro/tasks'
git grep -nE 'sandbox (install|list|upgrade)\b' -- ':!CHANGELOG.md' ':!.agro/tasks' | grep -vE 'agro sandbox|bin\} sandbox|vercel sandbox'

# seeds (criterion 1)
git grep -nE '/opt/(agro-seed|home-seed)|agro-seed|home-seed'
git grep -nE 'AGRO_SEED_DIR|AGRO_IMAGE_SEED_SRC|AGRO_HOME_SEED_SRC|\bseedDir\b|image-seeded|agro_seed_src|seed_workspace_volume|seed_home|resolveSeedSource|agro_marker_file' -- ':!CHANGELOG.md' ':!.agro/tasks'

# boot modes (criterion 1)
git grep -nE -- '--no-build|--checkout\b|--image\b|image\.mode|imageMode|composeImageOnly|composeRepo|AGRO_REPO_DIR|buildMode|"build" \| "image"|mode: "image"|mode: "build"|AGRO_NO_BUILD|noBuild'
git grep -nE 'HARNESS_DIR|mountpoint' -- .devcontainer/entrypoint.sh

# item 5 (criterion 2)
git grep -nE 'agro-bootstrap|agro-env-generator|VM image mode|image mode|systemd'
git grep -nE '/sbin/init|SIGRTMIN|STOPSIGNAL|env-generator|10-agro|pid1|PID 1|/proc/1/comm|ps -p 1' -- ':!CHANGELOG.md' ':!.agro/tasks'

# hands exec and fetch (criterion 4)
git grep -nE 'hands (exec|fetch)\b|runExec|runFetch|HANDS_VERBS|runHands\(\["(exec|fetch)"|\["(exec|fetch)"\]|\["exec", "--"|verb === "(exec|fetch)"' -- . ':!.agro/tasks' ':!CHANGELOG.md'

# hashed instruction files
sed -n 5,16p .agro/scripts/__tests__/helpers/sandbox-routing.ts

# scaffold payload
cat .agro/manifest.json
```

The tables in § 3b and § 4 were generated from these commands with a scratch script outside the repository. The status of each row was then set by hand.

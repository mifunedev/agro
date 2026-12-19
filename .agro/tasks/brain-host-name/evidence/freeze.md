# Freeze: measured bytes for US-005

- Commit measured: `99094db783b16f4031d2a4bacdb1771a76d14175` (`task: accept the US-002 and US-003 repairs`).
- Date: 2026-12-19T04:38:34Z.
- Location: sandbox, `/home/sandbox/harness/.worktrees/task/brain-host-name`, branch `task/1816-brain-host-name`.
- Working tree before the work of this story: clean (`git status --short` printed no line). At the measurement, the only new file was the ignored `evidence/replay/replay.mts`.
- Comparison base: `origin/development` at `8b295d1b3c25608bb80756c2c5a0bdcb4fe9a8cc`.

## SHA-256 values

Commands, with paths relative to the worktree root:

```bash
awk '/^description: \|$/{f=1;next} f&&/^(---|[a-z_]+:)/{exit} f{sub(/^  /,"");print}' .agro/skills/agro/SKILL.md | sha256sum
sha256sum < <path>
git show origin/development:<path> | sha256sum
```

The first command gives the description hash. The second command gives each file hash. The third command gives the value on `origin/development`. **Changed** marks a value that differs from `origin/development`.

| Item | SHA-256 | Status |
| --- | --- | --- |
| `/agro` description | `4ce5bbef8f61709e32a24fd1e444cedc2171eb0d8e5d62a43b23e328d3e2ec64` | unchanged |
| `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json` | `5821fa1838004828da3b3c4ceaed93bf38063c9b3dd932332e8379efe4054e85` | unchanged |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` | `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` | unchanged |

The nine files of `instructionFiles` (`.agro/scripts/__tests__/helpers/sandbox-routing.ts:5-15`):

| File | SHA-256 | Status |
| --- | --- | --- |
| `.agro/skills/agro/SKILL.md` | `e77616d513733100a578a3eb5a1fdd12a873db32a009487bcc32b72f25505647` | **Changed** (was `55fb5337…eb21`) |
| `.agro/skills/agro/references/node.md` | `fa733dcacf11d251cc435ee2099ef1d883b06a8afd369c08ae8e003fcd252461` | **Changed** (was `a3c7ecb9…e410`) |
| `.agro/skills/validate-agro/SKILL.md` | `668c08f80da3ade77bcd4472c72b27b682d29def9b3c0b188f608d3d08e68410` | unchanged |
| `.agro/skills/validate-agro/references/exedev.md` | `ac31b64c2367f47aa5f8ba7ec2c2978db122b393a038f5a41cbdb6c94dd64c71` | unchanged |
| `.agro/skills/validate-agro/references/providers.md` | `28f8c7ef276bf4ed839326f730a65b9896c123c948c6c8064af464651438a8c9` | unchanged |
| `.agro/skills/validate-agro/references/rationale.md` | `62ad9d478e72caf63d76b779a33911f20958720bb2fbd0954add206a96dea6fc` | unchanged |
| `.agro/skills/validate-agro/references/validation.md` | `e19ddc8ed77a7a876f7699b24a65acd27490950afb21ae7e362be95ff898b169` | unchanged |
| `.agro/skills/worktrees/SKILL.md` | `2c0b4aa6ba8c98d51900761d96fb559dc0068205dde6341cedfce993f87c6625` | unchanged |
| `docs/lifecycle-commands.md` | `94d5e32973d0bf9dba0f33f9ad1b95f7bf7975900c84f8162ca2060b3771f745` | **Changed** (was `a99ccf3c…a044`) |

Three instruction files changed, so US-005 must record `decisions.json` against this freeze. A later edit of one of the nine files or of `sandbox-routing/cases.json` makes this freeze invalid.

## Checks at the measured commit

| Check | Result |
| --- | --- |
| `git diff --quiet origin/development --` both `cases.json` files | exit 0 |
| `wc -l < .agro/skills/agro/SKILL.md` | prints `120` |
| `ste-check.sh` on `.agro/skills/agro/SKILL.md`, `.agro/skills/agro/references/node.md`, and `docs/lifecycle-commands.md` | exit 0, no findings in 3 files |
| `pnpm build:harness` | exit 0 (`dist/agro.js 540.9kb`) |
| `pnpm typecheck` | exit 0 |
| `npx vitest run` of the `agro-skill`, `skill-triggers`, and `validate-agro-skill` tests | exit 0. Test Files 3 passed (3). Tests 39 passed (39) |
| `npx vitest run` of the `docker-provider` and `hands-docker` tests | exit 0. Test Files 2 passed (2). Tests 610 passed (610) |
| `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` | exit 1, expected. Tests 1 failed, 32 passed (33). The failure is `stale source: instructionSha256`. US-005 removes this failure when it records `decisions.json` |
| `bash .agro/scripts/link-providers.sh --check` | exit 0 |

The full `npx vitest run` did not run for this freeze. The replay driver did not run, and no step called a model.

## Replay driver

`evidence/replay/replay.mts` is a copy of `.agro/tasks/docs-replay/evidence/replay/replay.mts`. `diff` shows two changed lines:

- Line 12: the evidence path is `.agro/tasks/brain-host-name/evidence/replay`.
- Line 111: the handle prefix is `replay1816-`.

## Reviews before the freeze

The advisor supplied the review results in `prd.json`. This record does not repeat the reviews.

| Pass | Reviewed head | Result |
| --- | --- | --- |
| 1 | `48685a14` | Three findings: the graduated brain network, the stale routing hash, and a text fix in step 1 of the base procedure in `node.md`. Commits `74824d4c`, `e3c47765`, and `366ca30b` hold the repairs. US-005 owns the stale hash |
| 2 | `366ca30b` | Only the expected stale routing hash. No finding needs an edit |

The measured commit differs from `366ca30b` only in `prd.json`.

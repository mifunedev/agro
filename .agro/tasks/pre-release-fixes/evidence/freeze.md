# Freeze: measured bytes for the routing replay

- Commit measured: `93eec71939735b0e3da5085cdcda4bf983e30543` (`task: accept US-001 to US-004 after two reviews`).
- Date: 2026-12-19T06:18:49Z.
- Location: sandbox, `/home/sandbox/harness/.worktrees/task/pre-release-fixes`, branch `task/1818-pre-release-fixes`.
- Working tree at the measurement: clean (`git status --short` printed no line). The only new file was the ignored `evidence/replay/replay.mts`.
- Comparison base: `origin/development` at `b9336706d3ae1bc3c978b33106a74273e1db68b0`. This commit is also the merge base.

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

The nine files of `instructionFiles` (`.agro/scripts/__tests__/helpers/sandbox-routing.ts`):

| File | SHA-256 | Status |
| --- | --- | --- |
| `.agro/skills/agro/SKILL.md` | `6c0d8add6861bdee19538c225aacbf480fb3ca0988530b5bbc89e99e73125387` | **Changed** (was `e77616d5…5647`) |
| `.agro/skills/agro/references/node.md` | `b8c2a563eb9a7165def191fb16b3f5cda9deba34c57760b494339ecc5d89c696` | **Changed** (was `fa733dca…2461`) |
| `.agro/skills/validate-agro/SKILL.md` | `668c08f80da3ade77bcd4472c72b27b682d29def9b3c0b188f608d3d08e68410` | unchanged |
| `.agro/skills/validate-agro/references/exedev.md` | `ac31b64c2367f47aa5f8ba7ec2c2978db122b393a038f5a41cbdb6c94dd64c71` | unchanged |
| `.agro/skills/validate-agro/references/providers.md` | `28f8c7ef276bf4ed839326f730a65b9896c123c948c6c8064af464651438a8c9` | unchanged |
| `.agro/skills/validate-agro/references/rationale.md` | `62ad9d478e72caf63d76b779a33911f20958720bb2fbd0954add206a96dea6fc` | unchanged |
| `.agro/skills/validate-agro/references/validation.md` | `e19ddc8ed77a7a876f7699b24a65acd27490950afb21ae7e362be95ff898b169` | unchanged |
| `.agro/skills/worktrees/SKILL.md` | `2c0b4aa6ba8c98d51900761d96fb559dc0068205dde6341cedfce993f87c6625` | unchanged |
| `docs/lifecycle-commands.md` | `127f3c1f340b1983f6943c2364420c84e2374687849c09643066a7af44617930` | **Changed** (was `94d5e329…f745`) |

Three instruction files changed, so the replay must record a new `decisions.json` against this freeze. A later edit of one of the nine files or of `sandbox-routing/cases.json` makes this freeze invalid.

## Checks at the measured commit

| Check | Result |
| --- | --- |
| `git diff --quiet origin/development --` both `cases.json` files | exit 0 |
| `wc -l < .agro/skills/agro/SKILL.md` | prints `120` |
| `ste-check.sh` on the three changed instruction files | exit 0, no findings in 3 files |
| `pnpm build:harness` | exit 0 (`dist/agro.js 541.0kb`) |
| `pnpm typecheck` | exit 0 |
| `npx vitest run` of the `agro-skill`, `skill-triggers`, and `validate-agro-skill` tests | exit 0. Test Files 3 passed (3). Tests 42 passed (42) |
| `npx vitest run` of the `docker-provider`, `hands-docker`, `shell-hand`, `agy-hooks`, and `tier-banner` tests | exit 0. Test Files 5 passed (5). Tests 734 passed (734) |
| `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` | exit 1, expected. Tests 1 failed, 32 passed (33). The failure is `stale source: instructionSha256`. A new `decisions.json` removes this failure |
| `npx vitest run` (full) | exit 1. Tests 2 failed, 5224 passed, 3 skipped (5229). The failures are the expected `sandbox-routing` test and the `bundle-identity` clipboard test. `evidence/baseline.md` records the clipboard failure |
| `bash .agro/scripts/link-providers.sh --check` | exit 0 |

The replay driver did not run, and no step called a model.

## Replay driver

`evidence/replay/replay.mts` is a copy of `.agro/tasks/brain-host-name/evidence/replay/replay.mts`. `diff` shows two changed lines:

- Line 12: the evidence path is `.agro/tasks/pre-release-fixes/evidence/replay`.
- Line 111: the handle prefix is `replay1818-`.

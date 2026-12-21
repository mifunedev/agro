# Freeze: measured bytes for US-004

- Commit measured: `3943b2497fec730335cace2800f062f8d348fb00` (`task: accept docs-replay US-002 repair`).
- Date: 2026-12-19T03:59:30Z.
- Location: sandbox, `/home/sandbox/harness/.worktrees/task/docs-replay`, branch `task/1806-docs-replay`.
- Working tree before the measurement: clean (`git status --short` printed no line).
- Comparison base: `origin/development` at `c0d7abbcd2ddb5a524f31fa7f5ecdd9f340906a8`.

## SHA-256 values

Commands, run from the worktree root:

```bash
awk '/^description: \|$/{f=1;next} f&&/^(---|[a-z_]+:)/{exit} f{sub(/^  /,"");print}' .agro/skills/agro/SKILL.md | sha256sum
sha256sum <path>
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
| `.agro/skills/agro/SKILL.md` | `55fb53372a7e90beec401d0b3f3a8dbaa133706ad55718413090b00e15bbeb21` | **Changed** (was `db23bdb4…f808`) |
| `.agro/skills/agro/references/node.md` | `a3c7ecb90a16eeff3fac9d16645de5e4b2753f5338a00204f68b53d20ed6e410` | **Changed** (was `b9540c4d…868e`) |
| `.agro/skills/validate-agro/SKILL.md` | `668c08f80da3ade77bcd4472c72b27b682d29def9b3c0b188f608d3d08e68410` | unchanged |
| `.agro/skills/validate-agro/references/exedev.md` | `ac31b64c2367f47aa5f8ba7ec2c2978db122b393a038f5a41cbdb6c94dd64c71` | unchanged |
| `.agro/skills/validate-agro/references/providers.md` | `28f8c7ef276bf4ed839326f730a65b9896c123c948c6c8064af464651438a8c9` | unchanged |
| `.agro/skills/validate-agro/references/rationale.md` | `62ad9d478e72caf63d76b779a33911f20958720bb2fbd0954add206a96dea6fc` | unchanged |
| `.agro/skills/validate-agro/references/validation.md` | `e19ddc8ed77a7a876f7699b24a65acd27490950afb21ae7e362be95ff898b169` | unchanged |
| `.agro/skills/worktrees/SKILL.md` | `2c0b4aa6ba8c98d51900761d96fb559dc0068205dde6341cedfce993f87c6625` | unchanged |
| `docs/lifecycle-commands.md` | `a99ccf3cbb154899a46fce47f5a75c1430f5da25853ad63150d392dbb3cba044` | **Changed** (was `213e3e10…81a9`) |

The description hash and the `skill-triggers/cases.json` hash did not change, so the E10 trigger eval stays valid. Three instruction files changed, so US-004 must record `decisions.json` against this freeze. A later edit of one of the nine files or of `sandbox-routing/cases.json` makes this freeze invalid.

## Checks at the measured commit

| Check | Result |
| --- | --- |
| Description hash command | prints `4ce5bbef…ec64`, unchanged |
| `wc -l < .agro/skills/agro/SKILL.md` | prints `120` |
| `git diff --quiet origin/development --` both `cases.json` files | exit 0 |
| `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md` | exit 0, no findings in 2 files |
| `bash .agro/skills/ste/scripts/ste-check.sh docs/lifecycle-commands.md docs/deployment-prebuilt-image.md` | exit 0, no findings in 2 files |
| `grep -rn 'DESC' .agro/skills/agro docs/lifecycle-commands.md` | exit 1, no line |
| `pnpm build:harness` | exit 0 (`dist/agro.js 539.1kb`) |
| `pnpm typecheck` | exit 0 |
| `npx vitest run` of the `agro-skill`, `skill-triggers`, and `validate-agro-skill` tests | exit 0. Test Files 3 passed (3). Tests 31 passed (31) |
| `npx vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` | exit 1. Tests 1 failed, 32 passed (33). The failure is `stale source: instructionSha256`. US-004 removes this failure when it records `decisions.json` |
| `bash .agro/scripts/link-providers.sh --check` | exit 0 |

The full `npx vitest run` did not run for this freeze.

## Reviews before the freeze

The advisor supplied the review results. This record does not repeat the reviews.

| Pass | Range | Finding | Disposition |
| --- | --- | --- | --- |
| 1 | The branch against the stale local `development` | No finding in the diff of this task. One finding about the SSH key that `recreate` changes | The docs state the key change. Repaired in `9c483134` |
| 2 | `origin/development...HEAD` | The skill sent work to a base over SSH and had no base procedure | Repaired in `d25de3b7` |
| 2 | `origin/development...HEAD` | `decisions.json` is stale | US-004 records the replay |
| 2 | `origin/development...HEAD` | `docs/security-considerations.md:148` and `docs/runtimes/overview.md:32` say that `create` mounts the socket only with `--docker-socket` | No repair. The text predates this task, and both files equal `origin/development`. The files are outside the scope of the task |

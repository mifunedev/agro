# Freeze: measured bytes for US-006 and US-007

- Commit measured: `b3845b697d9ef8dc98139f2f1815b068e9e9e4d6` (`git rev-parse HEAD` before the US-005 commit).
- Date: 2026-12-18T05:18:41Z (2026-12-17 local).
- Location: sandbox, `/home/sandbox/harness/.worktrees/task/agro-skill`, branch `task/1792-agro-skill`.
- Working tree before the commit: clean (`git status --short` printed no line).

## SHA-256 of the `/agro` description

Command, run from the worktree root:

```bash
awk '/^description: \|$/{f=1;next} f&&/^(---|[a-z_]+:)/{exit} f{sub(/^  /,"");print}' .agro/skills/agro/SKILL.md | sha256sum
```

Result: `4ce5bbef8f61709e32a24fd1e444cedc2171eb0d8e5d62a43b23e328d3e2ec64`

## SHA-256 of the files

Command: `sha256sum <path>` from the worktree root.

| File | SHA-256 |
| --- | --- |
| `.agro/skills/agro/SKILL.md` | `2e5cd7bfaaab1caf5a7a389caf61e1ce7d40bfbabb0c2d76dbedd537366a98ad` |
| `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json` | `5821fa1838004828da3b3c4ceaed93bf38063c9b3dd932332e8379efe4054e85` |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` | `54cd89d664c55ea04c869c2b8088b559ba317a94c0f8ccbd208d0a81b85d6163` |

The nine files of `instructionFiles` (`.agro/scripts/__tests__/helpers/sandbox-routing.ts:5-15`):

| File | SHA-256 |
| --- | --- |
| `.agro/skills/agro/SKILL.md` | `2e5cd7bfaaab1caf5a7a389caf61e1ce7d40bfbabb0c2d76dbedd537366a98ad` |
| `.agro/skills/agro/references/node.md` | `ddcc9300a0816446f1c243ded5a7c705580731b6bbf7154cbbff9b33bc69c56a` |
| `.agro/skills/validate-agro/SKILL.md` | `668c08f80da3ade77bcd4472c72b27b682d29def9b3c0b188f608d3d08e68410` |
| `.agro/skills/validate-agro/references/exedev.md` | `ac31b64c2367f47aa5f8ba7ec2c2978db122b393a038f5a41cbdb6c94dd64c71` |
| `.agro/skills/validate-agro/references/providers.md` | `28f8c7ef276bf4ed839326f730a65b9896c123c948c6c8064af464651438a8c9` |
| `.agro/skills/validate-agro/references/rationale.md` | `62ad9d478e72caf63d76b779a33911f20958720bb2fbd0954add206a96dea6fc` |
| `.agro/skills/validate-agro/references/validation.md` | `e19ddc8ed77a7a876f7699b24a65acd27490950afb21ae7e362be95ff898b169` |
| `.agro/skills/worktrees/SKILL.md` | `2c0b4aa6ba8c98d51900761d96fb559dc0068205dde6341cedfce993f87c6625` |
| `docs/lifecycle-commands.md` | `213e3e10012ff29c20f04b75a40fccdb8ccc61e2daf36dcef2e4ed25a78081a9` |

## Checks

### Spec criterion 2 (name, line count, description length, required strings)

Command: the block of spec criterion 2, run under `bash -c`. Exit 0. `wc -l < .agro/skills/agro/SKILL.md` prints `120`.

### Spec criterion 3

```bash
git grep -nE 'agro (node|hands|shell|exec|fetch|destroy|app|domain)\b' -- '.agro/skills/*.md' ':!.agro/skills/agro' ':!.agro/skills/validate-agro/references' ':!.agro/skills/ste/references'
```

Exit 1. No line.

### Spec criterion 11

- `jq -e '[.[] | select(.skill == "agro" and .should_trigger == false and (.query | test("AGRO")) and (.query | test("agro (node|app|domain)") | not))] | length >= 3' .agro/scripts/__tests__/fixtures/skill-triggers/cases.json`: exit 0, prints `true`.
- `grep -n 'agro-node' .agro/scripts/__tests__/helpers/sandbox-routing.ts`: exit 0, line 19 `export const owners = ["host", "agro-node", "exedev-api", "validation-driver", "lifecycle", "herdr", "worktrees"];`.
- `jq -c 'group_by(.skill) | map({skill: .[0].skill, n: length})' .agro/scripts/__tests__/fixtures/skill-triggers/cases.json`: `[{"skill":"agro","n":20},{"skill":"validate-agro","n":20}]`.
- First grep, recorded only: `git grep -n 'skills/hands' -- docs AGENTS.md README.md .agro/scripts .agro/cli/README.md` exits 0. Its only lines are in the recorded replay, which US-007 re-records:

  ```text
  .agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:6:      ".agro/skills/hands/SKILL.md",
  .agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json:7:      ".agro/skills/hands/references/hands.md",
  ```

- Second grep, recorded only: `git grep -n 'agro hands' -- docs AGENTS.md README.md .agro/cli/README.md .github` exits 0 with the two alias-table lines that the operator accepted:

  ```text
  docs/lifecycle-commands.md:104:| `agro hands <verb>` | `agro node <verb>` | `agro hands <verb>: alias of 'agro node <verb>'; use 'agro node <verb>' instead` |
  docs/lifecycle-commands.md:105:| `agro hands destroy <name>` | `agro node destroy <name> --provider <provider>` | `agro hands destroy: alias of 'agro node destroy <name> --provider <provider>'; use 'agro node destroy <name> --provider <provider>' instead` |
  ```

- Third grep: not run. It moved to US-007 (operator decision 2026-12-17).

### Spec criterion 9

```bash
pnpm exec vitest run .agro/scripts/__tests__/agro-skill.test.ts .agro/scripts/__tests__/validate-agro-skill.test.ts .agro/scripts/__tests__/skill-triggers.test.ts .agro/scripts/__tests__/remote-sandbox-adapters.test.ts
```

Exit 0. Test Files 4 passed (4). Tests 62 passed (62).

### Spec criterion 13 against the branch bundle

`pnpm build`: exit 0 (`dist/agro.js 519.3kb`). Then, under `bash -c`:

```bash
(
  set -e
  h=$(node .agro/cli/dist/agro.js node --help)
  v=$(grep -ohE 'agro node [a-z][a-z-]*' .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md | cut -d' ' -f3 | sort -u)
  test -n "$v"
  for x in $v; do
    grep -qE "^[[:space:]]*(agro node )?$x([[:space:]]|$)" <<<"$h" || { echo "missing: agro node $x"; exit 1; }
  done
)
```

Exit 0. Verbs checked: `check create describe destroy exec fetch fork lifecycle list pause resume shell`.

### Typecheck

`pnpm typecheck`: exit 0 (`tsc --noEmit`).

### Full suite

`npx vitest run`: exit 1. Test Files 2 failed, 144 passed (146). Tests 2 failed, 4908 passed, 3 skipped (4913).

Failing tests, both allowed:

1. `.agro/scripts/__tests__/sandbox-routing.test.ts` > sandbox routing observed replay > grades actual fresh decision-only records against current instructions. `Error: stale source: instructionFiles`. Expected until US-007.
2. `.agro/cli/src/__tests__/bundle-identity.test.ts` > standalone clipboard inside the actual sandbox > serves, uploads, isolates, refuses collisions, and cleans only owned sessions. Baseline failure 1 (port 3500 held by an unrelated process, not stopped).

The two flaky `slack-lock.test.ts` cases of the baseline passed in this run.

## Re-freeze after the host-default repair

The sections above are the original freeze. They stay as history.

- Reason: the paid routing replay (US-007) failed case R12. Expected route `host`, observed `hands`. Operator decision 2026-12-17, option A.
- Commit measured: `1d329bdd3b937e7c8d88f728976b363822e64630` (`fix: restore the host default in the /agro skill (US-001 repair)`).
- Date: 2026-12-18T06:14:34Z (2026-12-17 local).
- Location: sandbox, `/home/sandbox/harness/.worktrees/task/agro-skill`, branch `task/1792-agro-skill`.
- Working tree before the measurement: clean (`git status --short` printed no line).
- Repair: the `host` route row states that the host is the default, including build and test. The `hands` route row applies when the work needs isolation or its own resources, or the request names a node or a node verb. Step 2 of the application-run order applies only to isolation or resources, and states that a plain build or test needs neither, even when a running node holds the project. The base bullet of "Profiles and roles" applies only when a build or a test needs a node.

### SHA-256 values

Commands: the description `awk` command above, and `sha256sum <path>` from the worktree root. **Changed** marks a value that differs from the original freeze.

| File | SHA-256 | Status |
| --- | --- | --- |
| `/agro` description | `4ce5bbef8f61709e32a24fd1e444cedc2171eb0d8e5d62a43b23e328d3e2ec64` | unchanged |
| `.agro/skills/agro/SKILL.md` | `d635da241b664dc46a825e055f343bf9d80ab55fa6134e4600285c9d2f487732` | **Changed** (was `2e5cd7bf…98ad`) |
| `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json` | `5821fa1838004828da3b3c4ceaed93bf38063c9b3dd932332e8379efe4054e85` | unchanged |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` | `54cd89d664c55ea04c869c2b8088b559ba317a94c0f8ccbd208d0a81b85d6163` | unchanged |

The nine files of `instructionFiles`:

| File | SHA-256 | Status |
| --- | --- | --- |
| `.agro/skills/agro/SKILL.md` | `d635da241b664dc46a825e055f343bf9d80ab55fa6134e4600285c9d2f487732` | **Changed** |
| `.agro/skills/agro/references/node.md` | `ddcc9300a0816446f1c243ded5a7c705580731b6bbf7154cbbff9b33bc69c56a` | unchanged |
| `.agro/skills/validate-agro/SKILL.md` | `668c08f80da3ade77bcd4472c72b27b682d29def9b3c0b188f608d3d08e68410` | unchanged |
| `.agro/skills/validate-agro/references/exedev.md` | `ac31b64c2367f47aa5f8ba7ec2c2978db122b393a038f5a41cbdb6c94dd64c71` | unchanged |
| `.agro/skills/validate-agro/references/providers.md` | `28f8c7ef276bf4ed839326f730a65b9896c123c948c6c8064af464651438a8c9` | unchanged |
| `.agro/skills/validate-agro/references/rationale.md` | `62ad9d478e72caf63d76b779a33911f20958720bb2fbd0954add206a96dea6fc` | unchanged |
| `.agro/skills/validate-agro/references/validation.md` | `e19ddc8ed77a7a876f7699b24a65acd27490950afb21ae7e362be95ff898b169` | unchanged |
| `.agro/skills/worktrees/SKILL.md` | `2c0b4aa6ba8c98d51900761d96fb559dc0068205dde6341cedfce993f87c6625` | unchanged |
| `docs/lifecycle-commands.md` | `213e3e10012ff29c20f04b75a40fccdb8ccc61e2daf36dcef2e4ed25a78081a9` | unchanged |

The description hash and the `skill-triggers/cases.json` hash are unchanged. The US-006 trigger eval measured these bytes, so its result stays valid. Only `.agro/skills/agro/SKILL.md` changed, so the routing replay (US-007) must run again against this freeze.

### Checks at the repair commit

| Check | Result |
| --- | --- |
| Description hash command | prints `4ce5bbef…ec64`, unchanged |
| Spec criterion 2 | exit 0. `wc -l < .agro/skills/agro/SKILL.md` prints `120` |
| `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md` | exit 0, no findings |
| Spec criterion 3 grep | exit 1, no line |
| `pnpm exec vitest run` of `agro-skill`, `skill-triggers`, `validate-agro-skill`, and `remote-sandbox-adapters` tests | exit 0. Test Files 4 passed (4). Tests 62 passed (62) |
| `pnpm build` | exit 0 (`dist/agro.js 519.3kb`) |
| Spec criterion 13 verb check | exit 0. Verbs checked: `check create describe destroy exec fetch fork lifecycle list pause resume shell` |
| `bash .agro/scripts/link-providers.sh --check` | exit 0 |
| `pnpm typecheck` | exit 0 |

`agro-skill.test.ts` changed in the repair commit: its assertion of the `hands` route row text follows the new row.

## Re-freeze after the R12 operator correction

The sections above are history. This section supersedes the host-default re-freeze.

- Reason: operator decision 2026-12-17. A build and test for a project that a running hand holds belongs on that hand. The observed R12 route `hands` was correct, and the R12 oracle was wrong.
- Changes: commit `8e5ba726` reverts `1d329bdd`, so `.agro/skills/agro/SKILL.md` and `.agro/scripts/__tests__/agro-skill.test.ts` return to the first freeze. Commit `56b330d1` changes only the R12 oracle in `sandbox-routing/cases.json` to `{ "route": "hands", "owners": ["agro-node"] }`.
- Commit measured: `56b330d1ff9f07a1026ffa6ff35a1c8a176503cc` (`fix: expect the hands route for R12 (operator decision 2026-12-17)`).
- Date: 2026-12-18T06:17:33Z (2026-12-17 local).
- Location: sandbox, `/home/sandbox/harness/.worktrees/task/agro-skill`, branch `task/1792-agro-skill`.
- Working tree before the measurement: clean (`git status --short` printed no line).

### SHA-256 values

Commands: the description `awk` command above, and `sha256sum <path>` from the worktree root. **Changed** marks a value that differs from the FIRST freeze.

| File | SHA-256 | Status |
| --- | --- | --- |
| `/agro` description | `4ce5bbef8f61709e32a24fd1e444cedc2171eb0d8e5d62a43b23e328d3e2ec64` | unchanged |
| `.agro/skills/agro/SKILL.md` | `2e5cd7bfaaab1caf5a7a389caf61e1ce7d40bfbabb0c2d76dbedd537366a98ad` | unchanged |
| `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json` | `5821fa1838004828da3b3c4ceaed93bf38063c9b3dd932332e8379efe4054e85` | unchanged |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` | `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` | **Changed** (was `54cd89d6…6163`) |

The nine files of `instructionFiles`:

| File | SHA-256 | Status |
| --- | --- | --- |
| `.agro/skills/agro/SKILL.md` | `2e5cd7bfaaab1caf5a7a389caf61e1ce7d40bfbabb0c2d76dbedd537366a98ad` | unchanged |
| `.agro/skills/agro/references/node.md` | `ddcc9300a0816446f1c243ded5a7c705580731b6bbf7154cbbff9b33bc69c56a` | unchanged |
| `.agro/skills/validate-agro/SKILL.md` | `668c08f80da3ade77bcd4472c72b27b682d29def9b3c0b188f608d3d08e68410` | unchanged |
| `.agro/skills/validate-agro/references/exedev.md` | `ac31b64c2367f47aa5f8ba7ec2c2978db122b393a038f5a41cbdb6c94dd64c71` | unchanged |
| `.agro/skills/validate-agro/references/providers.md` | `28f8c7ef276bf4ed839326f730a65b9896c123c948c6c8064af464651438a8c9` | unchanged |
| `.agro/skills/validate-agro/references/rationale.md` | `62ad9d478e72caf63d76b779a33911f20958720bb2fbd0954add206a96dea6fc` | unchanged |
| `.agro/skills/validate-agro/references/validation.md` | `e19ddc8ed77a7a876f7699b24a65acd27490950afb21ae7e362be95ff898b169` | unchanged |
| `.agro/skills/worktrees/SKILL.md` | `2c0b4aa6ba8c98d51900761d96fb559dc0068205dde6341cedfce993f87c6625` | unchanged |
| `docs/lifecycle-commands.md` | `213e3e10012ff29c20f04b75a40fccdb8ccc61e2daf36dcef2e4ed25a78081a9` | unchanged |

The US-006 trigger eval stays valid: its two inputs, the `/agro` description and `skill-triggers/cases.json`, are unchanged from the first freeze. Only `sandbox-routing/cases.json` differs from the first freeze, so the routing replay (US-007) must re-record `decisions.json` against this freeze.

### Checks at the measured commit

| Check | Result |
| --- | --- |
| `git diff 2531bc88~2 HEAD -- .agro/skills/agro/SKILL.md .agro/scripts/__tests__/agro-skill.test.ts` | exit 0, no output |
| `pnpm exec vitest run` of `agro-skill`, `skill-triggers`, `validate-agro-skill`, and `remote-sandbox-adapters` tests | exit 0. Test Files 4 passed (4). Tests 62 passed (62) |
| `pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts` | exit 1. Tests 1 failed, 32 passed (33). The only failure is the observed replay: `Error: stale source: instructionFiles`. Expected until US-007 re-records `decisions.json` |
| `pnpm typecheck` | exit 0 |

## Re-freeze after the review repair

The sections above are history. This section supersedes the re-freeze after the R12 operator correction.

- Reason: review repair round 3 (operator approval 2026-12-17). Commit `ad1c367a` restores `agro destroy` in the worker ban of `/delegate`. Commit `648e5937` marks the `base` profile Proposed until `--profile` lists `base`, makes the Proposed profile check read the values `base`, `hand`, and `brain` in `agro node create --help`, and aligns the run order with the R12 ruling: a build or a test of a project that a running hand holds runs on that hand, and the host stays the default when no running hand holds the project.
- Commit measured: `648e5937991888710ae9bbcdf04c5aa2c8dbb32b` (`fix: mark the base profile Proposed and align the run order with R12 (US-001 round 3)`).
- Date: 2026-12-18T06:38:47Z (2026-12-17 local).
- Location: sandbox, `/home/sandbox/harness/.worktrees/task/agro-skill`, branch `task/1792-agro-skill`.
- Working tree before the measurement: clean (`git status --short` printed no line).

### SHA-256 values

Commands: the description `awk` command above, and `sha256sum <path>` from the worktree root. **Changed** marks a value that differs from the re-freeze after the R12 operator correction.

| File | SHA-256 | Status |
| --- | --- | --- |
| `/agro` description | `4ce5bbef8f61709e32a24fd1e444cedc2171eb0d8e5d62a43b23e328d3e2ec64` | unchanged |
| `.agro/skills/agro/SKILL.md` | `137922556a67e29cd5f4c3949cc23b97572188b8e1a0acd99da51f1bc2ce5fa5` | **Changed** (was `2e5cd7bf…98ad`) |
| `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json` | `5821fa1838004828da3b3c4ceaed93bf38063c9b3dd932332e8379efe4054e85` | unchanged |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` | `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` | unchanged |

The nine files of `instructionFiles`:

| File | SHA-256 | Status |
| --- | --- | --- |
| `.agro/skills/agro/SKILL.md` | `137922556a67e29cd5f4c3949cc23b97572188b8e1a0acd99da51f1bc2ce5fa5` | **Changed** (was `2e5cd7bf…98ad`) |
| `.agro/skills/agro/references/node.md` | `54e23285f9ce5f0bd5277351a909c3a667bdf6c11640e70e9f3f6e49e3c0b656` | **Changed** (was `ddcc9300…c56a`) |
| `.agro/skills/validate-agro/SKILL.md` | `668c08f80da3ade77bcd4472c72b27b682d29def9b3c0b188f608d3d08e68410` | unchanged |
| `.agro/skills/validate-agro/references/exedev.md` | `ac31b64c2367f47aa5f8ba7ec2c2978db122b393a038f5a41cbdb6c94dd64c71` | unchanged |
| `.agro/skills/validate-agro/references/providers.md` | `28f8c7ef276bf4ed839326f730a65b9896c123c948c6c8064af464651438a8c9` | unchanged |
| `.agro/skills/validate-agro/references/rationale.md` | `62ad9d478e72caf63d76b779a33911f20958720bb2fbd0954add206a96dea6fc` | unchanged |
| `.agro/skills/validate-agro/references/validation.md` | `e19ddc8ed77a7a876f7699b24a65acd27490950afb21ae7e362be95ff898b169` | unchanged |
| `.agro/skills/worktrees/SKILL.md` | `2c0b4aa6ba8c98d51900761d96fb559dc0068205dde6341cedfce993f87c6625` | unchanged |
| `docs/lifecycle-commands.md` | `213e3e10012ff29c20f04b75a40fccdb8ccc61e2daf36dcef2e4ed25a78081a9` | unchanged |

The description hash and the `skill-triggers/cases.json` hash are unchanged. The US-006 trigger eval measured these bytes, so its result stays valid. `.agro/skills/agro/SKILL.md` and `.agro/skills/agro/references/node.md` changed, so the routing replay (US-007) must re-record `decisions.json` against this freeze.

### Checks at the measured commit

| Check | Result |
| --- | --- |
| Description hash command | prints `4ce5bbef…ec64`, unchanged |
| Spec criterion 2 | exit 0. `wc -l < .agro/skills/agro/SKILL.md` prints `120` |
| `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md .agro/skills/delegate/SKILL.md` | exit 0, no findings |
| Spec criterion 3 grep | exit 0, one line: `.agro/skills/delegate/SKILL.md:189` with `agro destroy`. Finding 1 requires this line, and criterion 3 forbids it. The advisor decides |
| `pnpm build` | exit 0 |
| Spec criterion 13 verb check against `node .agro/cli/dist/agro.js node --help` | exit 0. Verbs checked: `check create describe destroy exec fetch fork lifecycle list pause resume shell` |
| `pnpm exec vitest run` of `agro-skill`, `skill-triggers`, `validate-agro-skill`, and `remote-sandbox-adapters` tests | exit 0. Test Files 4 passed (4). Tests 62 passed (62) |
| `pnpm typecheck` | exit 0 |
| `bash .agro/scripts/link-providers.sh --check` | exit 0 |

`agro-skill.test.ts` changed in commit `648e5937`: the assertions of the `hands` route row and of the hand destroy line follow the new text.

## Re-freeze after the default-profile fix

The sections above are history. This section supersedes the re-freeze after the review repair.

- Reason: operator decision 2026-12-17. `.agro/skills/agro/SKILL.md:46` said that the default profile is `hand`. Installed help says that the profile defaults to `sandbox`. The line now states the installed default `sandbox` and marks the default `hand` Proposed until `--profile` lists `hand`.
- Commit measured: `9f4fc10bd2da70ac3aebe0722fe6f33040575d60` (`fix: correct the default profile in the /agro skill (US-001 round 3)`).
- Date: 2026-12-18T06:40:52Z (2026-12-17 local).
- Location: sandbox, `/home/sandbox/harness/.worktrees/task/agro-skill`, branch `task/1792-agro-skill`.
- Working tree before the measurement: clean (`git status --short` printed no line).

### SHA-256 values

Commands: the description `awk` command above, and `sha256sum <path>` from the worktree root. **Changed** marks a value that differs from the re-freeze after the review repair.

| File | SHA-256 | Status |
| --- | --- | --- |
| `/agro` description | `4ce5bbef8f61709e32a24fd1e444cedc2171eb0d8e5d62a43b23e328d3e2ec64` | unchanged |
| `.agro/skills/agro/SKILL.md` | `4f6955df99668caed6e311092a28770701496ed79d1150d463c80fde47c872a6` | **Changed** (was `13792255…5fa5`) |
| `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json` | `5821fa1838004828da3b3c4ceaed93bf38063c9b3dd932332e8379efe4054e85` | unchanged |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` | `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` | unchanged |

The nine files of `instructionFiles`:

| File | SHA-256 | Status |
| --- | --- | --- |
| `.agro/skills/agro/SKILL.md` | `4f6955df99668caed6e311092a28770701496ed79d1150d463c80fde47c872a6` | **Changed** (was `13792255…5fa5`) |
| `.agro/skills/agro/references/node.md` | `54e23285f9ce5f0bd5277351a909c3a667bdf6c11640e70e9f3f6e49e3c0b656` | unchanged |
| `.agro/skills/validate-agro/SKILL.md` | `668c08f80da3ade77bcd4472c72b27b682d29def9b3c0b188f608d3d08e68410` | unchanged |
| `.agro/skills/validate-agro/references/exedev.md` | `ac31b64c2367f47aa5f8ba7ec2c2978db122b393a038f5a41cbdb6c94dd64c71` | unchanged |
| `.agro/skills/validate-agro/references/providers.md` | `28f8c7ef276bf4ed839326f730a65b9896c123c948c6c8064af464651438a8c9` | unchanged |
| `.agro/skills/validate-agro/references/rationale.md` | `62ad9d478e72caf63d76b779a33911f20958720bb2fbd0954add206a96dea6fc` | unchanged |
| `.agro/skills/validate-agro/references/validation.md` | `e19ddc8ed77a7a876f7699b24a65acd27490950afb21ae7e362be95ff898b169` | unchanged |
| `.agro/skills/worktrees/SKILL.md` | `2c0b4aa6ba8c98d51900761d96fb559dc0068205dde6341cedfce993f87c6625` | unchanged |
| `docs/lifecycle-commands.md` | `213e3e10012ff29c20f04b75a40fccdb8ccc61e2daf36dcef2e4ed25a78081a9` | unchanged |

The description hash and the `skill-triggers/cases.json` hash are unchanged. The US-006 trigger eval measured these bytes, so its result stays valid. `.agro/skills/agro/SKILL.md` changed, so the routing replay (US-007) must re-record `decisions.json` against this freeze.

### Checks at the measured commit

| Check | Result |
| --- | --- |
| Description hash command | prints `4ce5bbef…ec64`, unchanged |
| `wc -l .agro/skills/agro/SKILL.md` | prints `120` |
| Spec criterion 2 | exit 0 |
| `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/agro/SKILL.md` | exit 0, no findings |
| Spec criterion 3 grep | exit 0, one line: `.agro/skills/delegate/SKILL.md:189`. The operator amended criterion 3 on 2026-12-17 to allow this line |
| `pnpm build` | exit 0 |
| Spec criterion 13 verb check against `node .agro/cli/dist/agro.js node --help` | exit 0. Verbs checked: `check create describe destroy exec fetch fork lifecycle list pause resume shell` |
| `pnpm exec vitest run` of `agro-skill`, `skill-triggers`, `validate-agro-skill`, and `remote-sandbox-adapters` tests | exit 0. Test Files 4 passed (4). Tests 62 passed (62) |
| `pnpm typecheck` | exit 0 |

No test assertion pins the default-profile line, so `agro-skill.test.ts` did not change.

## Re-freeze after the provider-flag repair

The sections above are history. This section supersedes the re-freeze after the default-profile fix.

- Reason: US-001 round 4. Commits `a6b521fd` and `cf067b8e` change two measured files. `.agro/skills/agro/SKILL.md:54` adds `--provider <provider>` to the hand destroy example. `.agro/skills/agro/SKILL.md:80` applies the rule to ask the operator only when two or more nodes run. `.agro/skills/agro/references/node.md:63` and `:213` add `--provider`.
- Commit measured: `eea1924e28d97a26b3cad76933f10fde299b62f2` (`task: accept US-001 round 4 (provider flag, operator ask)`).
- Date: 2026-12-18T07:00:08Z.
- Location: sandbox, `/home/sandbox/harness/.worktrees/task/agro-skill`, branch `task/1792-agro-skill`.
- Working tree before the measurement: clean (`git status --short` printed no line).

### SHA-256 values

Commands: the description `awk` command above, and `sha256sum <path>` from the worktree root. **Changed** marks a value that differs from the re-freeze after the default-profile fix.

| File | SHA-256 | Status |
| --- | --- | --- |
| `/agro` description | `4ce5bbef8f61709e32a24fd1e444cedc2171eb0d8e5d62a43b23e328d3e2ec64` | unchanged |
| `.agro/skills/agro/SKILL.md` | `db23bdb40d8f75b052351d8a4612fe34c3c3bba6a56c88069ffccee9404af808` | **Changed** (was `4f6955df…72a6`) |
| `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json` | `5821fa1838004828da3b3c4ceaed93bf38063c9b3dd932332e8379efe4054e85` | unchanged |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` | `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` | unchanged |

The nine files of `instructionFiles`:

| File | SHA-256 | Status |
| --- | --- | --- |
| `.agro/skills/agro/SKILL.md` | `db23bdb40d8f75b052351d8a4612fe34c3c3bba6a56c88069ffccee9404af808` | **Changed** (was `4f6955df…72a6`) |
| `.agro/skills/agro/references/node.md` | `b9540c4d3a1b6ba1706d659fe2362512aebbd3c05f9353ef3236fbf948e8868e` | **Changed** (was `54e23285…b656`) |
| `.agro/skills/validate-agro/SKILL.md` | `668c08f80da3ade77bcd4472c72b27b682d29def9b3c0b188f608d3d08e68410` | unchanged |
| `.agro/skills/validate-agro/references/exedev.md` | `ac31b64c2367f47aa5f8ba7ec2c2978db122b393a038f5a41cbdb6c94dd64c71` | unchanged |
| `.agro/skills/validate-agro/references/providers.md` | `28f8c7ef276bf4ed839326f730a65b9896c123c948c6c8064af464651438a8c9` | unchanged |
| `.agro/skills/validate-agro/references/rationale.md` | `62ad9d478e72caf63d76b779a33911f20958720bb2fbd0954add206a96dea6fc` | unchanged |
| `.agro/skills/validate-agro/references/validation.md` | `e19ddc8ed77a7a876f7699b24a65acd27490950afb21ae7e362be95ff898b169` | unchanged |
| `.agro/skills/worktrees/SKILL.md` | `2c0b4aa6ba8c98d51900761d96fb559dc0068205dde6341cedfce993f87c6625` | unchanged |
| `docs/lifecycle-commands.md` | `213e3e10012ff29c20f04b75a40fccdb8ccc61e2daf36dcef2e4ed25a78081a9` | unchanged |

The description and `skill-triggers/cases.json` hashes match, so the US-006 eval stays valid; `SKILL.md` and `node.md` differ, so US-007 must re-record `decisions.json` against this freeze.

### Checks at the measured commit

| Check | Result |
| --- | --- |
| Description hash command | exit 0. Prints `4ce5bbef…ec64`, unchanged |
| `wc -l < .agro/skills/agro/SKILL.md` | prints `120` |
| Spec criterion 2, run under `bash` | exit 0 |
| `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md` | exit 0, no findings in 2 files |
| Spec criterion 3 grep | exit 0, one line: `.agro/skills/delegate/SKILL.md:189`. The operator amended criterion 3 on 2026-12-17 to allow this line |
| `pnpm build` | exit 0 (`dist/agro.js 519.3kb`) |
| Spec criterion 13 verb check against `node .agro/cli/dist/agro.js node --help` | exit 0. Verbs checked: `check create describe destroy exec fetch fork lifecycle list pause resume shell` |
| `pnpm exec vitest run` of `agro-skill`, `skill-triggers`, `validate-agro-skill`, and `remote-sandbox-adapters` tests | exit 0. Test Files 4 passed (4). Tests 62 passed (62) |
| `pnpm typecheck` | exit 0 |

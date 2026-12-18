# Manual review: `/agro` replaces `/hands` (US-008)

Shape: server, CLI, or API (`.agro/skills/git/references/manual-review.md`).

- Commit measured: `997750eba7f40097b354f22e34016e9642925b41` (`task: accept the fourth replay and reopen US-008 for current evidence`).
- Date: 2026-12-18T07:05:54Z (2026-12-18 00:05 local).
- Location: sandbox, local. Directory `/home/sandbox/harness/.worktrees/task/agro-skill`, branch `task/1792-agro-skill`.
- Working tree before the checks: clean (`git status --short` printed no line).
- Node: v24.22.1.
- Each command ran through `bash -c` from the worktree root. Each output below is the observed stdout. The story started no paid run, created no live resource, and wrote no env file.

Prerequisites for each step: a checkout of the branch, `git`, `jq`, and `pnpm`. Step 13 also needs `pnpm build`.

A guard blocked a `bash -c` call whose command string came from a command substitution (rule `shell.dynamic-executable`). Each command below therefore ran as a literal `bash -c` argument. In the step 13 check, the `bash -c` string uses double quotes in place of the single quotes shown. The behavior is the same.

## A. Static checks of the spec criteria

### 1. The `/hands` skill is gone and the manifest retires it

```bash
test ! -e .agro/skills/hands
```

Output: none. Exit status: 0.

```bash
jq -e '.retire | index("skills/hands/**")' .agro/manifest.json
```

Output:

```text
2
```

Exit status: 0.

### 2. Name, line count, description length, and required strings

```bash
f=.agro/skills/agro/SKILL.md
d=$(awk '/^description: \|$/{f=1;next} f&&/^(---|[a-z_]+:)/{exit} f{sub(/^  /,"");print}' "$f" | tr '\n' ' ')
grep -qx 'name: agro' "$f" && [ "$(wc -l < "$f")" -le 120 ] && [ "${#d}" -le 1024 ] \
  && grep -q 'TRIGGER when:' <<<"$d" && grep -q 'Do NOT trigger on the word AGRO alone' <<<"$d"
```

Output: none. Exit status: 0. Measured values: `SKILL.md` has 120 lines. The description has 924 characters.

### 3. No skill outside `/agro` names a node verb (amended)

Operator amendment 2026-12-17: the grep may print exactly the worker-ban line `.agro/skills/delegate/SKILL.md:189`. The review repair restored the ban on `agro destroy` for workers in `/delegate`, and the grep matches `agro destroy`.

```bash
git grep -nE 'agro (node|hands|shell|exec|fetch|destroy|app|domain)\b' -- '.agro/skills/*.md' ':!.agro/skills/agro' ':!.agro/skills/validate-agro/references' ':!.agro/skills/ste/references'
```

Output:

```text
.agro/skills/delegate/SKILL.md:189:- In a sandbox, never run `agro destroy`, `agro restart`, `docker stop`, or raw
```

Exit status: 0 (only the accepted worker-ban line).

### 4. No skill names `agro hands`

```bash
git grep -n 'agro hands' -- .agro/skills
```

Output: none. Exit status: 1.

### 6. Provider links resolve

```bash
bash .agro/scripts/link-providers.sh --check
```

Output:

```text
note: Hermes uses another runtime home; checking only this checkout's other providers
Providers OK: .agents/.claude skills -> .agro/skills (vendored pack present)
```

Exit status: 0.

```bash
test -f .claude/skills/agro/SKILL.md && test -f .agents/skills/agro/SKILL.md
```

Output: none. Exit status: 0.

### 10. `--docker-socket` in the skills (moved to E2)

Operator decision 2026-12-17: `--docker-socket` stays in each command and doc until E2. Criterion 10 moves to E2. Expected until E2: the grep prints the 4 kept lines and exits 0.

```bash
git grep -n -- '--docker-socket' -- .agro/skills
```

Output:

```text
.agro/skills/validate-agro/checks/agro-rows.sh:56:  t0=$(date +%s); agro node create --provider docker --name "$SBX" --docker-socket >/tmp/r05.log 2>&1; rc=$?
.agro/skills/validate-agro/references/rationale.md:41:| `R05-sandbox-boot` | Host mode: `agro node create --provider docker --docker-socket` exits 0, the container `agro-hand-oh-hermes-mx` runs, and `agro workspace create` succeeds in it. In image mode, `agro-bootstrap` is active and the healthcheck passes. | The AGRO brain does not start. |
.agro/skills/validate-agro/references/rationale.md:53:- **host mode:** the VM is a plain host. The check installs AGRO and creates a brain container with `agro node create --provider docker --docker-socket`.
.agro/skills/validate-agro/references/validation.md:89:2. Run the rows `R01` to `R15` and `R02b`. On a plain VM, `checks/agro-rows.sh` uses host mode: the check creates the brain `oh-hermes-mx` with `agro node create --provider docker --name oh-hermes-mx --docker-socket` and runs `agro workspace create` in it. On a VM that booted the AGRO image, the check uses image mode:
```

Exit status: 0 (expected until E2).

### 11. Links, docs rename, owner rename, and bare-word near-miss rows

First grep, the link removal:

```bash
git grep -n 'skills/hands' -- docs AGENTS.md README.md .agro/scripts .agro/cli/README.md
```

Output: none. Exit status: 1.

Second grep, the docs rename. Operator decision 2026-12-17: the alias-table rows of `docs/lifecycle-commands.md` stay. The grep prints only the two accepted lines `docs/lifecycle-commands.md:104-105`.

```bash
git grep -n 'agro hands' -- docs AGENTS.md README.md .agro/cli/README.md .github
```

Output:

```text
docs/lifecycle-commands.md:104:| `agro hands <verb>` | `agro node <verb>` | `agro hands <verb>: alias of 'agro node <verb>'; use 'agro node <verb>' instead` |
docs/lifecycle-commands.md:105:| `agro hands destroy <name>` | `agro node destroy <name> --provider <provider>` | `agro hands destroy: alias of 'agro node destroy <name> --provider <provider>'; use 'agro node destroy <name> --provider <provider>' instead` |
```

Exit status: 0 (the two accepted alias-table lines only).

Owner check. Operator decision 2026-12-17: this check replaces the third grep of the spec.

```bash
git grep -n 'agro-hands' -- .agro/scripts/__tests__/helpers
```

Output: none. Exit status: 1.

```bash
jq -e '[.decisions[].response.owners[]] | index("agro-hands") | not' .agro/scripts/__tests__/fixtures/sandbox-routing/decisions.json
```

Output:

```text
true
```

Exit status: 0.

```bash
jq -e '[.cases[].oracle.owners[]] | index("agro-hands") | not' .agro/scripts/__tests__/fixtures/sandbox-routing/cases.json
```

Output:

```text
true
```

Exit status: 0.

Bare-word near-miss rows:

```bash
jq -e '[.[] | select(.skill == "agro" and .should_trigger == false and (.query | test("AGRO")) and (.query | test("agro (node|app|domain)") | not))] | length >= 3' .agro/scripts/__tests__/fixtures/skill-triggers/cases.json
```

Output:

```text
true
```

Exit status: 0.

### 12. `/validate-agro` points to `/agro`

```bash
f=.agro/skills/validate-agro/SKILL.md
! grep -qE '/hands|before billable create or fork|weaker isolation after a refusal|Installed help remains the authority|bounded harness completion monitoring' "$f" \
  && sed -n '/^description:/,/^license:/p' "$f" | grep -qE '(^|[ (])/agro([ .,)]|$)' \
  && sed -n '/^## Shared safety/,/^## Select/p' "$f" | grep -qF '](../agro/SKILL.md'
```

Output: none. Exit status: 0.

### 13. Each `agro node` verb of `/agro` is in the branch bundle help

Operator decision 2026-12-17: the check runs against the branch bundle. The installed `agro` has no noun `node`. Build first:

```bash
pnpm build
```

Output (trimmed):

```text
  dist/agro.js  519.3kb

⚡ Done in 21ms
```

Exit status: 0. `.agro/cli/.gitignore:2` ignores `.agro/cli/dist/`, so the build changes no tracked file.

The check, with `h=$(node .agro/cli/dist/agro.js node --help)` in place of `h=$(agro node --help)`:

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

Output: none (no `missing:` line). Exit status: 0.

The verbs that the check read: `check create describe destroy exec fetch fork lifecycle list pause resume shell`. The usage lines of `node .agro/cli/dist/agro.js node --help` (trimmed):

```text
agro node — Create and manage hands and console VMs from a brain or an operator host

Usage:
  agro node list [--provider console|exedev|docker] [--all] [--json]
  agro node create [--name <name>] [--spec <spec>] [--profile agro|sandbox] ...
  agro node fork <hand> [--spec <spec>] [--name <name>]
  agro node recreate <hand> [--discard-container-changes] [--docker-socket]
  agro node update <hand> [--json]
  agro node pause <hand>
  agro node resume <hand>
  agro node destroy <name> [--yes] [--keep-volume]
  agro node describe <hand> "<text>"
  agro node exec <hand> [--project <owner>/<repo>] -- <command...>
  agro node fetch <hand> --project <owner>/<repo>
  agro node check [--ssh-key <uuid>]...
  agro node lifecycle <hand> [--idle-timeout <minutes|off|default>] [--json]
  agro node shell [name]
```

The help usage line of `destroy` does not show `--provider`. The verb check reads only the verb.

### Round-4 provider-flag repair

Round 4 of US-001 added `--provider` to each `agro node destroy` example. Round 4 also limited the ask-the-operator rule to two or more running nodes.

```bash
grep -n 'agro node destroy' .agro/skills/agro/SKILL.md .agro/skills/agro/references/node.md
```

Output:

```text
.agro/skills/agro/SKILL.md:54:- Destroy a hand with `agro node destroy <name> --provider <provider> --yes`.
.agro/skills/agro/references/node.md:63:The adapter calls `agro node check`, `agro node create --json`, `agro node list --json`, and `agro node destroy <id> --provider console --operator --yes`.
.agro/skills/agro/references/node.md:213:agro node destroy <node> --provider <provider> --yes
```

Exit status: 0. Each of the 3 lines has `--provider`.

```bash
sed -n 80p .agro/skills/agro/SKILL.md
```

Output:

```text
   If two or more running nodes hold the project and `DESC` does not select one of them, ask the operator which node to use.
```

Exit status: 0.

### Summary of exit statuses

| Criterion | Command | Exit status |
| --- | --- | --- |
| 1 | `test ! -e .agro/skills/hands` | 0 |
| 1 | `jq -e '.retire \| index("skills/hands/**")' .agro/manifest.json` | 0 |
| 2 | name, line count, description length, required strings | 0 |
| 3 | node-verb grep outside `/agro` (amended) | 0, only `.agro/skills/delegate/SKILL.md:189` (accepted) |
| 4 | `git grep -n 'agro hands' -- .agro/skills` | 1, no line |
| 6 | `link-providers.sh --check` | 0 |
| 6 | `test -f` of both provider links | 0 |
| 10 | `--docker-socket` grep (moved to E2) | 0, the 4 kept lines |
| 11 | `skills/hands` grep | 1, no line |
| 11 | `agro hands` grep | 0, only `docs/lifecycle-commands.md:104-105` (accepted) |
| 11 | owner grep of `helpers` | 1, no line |
| 11 | owner `jq` of `decisions.json` | 0 |
| 11 | owner `jq` of `cases.json` | 0 |
| 11 | bare-word `jq` | 0 |
| 12 | `/validate-agro` pointer check | 0 |
| 13 | `pnpm build` | 0 |
| 13 | verb check against `node .agro/cli/dist/agro.js node --help` | 0 |
| Round 4 | `agro node destroy` grep of `SKILL.md` and `node.md` | 0, 3 lines, each with `--provider` |
| Round 4 | `sed -n 80p .agro/skills/agro/SKILL.md` | 0, the two-or-more-nodes rule |

## B. Results of the paid runs

The quotes below come from the committed evidence files. This story started no paid run.

### Trigger eval (US-006)

Record: `trigger-eval.md`. Graded rows: `trigger-eval/results.json`. The eval inputs (the `/agro` description and `skill-triggers/cases.json`) have the same bytes as at the eval, so the result stays valid.

```bash
jq -r '[length, ([.[]|select(.pass==true)]|length), ([.[].calls[]]|length)] | @tsv' .agro/tasks/agro-skill/evidence/trigger-eval/results.json
```

Output (rows, rows passed, calls):

```text
20	19	60
```

```bash
jq -c '.[] | select(.pass != true) | {id, should_trigger, rate, pass}' .agro/tasks/agro-skill/evidence/trigger-eval/results.json
```

Output:

```text
{"id":"agro-07","should_trigger":false,"rate":1,"pass":false}
```

```bash
jq -s '[.[] | select(.type == "result") | .total_cost_usd] | add' .agro/tasks/agro-skill/evidence/trigger-eval/agro-*.jsonl
```

Output:

```text
9.3570334
```

Exit status: 0. Cap: 12 USD.

- 19 of 20 rows pass. The 60 calls are 20 queries, 3 times each.
- `agro-07` (`restart my sandbox`, should-not-trigger) fails with rate 1.00 (3/3).
- The operator accepted `agro-07` as a known limitation (commit `799807e9`, `task: accept US-006 with the agro-07 exception`).

### Routing replay (US-007), fourth run (current)

Record: `replay.md`. Per-case records: `replay/R1.json` to `replay/R17.json`. The run measured the `freeze.md` section "Re-freeze after the provider-flag repair".

```bash
jq -s 'map(.total_cost_usd) | add' .agro/tasks/agro-skill/evidence/replay/R*.json
```

Output:

```text
10.179227
```

Exit status: 0. Cap: 12 USD.

17 of 17 cases match their oracles (`replay.md`). The recount below compares the `structured_output` of each of the 17 records with `fixtures/sandbox-routing/cases.json`. It uses the rule of `helpers/sandbox-routing.ts:108-110`: the same route, and the observed owners hold each oracle owner.

```bash
for i in $(seq 1 17); do jq -n --slurpfile r .agro/tasks/agro-skill/evidence/replay/R$i.json --slurpfile c .agro/scripts/__tests__/fixtures/sandbox-routing/cases.json --arg id R$i '($c[0].cases[]|select(.id==$id).oracle) as $o | $r[0].structured_output as $s | ($s.route==$o.route and ($o.owners|all(. as $w | $s.owners|index($w))))'; done | sort | uniq -c
```

Output:

```text
     17 true
```

Exit status: 0. Result: 17/17 matched.

```bash
pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts
```

Output (trimmed):

```text
 Test Files  1 passed (1)
      Tests  33 passed (33)
```

Exit status: 0.

### Routing replay, third run (history, superseded)

Record: `replay-r3.md`. Per-case records: `replay-r3/R*.json` (17 records). The run matched 17 of 17 cases against the `freeze.md` section "Re-freeze after the default-profile fix". Round 4 of US-001 changed `.agro/skills/agro/SKILL.md` and `.agro/skills/agro/references/node.md`, so the fourth run supersedes this run.

```bash
jq -s 'map(.total_cost_usd) | add' .agro/tasks/agro-skill/evidence/replay-r3/R*.json
```

Output:

```text
9.9737816
```

Exit status: 0.

### Routing replay, second run (history, superseded)

Record: `replay-r2.md`. Per-case records: `replay-r2/R*.json` (17 records). The run matched 17 of 17 cases against the freeze before the review repair. The review repair changed `.agro/skills/agro/SKILL.md`, so the third run superseded this run.

```bash
jq -s 'map(.total_cost_usd) | add' .agro/tasks/agro-skill/evidence/replay-r2/R*.json
```

Output:

```text
7.001348599999998
```

Exit status: 0.

### Routing replay, first run (history)

Record: `replay-r1.md`. Per-case records: `replay-r1/R*.json` (12 records). The run stopped at part 3 on the R12 mismatch (oracle `host / host`, observed `hands / agro-node`). R13 to R17 did not run. The operator then corrected the R12 oracle to `hands / agro-node` (commit `56b330d1`).

```bash
jq -s 'map(.total_cost_usd) | add' .agro/tasks/agro-skill/evidence/replay-r1/R*.json
```

Output:

```text
7.4416366
```

Exit status: 0.

### Total paid spend

| Run | Cost (USD) |
| --- | --- |
| Trigger eval | 9.3570334 |
| Replay, first run (stopped at R12) | 7.4416366 |
| Replay, second run (17/17, superseded) | 7.0013486 |
| Replay, third run (17/17, superseded) | 9.9737816 |
| Replay, fourth run (17/17, current) | 10.179227 |
| **Total** | **43.9530272** |

```bash
jq -s add <<<'9.3570334 7.4416366 7.0013486 9.9737816 10.179227'
```

Output:

```text
43.9530272
```

Exit status: 0. The total is the sum of the five values above.

## C. Frozen bytes

Reference: `freeze.md` § Re-freeze after the provider-flag repair. This review recomputed each value below at the measured commit. The commands exit 0.

```bash
awk '/^description: \|$/{f=1;next} f&&/^(---|[a-z_]+:)/{exit} f{sub(/^  /,"");print}' .agro/skills/agro/SKILL.md | sha256sum
sha256sum .agro/skills/agro/SKILL.md .agro/scripts/__tests__/fixtures/skill-triggers/cases.json .agro/scripts/__tests__/fixtures/sandbox-routing/cases.json .agro/skills/agro/references/node.md .agro/skills/validate-agro/SKILL.md .agro/skills/validate-agro/references/exedev.md .agro/skills/validate-agro/references/providers.md .agro/skills/validate-agro/references/rationale.md .agro/skills/validate-agro/references/validation.md .agro/skills/worktrees/SKILL.md docs/lifecycle-commands.md
```

| File | Recomputed SHA-256 | Equals `freeze.md` |
| --- | --- | --- |
| `/agro` description | `4ce5bbef8f61709e32a24fd1e444cedc2171eb0d8e5d62a43b23e328d3e2ec64` | yes |
| `.agro/skills/agro/SKILL.md` | `db23bdb40d8f75b052351d8a4612fe34c3c3bba6a56c88069ffccee9404af808` | yes |
| `.agro/scripts/__tests__/fixtures/skill-triggers/cases.json` | `5821fa1838004828da3b3c4ceaed93bf38063c9b3dd932332e8379efe4054e85` | yes |
| `.agro/scripts/__tests__/fixtures/sandbox-routing/cases.json` | `dd9ee867db7acc0dd0c47c17852569e2907bbb45ed76c0d2303b21eb6814a8bf` | yes |
| `.agro/skills/agro/references/node.md` | `b9540c4d3a1b6ba1706d659fe2362512aebbd3c05f9353ef3236fbf948e8868e` | yes |
| `.agro/skills/validate-agro/SKILL.md` | `668c08f80da3ade77bcd4472c72b27b682d29def9b3c0b188f608d3d08e68410` | yes |
| `.agro/skills/validate-agro/references/exedev.md` | `ac31b64c2367f47aa5f8ba7ec2c2978db122b393a038f5a41cbdb6c94dd64c71` | yes |
| `.agro/skills/validate-agro/references/providers.md` | `28f8c7ef276bf4ed839326f730a65b9896c123c948c6c8064af464651438a8c9` | yes |
| `.agro/skills/validate-agro/references/rationale.md` | `62ad9d478e72caf63d76b779a33911f20958720bb2fbd0954add206a96dea6fc` | yes |
| `.agro/skills/validate-agro/references/validation.md` | `e19ddc8ed77a7a876f7699b24a65acd27490950afb21ae7e362be95ff898b169` | yes |
| `.agro/skills/worktrees/SKILL.md` | `2c0b4aa6ba8c98d51900761d96fb559dc0068205dde6341cedfce993f87c6625` | yes |
| `docs/lifecycle-commands.md` | `213e3e10012ff29c20f04b75a40fccdb8ccc61e2daf36dcef2e4ed25a78081a9` | yes |

Each of the 12 values equals the value in `freeze.md`. The story edited no file that `freeze.md` hashes.

## D. Cleanup

The steps create no resource. `pnpm build` writes only the ignored `.agro/cli/dist/`.

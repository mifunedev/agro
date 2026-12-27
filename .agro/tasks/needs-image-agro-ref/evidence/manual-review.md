# Manual review transcript: needs-image-agro-ref

- Date: 2026-12-26 (UTC)
- Branch: `bug/1814-needs-image-agro-ref`
- HEAD: `dc398c2f`
- Execution location: sandbox worktree `/home/sandbox/harness/.worktrees/bug/1814-needs-image-agro-ref`

No live node or VM ran. Every command below ran locally in the worktree.

## 1. NEEDS-IMAGE tests (#1814)

```text
$ pnpm --dir <dir> exec vitest run .agro/cli/src/__tests__/self-upgrade.test.ts .agro/cli/src/commands/__tests__/hands.test.ts
 Test Files  2 passed (2)
      Tests  520 passed (520)
exit=0
```

The `agro update` lines that `.agro/cli/src/__tests__/self-upgrade.test.ts:682-691` pins, printed by `.agro/cli/src/commands/self-upgrade.ts:350-358` with the routes from `self-upgrade.ts:326-335`. `${name}` is `h2` with `SANDBOX_NAME=h2`, else `<name>`:

```text
agro update: NEEDS-IMAGE: agro 0.51.0 needs baselayer contract 2; this node runs 1; nothing changed
next: agro node recreate keeps the image of the node; replace the node to get a new image
next (docker brain, on the host): agro update --version 0.51.0, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; then agro node destroy ${name} --provider docker --keep-volume, then agro node create --provider docker --name ${name} --profile brain --volume <volume>
next (console brain): ${name} is a console brain and keeps its image; a new image means moving the work off the brain and replacing the brain, with operator approval
next (hand, from its brain): agro update --version 0.51.0, then agro node fetch ${name} --provider <provider> --project <owner>/<repo> for each project; destroy deletes the hand home, so push or fetch any other work first; copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; then agro node destroy ${name} --provider <provider>, then agro node create --provider <provider> --name ${name} --project <owner>/<repo>
```

The `agro node update` lines that `.agro/cli/src/commands/__tests__/hands.test.ts` pins, printed by `imageRoute` in `.agro/cli/src/commands/hands.ts:1918-1929` and `updateReport` at `hands.ts:1949-1958`.

Docker hand (`hands.test.ts:3663-3668`, `:3716-3718`):

```text
alpha: NEEDS-IMAGE: agro 0.50.0 needs baselayer contract 2; alpha runs 1; nothing changed
next: agro node fetch alpha --provider docker --project <owner>/<repo> for each project; destroy deletes the hand home, so push or fetch any other work first; copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; then agro node destroy alpha --provider docker, then agro node create --provider docker --name alpha --project <owner>/<repo>; agro node recreate keeps the image of the node
```

Docker brain (`hands.test.ts:3737-3742`, `hands.ts:1922`):

```text
alpha: NEEDS-IMAGE: agro 0.50.0 needs baselayer contract 2; alpha runs 1; nothing changed
next: on the host: copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; then agro node destroy alpha --provider docker --keep-volume, then agro node create --provider docker --name alpha --profile brain --volume <volume>; agro node recreate keeps the image of the node
```

Console brain (`hands.test.ts:3752-3755`, `hands.ts:1921`):

```text
quiet-otter: NEEDS-IMAGE: agro 0.50.0 needs baselayer contract 2; quiet-otter runs 1; nothing changed
next: quiet-otter is a console brain and keeps its image; a new image means moving the work off the brain and replacing the brain, with operator approval
```

Console hand with `--operator` (`hands.test.ts:3759-3765`, the field `next` with `--json`, `hands.ts:1923`):

```text
agro node fetch quiet-otter --provider console --operator --project <owner>/<repo> for each project; destroy deletes the hand home, so push or fetch any other work first; copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; then agro node destroy quiet-otter --provider console --operator, then agro node create --provider console --operator --name quiet-otter --project <owner>/<repo>; agro node recreate keeps the image of the node
```

A docker hand updated with `--operator` gets the docker hand route without `--operator` (`hands.test.ts:3767-3773`). With `--json`, the field `next` holds the same text without `next: ` (`hands.test.ts:3815`).

## 2. Built CLI help

```text
$ pnpm --dir <dir>/.agro/cli run build
> @mifune/agro@0.56.0 build /home/sandbox/harness/.worktrees/bug/1814-needs-image-agro-ref/.agro/cli
> node build.mjs
  dist/agro.js  559.8kb
⚡ Done in 23ms
exit=0
```

```text
$ node <dir>/.agro/cli/dist/agro.js node --help | grep -n -A16 "NEEDS-IMAGE"
61:  When the hand needs a new image, it prints the NEEDS-IMAGE line and
62-  `next: agro node fetch <hand> --provider <provider> --project
63-  <owner>/<repo> for each project; destroy deletes the hand home, so push
64-  or fetch any other work first; copy the flags of the hand (spec, profile,
65-  desc, and app options) from agro node list --json; then agro node
66-  destroy <hand> --provider <provider>, then agro node create --provider
67-  <provider> --name <hand> --project <owner>/<repo>; agro node recreate
68-  keeps the image of the node`, and exits 1. For a docker brain, next is
69-  `on the host: copy the flags of the brain (spec, cpus, memory, and desc)
70-  from agro node list --json; then agro node destroy <brain> --provider
71-  docker --keep-volume, then agro node create --provider docker --name
72-  <brain> --profile brain --volume <volume>; agro node recreate keeps the
73-  image of the node`. For a console brain, next is `<brain> is a console
74-  brain and keeps its image; a new image means moving the work off the brain
75-  and replacing the brain, with operator approval`.
76-  With `--operator`, the fetch, the destroy, and the create of a console
77-  hand carry `--operator`. When the update on the
exit=0
```

## 3. agro-rows.sh syntax (#1810)

```text
$ bash -n /home/sandbox/harness/.worktrees/bug/1814-needs-image-agro-ref/.agro/skills/validate-agro/checks/agro-rows.sh
exit=0
```

## 4. R05 host-mode block, lines 68-89

```text
$ (cd <dir> && sed -n 68,89p .agro/skills/validate-agro/checks/agro-rows.sh)
68  echo "== R05"
69  t0=$(date +%s); agro node create --provider docker --name "$SBX" --profile brain >/tmp/r05.log 2>&1; rc=$?
70  st=$(docker inspect --format '{{.State.Status}}' "$CTR" 2>/dev/null || echo missing)
71  resolve_node_user
72  bws="$NODE_HOME/.agro/workspaces/harness"; ref_ok=0; ref_detail=""; want=""
73  if [ $rc = 0 ] && [ "$st" = running ]; then
74    if [ -n "${AGRO_REF:-}" ]; then
75      ref_q=$(printf '%q' "$AGRO_REF")
76      want=$(in_sbx "git -C $bws fetch --quiet origin $ref_q && git -C $bws checkout --quiet --detach FETCH_HEAD && git -C $bws rev-parse 'FETCH_HEAD^{commit}'" 2>>/tmp/r05.log)
77    fi
78    head=$(in_sbx "git -C $bws rev-parse HEAD" 2>>/tmp/r05.log)
79    if [[ "$head" =~ ^[0-9a-f]{40,64}$ ]] && { [ -z "${AGRO_REF:-}" ] || [ "$head" = "$want" ]; }; then
80      ref_ok=1
81      if [ -n "${AGRO_REF:-}" ]; then ref_detail=" ref=$AGRO_REF@${head:0:7}"
82      else ref_detail=" ref=$(in_sbx "git -C $bws rev-parse --abbrev-ref HEAD" 2>>/tmp/r05.log)@${head:0:7}"; fi
83    else echo "AGRO_REF=${AGRO_REF:-unset} fetched=${want:-none} head=${head:-none}" >>/tmp/r05.log; fi
84  fi
85  if [ $ref_ok = 1 ]; then
86    result R05-sandbox-boot PASS "$(( $(date +%s)-t0 ))s$ref_detail"
87  else
88    docker logs --tail 15 "$CTR" 2>&1 | tail -15; result R05-sandbox-boot FAIL "exit=$rc state=$st after $(( $(date +%s)-t0 ))s $(tail -2 /tmp/r05.log | tr '\n' ' ')"
89  fi
exit=0
```

The VM-mode R05 lines are `agro-rows.sh:95` (`echo "== R05"`) and `agro-rows.sh:97` (bootstrap and healthcheck result).

## 5. R05 text test

```text
$ (cd <dir> && pnpm exec vitest run .agro/scripts/__tests__/remote-sandbox-suite.test.ts)
 Test Files  1 passed (1)
      Tests  10 passed (10)
exit=0
```

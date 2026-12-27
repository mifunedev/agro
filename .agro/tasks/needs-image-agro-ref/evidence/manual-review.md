# Manual review transcript: needs-image-agro-ref

- Date: 2026-12-27 (UTC)
- Branch: `bug/1814-needs-image-agro-ref`
- HEAD: `ab038651`
- Execution location: sandbox worktree `/home/sandbox/harness/.worktrees/bug/1814-needs-image-agro-ref`

No live node or VM ran. Every command below ran locally in the worktree.

## 1. NEEDS-IMAGE tests (#1814)

```text
$ (cd <dir> && pnpm exec vitest run .agro/cli/src/__tests__/self-upgrade.test.ts .agro/cli/src/commands/__tests__/hands.test.ts)
 Test Files  2 passed (2)
      Tests  515 passed (515)
exit=0
```

The `agro update` lines that `.agro/cli/src/__tests__/self-upgrade.test.ts:681-684` pins. `${name}` is `h2` with `SANDBOX_NAME=h2`, else `<name>`:

```text
agro update: NEEDS-IMAGE: agro 0.51.0 needs baselayer contract 2; this node runs 1; nothing changed
next: agro node recreate keeps the image of the node; replace the node to get a new image
next (brain, on the host): agro node destroy ${name} --keep-volume, then agro node create --provider docker --name ${name} --profile brain --volume <volume>
next (hand, from its brain): agro node fetch ${name} --project <owner>/<repo> for each project, then agro node destroy ${name}, then agro node create
```

The `agro node update` lines that `.agro/cli/src/commands/__tests__/hands.test.ts:3659-3660` and `:3709` pin:

```text
alpha: NEEDS-IMAGE: agro 0.50.0 needs baselayer contract 2; alpha runs 1; nothing changed
next: agro node fetch alpha --project <owner>/<repo> for each project, then agro node destroy alpha, then agro node create; agro node recreate keeps the image of the node
```

With `--json`, the field `next` holds the same text without `next: ` (`hands.test.ts:3745`).

## 2. Built CLI help

```text
$ (cd <dir> && pnpm --dir .agro/cli run build)
> @mifune/agro@0.56.0 build /home/sandbox/harness/.worktrees/bug/1814-needs-image-agro-ref/.agro/cli
> node build.mjs
  dist/agro.js  556.8kb
⚡ Done in 43ms
exit=0
```

```text
$ (cd <dir> && node .agro/cli/dist/agro.js node --help | grep -n -A3 "NEEDS-IMAGE")
61:  When the hand needs a new image, it prints the NEEDS-IMAGE line and
62-  `next: agro node fetch <hand> --project <owner>/<repo> for each
63-  project, then agro node destroy <hand>, then agro node create; agro node
64-  recreate keeps the image of the node`, and exits 1. When the update on the
exit=0
```

## 3. agro-rows.sh syntax (#1810)

```text
$ (cd <dir> && bash -n .agro/skills/validate-agro/checks/agro-rows.sh)
exit=0
```

## 4. R05 host-mode block, lines 68-83

```text
$ (cd <dir> && sed -n 68,83p .agro/skills/validate-agro/checks/agro-rows.sh)
  echo "== R05"
  t0=$(date +%s); agro node create --provider docker --name "$SBX" --profile brain >/tmp/r05.log 2>&1; rc=$?
  st=$(docker inspect --format '{{.State.Status}}' "$CTR" 2>/dev/null || echo missing)
  resolve_node_user
  bws="$NODE_HOME/.agro/workspaces/harness"; ref_ok=1; ref_detail=""
  if [ $rc = 0 ] && [ "$st" = running ] && [ -n "${AGRO_REF:-}" ]; then
    want=$(in_sbx "git -C $bws fetch --quiet origin '$AGRO_REF' && git -C $bws checkout --quiet --detach FETCH_HEAD && git -C $bws rev-parse FETCH_HEAD" 2>>/tmp/r05.log)
    head=$(in_sbx "git -C $bws rev-parse HEAD" 2>>/tmp/r05.log)
    if [ -n "$want" ] && [ "$head" = "$want" ]; then ref_detail=" ref=$AGRO_REF@${head:0:7}"
    else ref_ok=0; echo "AGRO_REF=$AGRO_REF fetched=${want:-none} head=${head:-none}" >>/tmp/r05.log; fi
  fi
  if [ $rc = 0 ] && [ "$st" = running ] && [ $ref_ok = 1 ]; then
    result R05-sandbox-boot PASS "$(( $(date +%s)-t0 ))s$ref_detail"
  else
    docker logs --tail 15 "$CTR" 2>&1 | tail -15; result R05-sandbox-boot FAIL "exit=$rc state=$st after $(( $(date +%s)-t0 ))s $(tail -2 /tmp/r05.log | tr '\n' ' ')"
  fi
exit=0
```

## 5. R05 text test

```text
$ (cd <dir> && pnpm exec vitest run .agro/scripts/__tests__/remote-sandbox-suite.test.ts)
 Test Files  1 passed (1)
      Tests  9 passed (9)
exit=0
```

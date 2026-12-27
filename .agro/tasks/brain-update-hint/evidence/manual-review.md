# Manual review transcript: brain-update-hint (US-003)

- Date: 2026-12-26
- Branch: `bug/1863-brain-update-hint`
- HEAD: `38231d54` (`git -C <dir> rev-parse --short HEAD`, exit 0)
- Execution location: sandbox worktree `/home/sandbox/harness/.worktrees/bug/1863-brain-update-hint`
- Each command prints output only. No command created, changed, updated, or destroyed a node. No `agro node update` ran.

`<dir>` below is `/home/sandbox/harness/.worktrees/bug/1863-brain-update-hint`.

## 1. Build the CLI

```
$ pnpm --dir <dir>/.agro/cli run build

> @mifune/agro@0.56.0 build <dir>/.agro/cli
> node build.mjs


  dist/agro.js  560.7kb

⚡ Done in 23ms
exit=0
```

## 2. The `Updates:` help text

`node --help` prints the `Updates:` section. `node update --help` prints the same text: `cmp` of the two outputs exits 0. The docker brain `next` line starts with `on the host: agro update --version <version>, then copy the flags of the brain`.

```
$ node <dir>/.agro/cli/dist/agro.js node --help | grep -n -A5 '^Updates:\|For a docker brain, next is'
57:Updates:
58-  `update <hand>` finds <hand> like `describe` and runs
59-  `agro update --version <brain version>` on it over SSH. It prints
60-  `<hand>: <old> -> <new>`, or `<hand>: already at <version>`, and exits 0.
61-  When the hand needs a new image, it prints the NEEDS-IMAGE line and
62-  `next: agro node fetch <hand> --provider <provider> --project
--
68:  keeps the image of the node`, and exits 1. For a docker brain, next is
69-  `on the host: agro update --version <version>, then copy the flags of the
70-  brain (spec, cpus, memory, and desc) from agro node list --json; then
71-  agro node destroy <brain> --provider docker --keep-volume, then
72-  agro node create --provider docker --name <brain> --profile brain
73-  --volume <volume>; agro node recreate keeps the image of the node`. For
exit=0 (node), grep=0

$ node <dir>/.agro/cli/dist/agro.js node update --help | grep -c 'on the host: agro update --version <version>, then copy the flags of the'
1
exit=0 (node), grep=0
```

## 3. Lifecycle docs

```
$ grep -n 'agro update --version <version>, then copy the flags' <dir>/docs/lifecycle-commands.md
431:next (docker brain, on the host): agro update --version <version>, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; then agro node destroy <name> --provider docker --keep-volume, then agro node create --provider docker --name <name> --profile brain --volume <volume>
829:  `next: on the host: agro update --version <version>, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; then agro node destroy <brain> --provider docker --keep-volume, then agro node create --provider docker --name <brain> --profile brain --volume <volume>; agro node recreate keeps the image of the node`.
exit=0
```

## 4. Guarding tests

The first block shows the `RUN` line and the summary. The block omits the CLI help text that the tests print.

```
$ pnpm --dir <dir> exec vitest run .agro/cli/src/commands/__tests__/hands.test.ts .agro/cli/src/__tests__/docs-reference.test.ts .agro/scripts/__tests__/sandbox-routing.test.ts
 RUN  v4.1.12 <dir>

 Test Files  3 passed (3)
      Tests  470 passed (470)
   Start at  19:22:49
   Duration  881ms (transform 552ms, setup 20ms, import 645ms, tests 340ms, environment 0ms)
exit=0
```

The second block runs the two docker brain tests by name. The block shows the `RUN` line, the two passed tests, and the summary.

```
$ pnpm --dir <dir> exec vitest run .agro/cli/src/commands/__tests__/hands.test.ts -t "prints the brain route and no fetch when the node is a docker brain|names the hand route and says recreate keeps the image in the help" --reporter=verbose
 RUN  v4.1.12 <dir>

 ✓ .agro/cli/src/commands/__tests__/hands.test.ts > agro hands update > prints the brain route and no fetch when the node is a docker brain 16ms
 ✓ .agro/cli/src/commands/__tests__/hands.test.ts > agro hands update > names the hand route and says recreate keeps the image in the help 1ms

 Test Files  1 passed (1)
      Tests  2 passed | 431 skipped (433)
   Start at  19:22:57
   Duration  695ms (transform 306ms, setup 10ms, import 363ms, tests 18ms, environment 0ms)
exit=0
```

## 5. Failure path: the old hint is gone

The old docker brain hint started with `on the host: copy the flags`. No source file and no doc contains it. `git grep` prints nothing and exits 1.

```
$ git -C <dir> grep -n "on the host: copy the flags" -- .agro/cli/src docs
exit=1
```

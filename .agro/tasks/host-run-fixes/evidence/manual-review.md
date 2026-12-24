# Manual review: host-run-fixes

## Scope

This review ran in the sandbox at commit `f34a5c31` on branch `bug/1836-host-run-fixes`. The review built the harness CLI. Then the review ran `agro node destroy` against the random hand name `e26-missing-3b688236`. No hand has this name. The review checked Docker for a container and a volume with this name before and after the destroy command. The review did not create a container, a volume, or an image.

## Before check

```
$ docker ps -a --filter name=e26-missing-3b688236 -q; echo "ps_exit=$?"
ps_exit=0
$ docker volume ls --filter name=e26-missing-3b688236 -q; echo "vol_exit=$?"
vol_exit=0
```

Both commands printed nothing.

## Build

```
$ env -C /home/sandbox/harness/.worktrees/bug/1836-host-run-fixes pnpm build:harness; echo "exit=$?"
> @mifune/agro@0.53.0 build
> node build.mjs

  dist/agro.js  546.0kb

⚡ Done in 28ms
exit=0
```

## Destroy a missing hand

```
$ env -C /home/sandbox/harness/.worktrees/bug/1836-host-run-fixes node .agro/cli/dist/agro.js node destroy e26-missing-3b688236 --provider docker </dev/null; echo "exit=$?"
agro node destroy: no docker hand named e26-missing-3b688236
exit=1
```

The command printed no `Destroy hand` question.

## After check

```
$ docker ps -a --filter name=e26-missing-3b688236 -q; echo "ps_exit=$?"
ps_exit=0
$ docker volume ls --filter name=e26-missing-3b688236 -q; echo "vol_exit=$?"
vol_exit=0
```

Both commands printed nothing.

## Paths that tests prove

The tests of US-001 prove the refusal path for the brain itself. The tests of US-001 also prove the `size:` path of create. This review did not run these paths live, because a live brain destroy or a live create needs operator approval.

# brain-setup manual review (US-003)

Head: `7494c30abf00e72b3ddb79e789f489d690487c3e` (`task: accept US-002`), branch `feat/1800-brain-setup`.
Location: sandbox, execution directory `.worktrees/task/brain-setup`.

## Build

```console
$ pnpm build:harness
  dist/agro.js  532.6kb
⚡ Done in 21ms
$ echo "exit=$?"
exit=0
```

## Containers before

```console
$ docker ps -a --filter name=agro-hand- --format '{{.Names}}'
agro-hand-mifune
$ echo "exit=$?"
exit=0
```

## Help

Excerpt: the docker usage line and the brain paragraph in full.

```console
$ node .agro/cli/dist/agro.js node create --help
agro node — Create and manage hands and console VMs from a brain or an operator host

Usage:
  ...
  agro node create --provider docker [--name <name>] [--spec <spec>] [--profile base|hand|brain] [--cpus <n>] [--memory <size>] [--project <owner>/<repo> | --clone <owner>/<repo>] [--desc "<text>"] [--volume <volume>] [--harness <id>]
  ...

`create --profile brain` creates a brain: on the host,
`agro node create --provider docker --name <brain> --profile brain` starts
mifunetu with the host Docker socket, the same start script as a graduated
brain, and the pinned agro install. Then create runs `agro workspace create`
and `agro harness install <id>` in the brain. `--harness <id>` selects the
harness; the default is `claude`. --harness applies only to docker brains.
After a graduation with `recreate --docker-socket`, run `agro shell <brain>`,
`agro workspace create`, and `agro harness install <harness>` in the brain.
`--docker-socket` is an alias of `--profile brain` for one release.
--docker-socket applies only to docker hands.
  ...
$ echo "exit=$?"
exit=0
```

## Refusal: `--harness` with `--profile hand`

```console
$ node .agro/cli/dist/agro.js node create --provider docker --name e3probe --profile hand --harness claude
agro node create: --harness applies only to --profile brain
$ echo "exit=$?"
exit=1
```

## Refusal: unknown harness id

```console
$ node .agro/cli/dist/agro.js node create --provider docker --name e3probe --profile brain --harness nope
agro node create: unknown harness "nope"; valid ids: claude, codex, pi, roder, opencode, openclaw, grok, hermes, muse, antigravity, fx, prime-agent, t3code
$ echo "exit=$?"
exit=1
```

## Refusal: `--harness` with `--provider console`

```console
$ node .agro/cli/dist/agro.js node create --provider console --name e3probe --harness claude
agro node create: --harness applies only to docker brains
$ echo "exit=$?"
exit=1
```

## Containers after

```console
$ docker ps -a --filter name=agro-hand- --format '{{.Names}}'
agro-hand-mifune
$ echo "exit=$?"
exit=0
$ diff before.txt after.txt
$ echo "exit=$?"
exit=0
```

The before and after lists match. The transcript created no container, no volume, and no network.

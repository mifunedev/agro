# Manual review: retire agro run

Built CLI: `pnpm build` then `node .agro/cli/dist/agro.js` at 2239a07c.

## `agro run -- true`

```text
$ agro run -- true
agro: unknown command "run"

agro — AGRO CLI (v0.43.0)

Usage:
exit=1
```

## `agro --help | grep -cE '^  agro run'`

```text
$ agro --help | grep -cE '^  agro run'
0
exit=1
```

## `agro tool list | grep -c microsandbox`

```text
$ agro tool list | grep -c microsandbox
0
exit=1
```

## `cd <new temp dir with .agro/ and an agro.json that holds a run key> && agro config show` (stdout dropped)

```text
agro.json: key "run" is ignored: agro run is retired
~/.agro/config.json: hands.provider exedev
exit=0
```

## `agro hands --help | head -3`

```text
$ agro hands --help | head -3
agro hands — Create and manage hands and console VMs from a brain or an operator host

Usage:
exit=0
```


The run created no hand, VM, container, or microVM. The temp directory was deleted.

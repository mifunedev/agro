# Manual review (US-002)

A worker ran these commands at `8aeda5a8` in the sandbox. No command sends a
request to a provider. `node --help` prints text only.

## Build

```
$ pnpm build:harness
  dist/agro.js  544.8kb
⚡ Done in 30ms
exit 0
```

## Help

The help wraps the line across lines 104 and 105.

```
$ node .agro/cli/dist/agro.js node --help
...
103:`--docker` turns on Docker. `--t3` turns on T3. `--code-server` turns on
104:code-server. Each app flag requires `--profile brain`. A brain token cannot
105:create `--profile brain`; use `--operator`. `--ssh-key <uuid>`
...
exit 0
```

The new line follows "Each app flag requires `--profile brain`." directly.

## Docs

The docs wrap the sentence between "A brain" and "token cannot". Thus
`grep -n 'A brain token cannot'` finds no line and exits 1. This command
finds the sentence:

```
$ grep -n -B1 -A1 'token cannot' docs/lifecycle-commands.md
857-  code-server. Each of the three flags requires `--profile brain`. A brain
858:  token cannot create `--profile brain`; use `--operator`. A `base`
859-  refuses `--desktop` and `--disposable` before a request.
exit 0
```

The new line follows "Each of the three flags requires `--profile brain`." directly.

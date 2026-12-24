# Manual review: console node profiles

Each output and exit status in this file comes from an observed run on 2026-12-23.
One statement in the section "Console base with a project" comes from the code. The
label "Reasoned from the code, not run" marks that statement.

## Prerequisites

- **Location.** Each command runs locally, in the AGRO sandbox, as user `sandbox`.
- **Source.** The build source is commit `f09138fe17aed025b5d28a0ad1ca0459f52fcc7e`.
- **Runtime.** node v24.22.1.
- **Network.** No command sends a request to a provider. The section "No provider
  request" gives the reason.

The transcript replaces two absolute paths with variables:

| Variable | Value |
|---|---|
| `$DIR` | The worktree of branch `feat/1832-console-node-profiles` |
| `$TMP` | A new directory under the session scratchpad |

`agro` in the transcript means `node $DIR/.agro/cli/dist/agro.js`, run with the
working directory `$DIR`.

## Setup

Build the CLI:

```bash
env -C "$DIR" pnpm build:harness
```

Output (last lines):

```text
  dist/agro.js  544.8kb

⚡ Done in 29ms
```

Exit status: 0.

## No provider request

Each refused command fails during argument parsing, before the CLI opens a provider.
The citations are in `.agro/cli/src/commands/hands.ts` at `f09138fe`.

- `runHands` calls `parseCreate` at line 2179.
- `parseCreate` (line 935) makes no request. `parseCreate` reads only the tokens.
- Line 990 refuses `--profile agro` and `--profile sandbox`.
- Line 1014 refuses an app flag such as `--docker` without `--profile brain`.
- Line 1020 refuses `--project` with a docker base.
- For the docker provider, line 2195 returns the refusal before
  `commandPreflight` at line 2198.
- For the console provider, line 2222 returns the refusal. The function `open`
  (line 2213) opens the console session. No line before line 2222 calls `open`.
- `failed` (line 602) writes the refusal to stderr and returns 1.

The code documents no environment variable that disables credentials. The
transcript does not use one.

## Transcript

### 1. Old profile name `agro` on console

```bash
agro node create --provider console --profile agro
```

```text
agro node create: --profile agro is now --profile brain
```

Exit status: 1.

The CLI refuses the old name and names `--profile brain`.

### 2. `--docker` with `--profile base` on console

```bash
agro node create --provider console --profile base --docker
```

```text
agro node create: --docker requires --profile brain
```

Exit status: 1.

The CLI refuses `--docker` on a base.

### 3. `--project` with `--profile base` on docker

```bash
agro node create --provider docker --profile base --project o/r
```

```text
agro node create: --project needs sshd and agro, and a base has no sshd and no agro CLI; use --profile hand
```

Exit status: 1.

The CLI refuses a project clone on a docker base and names `--profile hand`.

### 4. Old profile name `sandbox` on docker

```bash
agro node create --provider docker --profile sandbox
```

```text
agro node create: --profile sandbox is now --profile hand
```

Exit status: 1.

The CLI refuses the old name on docker and names `--profile hand`.

### 5. Piped help byte count

```bash
agro node --help | wc -c
```

```text
21736
```

Exit status: 0 for `agro`, 0 for `wc`.

```bash
mkdir "$TMP"
agro node --help > "$TMP/help.txt"
wc -c "$TMP/help.txt"
```

```text
21736 $TMP/help.txt
```

Exit status: 0 for `agro`.

```bash
agro node --help | head -c 20 > "$TMP/head.txt"
cat "$TMP/head.txt"
rm -r "$TMP"
```

```text
agro node — Create
```

Exit status: 0 for `agro`, 0 for `head`.

The pipe and the file get the same 21736 bytes. When `head` closes the pipe early,
`agro` still exits 0. The first 20 bytes end at "Create", because the dash uses
3 bytes in UTF-8.

## Console base with a project

The transcript does not run `agro node create --provider console --profile base --project o/r`.
That command now passes argument parsing and sends a request to the console provider.

Reasoned from the code, not run: a console base with `--project` reaches the SSH path.
`parseCreate` returns success for a console provider at `hands.ts:1019`, before the
docker-only base refusal at `hands.ts:1020`. `runCreate` then calls `placeProject` at
`hands.ts:1245`, and `placeProject` clones the project through `runSsh` at
`hands.ts:1395`.

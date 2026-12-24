# Manual review: console node profiles

Each output and exit status in this file comes from an observed run on 2026-12-23.

## Prerequisites

- **Location.** Each command runs locally, in the AGRO sandbox, as user `sandbox`.
- **Source.** The build source is commit `38f08242d4f65ce2d595335abd177f837938e6c1`.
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
  dist/agro.js  544.5kb

⚡ Done in 26ms
```

Exit status: 0.

## No provider request

Each refused command fails during argument parsing, before the CLI opens a provider.
The citations are in `.agro/cli/src/commands/hands.ts` at `38f08242`.

- `runHands` calls `parseCreate` at line 2171.
- `parseCreate` (line 933) makes no request. `parseCreate` reads only the tokens.
- Line 989 refuses `--profile agro` and `--profile sandbox`.
- Line 1012 refuses an app flag such as `--docker` without `--profile brain`.
- Line 1020 refuses `--project` with `--profile base`.
- For the docker provider, line 2187 returns the refusal before
  `commandPreflight` at line 2190.
- For the console provider, line 2214 returns the refusal. The function `open`
  (line 2205) opens the console session. No line before line 2214 calls `open`.
- `failed` (line 600) writes the refusal to stderr and returns 1.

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

### 3. `--project` with `--profile base` on console

```bash
agro node create --provider console --profile base --project o/r
```

```text
agro node create: --project needs sshd and agro, and a base has no sshd and no agro CLI; use --profile hand
```

Exit status: 1.

The CLI refuses a project clone on a base and names `--profile hand`.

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
21544
```

Exit status: 0 for `agro`, 0 for `wc`.

```bash
mkdir "$TMP"
agro node --help > "$TMP/help.txt"
wc -c "$TMP/help.txt"
```

```text
21544 $TMP/help.txt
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

The pipe and the file get the same 21544 bytes. When `head` closes the pipe early,
`agro` still exits 0. The first 20 bytes end at "Create", because the dash uses
3 bytes in UTF-8.

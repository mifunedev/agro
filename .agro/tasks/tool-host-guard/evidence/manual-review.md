# Manual review: host tool install without a workspace

Each output and exit status in this file comes from an observed run on 2026-12-19.

## Prerequisites

- **Location.** Each command runs locally, in the AGRO sandbox, as user `sandbox`.
- **New CLI.** The build source is commit `70056f685783fc122d91d06e5a14c508f7fb2101`.
- **Old CLI.** The build source is `origin/development` at commit `b4de696d2ec54efb789c61eb60226f0411f263aa`.
- **Network.** The install downloads the pinned `gws` release from GitHub.

The transcript replaces three absolute paths with variables:

| Variable | Value |
|---|---|
| `$NEW` | The checkout of the new commit |
| `$OLD` | The detached worktree of the old commit |
| `$ROOT` | The temp root from `mktemp -d` |

The outputs omit the checksum line of the installer, which names a random temp directory.

### Isolation

- `env -i` gives each command a clean environment and the temp home.
- `AGRO_EXECUTION_TARGET=docker-compose` selects the host path of the CLI inside the sandbox.
- `DOCKER_HOST=unix:///nonexistent.sock` keeps each real container out of reach.
- `$ROOT/cwd` is outside `$ROOT/home`. No parent directory of `$ROOT/cwd` contains `.agro/`.

### Why the transcript uses gws

Herdr was not usable for this capture. This sandbox always puts `/home/sandbox/.local/bin` on the login PATH.
The install check uses `bash -lc`, so the check finds the Herdr binary of the sandbox.
`gws` is not installed in this sandbox. `gws` is also a user-level tool with the same install path.

## Setup

1. Build the new CLI:

   ```bash
   npm --prefix "$NEW/.agro/cli" ci --ignore-scripts
   npm --prefix "$NEW/.agro/cli" run build
   ```

   The capture used the installed dependencies in `$NEW` and ran only the build.

2. Build the old CLI:

   ```bash
   git -C "$NEW" worktree add --detach "$OLD" b4de696d2ec54efb789c61eb60226f0411f263aa
   cd "$OLD"
   pnpm install --frozen-lockfile
   npm --prefix .agro/cli ci --ignore-scripts
   npm --prefix .agro/cli run build
   ```

3. Create the temp home and the empty working directory:

   ```bash
   ROOT="$(mktemp -d)"
   mkdir "$ROOT/home" "$ROOT/cwd"
   cp /etc/skel/.profile "$ROOT/home/.profile"
   ```

   A normal Debian home has this `.profile`. If `$HOME/.local/bin` exists, the file adds that directory to PATH.

## A. Old CLI: the install refuses

The command runs in the old worktree, because the old CLI needs an AGRO project in the working directory.

```bash
cd "$OLD"
env -i HOME="$ROOT/home" PATH=/usr/local/bin:/usr/bin:/bin AGRO_EXECUTION_TARGET=docker-compose DOCKER_HOST=unix:///nonexistent.sock node "$OLD/.agro/cli/dist/agro.js" tool install gws --host
```

Output:

```text
agro tool: no AGRO workspace at $ROOT/home/.agro/workspaces/harness.
No host workspace exists yet.
Create one with `agro workspace create <name>`, then re-run this command.
Choose another root with `--path <dir>`.
```

Exit status: 1.

## B. New CLI: host install and uninstall

1. Failure path. Run the install without `--host` and without a terminal:

```bash
cd "$ROOT/cwd"
env -i HOME="$ROOT/home" PATH=/usr/local/bin:/usr/bin:/bin AGRO_EXECUTION_TARGET=docker-compose DOCKER_HOST=unix:///nonexistent.sock node "$NEW/.agro/cli/dist/agro.js" tool install gws < /dev/null
```

Output:

```text
agro tool: no AGRO project is in this directory or above it.
To use a sandbox, re-run this command from its project directory.
Or install on the host with `agro tool install gws --host`.
```

Exit status: 1.

2. Install on the host:

```bash
cd "$ROOT/cwd"
env -i HOME="$ROOT/home" PATH=/usr/local/bin:/usr/bin:/bin AGRO_EXECUTION_TARGET=docker-compose DOCKER_HOST=unix:///nonexistent.sock node "$NEW/.agro/cli/dist/agro.js" tool install gws --host
```

Output:

```text
installing Google Workspace CLI on the host…
gws: installed at $ROOT/home/.local — see https://github.com/mifunedev/agro/blob/main/docs/installation.md
Add this line to your shell profile: export PATH="$ROOT/home/.local/bin:$PATH"
```

Exit status: 0. The output gives the PATH hint and names no workspace.

3. Read the receipt:

```bash
cat "$ROOT/home/.agro/config.json"
```

```json
{
  "version": 1,
  "hostTools": {
    "gws": {
      "prefix": "$ROOT/home/.local",
      "binary": "gws",
      "binPath": "$ROOT/home/.local/bin",
      "installedAt": "2026-12-20T05:47:19.999Z"
    }
  }
}
```

Exit status: 0. The file contains no `workspaceRoot` and no `harnessRoot`.

4. Uninstall `gws`:

```bash
cd "$ROOT/cwd"
env -i HOME="$ROOT/home" PATH=/usr/local/bin:/usr/bin:/bin AGRO_EXECUTION_TARGET=docker-compose DOCKER_HOST=unix:///nonexistent.sock node "$NEW/.agro/cli/dist/agro.js" tool uninstall gws
```

Output:

```text
removing Google Workspace CLI from $ROOT/home/.local…
gws: removed from $ROOT/home/.local
gws: cleared the host install record
```

Exit status: 0.

5. Confirm the removal:

```bash
cat "$ROOT/home/.agro/config.json"
ls -l "$ROOT/home/.local/bin/gws"
```

```json
{
  "version": 1,
  "hostTools": {}
}
```

`ls` reports `No such file or directory` for the binary. Exit status of `ls`: 2.

## C. New CLI: uninstall with an old receipt

1. Repeat step B2. The output is the same. Exit status: 0.

2. Add the `workspaceRoot` field of an old receipt. The directory `/srv/agro-missing` does not exist.

```bash
sed -i 's|"binary": "gws",|"binary": "gws",\n      "workspaceRoot": "/srv/agro-missing",|' "$ROOT/home/.agro/config.json"
cat "$ROOT/home/.agro/config.json"
```

```json
{
  "version": 1,
  "hostTools": {
    "gws": {
      "prefix": "$ROOT/home/.local",
      "binary": "gws",
      "workspaceRoot": "/srv/agro-missing",
      "binPath": "$ROOT/home/.local/bin",
      "installedAt": "2026-12-20T05:47:25.246Z"
    }
  }
}
```

3. Uninstall `gws`:

```bash
cd "$ROOT/cwd"
env -i HOME="$ROOT/home" PATH=/usr/local/bin:/usr/bin:/bin AGRO_EXECUTION_TARGET=docker-compose DOCKER_HOST=unix:///nonexistent.sock node "$NEW/.agro/cli/dist/agro.js" tool uninstall gws
```

Output:

```text
removing Google Workspace CLI from $ROOT/home/.local…
gws: removed from $ROOT/home/.local
gws: cleared the host install record
```

Exit status: 0.

4. Confirm the removal:

```bash
cat "$ROOT/home/.agro/config.json"
ls -l "$ROOT/home/.local/bin/gws"
```

```json
{
  "version": 1,
  "hostTools": {}
}
```

`ls` reports `No such file or directory` for the binary. Exit status of `ls`: 2.

## D. New CLI: the install rejects --path

```bash
cd "$ROOT/cwd"
env -i HOME="$ROOT/home" PATH=/usr/local/bin:/usr/bin:/bin AGRO_EXECUTION_TARGET=docker-compose DOCKER_HOST=unix:///nonexistent.sock node "$NEW/.agro/cli/dist/agro.js" tool install gws --path /srv/agro
```

Output:

```text
agro tool: unknown flag "--path"
```

Exit status: 1.

## E. New CLI: the harness install keeps the workspace guard

1. Run the harness install in the empty working directory:

```bash
cd "$ROOT/cwd"
env -i HOME="$ROOT/home" PATH=/usr/local/bin:/usr/bin:/bin AGRO_EXECUTION_TARGET=docker-compose DOCKER_HOST=unix:///nonexistent.sock node "$NEW/.agro/cli/dist/agro.js" harness install claude --host
```

Output:

```text
agro: not an AGRO-equipped repo — run `agro vendor` first
```

Exit status: 2. The harness install still needs an AGRO project in the working directory.

2. Run the same command in the new checkout:

```bash
cd "$NEW"
env -i HOME="$ROOT/home" PATH=/usr/local/bin:/usr/bin:/bin AGRO_EXECUTION_TARGET=docker-compose DOCKER_HOST=unix:///nonexistent.sock node "$NEW/.agro/cli/dist/agro.js" harness install claude --host
```

Output:

```text
agro harness: no AGRO workspace at $ROOT/home/.agro/workspaces/harness.
No host workspace exists yet.
Create one with `agro workspace create <name>`, then re-run this command.
Choose another root with `--workspace <name>` or `--path <dir>`.
```

Exit status: 1.

## Cleanup

1. Delete the temp root:

   ```bash
   rm -r "$ROOT"
   ```

2. Remove the old worktree:

   ```bash
   cd "$NEW"
   bash .agro/scripts/git-maintenance.sh worktree-remove "$OLD"
   ```

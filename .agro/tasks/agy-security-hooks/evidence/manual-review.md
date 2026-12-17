# Manual review — agy-security-hooks

## A. `agro-agy-hook.sh` and `agy-hooks.json` (`deny-env-dump.sh`, `warn-devtcp.sh`, `deny-secret-paths.sh`)

Prerequisites: a checkout of `feat/1787-agy-security-hooks` with `node_modules` installed. Runs in the sandbox, local.

1. Run the `agy-hooks.test.ts` suite to verify `agro-agy-hook.sh` and `agy-hooks.json` across allow paths, deny paths (`deny-env-dump.sh` on `printenv`, `deny-secret-paths.sh` on `.env` vs `.example.env`), and warning paths (`warn-devtcp.sh` on `/dev/tcp/10.0.0.1/80`):

   ```bash
   ./node_modules/.bin/vitest run --pool=forks .agro/scripts/__tests__/agy-hooks.test.ts
   ```

   Observed output:

   ```text
    RUN  v4.1.12 /home/sandbox/harness/.worktrees/feat/agy-security-hooks

    Test Files  1 passed (1)
         Tests  33 passed (33)
   ```

   Expected exit status: 0.

## B. `cc-safety-net hook --agy-cli` and `CC_SAFETY_NET_OFF=1`

Prerequisites: `cc-safety-net` installed on `PATH` and a checkout of `feat/1787-agy-security-hooks`. Runs in the sandbox, local.

1. Failure (deny) path. Pipe a destructive `run_command` payload (`git reset --hard HEAD`) to `cc-safety-net hook --agy-cli`:

   ```bash
   printf '{"toolCall":{"name":"run_command","args":{"CommandLine":"git reset --hard HEAD"}}}\n' | cc-safety-net hook --agy-cli
   ```

   Observed output:

   ```json
   {"decision":"deny","reason":"BLOCKED by CC Safety Net\n\nReason: git reset --hard destroys all uncommitted changes permanently. Use 'git stash' first.\n\nRule: git.reset-hard\n\nCommand: git reset --hard HEAD\n\nDo not retry the blocked form. Continue the task using the safer alternative described above."}
   ```

   Expected exit status: 0.

2. Allow path. Pipe a harmless `run_command` payload (`echo harmless`) to `cc-safety-net hook --agy-cli`:

   ```bash
   printf '{"toolCall":{"name":"run_command","args":{"CommandLine":"echo harmless"}}}\n' | cc-safety-net hook --agy-cli
   ```

   Observed output: empty stdout. Expected exit status: 0.

3. Escape hatch. Run the `agy-hooks.json` wrapper command with `CC_SAFETY_NET_OFF=1` on `git reset --hard HEAD`:

   ```bash
   printf '{"toolCall":{"name":"run_command","args":{"CommandLine":"git reset --hard HEAD"}}}\n' | CC_SAFETY_NET_OFF=1 sh -c '[ "$CC_SAFETY_NET_OFF" = "1" ] || ! command -v cc-safety-net >/dev/null 2>&1 || exec cc-safety-net hook --agy-cli'
   ```

   Observed output: empty stdout. Expected exit status: 0.

## C. Provider link check

Prerequisites: a checkout of `feat/1787-agy-security-hooks`. Runs in the sandbox, local.

1. Verify provider symlinks:

   ```bash
   bash .agro/scripts/link-providers.sh --check
   ```

   Observed output:

   ```text
   note: Hermes uses another runtime home; checking only this checkout's other providers
   Providers OK: .agents/.claude skills -> .agro/skills (vendored pack present)
   ```

   Expected exit status: 0.

2. Verify the `.agents/hooks.json` symlink target:

   ```bash
   readlink .agents/hooks.json
   ```

   Observed output: `../.agro/hooks/agy-hooks.json`. Expected exit status: 0.

## D. Fresh-home seeding (`seed_antigravity_config`)

Prerequisites: a checkout of `feat/1787-agy-security-hooks` with `node_modules` installed. Runs in the sandbox, local.

1. Run `entrypoint-seed.test.ts` to verify `seed_antigravity_config` seeds `.gemini/config/agro-agy-hook.sh` (0755) and `.gemini/config/hooks.json` (0644) into a fresh home directory matching `.agro/hooks/agro-agy-hook.sh` and `.agro/hooks/agy-hooks.json`, and preserves existing files on re-run:

   ```bash
   ./node_modules/.bin/vitest run --pool=forks .agro/scripts/__tests__/entrypoint-seed.test.ts
   ```

   Observed output:

   ```text
    RUN  v4.1.12 /home/sandbox/harness/.worktrees/feat/agy-security-hooks

    Test Files  1 passed (1)
         Tests  17 passed (17)
   ```

   Expected exit status: 0.

2. Cleanup: `entrypoint-seed.test.ts` creates and removes its own temporary home directories via `mkdtempSync` / `rmSync`; no temporary directories remain after the run.

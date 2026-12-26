# Manual review: isolated-node-harness-root

- Tested commit: `a1b7442e70e395f890c2866a68f0f6d795f32b51`.
- Location: a remote dedicated VM brain, on the host, with no container.
- Folder: each command runs at the root of a checkout of the tested commit.
- Shell: run all steps in one Bash session, because steps 3 and 4 use `$block`
  from step 2.
- Each exit status is the status of the command itself, not of a pipe.

## A. The harness root block

1. Look for a container marker. Prerequisites: none.

   ```bash
   ls /etc/agro/sandbox /.dockerenv
   ```

   Observed output:

   ```text
   ls: cannot access '/etc/agro/sandbox': No such file or directory
   ls: cannot access '/.dockerenv': No such file or directory
   ```

   Observed exit status: 2. This VM has no container marker.

2. Extract the root block from the committed skill, and run the block with the
   real `HOME`. Prerequisites: the harness exists at
   `$HOME/.agro/workspaces/harness`, and `$HOME/harness` does not exist.

   ```bash
   block=$(mktemp)
   git show a1b7442e70e395f890c2866a68f0f6d795f32b51:.agro/skills/supervisor/SKILL.md > "$block.md"
   sed -n '/^harness_root() {$/,/^harness_root$/p' "$block.md" > "$block"
   bash "$block"
   ```

   Observed output:

   ```text
   /home/exedev/.agro/workspaces/harness
   ```

   Observed exit status of `bash "$block"`: 0.

3. Failure path. Run the same block with an empty `HOME`. Prerequisites: step 2.

   ```bash
   empty_home=$(mktemp -d)
   HOME="$empty_home" bash "$block"
   ```

   Observed output, on stderr only:

   ```text
   No harness root on this node. Do not launch.
   ```

   Observed exit status of `bash "$block"`: 1.

4. Cleanup. Remove only the temporary files of steps 2 and 3.

   ```bash
   rmdir "$empty_home"
   rm "$block" "$block.md"
   ```

   Observed output: none. Observed exit status of each command: 0.

## B. The guards in the repository

1. Run the new test file. Prerequisites: installed `pnpm` dependencies.

   ```bash
   pnpm exec vitest run .agro/scripts/__tests__/supervisor-skill.test.ts
   ```

   Observed output, trimmed:

   ```text
   Test Files  1 passed (1)
        Tests  11 passed (11)
   ```

   Observed exit status: 0.

2. Run the provider link check. Prerequisites: none.

   ```bash
   bash .agro/scripts/link-providers.sh --check
   ```

   Observed output:

   ```text
   note: cc-safety-net not on PATH (enforced only where CC_SAFETY_NET_STRICT=1, i.e. inside the sandbox)
   Providers OK: .agents/.claude skills -> .agro/skills (vendored pack present)
   ```

   Observed exit status: 0.

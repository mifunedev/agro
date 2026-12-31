# Manual review: opt-in routing replay

Each output block shows the relevant lines of an observed run at commit `51eb4e74`.
No step runs a replay agent. `pnpm run eval:routing` also compares the record in
`decisions.json` with the current instruction files.

## A. Clean tree

Prerequisites: a checkout of the task branch with the dependencies installed,
and no change in `docs/lifecycle-commands.md`.
Location: the host, local, in the repository root.

1. Run the default test:

   ```bash
   pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts
   ```

   Output:

   ```text
    Test Files  1 passed (1)
         Tests  34 passed | 1 skipped (35)
   ```

   Exit status: 0. The skipped test compares the record with the current instruction
   files. The default run grades the recorded decisions against `cases.json`.

2. Run the opt-in check:

   ```bash
   pnpm run eval:routing
   ```

   Output:

   ```text
   > AGRO_ROUTING_REPLAY=1 vitest run .agro/scripts/__tests__/sandbox-routing.test.ts

    Test Files  1 passed (1)
         Tests  35 passed (35)
   ```

   Exit status: 0.

## B. Failure path: a changed instruction file

Prerequisites: the clean tree from scenario A.
Location: the host, local, in the repository root.

1. Add one byte to a hashed file:

   ```bash
   echo >> docs/lifecycle-commands.md
   git status --porcelain docs/lifecycle-commands.md
   ```

   Output:

   ```text
    M docs/lifecycle-commands.md
   ```

   Exit status: 0.

2. Run the default test:

   ```bash
   pnpm exec vitest run .agro/scripts/__tests__/sandbox-routing.test.ts
   ```

   Output:

   ```text
    Test Files  1 passed (1)
         Tests  34 passed | 1 skipped (35)
   ```

   Exit status: 0.

3. Run the opt-in check:

   ```bash
   pnpm run eval:routing
   ```

   Output:

   ```text
    FAIL  .agro/scripts/__tests__/sandbox-routing.test.ts > sandbox routing observed replay > grades actual fresh decision-only records against current instructions
   Error: stale source: instructionSha256

    Test Files  1 failed (1)
         Tests  1 failed | 34 passed (35)

    ELIFECYCLE  Command failed with exit code 1.
   ```

   Exit status: 1.

## C. Cleanup

Prerequisites: the changed `docs/lifecycle-commands.md` from scenario B.
Location: the host, local, in the repository root.

1. Restore the file:

   ```bash
   git restore docs/lifecycle-commands.md
   ```

   The command prints no output. Exit status: 0.

2. Confirm the restore:

   ```bash
   git status --porcelain docs/lifecycle-commands.md
   ```

   The command prints no output. Exit status: 0.

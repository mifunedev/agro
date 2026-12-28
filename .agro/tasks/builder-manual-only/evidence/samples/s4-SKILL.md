---
name: feature-flags
description: |
  Add, read, test, and retire feature flags the way ledger-api does it, up to the delete
  from the shared flag registry. TRIGGER when: the operator explicitly asks to add a
  flag, to put code behind a flag, or to retire a flag that has been on everywhere for
  30 days. Do NOT trigger for error codes (see docs/errors.md) or for environment
  configuration that is not a flag.
argument-hint: "[add|retire <team>.<kebab-case-name>]"
disable-model-invocation: true
allowed-tools: Read Edit Write Grep Bash(node --test *) Bash(node scripts/flags.mjs list) Bash(git log *) Bash(git diff *)
---

# Feature Flags

Request received: `$ARGUMENTS`

- `add <flag>`: follow [Conventions](#conventions), then [Add](#add).
- `retire <flag>`: follow [Retire](#retire).
- Empty: apply [Conventions](#conventions) to the flag code of the current task. Do not
  delete a flag, because the request names none.
- Anything else, such as `retire` without a flag: print
  `Usage: /feature-flags [add|retire <team>.<kebab-case-name>]` and stop.

Run each command from the repository root.

## Conventions

- Name a flag `<team>.<kebab-case-name>`, for example `billing.rounded-totals`.
- Start a new flag disabled.
- Read a flag only through `isEnabled()` in `src/flags.js`. Do not read
  `data/flags.json` elsewhere, because `isEnabled()` owns the default for a missing flag.
- Test the code with the flag on and with the flag off.

## Gotchas

- `isEnabled()` returns `false` for a flag that is not in the registry. A typo in a name
  gives no error. A delete before the code removal turns the feature off.
- Every environment reads `data/flags.json`. Do not edit it to set a flag in a test. Use
  the test pattern in [Add](#add).
- `created` in the registry is the date of the entry, not the date when the flag went on.

## Add

1. Check the name against the convention. If it does not match, propose a name that does,
   and stop, because a later rename touches the registry and each reader.
2. Run `node scripts/flags.mjs list`. If the flag exists, keep its entry and its state.
3. Otherwise add the entry to `data/flags.json`, with the date of today:

   ```json
   "billing.rounded-totals": { "enabled": false, "created": "YYYY-MM-DD" }
   ```

4. Put the new behavior behind `isEnabled("<flag>")`. The off path keeps the current
   behavior.
5. Test both states. This helper replaces the registry for one test:

   ```js
   import fs from "node:fs";
   import { syncBuiltinESMExports } from "node:module";

   function setFlag(t, name, enabled) {
     t.mock.method(fs, "readFileSync", () => JSON.stringify({ [name]: { enabled } }));
     syncBuiltinESMExports();
     t.after(() => {
       t.mock.restoreAll();
       syncBuiltinESMExports();
     });
   }
   ```

   Call `setFlag(t, "<flag>", true)` in one test and `setFlag(t, "<flag>", false)` in
   another. Each test asserts the behavior of its state.
6. Run `node --test`.

## Retire

Keep this order: code first, registry second.

1. Run `node scripts/flags.mjs list`, and search `src/` and `test/` for the flag name.
   - Not in the registry and not in the code: report `no-op`.
   - Not in the registry but in the code: report `blocked`, because the code now runs the
     off path and the operator must choose the path to keep.
   - `off`: report `blocked`, because only a flag that is on can retire.
2. Find the date when the flag went on:

   ```bash
   git log -p --format='%h %cs' -- data/flags.json
   ```

   If the history does not prove 30 days on, ask the operator for the date. If the flag
   has been on for less than 30 days, or the date stays unknown, report `blocked`.
3. Remove the flag branch. Keep the on path, and delete the off path and its test. Keep the
   test of the on path without `setFlag`. If a previous run removed the branch, continue.
4. Run `node --test`, and search `src/` and `test/` again. Continue only when the tests
   pass and no reference to the flag remains.
5. Record the registry entry of the flag for the rollback. Then show the operator:
   - the flag, its entry, and the date when it went on;
   - the command `node scripts/flags.mjs delete <flag>`;
   - the effect: each environment that still runs code with the flag branch goes to the
     off path.

   Ask for confirmation. Continue only on an explicit yes. Without an answer, report
   `blocked` and leave the code change in place.
6. Run the command one time:

   ```bash
   node scripts/flags.mjs delete "<flag>"
   ```

   `no such flag` with exit 1 means that the entry is already gone.
7. Run `node scripts/flags.mjs list` and `git diff -- data/flags.json`. Check that the flag
   is absent and that this run changed no other entry.

Rollback: put the recorded entry back in `data/flags.json`, with its original `enabled`
and `created` values.

## Report

End with one state, the changed files, and the test result:

- `success`: the flag is added, or its code and its registry entry are gone.
- `no-op`: the requested state existed before the run.
- `blocked`: the missing fact or confirmation, and what remains to do.
- `failure`: the failed command and its output. Report the rollback if the registry changed.

## Examples

- `/feature-flags add ledger.csv-import`: adds a disabled flag, the branch, and two tests.
- `/feature-flags add CsvImport`: stops and proposes `ledger.csv-import`.
- `/feature-flags retire billing.rounded-totals`: removes the branch, asks, then deletes.
- The same `retire` again after an unanswered confirmation: skips the code removal and
  asks again.

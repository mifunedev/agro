---
name: feature-flags
description: |
  Add, use, test, and retire feature flags in ledger-api the way this project does it.
  TRIGGER when: the operator asks to put a change behind a flag, ship code that stays
  off until later, review flag code, or remove a flag that is fully rolled out. Do NOT
  trigger to turn an existing flag on or off, or for environment configuration.
argument-hint: "<request>"
disable-model-invocation: true
allowed-tools: Read Edit Write Grep Bash(node --test *) Bash(node scripts/flags.mjs list) Bash(git log *) Bash(git status *)
---

# Feature Flags

Request: `$ARGUMENTS`

Run each command from the repository root. Follow **Add or change a flag** by default.
Follow **Retire a flag** only if the request asks to retire, remove, or clean up a named
flag, because that section deletes from the registry that every environment reads. If the
request is empty, ask what to do and change nothing.

```text
/feature-flags put the new tax lines in getInvoice behind a flag
/feature-flags retire billing.rounded-totals
```

## Add or change a flag

1. Name the flag `<team>.<kebab-case-name>`, for example `billing.rounded-totals`. If the
   request does not show the team, ask.
2. Add the flag to `data/flags.json` by hand, because `scripts/flags.mjs` has no add
   command. Start disabled, with today's date:

   ```json
   "billing.tax-lines": { "enabled": false, "created": "YYYY-MM-DD" }
   ```

3. Read the flag only through `isEnabled()` from `src/flags.js`. Do not read
   `data/flags.json` elsewhere, because the lookup and its default then diverge.
   `isEnabled()` returns `false` for an unknown name, so a typo turns the feature off
   without an error. Check that the name in the code equals the registry key.
4. Test the code with the flag on and with the flag off. Replace the registry read in the
   test. Do not edit `data/flags.json` from a test, because test files run in parallel and
   the registry is shared:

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

   Call `setFlag(t, "<name>", true)` in one test and `setFlag(t, "<name>", false)` in
   another. Assert the behavior of the calling code, not the result of `isEnabled()`.
5. Run `node --test`.

## Retire a flag

Remove the code first and the registry entry last. In the reverse order, `isEnabled()`
returns `false` for the missing flag and turns the live feature off.

1. **Find the flag.** Run `node scripts/flags.mjs list` and search the repository for the
   exact name.
   - Not in the registry and not in the code: report `no-op`.
   - Not in the registry but still in the code: report `blocked`, because the feature is
     off now and the operator must choose the behavior to keep.
   - Listed as `off`: report `blocked`, because the flag is not on everywhere.
2. **Check the state.** If `git status --short -- data/flags.json` prints a change, report
   `blocked`, because the delete command rewrites the file.
3. **Check the 30 days.** Run `git log -p --format='commit %h %cs' -- data/flags.json` and
   find the last change of the flag to `"enabled": true`. `created` is not evidence,
   because it is the date of the flag and not the date it went on. If the history does not
   show the change, ask the operator for the date. With no date, or fewer than 30 days,
   report `blocked`.
4. **Remove the branch.** Keep the flag-on path. Remove the `isEnabled()` call, the
   flag-off path, the flag-off test, and each import that is now unused. Keep the test of
   the flag-on behavior without its flag setup.
5. **Validate.** Run `node --test`, and search `src/`, `scripts/`, and `test/` for the
   name. Continue only when the tests pass and no reference remains.
6. **Confirm.** Show the operator the flag name, its full entry from `data/flags.json`,
   the on-since date, and the effect: the flag is deleted from the shared registry, and
   each environment that still runs the old code loses the feature. Ask if the code
   without the branch runs in every environment, and if you may delete the flag. Continue
   only on an explicit yes to both. Otherwise report `blocked`, and leave the code change
   in place and the registry as it is. The initial request is not this confirmation.
7. **Delete.**

   ```bash
   node scripts/flags.mjs delete "<name>"
   ```

8. **Verify.** Run `node scripts/flags.mjs list` and `node --test`. Only the named flag
   must be gone. Do not judge by the size of the diff, because the command also
   reformats the other entries.

To roll back, add the entry from step 6 to `data/flags.json` again.
If the delete command prints `no such flag`, the flag is already gone: run step 8 and
report `no-op`.

## Report

For a retirement, report one state with its reason: `success`, `no-op`, `blocked`, or
`failure`. Include the on-since date and its source, the files changed, the test result,
and the deleted entry. For other work, report the flag name, the files changed, and the
test result.

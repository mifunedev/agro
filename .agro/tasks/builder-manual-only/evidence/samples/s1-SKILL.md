---
name: feature-flags
description: |
  Apply this project's feature-flag conventions: how to name, add, read, test, and
  retire a flag. TRIGGER when: adding, renaming, reading, reviewing, or testing a
  flag; putting new behavior behind a switch, shipping it dark, or rolling it out
  gradually; editing data/flags.json or code that calls isEnabled(); or removing a
  flag or the old code path after a full rollout. Use it even if the user says
  "toggle", "switch", or "turn it on later" and never says "flag". Do NOT trigger
  for command-line flags, environment variables, or per-customer settings.
allowed-tools: Read Grep Edit Bash(node scripts/flags.mjs list) Bash(node --test *)
---

# Feature flags

Run each command from the repository root. `docs/feature-flags.md` has the background.

## Rules

- **Never run `node scripts/flags.mjs delete` outside [Retire a flag](#retire-a-flag).**
  Every environment reads the registry, and the script deletes without a prompt.
- Name a flag `<team>.<kebab-case-name>`, for example `billing.rounded-totals`.
- Start a new flag disabled. The script has no `add` verb, so edit `data/flags.json`:

  ```json
  "billing.late-fees": { "enabled": false, "created": "<today, YYYY-MM-DD>" }
  ```

- Read a flag only through `isEnabled()` in `src/flags.js`. Do not read
  `data/flags.json` from other code, because `isEnabled()` owns the default for a
  missing flag.
- Test the flagged code with the flag on and with the flag off.

## Gotchas

- `isEnabled()` returns `false` for an unknown name. A misspelled name raises no error,
  and a deleted flag turns its code path **off**.
- `created` is the date of the registry entry, not the date when the flag was turned on.
- Do not change `data/flags.json` in a test, because it is the live registry and test
  files run in parallel. Replace the file read, as this example does:

```js
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { getInvoice } from "../src/invoices.js";

function setFlag(t, name, enabled) {
  const read = t.mock.method(fs, "readFileSync", () => JSON.stringify({ [name]: { enabled } }));
  syncBuiltinESMExports();
  t.after(() => {
    read.mock.restore();
    syncBuiltinESMExports();
  });
}

for (const [enabled, total] of [[true, 11], [false, 10.6]]) {
  test(`billing.rounded-totals ${enabled ? "on" : "off"}`, (t) => {
    setFlag(t, "billing.rounded-totals", enabled);
    let body;
    const res = { writeHead() {}, end: (text) => (body = JSON.parse(text)) };
    getInvoice({ params: { id: "1" } }, res, new Map([["1", { total: 10.6 }]]));
    assert.equal(body.total, total);
  });
}
```

## Retire a flag

Start only when the user asks to retire a named flag. If you notice an old flag during
other work, mention it and continue that work.

The order matters: if the flag is deleted while deployed code still reads it, that code
falls back to the old behavior in every environment.

1. **Check eligibility.** Run `node scripts/flags.mjs list` and
   `git log -p --date=short -- data/flags.json`. The flag must be on now and must have
   been on for the last 30 days. If the flag is off, or the history does not prove the
   30 days, stop and ask the user.
   If the flag is not in the registry, make no deletion: report NO-OP if `src/` and
   `test/` do not name it, and otherwise ask which code path to keep.
2. **Remove the branch.** Run `grep -rnF '<name>' src test scripts docs`. In the code,
   keep the "on" path and remove the "off" path, the `isEnabled()` call, and an unused
   import. In the tests, keep the "on" assertions without the flag setup. Run
   `node --test`.
3. **Wait for the deployment.** Report the code change and stop. Continue only when the
   user says that the code without the branch runs in every environment.
4. **Check before the deletion.** `grep -rnF '<name>' src test scripts` must find nothing.
   `git status --short data/flags.json` must print nothing, so that the diff shows only
   the deletion.
5. **Confirm.** Show the exact name and its complete entry from `data/flags.json`, and ask
   the user to approve the deletion. The original request to retire the flag is not this
   approval. Without a clear yes, or with no user to answer, stop and report BLOCKED.
6. **Delete.** Run `node scripts/flags.mjs delete '<name>'` for that one flag.
7. **Verify.** `node scripts/flags.mjs list` must show every other flag unchanged and not
   show the deleted flag. `node --test` must pass. The script also reformats the whole
   file, so whitespace changes in the diff are normal. If a check fails, put the entry
   from step 5 back into `data/flags.json` and run the list again.

End with one result: RETIRED, NO-OP, WAITING FOR DEPLOYMENT, BLOCKED (say what is
missing), or FAILED (say which check failed and whether you put the entry back).

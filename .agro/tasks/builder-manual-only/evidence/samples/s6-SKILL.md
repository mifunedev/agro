---
name: api-errors
description: |
  Apply the ledger-api convention for error responses: one sender, one table of codes,
  and a fixed status for each kind of failure.
  TRIGGER when: adding, changing, or reviewing a request handler in src/ that can fail,
  reject input, or refuse an operation; choosing an HTTP status or an error code; or
  testing or documenting an error response. Also use it when the task only says what must
  happen when a record is missing, a value is bad, or the current state forbids an action.
  Do NOT trigger for errors that never reach an HTTP client, such as the output or exit
  code of an operator script, for feature-flag work, or for a crash that needs debugging.
allowed-tools: Read Bash(node scripts/errors.mjs)
---

# API Errors

Send every error response through `sendError(res, code, details)` in `src/errors.js`. Do
not write an error status or body in a handler, because every error body must have the same shape.

## Choose the code

1. List the existing codes from the project root:

   ```bash
   node scripts/errors.mjs
   ```

2. If a code already names the same resource and the same failure, reuse it.
3. Otherwise, choose the status:

   | Failure | Status |
   |---------|--------|
   | The resource does not exist | 404 |
   | The input is valid, but the current state of the resource forbids the action | 409 |
   | The input is invalid | 422 |

   If no row fits, ask the operator for the status, because the convention defines only
   these three.
4. Add the code to `ERRORS` in `src/errors.js`. Write it in `snake_case` and start it with
   the resource: `invoice_locked`, not `locked` or `INVOICE_LOCKED`.

## Send the error

To refuse a second payment of an invoice, add the entry:

```js
invoice_already_paid: { status: 409, message: "Invoice is already paid" },
```

Then send it from the handler:

```js
if (invoice.paid) return sendError(res, "invoice_already_paid", { id: invoice.id });
```

- Write `return sendError(...)`, because `sendError()` ends the response but does not stop
  the handler.
- Add the code to `ERRORS` before you use it, because `sendError()` throws a `TypeError`
  for an unknown code and the client gets no error body.
- Put values from the request in `details`, because `message` is fixed for each code.

Read `docs/errors.md` if you test or document the response body.

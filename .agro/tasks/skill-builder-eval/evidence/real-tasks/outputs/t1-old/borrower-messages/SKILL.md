---
name: borrower-messages
description: |
  Apply the Loan Desk convention for borrower messages: one source, `message()`, and
  one voice. TRIGGER when: adding, changing, or reviewing any text that a borrower
  sees, such as a reminder, a notice, or an error, or code that builds such text in a
  string. Do NOT trigger for release notes, output for the staff, or the computation
  of a late fee.
allowed-tools: Read Grep Bash(node scripts/messages.mjs list *) Bash(node --test *)
---

# Borrower Messages

1. Run `node scripts/messages.mjs list` before you write a message. If a message already
   says what happened, use its key. Do not add a second wording for the same event.
2. Keep the text in `MESSAGES` in `src/messages.mjs` and get it with
   `message(key, values)`. Do not write borrower text in another file, because separate
   texts stop sounding like one person. If you find such text in code you are changing,
   move it to `MESSAGES`.
3. Name the key `<area>.<what-happened>`, for example `reservation.expired`. The areas
   are `loan`, `reservation`, and `fee`.
4. Write the first sentence to say what happened. Write the second to say what the
   borrower can do next.
5. Do not blame the borrower. Make the item, the date, or the fee the subject, not the
   borrower's mistake.
6. Put each value in braces, for example `{item}`, and pass every value in the call.
   `message()` throws an error for an unknown key or a missing value.
7. Run `node --test` after the change.

Read `docs/messages.md` for the background.

## Example

A borrower returns a drill with a part missing, and no key in the list covers it.

Wrong, because the text is in the calling code, blames the borrower, and gives no next
step:

```js
const text = `You lost a part of ${item}.`;
```

Right, with the text in `src/messages.mjs`:

```js
"loan.part-missing": "{item} came back without {part}. You can bring the part to any branch.",
```

The calling code then uses the key:

```js
message("loan.part-missing", { item: "Drill", part: "the chuck key" });
```

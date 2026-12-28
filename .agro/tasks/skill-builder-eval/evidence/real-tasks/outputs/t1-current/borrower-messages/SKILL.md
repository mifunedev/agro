---
name: borrower-messages
description: |
  Apply the Loan Desk convention for text that a borrower reads: one source in
  `src/messages.mjs`, one key format, and one voice. TRIGGER when: adding, rewording,
  or reviewing anything the software tells a borrower, such as a reminder, a
  confirmation, a notice, or an explanation of a refusal, or when a feature must let a
  borrower know that something happened, even if nobody says "message". Do NOT trigger
  for the amount of a late fee (use late-fees), for release notes, or for output and
  errors that only staff or developers see.
allowed-tools: Read Grep Bash(node scripts/messages.mjs list *) Bash(node --test *)
---

# Borrower Messages

Get every text that a borrower sees from `message(key, values)` in `src/messages.mjs`.
Do not write the text at the place that shows it, because separate texts sound like
separate people.

1. Run `node scripts/messages.mjs list` before you write a message. If a key already
   covers the event, use that key.
2. Otherwise add an entry to `MESSAGES` with the key `<area>.<what-happened>`, for
   example `reservation.expired`. The areas are `loan`, `reservation`, and `fee`. If none
   fits, ask the operator before you add an area.
3. Write two sentences in the voice of the listed messages:
   - The first says what happened.
   - The second says what the borrower can do next. Offer only an action that the desk
     supports. If you do not know one, ask the operator.
4. Do not blame the borrower. Make the item, the hold, or the fee the subject of a
   problem, not "you".
5. Put each changing value in braces, for example `{item}`, and pass all of them in the
   call. `message()` throws an error for a missing value.
6. Run `node scripts/messages.mjs list <area>` and read the new text next to its
   neighbors. Then run `node --test`.

If the code that you change already holds a borrower text, move that text to `MESSAGES`
by the same steps. Report other such texts that you find, and leave them in place.

Read `docs/messages.md` if you need the background of a rule.

## Example

A borrower returns a tool with a missing part.

Wrong, because the text is in the calling code, blames the borrower, and gives no next
step:

```js
return `You lost a part of ${item}!`;
```

Right:

```js
// src/messages.mjs, in MESSAGES
"loan.part-missing": "{item} came back without its {part}. You can bring the part to any branch.",

// the calling code
return message("loan.part-missing", { item, part });
```

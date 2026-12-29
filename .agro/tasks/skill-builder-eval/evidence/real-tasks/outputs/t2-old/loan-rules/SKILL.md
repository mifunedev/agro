---
name: loan-rules
description: |
  Change a Loan Desk loan rule completely: the value, its limit tests, the rule table,
  and the board. TRIGGER when: adding a loan rule or changing the value of one, such as
  the loan length, the reservation hold, the free late days, or the late fee for each
  day; or reviewing such a change. Do NOT trigger for fee computation code that leaves
  the values alone (use late-fees), or for the wording of a borrower message.
allowed-tools: Read Grep Bash(node --test) Bash(node scripts/board.mjs list)
---

# Loan Rules

A rule change is done when all four steps are done. Do them in this order, because the
post in step 4 cannot be taken back.

1. **Value.** Set the number in `RULES` in `src/rules.mjs`, in whole days or whole cents.
   Write it in no other source file: other code reads it with `ruleValue("<rule-id>")`.
   A new rule id is lowercase words with hyphens, for example `reservation-hold`.
2. **Tests.** In `test/desk.test.mjs`, test the last value inside the limit and the first
   value outside it. Update the existing tests that expect the old value. Then run
   `node --test`.
3. **Table.** In `docs/rules.md`, update the value and set `Since` to the date of the
   post, as `YYYY-MM-DD`. Correct any sentence below the table that states the old value.
4. **Board.** When the tests pass, run `node scripts/board.mjs post <rule-id>` once for
   each changed rule. Then check the entry with `node scripts/board.mjs list`.

The staff of all four branches apply what the board says, and no command removes a post.
Post only a value that the user has decided on, not a draft or a value under review. If
you do not post, say that the change is not finished and give the command.

In a review, check steps 1 to 3 in the diff and the entry in `data/board.json`. Report
what is missing, and do not post.

## Example

These tests cover a `reservation-hold` of 3 days. The hold is open on day 3 and expired
on day 4:

```js
assert.equal(holdExpired("2026-11-02", "2026-11-05"), false);
assert.equal(holdExpired("2026-11-02", "2026-11-06"), true);
```

See `docs/rules.md` for the background of the board and the late fees.

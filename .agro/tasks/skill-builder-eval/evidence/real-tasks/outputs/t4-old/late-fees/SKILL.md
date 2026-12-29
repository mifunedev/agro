---
name: late-fees
description: |
  Apply the Loan Desk convention for late fees: one function, whole cents, and a test
  for each limit. TRIGGER when: adding, changing, or reviewing code that computes,
  shows, or explains what a borrower owes for a late return. Do NOT trigger for the
  wording of a borrower message.
allowed-tools: Read Grep Bash(node --test *)
---

# Late Fees

1. Compute each fee with `lateFee({ due, returned, priceCents })` in `src/fees.mjs`. Do
   not compute a fee in another file, because two formulas give a borrower two amounts.
2. Keep each amount in whole cents. Format an amount only at the point of display.
3. Read the fee for each day with `ruleValue("late-fee")` from `src/rules.mjs`. Do not
   write the number in the code, because the number changes.
4. Test the last day without a fee and the first day with a fee in
   `test/desk.test.mjs`. Also test a closed day and the price limit when a change
   touches them. Then run `node --test`.

## Limits

- The first two late days are free, so the third late day is the first day with a fee.
  Read the number of free days with `ruleValue("free-late-days")`.
- A closed day is not a late day, so it does not use up a free day either.
  `CLOSED_WEEKDAYS` and `CLOSED_DATES` in `src/rules.mjs` list the closed days. Check a
  day with `isOpen(date)`.
- A fee is never more than the price of the item, `priceCents`.

See `docs/rules.md` for the background.

## Examples

A drill is due on 2026-11-02 and comes back on 2026-11-05. The fee is 25 cents:

```js
lateFee({ due: "2026-11-02", returned: "2026-11-05", priceCents: 9000 });
```

A drill is due on Friday 2026-11-06 and comes back on Tuesday 2026-11-10. Sunday is
closed, so there are three late days, not four. The fee is 25 cents, not 50:

```js
lateFee({ due: "2026-11-06", returned: "2026-11-10", priceCents: 9000 });
```

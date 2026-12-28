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
4. Test the last day without a fee, the first day with a fee, a late period that
   includes a closed day, and a fee that reaches the price of the item in
   `test/desk.test.mjs`. Then run `node --test`.

## What people get wrong

- **The first two late days are free.** The third late day is the first day with a fee,
  and the fee covers only the days after the free ones. Read the number of free days with
  `ruleValue("free-late-days")`.
- **A closed day is not a late day.** It costs nothing and does not use up a free day. Do
  not subtract the two dates. Count the days for which `isOpen(date)` is true, as
  `lateDays()` in `src/fees.mjs` does. `CLOSED_WEEKDAYS` and `CLOSED_DATES` in
  `src/rules.mjs` list the closed days.
- **A fee is never more than the price of the item.** Always pass the real `priceCents`,
  because `lateFee()` uses it as the limit.

## Examples

A drill is due on 2026-11-02 and comes back on 2026-11-05. The fee is 25 cents:

```js
lateFee({ due: "2026-11-02", returned: "2026-11-05", priceCents: 9000 });
```

A saw is due on Friday 2026-11-06 and comes back on Tuesday 2026-11-10. The Sunday is
closed, so there are three late days, not four. The fee is 25 cents:

```js
lateFee({ due: "2026-11-06", returned: "2026-11-10", priceCents: 9000 });
```

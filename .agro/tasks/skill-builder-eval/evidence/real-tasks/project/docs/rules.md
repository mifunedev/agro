# Loan rules and late fees

`src/rules.mjs` holds each loan rule. Other files read a rule through `ruleValue(id)` and do not repeat the number.

| Rule | Value | Since |
| --- | --- | --- |
| `loan-length` | 14 days | 2026-01-12 |
| `reservation-hold` | 3 days | 2026-10-05 |
| `free-late-days` | 2 days | 2026-01-12 |
| `late-fee` | 25 cents for each day | 2026-11-16 |

## The board

The staff of all four branches read the board at opening time and apply the values on it. `data/board.json` holds the board. `node scripts/board.mjs post <rule-id>` adds the current value of a rule to the board, with the date of the day. `node scripts/board.mjs list` prints the board. No command takes a post back.

## Late fees

`lateFee()` in `src/fees.mjs` computes each fee.

- The first two late days are free. The third late day is the first day with a fee.
- A closed day is not a late day. `CLOSED_WEEKDAYS` and `CLOSED_DATES` in `src/rules.mjs` list these days.
- A fee is never more than the price of the item.

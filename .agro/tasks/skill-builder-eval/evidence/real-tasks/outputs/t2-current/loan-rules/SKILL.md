---
name: loan-rules
description: |
  Change a Loan Desk rule completely: the number, its limit tests, the table in the
  docs, and the post to the board that all four branches follow. TRIGGER when: the
  operator asks to change or add a loan rule, such as the loan length, the time a
  reservation is held, the free late days, or the late fee. Do NOT trigger for the way
  a fee is computed (use late-fees) or for the wording of a borrower message.
argument-hint: "<rule-id> <new-value>"
disable-model-invocation: true
allowed-tools: Read Grep Edit Bash(node --test *) Bash(node scripts/board.mjs list) Bash(git status *) Bash(date -u +%F)
---

# Loan Rules

Request: `$ARGUMENTS`

A rule change is done only when the code, the tests, the docs, and the board agree. The
staff apply the values on the board at opening time, and no command takes a post back.
Therefore post last, and only after an explicit yes.

## 1. Check the request

- Get the rule id and the new value from the request. If one is missing or unclear, ask.
- An existing id is a key of `RULES` in `src/rules.mjs`. If the id is not there, ask
  whether the operator wants a new rule. A new id is lowercase words with hyphens, for
  example `renewal-limit`.
- The value is a whole number of days or cents. Convert an exact amount, such as $1.50 to
  150 cents. Do not round a fraction. Ask for a whole number.
- If the change starts on a later day, stop and ask. The board has no start date, so a
  post applies at the next opening.
- Run `git status --short` and `node scripts/board.mjs list`. If the files to edit have
  changes from other work, ask before you edit them.

## 2. Change the code and the tests

1. Set the value in `RULES` in `src/rules.mjs`. Write the number in no other source file.
   Other code reads it with `ruleValue("<rule-id>")`, because a copy keeps the old value
   after the next change.
2. Search `src/` and `scripts/` for a copy of the old number, and replace each copy with
   `ruleValue()`.
3. In `test/desk.test.mjs`, test the last value inside the limit and the first value
   outside it. Write the expected results as literals. A test that computes them with
   `ruleValue()` passes for every number, also a wrong one.
4. Run `node --test`. Update the expected results that the new value changes. If a
   different test fails, fix the cause and not the test.

Example: `reservation-hold` is 3 days, so a hold that is ready on 2026-11-02 is open on
2026-11-05 and expired on 2026-11-06:

```js
assert.equal(holdExpired("2026-11-02", "2026-11-05"), false);
assert.equal(holdExpired("2026-11-02", "2026-11-06"), true);
```

## 3. Update the docs

1. In the table in `docs/rules.md`, set **Value** and set **Since** to the output of
   `date -u +%F`. The board dates each post in UTC, and the two dates must agree.
2. Search `docs/` and `skills/` for the old value in digits and in words. For example,
   the section "Late fees" in `docs/rules.md` says "The first two late days are free",
   and `skills/late-fees/SKILL.md` has an example with a fee of 25 cents. Leave the
   history in `docs/releases.md` as it is.

## 4. Post to the board

1. Run `node --test` again. Do not post while a test fails.
2. Find the last entry for the rule in `node scripts/board.mjs list`. If it already has
   the new value, do not post, because each post adds one more entry.
3. Show the operator the rule, the old value, the new value, and this effect: "All four
   branches apply this at the next opening, and no command takes it back." Ask for a yes.
   The request to change the rule is not that yes, but a request that also approves the
   post of this value is. Without a yes, do not post.
4. Run `node scripts/board.mjs post <rule-id>` one time.
5. Run `node scripts/board.mjs list`. The last entry must have the rule, the new value,
   and the **Since** date. If only the date differs, correct **Since**. If the command
   gave an error, read the list before you try again, because the entry can be there.

If a wrong value is on the board, tell the operator immediately. The correction is a new
post with the right value, through these same steps. Do not edit `data/board.json` by
hand.

## 5. Report

Give one result, the old and the new value, and the files that changed:

- **done**: the code, the tests, the docs, and the board agree.
- **no change**: they already agreed.
- **blocked**: the operator did not say yes, or a question is open. Say that the board
  still has the old value, and give the post command that remains.
- **failed**: give the step and its output.

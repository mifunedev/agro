# Borrower messages

A borrower reads our messages on a phone, often in a hurry. All messages must sound like one person wrote them.

- `src/messages.mjs` holds the text of each message. The code gets the text through `message(key, values)`.
- A key has the form `<area>.<what-happened>`. The areas are `loan`, `reservation`, and `fee`.
- The first sentence says what happened. The second sentence says what the borrower can do next.
- A message does not blame the borrower. Write "The drill was due on 2 May", not "You forgot the drill".
- A value goes in braces, for example `{item}`. `message()` throws an error for a missing value.

`node scripts/messages.mjs list [area]` prints each key and its text.

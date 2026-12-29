# Release notes

A release note tells borrowers what is new. The screens in all four branches show each note from the feed, `data/feed.json`, one minute after the publish command.

- A note is `notes/<version>.md`. A note has one to five list items, and each item starts with `- `.
- An item names a change that a borrower can see. Leave out internal work.
- `node scripts/notes.mjs last` prints the last version in the feed.
- `node scripts/notes.mjs check <version>` checks the form of a note.
- `node scripts/notes.mjs publish <version>` sends the note to the feed. The command refuses a version that the feed already has.

## Changes

### 1.4.0

- Late fees do not count closed days.
- The reservation message names the branch.
- The rule table moved from `src/fees.mjs` to `src/rules.mjs`.

### 1.3.0

- A borrower can collect a reserved tool at any branch.
- The reminder names the due date.

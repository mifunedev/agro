---
name: release-note
description: |
  Write the release note for borrowers and publish it to the screens in all four
  branches. TRIGGER when: the user asks to write, send, or publish the release note.
  Do NOT trigger for the wording of a borrower message or for a change to
  `scripts/notes.mjs`.
disable-model-invocation: true
allowed-tools: Read Bash(node scripts/notes.mjs last) Bash(node scripts/notes.mjs check *)
---

# Release Note

Run each command from the repository root. `docs/releases.md` has the background.

1. Run `node scripts/notes.mjs last` to get the last published version.
2. In `docs/releases.md`, take the changes of each version above that one. `<version>` is
   the newest of them, and one note covers them all. If there is no newer version, report
   that nothing is due and stop.
3. Write `notes/<version>.md`: one to five lines, each starting with `- `, and nothing
   else. If the file is already there, someone started this note: revise it, do not start
   over.
   - Keep only what a borrower can see or do. If nothing is left, stop and tell the user.
   - Say what is different for the borrower, as "you", without file names or internal
     terms.
   - With more than five changes, keep the ones that affect the most borrowers.
4. Run `node scripts/notes.mjs check <version>`. No output and exit code 0 mean that the
   form is right. The command does not judge the wording, so read each line once more as a
   borrower who knows nothing about the software.
5. Run `node scripts/notes.mjs publish <version>`. The note is on the screens one minute
   later, and no command takes it back.
6. Run `node scripts/notes.mjs last` again. It must print `<version>`. Report the version,
   the text of the note, and any borrower-visible change that you left out.

A version goes out once. If `publish` says `already published`, stop and report it. Do not
edit `data/feed.json` or change the version number to get past the refusal.

## Example

From the changes of 1.3.0 to its note:

| `docs/releases.md` | `notes/1.3.0.md` |
| --- | --- |
| A borrower can collect a reserved tool at any branch. | `- You can now collect a reserved tool at any branch.` |
| The reminder names the due date. | `- Reminders now name the day that a tool is due.` |

A line such as "The rule table moved to `src/rules.mjs`" is internal work and stays out.

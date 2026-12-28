---
name: release-note
description: |
  Write the Loan Desk release note for borrowers and publish it to all four branches.
  TRIGGER when: the operator asks to get the release note out, or to tell borrowers what
  is new since the last version. Do NOT trigger for the wording of a reminder or a
  reservation message, or to add a change to docs/releases.md.
disable-model-invocation: true
allowed-tools: Read Edit(notes/*) Bash(node scripts/notes.mjs last) Bash(node scripts/notes.mjs check *)
---

# Release Note

Publish one note for the newest version. The screens in all four branches show the note
one minute after the publish command. There is no command to change or withdraw it, and a
version never goes out twice, so a mistake stays visible. Run each command from the
repository root.

1. Run `node scripts/notes.mjs last`. It prints the version that went out last. If the
   command fails, stop and report `blocked`.
2. Read `## Changes` in `docs/releases.md`. Take every version newer than the last one.
   The newest of them is `<version>`.
   - If there is no newer version, report `no-op` and stop.
   - If the last version is not in the file, report `blocked`, because the start of the
     changes is then unknown.
3. Write `notes/<version>.md`. If the file exists, an earlier run did not publish it: read
   it and correct it, because it can hold the operator's wording.
   - Write one to five lines. Start each line with `- `. Add no heading.
   - Cover all the versions from step 2 in this one note.
   - Keep only what a borrower can see or do. Leave out internal work, such as moved code.
   - Say what changes for the borrower, in everyday words. Use no file name and no code
     term. Do not add a detail that `docs/releases.md` does not state.
   - With more than five visible changes, join related ones first. Then drop the least
     useful, and name each dropped change in step 5.
   - If no change is visible to a borrower, write no note and report `blocked`.
4. Run `node scripts/notes.mjs check <version>`. Fix each problem that it prints and run it
   again until it exits 0. The command checks only the form, so also compare each line with
   `docs/releases.md`.
5. Show the operator the version, the full text of the note, and the changes that you left
   out. Ask whether to publish to all four branches. Continue only on an explicit yes to
   this text. Without a yes, keep the note and report `blocked`.
6. Run `node scripts/notes.mjs publish <version>` one time.
   - If it prints `<version> is already published`, report `no-op`. Do not edit
     `data/feed.json` and do not pick another version number to get past the refusal,
     because borrowers then see the same news twice.
   - On any other error, report `failed` with the output.
7. Run `node scripts/notes.mjs last`. It must print `<version>`. If it does not, report
   `failed` and do not publish again.
8. Report `published`, `no-op`, `blocked`, or `failed`, with the version and the reason.
   After `published`, name `notes/<version>.md` and `data/feed.json` as changed files. Do
   not commit them unless the operator asks.

## Example

`docs/releases.md` says:

```markdown
- The reservation message names the branch.
- The rule table moved from `src/fees.mjs` to `src/rules.mjs`.
```

The note says:

```markdown
- Your reservation message now tells you which branch has your tool.
```

The second change is internal, so the note leaves it out.

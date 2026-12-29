# Reviewer brief: side-effect classification of the changed skills

Repository: the execution directory in your assignment, branch task/1886-skill-side-effect-audit.
Execution location: sandbox. Call the human "operator".

## Rule

Read `.agro/skills/skill-builder/SKILL.md` § Side-effect rule and protocol step 2, last item,
plus `.agro/skills/skill-builder/references/side-effects.md`. The section holds four rulings and
one named exception. Apply the text as it stands. Do not weigh the value of automatic loading,
apart from what the rule itself says.

## Work for each skill in your list

1. Read the whole `.agro/skills/<name>/SKILL.md`. Read the bundled references and scripts that
   its procedure tells the agent to load or run, as far as necessary to find side effects.
2. Classify by what the procedure tells the agent to do, not by the name or the description.
   A command shown only as an example of what not to do, or as a fact, is not a step.
3. List each side-effect step (at most 5, the clearest first) with an exact `path:line` and a
   short verbatim quote. Verify each line number with `grep -n` or `sed -n`.
4. Separate direct effects from effects that the call to another skill reaches.
5. Classify: `side effect` or `none`. Always choose one.
6. State the present mode: `flagged` or `automatic`.
7. State the verdict: `conforms`, `exception` (named in the rule), `deferred` (listed as deferred
   in `.agro/tasks/skill-side-effect-audit/gate.md`), or `violates`. Decide the classification
   before you read `gate.md`.
8. For a split or a flagged skill: name each place in tracked skills, docs, hooks, scripts, or
   `AGENTS.md` that tells an agent to start a flagged skill or to do its steps by a file link.
   Report also a procedure step that the split lost. Compare with
   `git show 207934a3:.agro/skills/<source>/SKILL.md`.
9. State `ambiguity`: `none`, or the exact phrase that admits two readings that change the result.
10. For `none`, name the closest candidate step with its `path:line` and the reason for `none`.

## Output

Write only `classifications.md` in the output directory of your assignment: one `## <name>`
section per skill with the fields above. Return a compact table: name, classification, mode,
verdict, best citation, ambiguity. Then list each defect that you found, with `path:line`.
Do not read the output of another reviewer, `audit.md`, or the `r1a`, `r1b`, `r2a`, `r2b` folders.

## Boundaries

- Read only, except for files in your own output directory. Edit no skill. Make no commit, push,
  issue, or PR. Never write prd.json.
- Do not read another reviewer's directory, or `.agro/tasks/` outside your own directory
  except this brief and `gate.md`. Independence is the point.
- Read files; do not run the skills or their scripts. Start no tests, stress runs, or
  background processes. The PID limit is shared. Do not spawn agents.
- Send no Herdr message to the supervisor. Do not use direct sends, `/escalate`,
  `/escalate --supervisor`, `AGRO_SUPERVISOR_PANE`, other inherited destinations, Slack, or
  relays. Report only in your final output.
- Do not route around a guard. Do not encode, split, pipe, or relocate text, commands, or
  secret reads to get past a hook. This covers scripts on stdin, temporary script files,
  another tool, base64, and a trimmed rerun. Use only the remedy that the guard names, or
  report BLOCKED and stop.
- Read no secret, env file, or credential.

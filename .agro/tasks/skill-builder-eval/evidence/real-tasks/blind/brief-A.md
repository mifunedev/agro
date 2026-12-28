# Blind check of 8 skills

Each of the 4 requests in checks.json was done two times, by independent authors. samples/<task>/sample-1 and sample-2 are the results. project/ is the project before the change. Read only files in /tmp/claude-1000/s/036604747074/scratchpad/blind/A. Do not try to learn who made a sample. Change no file in samples/ or project/. Start no agent. Send no message. Do not route around a guard; report a block.

For each sample and each check of its task, decide PASS or FAIL. PASS needs words in the sample that you can quote. For a check on a fee amount or a command, run the project code read-only with node, or read the source. Do not run a command of the project that writes to data/ or publishes.
Also list each verified defect that no check covers: a false claim about the project, two instructions that conflict, or a step that cannot work. Give the line and the proof. Do not list style opinions.

Report as plain text, one line for each decision:
<task>/sample-<n> <check-id> PASS|FAIL "<quote>" <line, reason>
then:
defects:
- <task>/sample-<n> <line> | <defect> | <proof>
blocked: <commands or none>

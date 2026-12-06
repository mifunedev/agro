# Mock

The Mock part follows the Design part. The Mock part shows what the user sees
after the change, with one mock screen for each story that changes visible
output. Visible output includes a screen, a CLI output, and a terminal output.

## Inputs

- The Scope part: the stories and the decisions.
- The Design part: the stages, the diagram nodes, and the states, when the page has a Design part.
- The files that each story changes, from `prd.md`.

## Method

1. List each mock screen in a table with the columns Screen, Route, and Files. Give each screen an ID such as `M1`.
2. Label each mock screen as a proposal. Put a `PROPOSAL` label in the head of each screen.
3. Name each file in the scope of the screen. Mark each file as new or as an edit.
4. Mark each value that the operator has not decided as open. Link the open value to its decision in the Scope part.
5. Write each screen with the styles of the target product, so that the screen looks like the product after the change.
6. When a decision has options, show the recommended option first. Show each alternative under its own label.
7. Name, on each mock screen, the component or the state of the Design part that the screen realizes, for example `Realizes: <component>` or `Realizes: <state>`. Use the node name of the Design diagram or the state name of the state table.

### Mock form for a change with no user interface

A change with no user interface still gets a mock. Use one of these forms:

- A terminal transcript: each command, its output, and its exit code, for example `echo $?` after the command.
- A CLI output, for example the `--help` text before and after the change.
- A config diff, for example the new keys in `config.yaml`.
- A before and after table of the execution model.

The exemplars are in ryaneggz/pages at commit
`f61359451389f15a9b9ff7fcc90a44aa57a64fbe`. `pe-incubator/index.html` labels
each website screen `PROPOSAL` and lists the files of each screen.
`agro-retire-agro-run/index.html` shows terminal transcripts for each option.
`agro-console-agro-boot-install/index.html` shows a config diff and a boot
timeline.

### Omission rule

Omit the Mock tab only when no story changes any visible output, CLI or
terminal output included. A change with no user interface that changes a CLI
output or a terminal output gets a Mock tab. The Scope part names the omitted
Mock part and the reason for the omission.

## Output

- A screen table with the ID, the route, and the files of each screen.
- One mock screen for each story that changes visible output, CLI or terminal output included.
- A `PROPOSAL` label and a file list on each mock screen.
- The component or the state that each mock screen realizes.

## Completion check

- Each mock screen has a `PROPOSAL` label.
- Each mock screen names each file in its scope.
- Each mock screen names the component or the state that the screen realizes.
- Each open value links to its decision in the Scope part.
- If the page has no Mock tab, no story changes any visible output, CLI or terminal output included. The Scope part names the Mock part and the reason.

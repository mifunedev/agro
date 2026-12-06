# Design

The Design part follows the Evidence part. The Design part shows the selected
approach as one diagram, a contract table, a state table, and one text block for
each stage. The Design part maps each story to a node and to a stage.

## Inputs

- The Scope part: the findings, the decisions, and the stories.
- The Evidence part: the root cause of each defect, when the page has an Evidence part.
- `.agro/tasks/<slug>/prd.md`: the selected approach, the Architectural Decisions, and the story IDs.

## Method

1. Name the selected approach. If the Scope part lists options, name the selected option in the heading, for example `Design (option A)`.
2. Split the approach into stages or components. For a process, write each stage in execution order. For a system, write each component and its boundary.
3. Draw one diagram as an inline `<svg>`. For a system, draw a component diagram with one lane for each host or boundary. For a lifecycle, draw a state machine.
4. Give each diagram node four values: its input, its output, its failure path, and its story IDs. Put the four values of each node in one script constant, for example `DESIGN`. When the reader selects a node, the page shows the four values in a detail panel.
5. Make each node focusable, and let the reader select a node with a click, the Enter key, or the Space key.
6. Write one contract table for each API, configuration key, or schema that the change adds or changes. Each row names the endpoint, the key, or the field, its purpose, and its exact contract.
7. Write one state table with the columns State, Transition, On failure, and Stories. Write one row for each state of the diagram.
8. Write one text block for each stage, in execution order. Give each block the ID `stage-N`, for example `stage-1`. The Kanban cards link to these IDs.
9. In each text block, state who acts, what the stage takes as input, and what the stage produces.
10. Map each story to one stage. Write the story ID of `prd.md`, for example `US-001`, on the stage and on the node.
11. Write each policy, schema, or exact constraint as a literal value, for example a config key and its valid range.
12. Write each failure path. State what each stage does when the stage fails.
13. Label each name or split that the operator has not approved as a proposal. Put a `PROPOSAL` label in the head of the stage.

### Diagram layout

The template diagram holds 2 lanes, with at most 2 nodes in each lane. The
`viewBox` of the template is `0 0 720 220`. The template script places each node
from its `lane` value and from its order in `DESIGN.nodes`.

1. If the diagram needs more than 2 lanes, widen the `viewBox`. Add one lane `<rect>` and one `lane-label` for each new lane.
2. If a lane needs more than 2 nodes, heighten the `viewBox`. Make each lane `<rect>` taller, so that each node stays inside its lane.
3. Open the page in a browser.
4. Confirm that each node is visible inside the SVG.

The script draws an edge from left to right across lanes, and from top to
bottom in a lane. Give each lane the index of its position from left to right.
In `DESIGN.nodes`, list the nodes of a lane in the order of the flow, from top
to bottom.

### Exemplars

The exemplars are in ryaneggz/pages at commit
`f61359451389f15a9b9ff7fcc90a44aa57a64fbe`. Each exemplar owns some elements of
the Design part:

| Element | Exemplar |
|---|---|
| The component diagram with lanes and a detail panel | `build-trace-search-pgvector/index.html`, Architecture section |
| The state machines and the state table | `build-trace-search-pgvector/index.html`, delivery and embedding state machines |
| The contract table | `build-trace-search-pgvector/index.html`, "Minimal API surface" table |
| The text of each stage: the literal policy, the numbered steps, the rollback, and the failure exit | "Design (option A)" section of `agro-console-agro-boot-install/index.html` |
| The `PROPOSAL` label | `pe-incubator/index.html` |

Copy the diagrams and the tables of `build-trace-search-pgvector/index.html`.
Do not copy its "Release acceptance review" checklist. The checklist keeps its
state in `localStorage`, and the spec page keeps no state in the browser.

### Omission rule

If the request needs no design, omit the Design tab. For example, a copy edit or
a one-line fix needs no design. The Scope part names the Design part and the
reason for the omission.

## Output

- The selected approach, with its option ID when the Scope part lists options.
- One diagram: a component diagram with lanes, or a state machine.
- A detail panel that shows the input, the output, the failure path, and the story IDs of the selected node.
- One contract table for each API, configuration key, or schema.
- One state table with the columns State, Transition, On failure, and Stories.
- One text block for each stage, in execution order, with the ID `stage-N`.
- The story IDs on each stage and on each node.

## Completion check

- The page has one diagram. Each node names its input, its output, its failure path, and its story IDs.
- Each node is visible inside the SVG.
- Each API, configuration key, or schema in the change has a contract table.
- The state table has the columns State, Transition, On failure, and Stories.
- Each story of `prd.md` maps to one stage.
- Each stage names its actor, its input, its output, and its failure path.
- Each proposal that the operator has not approved has a `PROPOSAL` label.
- If the page has no Design tab, the Scope part names the Design part and the reason.

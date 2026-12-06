# Design

The Design part follows the Evidence part. The Design part shows the selected
approach as stages or components, and maps each story to a design stage.

## Inputs

- The Scope part: the findings, the decisions, and the stories.
- The Evidence part: the root cause of each defect, when the page has an Evidence part.
- `.agro/tasks/<slug>/prd.md`: the selected approach, the Architectural Decisions, and the story IDs.

## Method

1. Name the selected approach. If the Scope part lists options, name the selected option in the heading, for example `Design (option A)`.
2. Split the approach into stages or components. For a process, write each stage in execution order. For a system, write each component and its boundary.
3. For each stage, state who acts, what the stage takes as input, and what the stage produces.
4. Map each story to one stage. Write the story ID of `prd.md`, for example `US-001`, on the stage.
5. Write each policy, schema, or exact constraint as a literal value, for example a config key and its valid range.
6. Write each failure path. State what each stage does when the stage fails.
7. Label each name or split that the operator has not approved as a proposal.

The exemplars are in ryaneggz/pages at commit
`f61359451389f15a9b9ff7fcc90a44aa57a64fbe`. The Design tab of
`pe-incubator/index.html` shows program stages with the work of each team. The
"Design (option A)" section of `agro-console-agro-boot-install/index.html` shows
the policy, the updater steps, the run points, and the failure path.

### Omission rule

If the request needs no design, omit the Design tab. For example, a copy edit or
a one-line fix needs no design. The Scope part names the Design part and the
reason for the omission.

## Output

- The selected approach, with its option ID when the Scope part lists options.
- One block for each stage or component, in execution order.
- The story IDs on each stage.
- The failure path of each stage.

## Completion check

- Each story of `prd.md` maps to one stage.
- Each stage names its actor, its input, and its output.
- Each proposal that the operator has not approved has a proposal label.
- If the page has no Design tab, the Scope part names the Design part and the reason.

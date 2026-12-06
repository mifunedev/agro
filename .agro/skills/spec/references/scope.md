# Scope

The Scope part is the first tab of the spec page. The Scope part records the
operator request, the findings, the decisions, the stories, and the risks before
any reproduction or design.

## Inputs

- `.agro/tasks/<slug>/prd.md`: the plan, the story IDs, and the acceptance criteria.
- `.agro/tasks/<slug>/prd.json`: the recorded `passes` value of each story.
- The operator request, in the words of the operator.
- The repository at one commit SHA. Each finding cites this commit.

## Method

1. Write the Operator request section. Quote the request of the operator. Add a recommendation of one line.
2. Write the What changes at a glance section. List each behavior that changes, from the point of view of the user.
3. Write the Findings section. Put the commit SHA in the heading, for example `Findings (origin/development @ 091d49f0)`. Give each finding an ID such as `F1`, one sentence, and a `file:line` citation as evidence.
4. Write the Decisions section. Give each decision an ID such as `D1`, the question, the options, and one recommendation with the reason.
5. Write the Stories table in the element with `id="scope-table"`. The page fills the table from the `STORIES` array, with one row for each story. Use the story IDs of `prd.md`, for example `US-001`.
6. Write the Risks section as a table with the columns Risk and Mitigation.
7. Find each part without content. A part without content has no material from the request, the reproduction, or the plan. For example, a change with no reproduction has no Evidence part.
8. Omit the tab of each part without content. The Scope part then names each omitted part and the reason for the omission, in the element with `id="scope-omitted"`.

The exemplar Scope tabs are in ryaneggz/pages at commit
`f61359451389f15a9b9ff7fcc90a44aa57a64fbe`: `agro-retire-agro-run/index.html`
and `agro-console-agro-boot-install/index.html`.

## Output

The Scope tab holds these sections in this order:

1. Operator request
2. What changes at a glance
3. Findings pinned to a commit SHA
4. Decisions with a recommendation each
5. Stories table with `id="scope-table"`
6. Risks
7. Omitted parts with `id="scope-omitted"`, when the agent omits a part

## Completion check

- Each section of [Output](#output) is present, or the request gives no material for the section.
- Each finding cites a `file:line` at the commit SHA in the heading.
- Each decision has one recommendation.
- The Stories table holds one row for each story of `prd.md`, with the same ID.
- The Scope part names each omitted part and the reason for the omission.

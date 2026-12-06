# Kanban

The Kanban part follows the Mock part. The Kanban part shows the recorded state
of each story on a board, and a progress bar at the top of the page.

## Inputs

- `.agro/tasks/<slug>/prd.md`: the story IDs, the titles, the story sentences, and the dependencies.
- `.agro/tasks/<slug>/prd.json`: the `passes` value of each story.
- The Design part and the Mock part: the stage or the screen that each story builds.

## Method

1. Define one `STORIES` array in the page. The Kanban part and the Gantt part both read the `STORIES` array. Define no second list of stories.
2. Give each story these fields:

   | Field | Value |
   |---|---|
   | `id` | The stable story ID of `prd.md`, for example `US-001` |
   | `epic` | The epic ID, for example `E1` |
   | `title` | The story title of `prd.md` |
   | `story` | The story sentence of `prd.md` |
   | `status` | `backlog`, `progress`, `review`, or `done` |
   | `priority` | `P1`, `P2`, or `P3` |
   | `worker` | The worker that owns the story, for example `advisor` |
   | `deps` | The story IDs to finish before the story starts, for example `["US-001"]` |
   | `mins` | The estimate in minutes |

3. Add `ac` with the acceptance criteria and `files` with the owned write paths of the story.
4. For a gate, set `gate: true` with `mins: 0`.
5. Use the story IDs of `prd.md`. Never invent a story ID.
6. Define the columns Backlog, In progress, Review, and Done, in this order. Each column holds the stories with the matching `status`.
7. Put each card under the column of its recorded `status`.
8. Set the optional `link` field of a story to the ID of the Design stage or the Mock screen that the story builds, for example `"#stage-1"` or `"#mock-m1"`. The card shows the link. The page shows a link only for a local `#` ID.

### Progress rule

The top bar shows a percentage and a Done/total count from the states on the
board. The count is the number of cards in the Done column over the number of
stories in `STORIES`. When the page opens, the board holds the recorded
`status` of each story in `STORIES`. For example, with seven stories and one
recorded Done story, the bar shows `1/7` and `14%`.

A move of a card in the browser is an in-session change. An in-session move
changes the bar at once. The page then shows the "not saved" note until the
agent records the change in `STORIES`. A reopened story lowers the count. For
example, a reopen of the one Done story shows `0/7` and `0%`.

The page stores the recorded state in the `STORIES` array of the HTML file in
Git. The page writes nothing to `localStorage`.

### Sync rule

The advisor moves a card to Done only when `prd.json` has `passes: true` for that
story. If `prd.json` sets `passes` back to `false`, the advisor moves the card out
of Done. `prd.md` and `prd.json` stay the record. The board shows the record.

## Output

- One `STORIES` array with the fields of step 2 for each story.
- A board with the columns Backlog, In progress, Review, and Done.
- A progress bar with a percentage and a Done/total count.

## Completion check

- Each story ID in `STORIES` matches a story ID in `prd.md`.
- Each story with `status: "done"` has `passes: true` in `prd.json`.
- The Done/total count equals the number of `done` stories over the number of stories.
- A reopen of one Done story lowers the count by one.
- The page holds no `localStorage` call.

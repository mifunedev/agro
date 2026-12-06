# Gantt

The Gantt part is the last tab of the spec page. The Gantt part shows the
forecast schedule of the stories from T+0 in minutes.

## Inputs

- The `STORIES` array of the Kanban part: the `deps`, `worker`, `mins`, and `gate` fields.
- The recorded `status` of each story, for the color of each bar.

## Method

1. Set T+0 to the moment the advisor starts the run with `/delegate`. If the operator gives a wall-clock start, map T+0 to that time. Otherwise show T+0 with no date.
2. Schedule each story from the `STORIES` array. A story starts when each story in `deps` finishes and the `worker` of the story is free.
3. Show the estimated start and the estimated finish of each story in minutes from T+0, for example `T+0:45 → T+1:30`.
4. Show each gate as a milestone. A gate has `gate: true` and `mins: 0`. Draw a gate as a diamond, not as a bar. A gate is an unbounded wait for the operator or another person.
5. Show the total effort: the sum of `mins` over each story, in minutes and in hours.
6. Show the elapsed time: the forecast finish of the last story from T+0, in minutes and in hours.
7. Color each bar from the recorded `status` of the story, never from the forecast.
8. Read the schedule from `STORIES` each time the page draws the chart. A change of one estimate moves the bars and changes the total effort and the elapsed time.

### Forecast rule

A forecast time never marks a story complete. Only the recorded `status` in
`STORIES` marks a story complete. A forecast finish in the past does not change
the Done count or the progress bar. A change of an estimate moves the Gantt bars,
and the Done count stays the same.

## Output

- One bar for each story, with the estimated start and finish from T+0 in minutes.
- One milestone for each gate.
- The total effort and the elapsed time, each in minutes and in hours.
- A page note with the text of the forecast rule.

## Completion check

- Each story in `STORIES` has one bar or one milestone.
- The total effort equals the sum of `mins`.
- A change of one `mins` value moves the bars, and the Done count stays the same.
- No forecast time sets a story to `done`.

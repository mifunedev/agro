---
name: spec
description: |
  Write one self-contained HTML spec page for a task at
  .agro/tasks/<slug>/spec.html, with six parts in this order: Scope,
  Evidence, Design, Mock, Kanban, Gantt. The page shows the prd.md and
  prd.json record. Serve the page locally, or share it behind a passphrase.
  TRIGGER when: asked for a "spec page", an "HTML spec", a "kanban" or
  "gantt" view of a task, a page with Scope, Evidence, Design, and Mock
  tabs, or to serve or share a spec page.
  Do NOT trigger when: asked only for a plain prd.md plan. /prd owns the
  plan.
---

# Spec

Write one spec page per task. The page is `.agro/tasks/<slug>/spec.html`, next
to `prd.md`. Run inline in the active session.

## Rules

- The page is one self-contained HTML file for any static host, with no network request. The only sibling files are the relative evidence images.
- `prd.md` and `prd.json` stay the record for `/delegate`. The spec page shows the record and never replaces the record.
- Use the story IDs of `prd.md`, for example `US-001`.
- Move a card to Done only when `prd.json` has `passes: true` for that story.
- A forecast time never marks a story complete.
- Never write a passphrase to a tracked file or an env file.

## Parts

The page shows the parts as tabs in this order:

1. **Scope**: the request, the findings, the decisions, the stories, and the risks. Read [references/scope.md](references/scope.md).
2. **Evidence**: the reproduction screenshots before and after, and the root cause. Read [references/evidence.md](references/evidence.md).
3. **Design**: the design stages that each story maps to. Read [references/design.md](references/design.md).
4. **Mock**: the proposed screens or terminal output for each story. Read [references/mock.md](references/mock.md).
5. **Kanban**: the recorded state of each story. Read [references/kanban.md](references/kanban.md).
6. **Gantt**: the forecast schedule from T+0 in minutes. Read [references/gantt.md](references/gantt.md).

The operator decided to put Evidence right after Scope. The evidence comes from a reproduction, and the reproduction runs after the agent sets the scope. The design then uses the evidence.

Omit the tab of each part without content. The Scope part names each omitted part and the reason for the omission.

## Procedure

1. If `.agro/tasks/<slug>/prd.md` does not exist, stop. The operator runs `/prd` first.
2. Read `.agro/tasks/<slug>/prd.md` and `.agro/tasks/<slug>/prd.json`.
3. If `.agro/tasks/<slug>/spec.html` does not exist, copy [assets/spec-template.html](assets/spec-template.html) to `.agro/tasks/<slug>/spec.html`.
4. Write each part in the order of [Parts](#parts). Read the reference of a part before you write the part.
5. Put each evidence image next to the page in `.agro/tasks/<slug>/`. The page refers to each image by a relative path.
6. Remove the tab of each part without content. The Scope part names the part and the reason.
7. To view or share the page, follow [references/serve.md](references/serve.md).

## Completion check

- The tabs follow the order of [Parts](#parts), less each omitted part.
- The Scope part names each omitted part and the reason.
- The page makes no network request when it opens.
- The Kanban states match `prd.json`.
- No tmux session and no tunnel from [references/serve.md](references/serve.md) runs after use.

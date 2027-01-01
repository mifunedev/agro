---
name: spec
description: |
  Write one self-contained HTML spec page for a task at <slug>/index.html
  in the operator's spec repository: <owner>/pages, or <owner>/specs when
  <owner>/pages is taken. A generated root index.html lists each page. The
  page has six parts in this order: Scope, Evidence, Design, Mock, Kanban,
  Gantt. The page shows a copy of the prd.md and prd.json record. Serve the
  page locally without a passphrase, or share it behind a passphrase.
  TRIGGER when: asked for a "spec page", an "HTML spec", a "kanban" or
  "gantt" view of a task, a page with Scope, Evidence, Design, and Mock
  tabs, a "spec index" or a list of spec pages, or to serve or share a
  spec page.
  Do NOT trigger when: asked only for a plain prd.md plan. /prd owns the
  plan.
---

# Spec

Write one spec page per task. The page is `<slug>/index.html` in the spec
repository of the operator. Run inline in the active session.

## Rules

- The page is one self-contained HTML file for any static host, with no network request. The only sibling files are the relative evidence images.
- `prd.md` and `prd.json` in the task repository stay the record for `/delegate`. The copy in the spec repository is a snapshot that the page shows. The page never replaces the record.
- Use the story IDs of `prd.md`, for example `US-001`.
- Move a card to Done only when `prd.json` has `passes: true` for that story.
- A forecast time never marks a story complete.
- Never write a passphrase to a tracked file or an env file.
- Point a public tunnel only at a `serve.py --share` server.

## Spec repository

The spec repository holds the spec pages of the operator. Each command in this
skill runs from the harness root that holds `.agro/skills/spec/`. Each script
path is relative to that root.

### Resolve the spec repository

Run [scripts/resolve-repo.sh](scripts/resolve-repo.sh):

```bash
bash .agro/skills/spec/scripts/resolve-repo.sh
```

The script reads `<owner>` from `gh api user`. If that command gives no login, the
script uses the owner of the current repository from `gh repo view` and names that
owner on stderr. That owner can be an organization whose members can read the
plan. Before the first push, get the operator's confirmation of that owner. If the
operator names another owner, run the script again with `--owner <login>`. If both
commands give no login, the script exits with code 1. Then run the script again with
`--owner <login>`. The script prints one line on stdout:
`use <owner>/<name>` or `create <owner>/<name>`. If the script exits with code 3,
both names have the state `taken`. Stop, and report the two names.

The script gives each repository name one of four states:

- `spec`: the repository exists, and its default branch has `.agro/tasks/` at the root. The repository is a spec repository.
- `empty`: the repository exists and has no commits. The contents request for `.agro/tasks` returns HTTP 404, and `gh api repos/<owner>/<name>/commits?per_page=1` returns HTTP 409.
- `taken`: the repository exists, has commits, and has no `.agro/tasks/` at the root.
- `missing`: `gh api repos/<owner>/<name>` returns HTTP 404.

The script prints `use` for the state `spec` and for the state `empty`. The script prints `create` for the state `missing`. A rerun after `create` prints `use` for the new repository.

The script checks `<owner>/pages` first. When `<owner>/pages` has the state `taken`, the script checks `<owner>/specs`.

For example, ryaneggz/pages exists and holds `.agro/tasks/`, so the script prints `use ryaneggz/pages`.

If the script prints `create`, create the repository with
`gh repo create <owner>/<name> --private` only with operator authority. Without operator authority, stop, and report the repository name. The first
commit of the procedure adds `.agro/tasks/<slug>/`. That commit makes the new
repository a spec repository.

### Clone the spec repository

The local clone is `$PROJECTS_ROOT/<owner>/<name>`, as `/worktrees` § PROJECT
CLONE shows. If the clone does not exist, clone the repository. If the clone
exists and the repository has commits, pull the default branch.

### Layout

| Path in the spec repository | Content |
|---|---|
| `<slug>/index.html` | The spec page, with its sibling evidence images. |
| `.agro/tasks/<slug>/prd.md`, `prd.json`, `evidence/` | A copy of the task record from the task repository. |
| `index.html` | The root index. [scripts/build-index.py](scripts/build-index.py) writes this file. Never edit this file by hand. |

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

1. If `.agro/tasks/<slug>/prd.md` does not exist in the task repository, stop. The operator runs `/prd` first.
2. Resolve the spec repository, as [Resolve the spec repository](#resolve-the-spec-repository) shows.
3. Clone or pull the spec repository, as [Clone the spec repository](#clone-the-spec-repository) shows.
4. Copy `prd.md` and `prd.json` from the task repository to `.agro/tasks/<slug>/` in the spec repository. If `evidence/` exists, copy `evidence/` too.
5. If `<slug>/index.html` does not exist, copy [assets/spec-template.html](assets/spec-template.html) to `<slug>/index.html`.
6. Write each part in the order of [Parts](#parts). Read the reference of a part before you write the part.
7. Put each evidence image next to `<slug>/index.html`. The page refers to each image by a relative path.
8. Remove the tab of each part without content. The Scope part names the part and the reason.
9. Each time you write or update a spec page, run the index script on the clone:

   ```bash
   python3 .agro/skills/spec/scripts/build-index.py <spec-repo-clone>
   ```

10. Commit `<slug>/`, `.agro/tasks/<slug>/`, and `index.html` in the spec repository. Push as `/git` shows, with the default branch and the PR rules of the spec repository.
11. To view the page, start the open server. To share the page, start the share server and a tunnel. Follow [references/serve.md](references/serve.md).

## Completion check

- The spec repository is the one that `resolve-repo.sh` printed.
- The tabs follow the order of [Parts](#parts), less each omitted part.
- The Scope part names each omitted part and the reason.
- The page makes no network request when it opens.
- The Kanban states match `prd.json`.
- The root `index.html` lists the page.
- Each tunnel from [references/serve.md](references/serve.md) points at a `--share` server.
- No tunnel from [references/serve.md](references/serve.md) runs after sharing.

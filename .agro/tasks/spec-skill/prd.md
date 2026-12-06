# PRD: Spec skill for six-part HTML spec pages

Status: DRAFT

## User Stories

### US-001: Contract test and skill entrypoint

**Description:** As the advisor, I want one canonical `/spec` entrypoint with a contract test so that each coding harness loads the same procedure.

**Acceptance Criteria:**

- [ ] A new test file `.agro/scripts/__tests__/spec-skill.test.ts` follows the shape of `.agro/scripts/__tests__/sandbox-skill.test.ts`. The test fails before `.agro/skills/spec/SKILL.md` exists.
- [ ] The test asserts these frontmatter values in `.agro/skills/spec/SKILL.md`: `name: spec`, and a `description: |` block of 1024 characters or less with the text `TRIGGER when:`.
- [ ] The description names the triggers "spec page", "kanban", "gantt", and "HTML spec". The description names a `Do NOT trigger` case for a plain `prd.md` plan, which `/prd` owns.
- [ ] The test asserts the order of the six parts in `SKILL.md`: Scope, Evidence, Design, Mock, Kanban, Gantt.
- [ ] The test asserts seven links in `SKILL.md`, one for each file `scope.md`, `evidence.md`, `design.md`, `mock.md`, `kanban.md`, `gantt.md`, and `serve.md` under `.agro/skills/spec/references/`. The test asserts that each linked file exists.
- [ ] The test asserts a line count below 500 for `SKILL.md`.
- [ ] `SKILL.md` records the operator decision to put Evidence right after Scope. `SKILL.md` gives the reason: the evidence comes from a reproduction, and the reproduction runs after the agent sets the scope.
- [ ] `SKILL.md` states the page rule: the page is one self-contained HTML file for any static host, with no network request. The only sibling files are the relative evidence images.
- [ ] `SKILL.md` states the record rule: `prd.md` and `prd.json` stay the record for `/delegate`. The spec page shows the record and never replaces the record.
- [ ] The test asserts the text of the page rule and the record rule in `SKILL.md`.
- [ ] `pnpm test:scripts .agro/scripts/__tests__/spec-skill.test.ts` exits 0 after US-002 to US-006 add their files.

### US-002: Scope and Evidence references

**Description:** As a spec author, I want Scope and Evidence references so that I record the request and the reproduction before design.

**Acceptance Criteria:**

- [ ] `.agro/skills/spec/references/scope.md` and `.agro/skills/spec/references/evidence.md` exist.
- [ ] Each file has the four headings `Inputs`, `Method`, `Output`, and `Completion check`, in that order.
- [ ] `scope.md` names the Scope sections of the exemplars. The sections are Operator request, What changes at a glance, Findings pinned to a commit SHA, and Decisions with a recommendation each. The sections also include a Stories table with `id="scope-table"` and Risks.
- [ ] `scope.md` tells the agent to omit each part without content. The Scope part then names each omitted part and the reason for the omission.
- [ ] `evidence.md` tells the agent to capture before and after reproduction screenshots and the root cause, as in `agro-console-herdr-clipboard/index.html` of ryaneggz/pages at commit `f61359451389f15a9b9ff7fcc90a44aa57a64fbe`.
- [ ] `evidence.md` names the `/agent-browser` skill for screenshots and points to `.agro/skills/agent-browser/references/annotation.md`.
- [ ] `evidence.md` states the image rule. Each evidence image is a separate file next to the page in `.agro/tasks/<slug>/`. The page refers to each image by a relative path.
- [ ] Each file has fewer than 100 lines, or the file has a contents list.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/spec/references/scope.md .agro/skills/spec/references/evidence.md` exits 0.

### US-003: Design and Mock references

**Description:** As a spec author, I want Design and Mock references so that each story maps to a design stage or a mock screen.

**Acceptance Criteria:**

- [ ] `.agro/skills/spec/references/design.md` and `.agro/skills/spec/references/mock.md` exist.
- [ ] Each file has the four headings `Inputs`, `Method`, `Output`, and `Completion check`, in that order.
- [ ] `mock.md` tells the agent to label each mock screen as a proposal and to name each file in the scope of the screen.
- [ ] `mock.md` gives a mock form for a change with no user interface, for example a terminal transcript or a CLI output.
- [ ] `design.md` and `mock.md` each state the omission rule. The agent omits the tab for a part without content. The Scope part names the omitted part and the reason.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/spec/references/design.md .agro/skills/spec/references/mock.md` exits 0.
- [ ] `design.md` names the exemplar of each element. The component diagram, the state machines, and the contract table come from `build-trace-search-pgvector/index.html`. The per-stage text comes from the "Design (option A)" section of `agro-console-agro-boot-install/index.html`. The PROPOSAL label comes from `pe-incubator/index.html`.
- [ ] `design.md` requires one diagram: a component diagram for a system, or a state machine for a lifecycle. Each node names its input, its output, its failure path, and its story IDs.
- [ ] `design.md` requires a contract table for each API, configuration key, or schema.
- [ ] `mock.md` tells the agent to name, on each Mock screen, the component or the state that the screen realizes.
- [ ] `mock.md` states one omission rule in each place that names the rule. The agent omits the Mock tab only when no story changes any visible output, CLI or terminal output included.

### US-004: Kanban and Gantt references

**Description:** As the operator, I want progress rules in the Kanban and Gantt references so that forecast work never counts as done.

**Acceptance Criteria:**

- [ ] `.agro/skills/spec/references/kanban.md` and `.agro/skills/spec/references/gantt.md` exist.
- [ ] Each file has the four headings `Inputs`, `Method`, `Output`, and `Completion check`, in that order.
- [ ] `kanban.md` defines one `STORIES` array. Each story has a stable ID, epic, title, story sentence, status, priority, worker, dependencies, and an estimate in minutes.
- [ ] `kanban.md` tells the agent to use the story IDs of `prd.md`, for example `US-001`.
- [ ] `kanban.md` defines the columns Backlog, In progress, Review, and Done.
- [ ] `kanban.md` states the progress rule: the top bar shows a percentage and a Done/total count from recorded Kanban states only. A reopened story lowers the progress.
- [ ] `kanban.md` states the sync rule: the advisor moves a card to Done only when `prd.json` has `passes: true` for that story.
- [ ] `gantt.md` tells the agent to show estimated start and finish from T+0 in minutes, total effort, and elapsed time in minutes and hours. Gates show as milestones.
- [ ] `gantt.md` states the forecast rule: a forecast time never marks a story complete.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/spec/references/kanban.md .agro/skills/spec/references/gantt.md` exits 0.

### US-005: Self-contained page template

**Description:** As a spec author, I want one tested HTML template with the six tabs so that each page starts from the same shape.

**Acceptance Criteria:**

- [ ] `.agro/skills/spec/assets/spec-template.html` exists. `SKILL.md` links the template and says when to copy the template.
- [ ] The template has the tab IDs `tab-scope`, `tab-evidence`, `tab-design`, `tab-mock`, `tab-kanban`, and `tab-gantt`, in that order.
- [ ] The template has one `const STORIES` array, an element with `id="scope-table"`, and the four Kanban columns.
- [ ] The Scope view of the template has an element with `id="scope-omitted"` for the omitted parts and the reason for each omission.
- [ ] The template has no `src` or `href` value with the prefix `http://` or `https://`.
- [ ] `.agro/scripts/__tests__/spec-skill.test.ts` asserts the four template criteria above, and `pnpm test:scripts .agro/scripts/__tests__/spec-skill.test.ts` exits 0.
- [ ] The Design view of the template has an inline `<svg>` component diagram with lanes. A detail panel shows the input, the output, the failure path, and the story IDs of the selected node.
- [ ] The Design view has a contract table and a state table with the columns State, Transition, On failure, and Stories.
- [ ] The Design view keeps the PROPOSAL label and the `#stage-N` anchors that the Kanban cards link to. The template makes no `localStorage` call.
- [ ] `spec-skill.test.ts` asserts the three Design criteria above. The new tests fail before the template change.
- [ ] The Design diagram picks the connection sides of each edge from the node positions. A backward, retry, or failure edge routes around the boxes.
- [ ] The page error box names each edge that the template cannot draw.
- [ ] The page error box names each duplicate story ID. The page error box also names each story with a negative or non-numeric estimate.
- [ ] With no stories, the progress bar shows `0/0` and `0%`.
- [ ] A deep link to `#stage-N` keeps its anchor after the tab switch.
- [ ] The Gantt scale changes after a window resize.
- [ ] `spec-skill.test.ts` asserts the six criteria above. The new tests fail before the template change.
- [ ] Verify in browser using agent-browser skill.

### US-006: Local serving and passphrase sharing

**Description:** As the operator, I want a local server and a passphrase gate so that I can view and share a page with its images.

**Acceptance Criteria:**

- [ ] `.agro/skills/spec/references/serve.md` exists and has the four headings `Inputs`, `Method`, `Output`, and `Completion check`, in that order.
- [ ] `serve.md` documents the local view: `python3 -m http.server <port> --bind 127.0.0.1 --directory .agro/tasks/<slug>` on a named port, in the tmux session `spec-<slug>`.
- [ ] `serve.md` tells the agent to run `ss -ltnp "sport = :<port>"` before each bind. For a busy port, the agent names the process on the port, stops no process, and stops the procedure.
- [ ] `serve.md` documents the share path: `scripts/serve.py` in the tmux session `spec-<slug>-share`, then `bash .agro/skills/cloudflared/scripts/run.sh <port>` from `.agro/skills/cloudflared/SKILL.md`.
- [ ] `serve.md` records the limits of the passphrase gate from Architectural Decisions.
- [ ] `serve.md` tells the agent to stop each tmux session and each tunnel after use.
- [ ] `.agro/skills/spec/scripts/serve.py` imports only the Python standard library and takes `--port` and `--directory`.
- [ ] `serve.py` binds only to `127.0.0.1` and serves the files of `--directory`.
- [ ] If `SPEC_PASSPHRASE` is unset, `serve.py` generates a random passphrase at start and prints the passphrase one time to standard output.
- [ ] `serve.py` returns HTTP 401 for a request without valid Basic credentials and HTTP 200 for a request with valid credentials.
- [ ] `serve.py` exits with a non-zero code when the port is busy.
- [ ] `serve.md` and `serve.py` never write the passphrase to a tracked file or an env file.
- [ ] `spec-skill.test.ts` spawns `serve.py` on a free port and asserts HTTP 401 without credentials and HTTP 200 with credentials.
- [ ] `spec-skill.test.ts` asserts that `ss -ltn "sport = :<port>"` shows `127.0.0.1:<port>` and no other local address.
- [ ] `spec-skill.test.ts` asserts a non-zero exit of `serve.py` on a busy port, and the test stops each process at the end.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh .agro/skills/spec/references/serve.md` exits 0.
- [ ] `serve.py` returns HTTP 404 for a path whose real path is outside `--directory`.
- [ ] `serve.py` returns HTTP 404 for a path with a segment that starts with `.`.
- [ ] `spec-skill.test.ts` asserts the two criteria above. The new tests fail before the `serve.py` change.
- [ ] `serve.py` returns HTTP 404 for a symlink inside `--directory` whose real target is a dotfile or lies under a dot segment.
- [ ] `spec-skill.test.ts` asserts the symlink criterion above. The new test fails before the `serve.py` change.

### US-007: Changelog and link check

**Description:** As the operator, I want the new skill in the changelog and in every provider surface so that each coding harness lists `/spec`.

**Acceptance Criteria:**

- [ ] `CHANGELOG.md` has one entry under `## [Unreleased]` for the `spec` skill. The entry names the six parts in order and the passphrase share path.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.
- [ ] `ls .claude/skills/spec/SKILL.md .agents/skills/spec/SKILL.md` exits 0.
- [ ] `git diff --check` exits 0.
- [ ] `pnpm test:scripts` exits 0.

### US-008: Manual review evidence

**Description:** As the operator, I want local and share journeys on a real spec page as proof of the page and the gate.

**Acceptance Criteria:**

- [ ] The worker runs `/spec` for this task and writes the page to `.agro/tasks/spec-skill/spec.html`, with each evidence image as a sibling file.
- [ ] Before each boot, the worker runs `ss -ltnp "sport = :<port>"`. For a busy port, the worker sets `blocked`, names the process on the port, and stops no process.
- [ ] The worker starts `python3 -m http.server <port> --bind 127.0.0.1 --directory .agro/tasks/spec-skill` in the tmux session `spec-spec-skill`.
- [ ] agent-browser opens `http://127.0.0.1:<port>/spec.html` in a named session, and each relative evidence image loads.
- [ ] The journey shows the tabs in the order Scope, Evidence, Design, Mock, Kanban, Gantt, less each omitted part. The Scope part names each omitted part and the reason.
- [ ] `agent-browser --session <session> network requests` lists only requests to `127.0.0.1:<port>`.
- [ ] The journey moves one story to Done and the bar shows 1/N. The journey reopens the story and the bar shows 0/N.
- [ ] The journey changes one estimate. The Gantt bars move and the Done count stays the same.
- [ ] The worker starts `serve.py` on a free port in the tmux session `spec-spec-skill-share`, with `SPEC_PASSPHRASE` set inline on the command.
- [ ] `.agro/tasks/spec-skill/evidence/manual-review.md` records `curl` status 401 without credentials and status 200 with credentials. No file holds the passphrase.
- [ ] `external`: the operator runs the public share journey through `bash .agro/skills/cloudflared/scripts/run.sh <port>` and checks the 401 and 200 results on the tunnel URL. Reason: `which cloudflared` prints nothing on this host, and a host tool install is outside the approved scope.
- [ ] Annotated screenshots for each check exist under `.agro/tasks/spec-skill/evidence/`, in the shape of `.agro/skills/agent-browser/references/annotation.md`.
- [ ] After the journeys, `tmux has-session -t spec-spec-skill` and `tmux has-session -t spec-spec-skill-share` each exit 1. The worker deletes each temp resource and stops each tunnel.
- [ ] `spec.html` follows the Mock rule of `mock.md`. The page shows a Mock tab with the terminal output of `serve.py`, and the Scope part no longer names Mock as omitted.
- [ ] Verify in browser using agent-browser skill.

## Summary

The operator wants a `spec` skill for the AGRO harness. The skill writes one self-contained HTML spec page with six parts, in this order: Scope, Evidence, Design, Mock, Kanban, Gantt.

The operator approved the plan with the answers 1A, 2A, 3B, 4A, 5A, 6A, and 7B. Architectural Decisions records each answer. The conversion uses `--prefix skill`, so the branch is `skill/<N>-spec-skill`.

The source is the set of kanban pages in ryaneggz/pages, branch `main`, commit `f61359451389f15a9b9ff7fcc90a44aa57a64fbe`. A read-only copy sits at `/tmp/claude-1000/s/177517109935/scratchpad/pages/`. The pages use these tab orders:

| Exemplar | Tabs |
|---|---|
| `pe-incubator/index.html` | Scope, Design, Mock, Kanban, Gantt |
| `agro-console-herdr-clipboard/index.html` | Scope, Evidence, Mock, Kanban, Gantt |
| `agro-console-agro-boot-install`, `agro-retire-agro-run` | Scope, Mock, Kanban, Gantt. Design is a section inside Scope. |
| `agro-console-926-payg-launch` | Scope, Kanban, Gantt |
| `agro-console-page-tours`, `agro-local-docker-lifecycle/plan.html` | Kanban, Gantt |

The merge of these orders gives Scope, Evidence, Design, Mock, Kanban, Gantt.

Operator decision: the operator added Evidence as a part of its own. The evidence comes from a reproduction. The reproduction needs the scope, and the design needs the evidence. For this reason Evidence comes right after Scope and before Design.

Verified facts from the exemplars:

- Each page holds one `const STORIES` array. The tabs use `role="tab"` and the IDs `tab-<part>`.
- The Kanban columns are Backlog, In progress, Review, and Done.
- `pe-incubator/index.html` holds no `http://` or `https://` string. No exemplar uses `localStorage`, so the recorded state lives in the HTML file.
- `grok-bot-spec-workshop/README.md` defines the progress rules and the skill shape: `SKILL.md` links one focused reference per step, and each reference gives inputs, method, output, and completion check.
- `.agro/tasks/pe-incubator/prd.md` in the copy requires one `STORIES` array, mocks with their file names, a T+0 Gantt in minutes, and a browser check with agent-browser.
- `agro-console-herdr-clipboard/index.html` loads its evidence images from sibling files such as `before-toast.png`.
- `pe-incubator/build.py` encrypts the page with AES-256-GCM and needs the `cryptography` package.

Verified facts from the harness:

- No `.agro/skills/spec/` directory exists. `.claude/skills` links to `../.agro/skills`. `.agents/skills` also links to the canonical pack through `.agro/scripts/link-providers.sh`.
- `.agro/skills.lock` lists only the skills from the `mifunedev/skills` registry. A harness-local skill needs no entry there.
- No file under `docs/` lists the skills by name. `vitest.config.ts` runs `.agro/scripts/__tests__/**/*.test.{ts,mjs}`. CI runs `pnpm test:scripts`.
- `.agro/skills/prd/SKILL.md` triggers on "spec out". `/prd` comes from the registry, so this plan does not edit `/prd`.
- `.agro/skills/cloudflared/scripts/run.sh` exists and starts a quick tunnel in tmux. `which cloudflared` prints nothing on this host.
- `ss`, `python3`, `tmux`, and `curl` exist on this host.

Selected approach: write a reference skill at `.agro/skills/spec/` with one `SKILL.md`, seven references, one HTML template, and one stdlib serve script. A contract test pins the order, the links, the template structure, and the serve behavior.

The next phase is out of scope: a console sign-in gate in the style of the exe.dev proxy. Close carries this item into `## Lessons`.

## Key Integration Points
| File | Function(s) / Symbol(s) | Role |
|---|---|---|
| `.agro/skills/spec/SKILL.md` | frontmatter `name`, `description` | New canonical entrypoint. |
| `.agro/skills/spec/references/{scope,evidence,design,mock,kanban,gantt}.md` | headings `Inputs`, `Method`, `Output`, `Completion check` | One reference per part. |
| `.agro/skills/spec/references/serve.md` | same four headings | Local view and passphrase share procedure. |
| `.agro/skills/spec/assets/spec-template.html` | `const STORIES`, `tab-<part>`, `scope-table`, `scope-omitted` | Page template. |
| `.agro/skills/spec/scripts/serve.py` | `--port`, `--directory`, `SPEC_PASSPHRASE` | Stdlib server with HTTP Basic Auth on `127.0.0.1`. |
| `.agro/scripts/__tests__/spec-skill.test.ts` | `describe("spec skill")` | New contract and serve test. |
| `.agro/scripts/__tests__/sandbox-skill.test.ts` | frontmatter and link assertions | Pattern to follow. Read only. |
| `.agro/skills/cloudflared/scripts/run.sh` | `run.sh <port>` | Public tunnel for the share path. Read only. |
| `.agro/scripts/link-providers.sh` | `--check` | Provider link check. Read only. |
| `.agro/skills/agent-browser/SKILL.md` | `network requests`, annotated screenshots | Evidence and browser checks. Read only. |
| `CHANGELOG.md` | `## [Unreleased]` | Release note. |

## Interface Integration Points
| Surface | Change Type | Description |
|---|---|---|
| `/spec` skill | New | Each coding harness lists the skill through `.claude/skills` and `.agents/skills`. |
| Spec page | New output | `.agro/tasks/<slug>/spec.html`, with evidence images as sibling files. |
| `python3 .agro/skills/spec/scripts/serve.py --port <port> --directory .agro/tasks/<slug>` | New command | Serves the task folder on `127.0.0.1` behind HTTP Basic Auth. |
| `SPEC_PASSPHRASE` | New environment variable | Sets the passphrase. When unset, `serve.py` generates one passphrase. |
| tmux sessions `spec-<slug>` and `spec-<slug>-share` | New convention | Local view and share server. |
| `/prd` | None | `/prd` keeps its triggers. The `spec` description routes plain plan requests to `/prd`. |

## Storage

The skill stores no state. Each spec page holds its recorded Kanban states in its own `STORIES` array. Git tracks the page and its evidence images in `.agro/tasks/<slug>/`. The page writes nothing to `localStorage`. `serve.py` keeps the passphrase in process memory only.

## Architectural Decisions

- Source of truth: `.agro/skills/spec/` is the canonical source. Provider directories are links. Nobody edits a mirror.
- 1A, page location: each page lives at `.agro/tasks/<slug>/spec.html`, next to `prd.md`.
- 2A, record and sync: `prd.md` and `prd.json` stay the record for `/delegate`. The page uses the `prd.md` story IDs and shows the record. The page never replaces the record. A card moves to Done only when `prd.json` has `passes: true`.
- 3B, omitted parts: the agent omits the tab of each part without content. The Scope part names each omitted part and the reason.
- 4A, template: the skill ships `.agro/skills/spec/assets/spec-template.html`.
- 5A, encryption and publish: page encryption and publish to ryaneggz/pages stay out of scope.
- 6A, triggers: `/prd` stays unchanged. The `spec` description triggers on "spec page", "kanban", "gantt", and "HTML spec".
- 7B, images: each evidence image is a separate file next to the page. The page refers to each image by a relative path.
- Page rule: the page is one self-contained HTML file for any static host, with no network request. The relative evidence images are the only sibling files.
- Local serving: the local view uses `python3 -m http.server` on `127.0.0.1` in the tmux session `spec-<slug>`. A port check with `ss -ltnp` runs before each bind.
- Share gate: `serve.py` adds HTTP Basic Auth with one passphrase, and `/cloudflared` gives the public URL. The gate protects the images and the HTML. Client-side encryption leaves the sibling images readable. The gate needs no `cryptography` package, and the gate is smaller than the `pe-incubator/build.py` build.
- Share gate limits:
  - The gate has one shared secret. The gate has no per-user identity and no revocation. A restart rotates a generated passphrase.
  - Browsers cache Basic credentials for the browser session.
  - The local leg from `127.0.0.1` to cloudflared is plain HTTP on loopback.
  - The public leg relies on the TLS of the tunnel.
  - The quick-tunnel URL is a public bearer URL, so the passphrase is the only gate.
- Secret handling: no tracked file and no env file holds the passphrase.
- Evidence placement: Evidence follows Scope by operator decision. The Summary gives the reason.
- Skill type: the skill is a reference skill per `.agro/skills/builder/references/skill.md`. The skill has no `context: fork`, no `model` field, and no `hooks` field.

- Design baseline (operator decision after Close, option A): the Design part combines two exemplars. `build-trace-search-pgvector/index.html` owns the component diagram, the state machines, and the contract table. The "Design (option A)" section of `agro-console-agro-boot-install/index.html` owns the per-stage text. `pe-incubator/index.html` keeps only the PROPOSAL label. The page adopts the diagrams and tables of `build-trace-search-pgvector`, but not its browser-local review state. The operator approved a reopen of US-003 and a third repair round for US-005.

- Diagram edges and template nits (operator decision after the design round, option A): the operator approved a fourth repair round for US-005. The diagram picks edge sides from the node positions, and the page error box names each edge that the template cannot draw. The same round catches duplicate story IDs and non-numeric estimates, shows `0%` with no stories, keeps the `#stage-N` anchor, and rescales the Gantt after a resize.
- Share folder limits (operator decision): the operator approved a third repair round for US-006. `serve.py` refuses symlinks that leave the folder and refuses dotfiles.
- Linux only (operator decision): the share procedure supports Linux only. The operator dropped macOS support and the lost startup error of `serve.py` in a closed tmux pane.

- Mock rule (operator decision after the edge round, option A): the operator approved a third repair round for US-003 and a second for US-008. The agent omits the Mock tab only when no story changes any visible output, CLI or terminal output included. The spec page of this task shows a Mock tab with the terminal output of `serve.py`.
- Symlinks to dotfiles (operator decision): the operator approved a fourth repair round for US-006. `serve.py` refuses a symlink inside the folder whose real target is a dotfile or lies under a dot segment.
- Dropped nits (operator decision): the operator dropped three nits. The first is dead card links after a tab removal. The second is the loss of focus after an estimate edit. The third is the colors of gates and 0-minute bars.

## Test Plan (TDD)
| Test File | Case(s) | Validates |
|---|---|---|
| `.agro/scripts/__tests__/spec-skill.test.ts` | frontmatter has `name: spec`, `TRIGGER when:`, length 1024 or less | US-001 |
| `.agro/scripts/__tests__/spec-skill.test.ts` | six parts in order; seven reference links resolve; fewer than 500 lines; page rule and record rule text | US-001 to US-004, US-006 |
| `.agro/scripts/__tests__/spec-skill.test.ts` | each reference has the four headings in order | US-002 to US-004, US-006 |
| `.agro/scripts/__tests__/spec-skill.test.ts` | template tab order, `const STORIES`, `scope-table`, `scope-omitted`, four columns, no remote `src` or `href` | US-005 |
| `.agro/scripts/__tests__/spec-skill.test.ts` | `serve.py` on a free port: 401 without credentials, 200 with credentials, bind on `127.0.0.1` only, non-zero exit on a busy port | US-006 |
| `bash .agro/skills/ste/scripts/ste-check.sh <file>` | prose checks on each new Markdown file | US-001 to US-004, US-006 |
| `bash .agro/scripts/link-providers.sh --check` | provider links resolve | US-007 |
| agent-browser journey and `curl` transcript | tab order, images, requests, Done and reopen, estimate change, 401 and 200 | US-008 |

## Design Principles

- Keep one source of truth per policy. `/spec` owns the page shape. `/prd` owns the plan. `/delegate` owns acceptance.
- Keep `SKILL.md` short. Put each part in its own reference, one level deep.
- Make the page open from any static host with no network request.
- Never mark work complete from a forecast.
- Keep `serve.py` on the Python standard library and on `127.0.0.1`.
- Run each server in a named tmux session, never in an attached shell.
- Follow `/ste` in each Markdown file. Add no comments to tracked code.

## Out of Scope

- Page encryption, as in `pe-incubator/build.py`, and any publish to ryaneggz/pages.
- Any write to ryaneggz/pages.
- Any change to `/prd`, `/delegate`, `/cloudflared`, or `.agro/skills.lock`.
- A script that syncs `prd.json` to the page.
- An install of `cloudflared` on this host.
- An entry in `.claude/protected-paths.txt`. The `spec` skill is not orchestrator-load-bearing.
- A page for an existing task other than this task.
- Next phase: an HTTP gate in the style of the exe.dev proxy. The gate opens a page only for a user with a console sign-in.

## Open Questions

None.

## Acceptance Criteria
- [ ] `.agro/skills/spec/SKILL.md` exists, and its frontmatter has `name: spec`.
- [ ] `SKILL.md` lists the parts in the order Scope, Evidence, Design, Mock, Kanban, Gantt.
- [ ] `SKILL.md` states the page rule and the record rule.
- [ ] `.agro/skills/spec/scripts/serve.py` returns 401 without credentials and 200 with credentials in `spec-skill.test.ts`.
- [ ] No tracked file and no env file holds a passphrase.
- [ ] `pnpm test:scripts` exits 0.
- [ ] `bash .agro/scripts/link-providers.sh --check` exits 0.
- [ ] `git diff --check` exits 0.
- [ ] `bash .agro/skills/ste/scripts/ste-check.sh` exits 0 on each new Markdown file under `.agro/skills/spec/`.
- [ ] `CHANGELOG.md` has one `## [Unreleased]` entry for the `spec` skill.
- [ ] The US-008 evidence exists under `.agro/tasks/spec-skill/evidence/`.
- [ ] No tmux session `spec-spec-skill` or `spec-spec-skill-share` runs after US-008.

## Lessons

1. Next phase: serve a spec page the way the exe.dev proxy does. The page then opens only for a user who signed in to the console. Evidence: the operator decision 5 at approval. Outcome: dropped, with the reason: the operator placed this item out of scope for this task and asked for no issue.
2. The share flow failed before review: `run.sh` probes the upstream with `curl -fsS`, and `serve.py` answered with 401. Evidence: review pass 1 and `.agro/skills/cloudflared/scripts/run.sh:79`. Outcome: fixed in this PR (`6d79522c`): an unauthenticated `GET /` gets a 302 to `/spec.html`.
3. The template crashed on an unknown dependency, a cycle, an unknown status, or a removed part. Evidence: review pass 1. Outcome: fixed in this PR (`97766255`), with `node:vm` tests.
4. Review passes 1 and 2 found nine nits in files that this PR adds. The nits are directory listing, a short passphrase, reopen state, clock rounding, and card links. The nits also cover escaping, hash targets, gate offsets, and the stale page script. Evidence: review passes 1 and 2. Outcome: fixed in this PR (`6d79522c`, `97766255`, `a1f38465`, `4a4e7c5d`, `6a9d21b0`, `75062f4e`).
5. Review pass 3 reported that a future CPython can set `allow_reuse_port` on `HTTPServer`, so a second `serve.py` could bind a busy port. Evidence: `python3` 3.12.3 on this host prints `False` for `HTTPServer.allow_reuse_port`, the sandbox image installs `python3-minimal`, and the busy-port test passes locally and in CI. Outcome: dropped, with the reason: no supported Python shows the defect, and the busy-port test catches a change.
6. Review pass 3 reported eight more nits. The nits are duplicate story IDs, a story without `deps`, and `NaN%` with no stories. The nits also cover the gate rule in `gantt.md`, a startup error in a closed tmux pane, and no fallback for a missing `ss`. The last two are the old test count in the page caption and focus loss after an estimate edit. Evidence: review pass 3. Outcome: dropped, with the reason: each is a judgment or robustness item, not a required fix. US-005 and US-006 also reached the limit of 2 repair rounds.
7. A guard blocked a worker heredoc that wrote `spec-skill.test.ts`, because the text held `process.env`. The worker then wrote the same text with the Edit tool. The code reads no secret: it passes the environment to a child process in a test. Evidence: the US-006 worker report. Outcome: dropped, with the reason: the operator reviews this possible guard route-around. After the event, the advisor told the worker to stop and report BLOCKED on each guard block, and no other worker block occurred.
8. A guard blocked an advisor command that wrote acceptance notes to `prd.json`, because the notes text held an env-file token. The advisor wrote the same notes without that token. Evidence: the US-006 acceptance. Outcome: dropped, with the reason: the operator reviews this possible guard route-around.
9. A guard denied a worker read of `/proc/<pid>/environ`. The worker did not retry. Evidence: the US-005 worker report. Outcome: dropped, with the reason: the guard worked as intended.
10. On this host, `agent-browser` needs `XDG_RUNTIME_DIR` set to a writable folder. Evidence: the US-005 and US-008 worker reports. Outcome: dropped, with the reason: host tooling friction.
11. On this host, `pnpm test:scripts` fails 7 tests in `herdr-default.test.ts`, because the host has no `zsh`. Evidence: `.agro/tasks/spec-skill/evidence/baseline.md`, and CI passes the same suite. Outcome: dropped, with the reason: a host environment gap outside this task.
12. The public tunnel journey did not run, because `cloudflared` is not installed on this host. Evidence: `.agro/tasks/spec-skill/evidence/manual-review.md`. Outcome: dropped, with the reason: the operator owns the journey as an `external` criterion.
13. The Evidence screenshots of `spec.html` show the journey before review pass 2 at 7/8. The page now carries the current template script and 8/8. Evidence: the refresh note in `manual-review.md`. Outcome: fixed in this PR (`75062f4e`).
14. The operator reviewed guard event 1 (lesson 7) and kept the code. Evidence: the operator decision after Close. Outcome: dropped, with the reason: a change to the guard pattern for code tokens is an operator decision outside this PR.
15. The operator found the pe-incubator Design baseline suboptimal. A read-only survey of ryaneggz/pages at `f6135945` ranked nine design views. Evidence: the screenshots in `.agro/tasks/spec-skill/evidence/design-survey/`, which git ignores. Outcome: fixed in this PR (`75bc67b5`, `d7ea55dc`, `de3aa5ef`). By operator decision (option A), `build-trace-search-pgvector` owns the diagram, the state machines, and the contract table. The "Design (option A)" section of `agro-console-agro-boot-install` owns the stage text.
16. The template diagram drew backward edges through the boxes. Evidence: the review of `5b4ebca7`. Outcome: fixed in this PR (`dd900f1c`) in a fourth US-005 round that the operator approved. The same round fixed duplicate IDs, bad estimates, `NaN%`, the deep-link anchor, and the Gantt resize.
17. `serve.py` served symlinks out of the folder, dotfiles, and symlinks to dotfiles. Evidence: the reviews of `5b4ebca7` and `869c4106`. Outcome: fixed in this PR (`9eb5623b`, `09aac0a3`) in the third and fourth US-006 rounds that the operator approved.
18. `mock.md` gave two Mock omission rules. Evidence: the review of `869c4106`. Outcome: fixed in this PR (`b212171b`, `0725fb20`). By operator decision, the Mock tab stays unless no story changes any visible output. The page of this task now shows a Mock tab.
19. The operator dropped five items. The items are macOS support, the lost startup error of `serve.py` in a closed tmux pane, and dead card links after a tab removal. The items also include the loss of focus after an estimate edit and the colors of gates and 0-minute bars. Evidence: the operator decisions after Close. Outcome: dropped, with the reason: operator decision. The share procedure supports Linux only.
20. The last review reported that Python 3.13 sets `allow_reuse_port` on `HTTPServer`. Evidence: CPython `Lib/http/server.py` at `3.13` sets only `allow_reuse_address`, and `Lib/socketserver.py` at `3.13` sets `allow_reuse_port = False`. Outcome: dropped, with the reason: the claim is false for each supported Python.
21. The last review reported six more nits. The first three are a story without `deps`, the old script in the page of this task, and the Gantt color. The last three are the gate rule in `gantt.md`, a check-to-open race in `serve.py`, and the hash in `goto()`. Evidence: the review of `53aee326`. Outcome: dropped, with the reason: each story that owns a nit used its approved repair rounds.

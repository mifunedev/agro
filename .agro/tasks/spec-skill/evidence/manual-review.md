# Manual review: US-008

The worker ran each command on the host, in the worktree
`.worktrees/skill/1731-spec-skill`, on 2026-12-06. Each expected result is an
observed result. Each screenshot is under this folder. The script
`.agro/skills/agent-browser/scripts/annotate-screenshot.sh` drew the callouts and
printed each `Callouts:` line.

The page is `.agro/tasks/spec-skill/spec.html`. The worker built the page from
`.agro/skills/spec/assets/spec-template.html` with the data of `prd.md` and
`prd.json`. The page omits the Mock part. The Scope part names the Mock part and
the reason. The evidence images are sibling files of the page:
`before-no-skill.png`, `after-spec-test.png`, `template-kanban-390.png`, and
`gate-401-200.png`.

Round 2 (2026-12-06): `spec.html` now shows a Mock tab with the `serve.py` terminal output, per the Mock rule of `mock.md`. A `file://` check showed the tabs `Scope, Evidence, Design, Mock, Kanban, Gantt`, no page error, and `None` in the omitted parts.

## Setup

1. Check the port of the local view:

   ```text
   $ ss -ltnp "sport = :8792"
   State Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
   exit 0
   ```

   Expected: only the header line. The port is free.

2. Start the local view in the tmux session `spec-spec-skill`:

   ```text
   $ tmux new-session -d -s spec-spec-skill 'python3 -m http.server 8792 --bind 127.0.0.1 --directory .agro/tasks/spec-skill'
   exit 0
   $ ss -ltnp "sport = :8792"
   State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
   LISTEN 0      0          127.0.0.1:8792      0.0.0.0:*    users:(("python3",pid=3019809,fd=3))
   exit 0
   ```

   Expected: one listener on `127.0.0.1:8792`.

3. Set `XDG_RUNTIME_DIR` to a writable folder for agent-browser. On this host,
   the default socket folder gives `Permission denied`. Open the page in the
   agent-browser session `us008-journey` at 1280x720:

   ```text
   $ agent-browser --session us008-journey set viewport 1280 720
   $ agent-browser --session us008-journey open http://127.0.0.1:8792/spec.html
   ✓ spec-skill · Spec
   ```

## Scenarios

**A. Tabs, omitted part, images, and requests**

1. Read the tab order and the omitted parts. Expected: `["Scope","Evidence","Design","Kanban","Gantt"]`, `7/8 done`, `88%`, and "Mock: no story adds a screen other than the page template itself. The Evidence part shows the rendered template and the serve.py terminal output."

   <details><summary>Screenshot</summary>

   ![Scope tab](a1-scope-tabs-omitted.png)

   </details>

   Callouts: 1 is the tab order without Mock. 2 is the recorded Done count. 3 is the omitted part and the reason.

2. On the Evidence tab, read the state of each image. Expected: each image has `complete` and a `naturalWidth` above 0: `before-no-skill.png` 1072, `after-spec-test.png` 1072, `template-kanban-390.png` 390, `gate-401-200.png` 1072.

   <details><summary>Screenshot</summary>

   ![Evidence tab](a2-evidence-images.png)

   </details>

   Callouts: 1 is the four sibling evidence images.

3. List the network requests:

   ```text
   $ agent-browser --session us008-journey network requests
   GET http://127.0.0.1:8792/spec.html (Document) 200
   GET http://127.0.0.1:8792/before-no-skill.png (Image) 200
   GET http://127.0.0.1:8792/after-spec-test.png (Image) 200
   GET http://127.0.0.1:8792/template-kanban-390.png (Image) 200
   GET http://127.0.0.1:8792/gate-401-200.png (Image) 200
   GET http://127.0.0.1:8792/favicon.ico (Other) 404
   ```

   Expected: each request goes to `127.0.0.1:8792`. At the end of the journey, the session held 21 requests, and each request went to `http://127.0.0.1:8792`. The browser requests `favicon.ico` by default. The page has no favicon, so the server returns 404.

**B. Done and reopen**

1. On the Kanban tab, click "Mark done" on US-008. Expected: `8/8 done`, `100%`, and the note "In-session change to US-008: not saved. Edit STORIES to record."

   <details><summary>Screenshot</summary>

   ![US-008 done](b1-kanban-us008-done.png)

   </details>

   Callouts: 1 is the Done count 8/8. 2 is the Done column with US-008. 3 is the not-saved note.

2. Click "Reopen" on US-008. Expected: `7/8 done`, `88%`.

   <details><summary>Screenshot</summary>

   ![US-008 reopened](b2-kanban-us008-reopened.png)

   </details>

   Callouts: 1 is the Done count 7/8. 2 is US-008 back in In progress.

3. Click "Reopen" on the recorded Done card US-003. Expected: `6/8 done`, `75%`, and "In-session change to US-003: not saved. Edit STORIES to record."

   <details><summary>Screenshot</summary>

   ![US-003 reopened](b3-kanban-us003-reopened.png)

   </details>

   Callouts: 1 is the Done count 6/8. 2 is US-003 reopened into In progress.

**C. Estimate change**

1. Reload the page, then open the Gantt tab. Expected: `7/8 done`, "200 min (3.3 h)" total effort, "200 min (3.3 h)" elapsed to `T+3:20`, US-006 at `T+1:45 → T+2:20`, and the US-006 bar at `left: 316px`.

   <details><summary>Screenshot</summary>

   ![Gantt before](c1-gantt-before-estimate.png)

   </details>

   Callouts: 1 is the US-005 estimate 40 min. 2 is the US-006 bar. 3 is total effort and elapsed. 4 is the Done count 7/8.

2. Set the US-005 estimate to 60 and press Enter. Expected: `7/8 done`, "220 min (3.7 h)" total effort, "220 min (3.7 h)" elapsed to `T+3:40`, US-006 at `T+2:05 → T+2:40`, and the US-006 bar at `left: 376px`. The bars of US-007 and US-008 also move by 60 px.

   <details><summary>Screenshot</summary>

   ![Gantt after](c2-gantt-after-estimate.png)

   </details>

   Callouts: 1 is the US-005 estimate 60 min. 2 is the moved US-006 bar. 3 is total effort and elapsed. 4 is the unchanged Done count 7/8.

**D. Mobile viewport**

1. Open the page at a 390x844 viewport. Expected: `innerWidth` 390, no horizontal page overflow, `7/8 done`.

   <details><summary>Screenshot</summary>

   ![Scope at 390 px](d1-scope-mobile-390.png)

   </details>

   Callouts: 1 is the tab order. 2 is the Done count 7/8.

**E. Passphrase gate (server shape)**

The worker generated a fresh passphrase with `python3 -c 'import secrets; print(secrets.token_urlsafe(24))'` into a shell variable. The worker never printed the value. No file holds the value. This file writes the value as `<passphrase>`.

```text
$ ss -ltnp "sport = :8793"
State Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
exit 0
$ tmux new-session -d -s spec-spec-skill-share 'SPEC_PASSPHRASE=<passphrase> python3 .agro/skills/spec/scripts/serve.py --port 8793 --directory .agro/tasks/spec-skill'
$ ss -ltnp "sport = :8793"
State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
LISTEN 0      0          127.0.0.1:8793      0.0.0.0:*    users:(("python3",pid=3018253,fd=3))
exit 0
$ curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8793/spec.html
401
exit 0
$ curl -s -o /dev/null -w '%{http_code}\n' -u spec:wrong http://127.0.0.1:8793/spec.html
401
exit 0
$ curl -s -o /dev/null -w '%{http_code}\n' -u 'spec:<passphrase>' http://127.0.0.1:8793/spec.html
200
exit 0
```

Expected: `401` without credentials, `401` with a wrong passphrase, and `200` with the passphrase. The image `../gate-401-200.png` shows the same transcript.

An earlier run on the same port returned `200` for `/` only, because `spec.html`
did not exist yet. The worker stopped that server and ran the transcript above
with a new passphrase after the page existed.

**F. Public tunnel (`external`)**

`which cloudflared` prints nothing on this host, and a host tool install is
outside the approved scope. The operator runs this journey:

1. Run `ss -ltnp "sport = :8793"`. Expected: only the header line.
2. Start the share server:

   ```bash
   tmux new-session -d -s spec-spec-skill-share "python3 .agro/skills/spec/scripts/serve.py --port 8793 --directory .agro/tasks/spec-skill"
   ```

3. Read the generated passphrase with `tmux capture-pane -p -t spec-spec-skill-share`.
4. Start the tunnel with `bash .agro/skills/cloudflared/scripts/run.sh 8793`. The script prints the tunnel URL.
5. Run `curl -s -o /dev/null -w '%{http_code}\n' https://<tunnel-host>/spec.html`. Expected: `401`.
6. Run `curl -s -o /dev/null -w '%{http_code}\n' -u 'spec:<passphrase>' https://<tunnel-host>/spec.html`. Expected: `200`.
7. Stop the tunnel with the stop command that `run.sh` prints.
8. Stop the share server with `tmux kill-session -t spec-spec-skill-share`.

## Cleanup

```text
$ agent-browser --session us008-journey close
✓ Browser closed
exit 0
$ tmux kill-session -t spec-spec-skill
exit 0
$ tmux kill-session -t spec-spec-skill-share
exit 0
$ tmux has-session -t spec-spec-skill
no server running on /tmp/tmux-1000/default
exit 1
$ tmux has-session -t spec-spec-skill-share
no server running on /tmp/tmux-1000/default
exit 1
$ ss -ltnp "sport = :8792 or sport = :8793"
State Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
exit 0
```

Expected: each `has-session` exits 1, and no process listens on 8792 or 8793.

## Refresh after review pass 2

After review pass 2, the worker refreshed `spec.html` to the current template
script and styles, and to the recorded `8/8` state. `STORIES` marks US-008
Done, as `prd.json` does. The page keeps its own content and `STORIES` data. Each card now
links to its Design stage. The screenshots above show the journey as the worker
ran it before the refresh, with the recorded state `7/8`.

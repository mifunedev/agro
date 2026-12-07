# Serve

Use this reference to view the spec pages, or to share the pages through a
public tunnel. `scripts/serve.py` serves the root of the spec repository in one
of two modes:

- Open mode is the default. Open mode has no passphrase. Use open mode for local viewing and for viewing behind an authenticating proxy.
- Share mode starts with `--share`. Share mode requires a passphrase. Use share mode for each public tunnel.

Never point a cloudflared tunnel at an open-mode server. Each server is
long-running and runs in a Herdr tab or a named tmux session, never in an
attached shell. `<name>` is `pages` or `specs`, the name of the spec repository.

## Contents

1. [Inputs](#inputs)
2. [Method](#method)
3. [Output](#output)
4. [Completion check](#completion-check)

## Inputs

- The local clone `<spec-repo-clone>` of the spec repository, with the root `index.html`, each `<slug>/index.html`, and the sibling evidence images.
- `<harness-root>`: the harness root that holds `.agro/skills/spec/`. Run each command from `<harness-root>`.
- A free port `<port>` for the open server. Behind the exe.dev HTTPS proxy, use a port from 3000 to 9999. The proxy forwards these ports to the users with access to the VM.
- For the share path: a second free port `<share-port>`, `cloudflared`, and `.agro/skills/cloudflared/SKILL.md`.
- `python3`, `tmux`, `ss`, `herdr`, and `jq` on the host or in the sandbox where the clone lives.

## Method

### Check the port

Run the port check before each bind:

```bash
ss -ltnp "sport = :<port>"
```

If the output shows only the header line, the port is free. If the output shows a
listener, the port is busy. For a busy port, name the process on the port from the
`users:` column. Stop no process. Stop the procedure, and report the port as busy.

### Process placement

| Process | Mode | Place |
|---|---|---|
| Open server, interactive viewing | Open | The Herdr `dev-*` tab `dev-spec-<name>` |
| Open server, headless | Open | The named tmux session `spec-<name>` |
| Share server | Share, on `<share-port>` | The named tmux session `spec-<name>-share` |
| Tunnel | None | The named tmux session that `run.sh` starts |

Each server is long-running. Start each server one time, and reuse the server for
each spec page. The server reads each file at each request. A new page, an
updated page, and the regenerated root index need no restart.

### Start the open server

1. Look for a running open server. Run the tab check and the session check:

   ```bash
   herdr tab list | jq -r '.result.tabs[] | select(.label=="dev-spec-<name>") | .tab_id'
   tmux has-session -t spec-<name>
   ```

   If the tab check prints a tab id, or the session check exits with code 0, the open server runs. Reuse the open server, and bind no port. Skip steps 2 to 4.

2. Run the port check for `<port>`.
3. For interactive viewing, create the Herdr tab and start the open server in the pane of the tab:

   ```bash
   herdr tab create --cwd <harness-root> --label dev-spec-<name> --no-focus
   herdr tab list | jq -r '.result.tabs[] | select(.label=="dev-spec-<name>") | .tab_id'
   herdr pane list | jq -r '.result.panes[] | select(.tab_id=="<tab-id>") | .pane_id'
   herdr pane run <pane-id> "python3 .agro/skills/spec/scripts/serve.py --port <port> --directory <spec-repo-clone>"
   ```

4. For a headless open server, start the open server in the tmux session `spec-<name>`:

   ```bash
   tmux new-session -d -s spec-<name> "python3 .agro/skills/spec/scripts/serve.py --port <port> --directory <spec-repo-clone>"
   ```

The open server prints that it runs without a passphrase.

### View the pages

1. Start the open server, as [Start the open server](#start-the-open-server) shows.
2. Open `http://127.0.0.1:<port>/`. The server sends the browser to `/index.html`, the root index.
3. Open `http://127.0.0.1:<port>/<slug>/index.html` for one spec page. For a browser check, use the `/agent-browser` skill.
4. Behind the exe.dev HTTPS proxy, open the proxy URL of `<port>`. The proxy checks the identity of the reader.

The open server binds to `127.0.0.1` by default. If the proxy cannot reach
`127.0.0.1`, use `--host <address>`. Use `--host` for no other reason. Each client that reaches that address
reads the files without a passphrase. Use `--host` only on a network that the
proxy controls.

### Share the pages

1. Look for a running share server. Run the session check:

   ```bash
   tmux has-session -t spec-<name>-share
   ```

   If the session check exits with code 0, the share server runs. Reuse the share server, and bind no port. Go to step 4.

2. Run the port check for `<share-port>`.
3. Start the share server in the tmux session `spec-<name>-share`:

   ```bash
   tmux new-session -d -s spec-<name>-share "python3 .agro/skills/spec/scripts/serve.py --share --port <share-port> --directory <spec-repo-clone>"
   ```

4. Read the passphrase from the tmux pane. If `SPEC_PASSPHRASE` is unset, `serve.py` generates a random passphrase and prints the passphrase one time to standard output:

   ```bash
   tmux capture-pane -p -S - -t spec-<name>-share
   ```

5. Start the public tunnel to `<share-port>`. `.agro/skills/cloudflared/SKILL.md` documents this script:

   ```bash
   bash .agro/skills/cloudflared/scripts/run.sh <share-port>
   ```

6. Give the tunnel URL and the passphrase to the reader on separate channels.

### Server behavior

`serve.py` takes `--port`, `--directory`, `--host`, and `--share`. `--host`
sets the bind address. The default bind address is `127.0.0.1`. If the port is
busy, `serve.py` exits with code 1.

In open mode, `serve.py` serves the files of `--directory` without a passphrase.
A request for a file gets HTTP 200.

In share mode, `serve.py` serves the files of `--directory` behind HTTP Basic
Auth. `serve.py` accepts any username and checks only the passphrase. Except for
`/`, a request without valid credentials gets HTTP 401. A request for a file
with valid credentials gets HTTP 200.

Each mode keeps these guards:

- A request for exactly `/` gets HTTP 302 to `/index.html` with an empty body, with or without credentials. In share mode, the `curl -fsS` probe of `run.sh` then succeeds, and the tunnel starts.
- `serve.py` lists no directory. The root `index.html` is the only list of pages. A request for a directory other than `/` gets HTTP 404, with or without a trailing slash, also when the directory holds an `index.html` file.
- A request for a path whose real path is outside `--directory` gets HTTP 404. A symbolic link cannot expose a file outside `--directory`.
- A request for a path with a segment that starts with `.` gets HTTP 404, for example `/.env`, `/.git/config`, or `/.agro/tasks/<slug>/prd.md`. The server does not serve the record copy under `.agro/tasks/`.
- `serve.py` also checks the real path for a segment that starts with `.`. A symbolic link with a plain name that points at a dotfile or into a dot folder, for example `env -> .env` or `cfg -> .git/config`, gets HTTP 404.

To set a passphrase in share mode, set `SPEC_PASSPHRASE` inline on the command
in the tmux session. The passphrase must have at least 16 characters. If
`SPEC_PASSPHRASE` has fewer than 16 characters, `serve.py` exits with code 2. If
`SPEC_PASSPHRASE` has a value and `--share` is absent, `serve.py` exits with
code 2. The error message does not show the value.
Never write a passphrase to a tracked file or an env file.
An inline passphrase shows in the process list of the host.
Use the generated passphrase when other users share the host.

### Limits of the passphrase gate

The gate applies only in share mode. Open mode has no gate.

- The gate has one shared secret. The gate has no per-user identity and no revocation. A restart rotates a generated passphrase.
- Browsers cache Basic credentials for the browser session.
- The local leg from `127.0.0.1` to cloudflared is plain HTTP on loopback.
- The public leg relies on the TLS of the tunnel.
- The quick-tunnel URL is a public bearer URL, so the passphrase is the only gate.
- The gate serves each file of the spec repository without a dot segment to a reader with the passphrase. The reader gets each spec page in the repository, not only one page and its images.

The gate protects the HTML and the evidence images. Page encryption leaves the
sibling images readable, so the gate replaces page encryption.

### Stop the tunnel after sharing

Stop the tunnel with the stop command that `run.sh` prints.

Stop a server only on a request from the operator. When the operator asks, stop the server:

1. Stop the share server:

   ```bash
   tmux kill-session -t spec-<name>-share
   ```

2. Stop the headless open server:

   ```bash
   tmux kill-session -t spec-<name>
   ```

3. To stop the interactive open server, close the tab `dev-spec-<name>`:

   ```bash
   herdr tab close <tab-id>
   ```

4. Run the port check again for each stopped port. The output shows only the header line.

## Output

- One open server on `<port>`, in the Herdr tab `dev-spec-<name>` or in the tmux session `spec-<name>`.
- The local view at `http://127.0.0.1:<port>/` and `http://127.0.0.1:<port>/<slug>/index.html`.
- For the share path: the share server on `<share-port>` in the tmux session `spec-<name>-share`, one passphrase, and a tunnel URL to the share server.

## Completion check

- Each spec page and the root index use the one open server in `dev-spec-<name>` or `spec-<name>`.
- Each bind followed a tab check or a session check, and a port check with `ss -ltnp`.
- The open server answers a request for a file with HTTP 200 without a passphrase.
- A request to the share server without credentials gets HTTP 401. A request with the passphrase gets HTTP 200.
- Each tunnel points at a share-mode server, never at an open-mode server.
- No tracked file and no env file holds the passphrase.
- After sharing, no tunnel from `run.sh` runs.

# Serve

Use this reference to view a spec page on the local host, or to share the page
behind a passphrase. Each server runs in a named tmux session, never in an
attached shell.

## Contents

1. [Inputs](#inputs)
2. [Method](#method)
3. [Output](#output)
4. [Completion check](#completion-check)

## Inputs

- `.agro/tasks/<slug>/spec.html` and its sibling evidence images.
- A free port `<port>` on `127.0.0.1`.
- `python3`, `tmux`, and `ss` on the host or in the sandbox where the page lives.
- For the share path: `cloudflared` and `.agro/skills/cloudflared/SKILL.md`.

## Method

### Check the port

Run the port check before each bind:

```bash
ss -ltnp "sport = :<port>"
```

If the output shows only the header line, the port is free. If the output shows a
listener, the port is busy. For a busy port, name the process on the port from the
`users:` column. Stop no process. Stop the procedure, and report the port as busy.

### View the page locally

1. Run the port check.
2. Start the local server in the tmux session `spec-<slug>`:

   ```bash
   tmux new-session -d -s spec-<slug> "python3 -m http.server <port> --bind 127.0.0.1 --directory .agro/tasks/<slug>"
   ```

3. Open `http://127.0.0.1:<port>/spec.html`. For a browser check, use the `/agent-browser` skill.

The local server binds only to `127.0.0.1`. The local server has no passphrase.
Never expose the port of the local server through a tunnel.

### Share the page

1. Run the port check.
2. Start `scripts/serve.py` in the tmux session `spec-<slug>-share`:

   ```bash
   tmux new-session -d -s spec-<slug>-share "python3 .agro/skills/spec/scripts/serve.py --port <port> --directory .agro/tasks/<slug>"
   ```

3. Read the passphrase from the tmux pane. If `SPEC_PASSPHRASE` is unset, `serve.py` generates a random passphrase and prints the passphrase one time to standard output:

   ```bash
   tmux capture-pane -p -t spec-<slug>-share
   ```

4. Start the public tunnel. `.agro/skills/cloudflared/SKILL.md` documents this script:

   ```bash
   bash .agro/skills/cloudflared/scripts/run.sh <port>
   ```

5. Give the tunnel URL and the passphrase to the reader on separate channels.

`serve.py` takes `--port` and `--directory`. `serve.py` binds only to
`127.0.0.1`. `serve.py` serves the files of `--directory` behind HTTP Basic Auth.
`serve.py` accepts any username and checks only the passphrase. Except for `/`,
a request without valid credentials gets HTTP 401. A request for a file with
valid credentials gets HTTP 200.
If the port is busy, `serve.py` exits with code 1.

A request for exactly `/` gets HTTP 302 to `/spec.html` with an empty body,
with or without credentials. The `curl -fsS` probe of `run.sh` then succeeds,
and the tunnel starts. `serve.py` lists no directory. With valid credentials, a
request for a directory other than `/` gets HTTP 404, with or without a trailing
slash, also when the directory holds an `index.html` file.

- With valid credentials, a request for a path whose real path is outside `--directory` gets HTTP 404. A symbolic link cannot expose a file outside `--directory`.
- With valid credentials, a request for a path with a segment that starts with `.` gets HTTP 404, for example `/.env` or `/.git/config`.
- `serve.py` also checks the real path for a segment that starts with `.`. A symbolic link with a plain name that points at a dotfile or into a dot folder, for example `env -> .env` or `cfg -> .git/config`, gets HTTP 404.

To set a passphrase, set `SPEC_PASSPHRASE` inline on the command in the tmux
session. The passphrase must have at least 16 characters. If `SPEC_PASSPHRASE`
has fewer than 16 characters, `serve.py` exits with code 2. The error message
does not show the value. Never write the passphrase to a tracked file or an env
file. An inline passphrase shows in the process list of the host. Use the
generated passphrase when other users share the host.

### Limits of the passphrase gate

- The gate has one shared secret. The gate has no per-user identity and no revocation. A restart rotates a generated passphrase.
- Browsers cache Basic credentials for the browser session.
- The local leg from `127.0.0.1` to cloudflared is plain HTTP on loopback.
- The public leg relies on the TLS of the tunnel.
- The quick-tunnel URL is a public bearer URL, so the passphrase is the only gate.
- The gate serves each file in `--directory` to a reader with the passphrase, not only the page and its images. For `.agro/tasks/<slug>`, the reader can also get `prd.md`, `prd.json`, and each file in `evidence/` by its path.

The gate protects the HTML and the evidence images. Page encryption leaves the
sibling images readable, so the gate replaces page encryption.

### Stop after use

1. Stop the tunnel with the stop command that `run.sh` prints.
2. Stop the share server:

   ```bash
   tmux kill-session -t spec-<slug>-share
   ```

3. Stop the local server:

   ```bash
   tmux kill-session -t spec-<slug>
   ```

4. Run the port check again. The output shows only the header line.

## Output

- The local view at `http://127.0.0.1:<port>/spec.html` in the tmux session `spec-<slug>`.
- For the share path: `serve.py` in the tmux session `spec-<slug>-share`, a tunnel URL, and one passphrase.

## Completion check

- Each bind followed a port check with `ss -ltnp`.
- A request to the share server without credentials gets HTTP 401. A request with the passphrase gets HTTP 200.
- No tracked file and no env file holds the passphrase.
- After use, `tmux has-session -t spec-<slug>` and `tmux has-session -t spec-<slug>-share` each exit 1.
- After use, no tunnel from `run.sh` runs.

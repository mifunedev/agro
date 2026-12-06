# Serve

Use this reference to view the spec pages on the local host, or to share the
pages behind a passphrase. One `serve.py` server serves the root of the spec
repository. The server is a headless service, so the server runs in the named
tmux session `spec-<name>`, never in an attached shell. `<name>` is `pages` or
`specs`, the name of the spec repository.

## Contents

1. [Inputs](#inputs)
2. [Method](#method)
3. [Output](#output)
4. [Completion check](#completion-check)

## Inputs

- The local clone `<spec-repo-clone>` of the spec repository, with the root `index.html`, each `<slug>/index.html`, and the sibling evidence images.
- A free port `<port>` on `127.0.0.1`.
- `python3`, `tmux`, and `ss` on the host or in the sandbox where the clone lives.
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

### Start the server

The server is long-running. Start the server one time, and reuse the server for
each spec page.

1. Run the session check:

   ```bash
   tmux has-session -t spec-<name>
   ```

   If the session check exits with code 0, the server runs. Reuse the server, and bind no port. Go to step 4.

2. Run the port check.
3. Start `scripts/serve.py` in the tmux session `spec-<name>`:

   ```bash
   tmux new-session -d -s spec-<name> "python3 .agro/skills/spec/scripts/serve.py --port <port> --directory <spec-repo-clone>"
   ```

4. Read the passphrase from the tmux pane. If `SPEC_PASSPHRASE` is unset, `serve.py` generates a random passphrase and prints the passphrase one time to standard output:

   ```bash
   tmux capture-pane -p -S - -t spec-<name>
   ```

The server reads each file at each request. A new page, an updated page, and the
regenerated root index need no restart.

### View the pages locally

1. Start the server, as [Start the server](#start-the-server) shows.
2. Open `http://127.0.0.1:<port>/`. The server sends the browser to `/index.html`, the root index.
3. Open `http://127.0.0.1:<port>/<slug>/index.html` for one spec page. For a browser check, use the `/agent-browser` skill.

### Share the pages

1. Start the server, as [Start the server](#start-the-server) shows.
2. Start the public tunnel. `.agro/skills/cloudflared/SKILL.md` documents this script:

   ```bash
   bash .agro/skills/cloudflared/scripts/run.sh <port>
   ```

3. Give the tunnel URL and the passphrase to the reader on separate channels.

### Server behavior

`serve.py` takes `--port` and `--directory`. `serve.py` binds only to
`127.0.0.1`. `serve.py` serves the files of `--directory` behind HTTP Basic Auth.
`serve.py` accepts any username and checks only the passphrase. Except for `/`,
a request without valid credentials gets HTTP 401. A request for a file with
valid credentials gets HTTP 200.
If the port is busy, `serve.py` exits with code 1.

A request for exactly `/` gets HTTP 302 to `/index.html` with an empty body,
with or without credentials. The `curl -fsS` probe of `run.sh` then succeeds,
and the tunnel starts. `serve.py` lists no directory. The root `index.html` is
the only list of pages. With valid credentials, a request for a directory other
than `/` gets HTTP 404, with or without a trailing slash, also when the
directory holds an `index.html` file.

- With valid credentials, a request for a path whose real path is outside `--directory` gets HTTP 404. A symbolic link cannot expose a file outside `--directory`.
- With valid credentials, a request for a path with a segment that starts with `.` gets HTTP 404, for example `/.env`, `/.git/config`, or `/.agro/tasks/<slug>/prd.md`. The server does not serve the record copy under `.agro/tasks/`.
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
- The gate serves each file of the spec repository without a dot segment to a reader with the passphrase. The reader gets each spec page in the repository, not only one page and its images.

The gate protects the HTML and the evidence images. Page encryption leaves the
sibling images readable, so the gate replaces page encryption.

### Stop the tunnel after sharing

Stop the tunnel with the stop command that `run.sh` prints.

Stop the server only when the operator asks:

1. Stop the server:

   ```bash
   tmux kill-session -t spec-<name>
   ```

2. Run the port check again. The output shows only the header line.

## Output

- `serve.py` in the tmux session `spec-<name>`, with one passphrase.
- The local view at `http://127.0.0.1:<port>/` and `http://127.0.0.1:<port>/<slug>/index.html`.
- For the share path: a tunnel URL to the same server.

## Completion check

- Each spec page and the root index use the one server in `spec-<name>`.
- Each bind followed a session check and a port check with `ss -ltnp`.
- A request to the server without credentials gets HTTP 401. A request with the passphrase gets HTTP 200.
- No tracked file and no env file holds the passphrase.
- After sharing, no tunnel from `run.sh` runs.

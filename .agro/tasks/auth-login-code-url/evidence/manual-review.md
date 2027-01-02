# Manual review: `agro auth login` sign-in link

This file records runs of the built CLI against a local fake console. Each output
block is a verbatim copy from an observed run. The port numbers change in each run.

Tested revision: `792b56e4`. The CLI was built from this revision.
Runtime: Node v24.22.1, `script` from util-linux 2.41.5, Linux.

## Prerequisites and location

- Run each command in the sandbox, local, in one `bash` session.
- Start in the root of a checkout of this branch.
- Build the CLI before you start. The file `.agro/cli/dist/agro.js` must exist.
- The review uses no console account and no browser.

Each run uses a temporary `HOME` and a new temporary `XDG_CONFIG_HOME`. The CLI
does not use the credentials file of the operator.

## Setup

1. Create the review directory.

```bash
export WORK=$(mktemp -d "${TMPDIR:-/tmp}/agro-auth-review.XXXXXX")
mkdir "$WORK/bin" "$WORK/empty" "$WORK/home"
NODE=$(command -v node)
CLI="$PWD/.agro/cli/dist/agro.js"
```

2. Write the fake console and the fake opener. The fake console generates the
   device code and the token at run time. The fake console writes both values to
   `$WORK/private-values` for the search in step F.

```bash
cat > "$WORK/fake-console.mjs" <<'EOF'
import { appendFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const [name, verificationUri] = process.argv.slice(2);
const work = process.env.WORK;
const polls = new Map();

const server = createServer(async (request, response) => {
  let text = "";
  for await (const chunk of request) text += chunk;
  const reply = (status, body, note) => {
    appendFileSync(`${work}/${name}.log`, `${request.method} ${request.url} ${status} ${note}\n`);
    response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
  };
  const keep = (value) => {
    appendFileSync(`${work}/private-values`, `${value}\n`, { mode: 0o600 });
    return value;
  };
  if (request.method === "POST" && request.url === "/api/cli/device") {
    const code = keep(randomUUID());
    polls.set(code, 0);
    const origin = `http://127.0.0.1:${server.address().port}`;
    return reply(200, {
      device_code: code,
      user_code: "BCDF-GHJK",
      verification_uri: verificationUri ?? `${origin}/cli`,
      interval: 1,
      expires_in: 60,
    }, "device");
  }
  if (request.method === "POST" && request.url === "/api/cli/device/token") {
    const code = JSON.parse(text).device_code;
    if (!polls.has(code)) return reply(400, { error: { code: "invalid_grant" } }, "invalid_grant");
    polls.set(code, polls.get(code) + 1);
    if (polls.get(code) === 1) {
      return reply(400, { error: { code: "authorization_pending" } }, "authorization_pending");
    }
    return reply(200, {
      token: keep(randomUUID()),
      tokenId: "dummy-id",
      tokenPrefix: "dummy-prefix",
      login: "dummy-user",
    }, "approved");
  }
  return reply(404, { error: { code: "not_found" } }, "not_found");
});

server.listen(0, "127.0.0.1", () => writeFileSync(`${work}/${name}.port`, `${server.address().port}`));
EOF
cat > "$WORK/bin/xdg-open" <<'EOF'
#!/bin/sh
{
  echo "argument count: $#"
  for argument in "$@"; do echo "argument: $argument"; done
} >> "$OPENER_LOG"
EOF
```

3. Start four fake consoles and define the helper functions. `script` gives the
   CLI a terminal for stdout. Each console returns a different `verification_uri`:
   - `console`: a URL with the origin of the console.
   - `bad-console`: `javascript:alert(1)`.
   - `other-console`: a URL with the origin `https://other.example`.
   - `control-console`: a URL that holds an escape character.

```bash
chmod +x "$WORK/bin/xdg-open"
"$NODE" "$WORK/fake-console.mjs" console &
CONSOLE_PID=$!
"$NODE" "$WORK/fake-console.mjs" bad-console 'javascript:alert(1)' &
BAD_CONSOLE_PID=$!
"$NODE" "$WORK/fake-console.mjs" other-console 'https://other.example/cli' &
OTHER_CONSOLE_PID=$!
"$NODE" "$WORK/fake-console.mjs" control-console "$(printf 'http://127.0.0.1/cli\033[2Jevil')" &
CONTROL_CONSOLE_PID=$!
sleep 1
URL="http://127.0.0.1:$(cat "$WORK/console.port")"
BAD_URL="http://127.0.0.1:$(cat "$WORK/bad-console.port")"
OTHER_URL="http://127.0.0.1:$(cat "$WORK/other-console.port")"
CONTROL_URL="http://127.0.0.1:$(cat "$WORK/control-console.port")"

desktop_env() {
  local run=$1
  shift
  env -u AGRO_CONSOLE_URL -u AGRO_CONSOLE_TOKEN -u SSH_CONNECTION -u SSH_TTY -u WAYLAND_DISPLAY \
    DISPLAY=:99 SHELL=/bin/sh PATH="$WORK/bin:$PATH" \
    HOME="$WORK/home" XDG_CONFIG_HOME="$WORK/config-$run" OPENER_LOG="$WORK/opener-$run.log" "$@"
}

show() {
  local run=$1 status=$2
  sleep 1
  tr -d '\r' < "$WORK/transcript-$run.txt"
  echo "--- exit status: $status"
  echo "--- opener record:"
  if [ -e "$WORK/opener-$run.log" ]; then cat "$WORK/opener-$run.log"; else echo "none: the opener did not run"; fi
  echo "--- files in the temporary XDG_CONFIG_HOME:"
  if [ -d "$WORK/config-$run" ]; then (cd "$WORK/config-$run" && find . -type f); else echo "none"; fi
}
echo "$URL"
echo "$BAD_URL"
echo "$OTHER_URL"
echo "$CONTROL_URL"
```

Observed output:

```text
http://127.0.0.1:45535
http://127.0.0.1:39139
http://127.0.0.1:46375
http://127.0.0.1:36813
```

## A. Desktop terminal

Run the login with a terminal and a display.

```bash
desktop_env A /usr/bin/script -qec "$NODE $CLI auth login --url $URL" /dev/null > "$WORK/transcript-A.txt" < /dev/null
show A $?
```

Observed output:

```text
Open http://127.0.0.1:45535/cli?code=BCDF-GHJK
For manual entry, open http://127.0.0.1:45535/cli and enter the code BCDF-GHJK
Before you approve, compare the code in the browser with the code in this terminal.
Waiting for approval...
logged in to http://127.0.0.1:45535 as dummy-user
--- exit status: 0
--- opener record:
argument count: 1
argument: http://127.0.0.1:45535/cli?code=BCDF-GHJK
--- files in the temporary XDG_CONFIG_HOME:
./agro/console.json
```

Expected: the link has the origin of the console URL. The opener gets the link
with the code as its only argument. The login succeeds. Expected exit status: 0.

## B. Stdout is not a terminal

Send stdout to a file. `DISPLAY` stays set.

```bash
desktop_env B "$NODE" "$CLI" auth login --url "$URL" > "$WORK/transcript-B.txt" 2>&1 < /dev/null
show B $?
```

Observed output:

```text
Open http://127.0.0.1:45535/cli?code=BCDF-GHJK
For manual entry, open http://127.0.0.1:45535/cli and enter the code BCDF-GHJK
Before you approve, compare the code in the browser with the code in this terminal.
Waiting for approval...
logged in to http://127.0.0.1:45535 as dummy-user
--- exit status: 0
--- opener record:
none: the opener did not run
--- files in the temporary XDG_CONFIG_HOME:
./agro/console.json
```

Expected: the CLI prints the link and the line for manual entry. The opener does
not run. Expected exit status: 0.

## C1. SSH session with `SSH_CONNECTION`

Run the login with a terminal, a display, and `SSH_CONNECTION`.

```bash
desktop_env C1 SSH_CONNECTION="192.0.2.1 50000 192.0.2.2 22" /usr/bin/script -qec "$NODE $CLI auth login --url $URL" /dev/null > "$WORK/transcript-C1.txt" < /dev/null
show C1 $?
```

Observed output:

```text
Open http://127.0.0.1:45535/cli?code=BCDF-GHJK
For manual entry, open http://127.0.0.1:45535/cli and enter the code BCDF-GHJK
Before you approve, compare the code in the browser with the code in this terminal.
Waiting for approval...
logged in to http://127.0.0.1:45535 as dummy-user
--- exit status: 0
--- opener record:
none: the opener did not run
--- files in the temporary XDG_CONFIG_HOME:
./agro/console.json
```

Expected: the opener does not run. The login succeeds. Expected exit status: 0.

## C2. SSH session with `SSH_TTY`

Run the login with a terminal, a display, and `SSH_TTY`.

```bash
desktop_env C2 SSH_TTY=/dev/pts/99 /usr/bin/script -qec "$NODE $CLI auth login --url $URL" /dev/null > "$WORK/transcript-C2.txt" < /dev/null
show C2 $?
```

Observed output:

```text
Open http://127.0.0.1:45535/cli?code=BCDF-GHJK
For manual entry, open http://127.0.0.1:45535/cli and enter the code BCDF-GHJK
Before you approve, compare the code in the browser with the code in this terminal.
Waiting for approval...
logged in to http://127.0.0.1:45535 as dummy-user
--- exit status: 0
--- opener record:
none: the opener did not run
--- files in the temporary XDG_CONFIG_HOME:
./agro/console.json
```

Expected: the opener does not run. The login succeeds. Expected exit status: 0.

## D. No opener on `PATH`

Set `PATH` to an empty directory. The first output line shows that `PATH` holds no
`xdg-open` program.

```bash
desktop_env D PATH="$WORK/empty" /usr/bin/script -qec "command -v xdg-open || echo 'xdg-open is not on PATH'; $NODE $CLI auth login --url $URL" /dev/null > "$WORK/transcript-D.txt" < /dev/null
show D $?
```

Observed output:

```text
xdg-open is not on PATH
Open http://127.0.0.1:45535/cli?code=BCDF-GHJK
For manual entry, open http://127.0.0.1:45535/cli and enter the code BCDF-GHJK
Before you approve, compare the code in the browser with the code in this terminal.
Waiting for approval...
logged in to http://127.0.0.1:45535 as dummy-user
--- exit status: 0
--- opener record:
none: the opener did not run
--- files in the temporary XDG_CONFIG_HOME:
./agro/console.json
```

Expected: the CLI prints no error. The login succeeds. Expected exit status: 0.

## E. Failure path: unsafe `verification_uri`

Run the login against the second fake console.

```bash
desktop_env E /usr/bin/script -qec "$NODE $CLI auth login --url $BAD_URL" /dev/null > "$WORK/transcript-E.txt" < /dev/null
show E $?
```

Observed output:

```text
agro auth login: unexpected device authorization response
--- exit status: 1
--- opener record:
none: the opener did not run
--- files in the temporary XDG_CONFIG_HOME:
none
```

Expected: the CLI prints the error, writes no credentials, and prints no link. The
opener does not run. Expected exit status: 1.

## E2. Link on another console

Run the login against the third fake console with a terminal and a display.

```bash
desktop_env E2 /usr/bin/script -qec "$NODE $CLI auth login --url $OTHER_URL" /dev/null > "$WORK/transcript-E2.txt" < /dev/null
show E2 $?
```

Observed output:

```text
Open https://other.example/cli?code=BCDF-GHJK
For manual entry, open https://other.example/cli and enter the code BCDF-GHJK
Before you approve, compare the code in the browser with the code in this terminal.
Waiting for approval...
logged in to http://127.0.0.1:46375 as dummy-user
--- exit status: 0
--- opener record:
none: the opener did not run
--- files in the temporary XDG_CONFIG_HOME:
./agro/console.json
```

Expected: the CLI prints the link. The opener does not run. The login succeeds.
Expected exit status: 0.

## E3. Failure path: escape character in `verification_uri`

Run the login against the fourth fake console.

```bash
desktop_env E3 /usr/bin/script -qec "$NODE $CLI auth login --url $CONTROL_URL" /dev/null > "$WORK/transcript-E3.txt" < /dev/null
show E3 $?
echo "--- escape characters in the transcript: $(tr -cd '\033' < "$WORK/transcript-E3.txt" | wc -c)"
```

Observed output:

```text
agro auth login: unexpected device authorization response
--- exit status: 1
--- opener record:
none: the opener did not run
--- files in the temporary XDG_CONFIG_HOME:
none
--- escape characters in the transcript: 0
```

Expected: the CLI prints one error line and does not print the `verification_uri`.
The CLI writes no credentials. The opener does not run. Expected exit status: 1.

## F. No device code and no token in the transcripts

Search each transcript and each log for the generated values. The search of the
stored credentials is the positive control.

```bash
echo "generated values: $(wc -l < "$WORK/private-values")"
echo "stored credentials that hold a generated value: $(grep -l -F -f "$WORK/private-values" "$WORK"/config-*/agro/console.json | wc -l)"
echo "transcripts checked: $(ls "$WORK"/transcript-*.txt | wc -l)"
grep -l -F -f "$WORK/private-values" "$WORK"/transcript-*.txt "$WORK"/opener-*.log "$WORK"/*console.log
echo "grep exit status: $?"
cat "$WORK/console.log"
for name in bad-console other-console control-console; do
  echo "--- $name:"
  cat "$WORK/$name.log"
done
```

Observed output:

```text
generated values: 14
stored credentials that hold a generated value: 6
transcripts checked: 8
grep exit status: 1
POST /api/cli/device 200 device
POST /api/cli/device/token 400 authorization_pending
POST /api/cli/device/token 200 approved
POST /api/cli/device 200 device
POST /api/cli/device/token 400 authorization_pending
POST /api/cli/device/token 200 approved
POST /api/cli/device 200 device
POST /api/cli/device/token 400 authorization_pending
POST /api/cli/device/token 200 approved
POST /api/cli/device 200 device
POST /api/cli/device/token 400 authorization_pending
POST /api/cli/device/token 200 approved
POST /api/cli/device 200 device
POST /api/cli/device/token 400 authorization_pending
POST /api/cli/device/token 200 approved
--- bad-console:
POST /api/cli/device 200 device
--- other-console:
POST /api/cli/device 200 device
POST /api/cli/device/token 400 authorization_pending
POST /api/cli/device/token 200 approved
--- control-console:
POST /api/cli/device 200 device
```

Expected: 14 generated values (8 device codes and 6 tokens). All 6 credentials files
hold a generated value. The `grep` command prints no file name, and its exit status
is 1. Thus no transcript and no log holds a device code or a token.

The logs of `console` and `other-console` show one pending poll and one approved
poll for each login. `bad-console` and `control-console` received no poll.

## G. Cleanup

Stop the fake consoles. Delete the dummy credentials and the generated values.

```bash
PIDS=("$CONSOLE_PID" "$BAD_CONSOLE_PID" "$OTHER_CONSOLE_PID" "$CONTROL_CONSOLE_PID")
kill "${PIDS[@]}"
wait "${PIDS[@]}"
for pid in "${PIDS[@]}"; do
  if kill -0 "$pid" 2> /dev/null; then echo "a fake console still runs"; else echo "fake console stopped"; fi
done
rm "${WORK:?}"/config-*/agro/console.json "${WORK:?}/private-values"
ls "$WORK"/config-*/agro/console.json "$WORK/private-values" 2> /dev/null | wc -l
```

Observed output:

```text
fake console stopped
fake console stopped
fake console stopped
fake console stopped
0
```

Expected: all fake consoles stopped, and 0 files with a generated value remain.
The other files stay in `$WORK`.

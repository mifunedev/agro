# Manual review: agro app and agro domain (US-009)

The console in this transcript is a fake. The fake is
`.agro/tasks/agro-app-domain/evidence/fake-console.mjs`. Its routes and
response shapes follow agro-console v1.31.0, as the unit tests of
`console-apps.ts` and `console-domains.ts` record them. The fake does not prove
the behavior of the real console. US-008 measures the real console.

Each output below is the observed stdout and stderr of the built CLI,
`.agro/cli/dist/agro.js`. Each exit status comes from the observed run.

## How the fake selects each result

| Input | Result from the fake |
|---|---|
| `--node otter` | A node with no app. Each route works. |
| `--node otter-2` | A fork of `otter`. The first promote write of an app to `otter-2` gets `409 PROMOTE_PROBE_PENDING`. The next promote write passes. |
| `--node otter-3` | A fork of `otter`. Each promote write to `otter-3` gets `409 PROMOTE_NOT_READY` with checks. |
| `--node brainy` | Each write gets `403 BRAIN_TOKEN_FORBIDDEN`. |
| `--node viewer` | Each write gets `403 FORBIDDEN`. |
| `--node noflags` | Each app and domain route gets `404 NOT_FOUND`. |
| `domain verify`, first call for a domain | `checks.txt` is `false`. |
| `domain verify`, next call for that domain | `checks.txt` is `true`. The state is `verified`. |
| A token other than `fake-console-dummy-token` | The fake sends `401 UNAUTHORIZED`. |

The fake binds to `127.0.0.1` on a free port. The fake opens no outgoing
connection. The fake logs each request line to stderr and logs no header. The
fake stops after 120 seconds with no request.

## Setup

Prerequisites: a checkout of the AGRO harness and Node 22 or newer. Run each
command in the sandbox, local, from the repository root.

1. Build the CLI:

   ```bash
   pnpm run build:harness
   ```

   Expected output ends with `dist/agro.js` and `Done`. Expected exit status: 0.

2. Make a new temp home:

   ```bash
   T=$(mktemp -d)
   ```

3. Start the fake console in a second Herdr pane, from the repository root:

   ```bash
   node .agro/tasks/agro-app-domain/evidence/fake-console.mjs
   ```

   Observed output: `fake console listening on http://127.0.0.1:43185 pid 1688130`.
   The port and the PID change on each run.

4. In the first pane, set `PORT` to the printed port:

   ```bash
   PORT=43185
   ```

Each step after this passes `HOME`, `AGRO_CONSOLE_URL`, and the dummy
`AGRO_CONSOLE_TOKEN` inline. Run the steps in this sequence. The fake keeps
state between the steps.

## A. Help and argument checks

Prerequisites: the setup. Runs in the sandbox, local.

1. Show the app help:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app --help
   ```

   Output (stdout):

   ```text
   Usage:
     agro app create [<app>] --node <node> --port <port> [--operator] [--json]
     agro app list --node <node> [--operator] [--json]
     agro app publish [<app>] --node <node> [--operator] [--json]
     agro app unpublish [<app>] --node <node> [--operator] [--json]
     agro app delete [<app>] --node <node> [--yes] [--operator] [--json]
     agro app promote [<app>] --node <node> --to <fork> [--yes] [--operator] [--json]

   An app is a port of a console node behind an HTTPS hostname. Without <app>,
   each verb acts on the default app of the node. `create` makes a private app.
   `publish` makes it public and `unpublish` makes it private again.
   `promote` moves the app and its domains to a fork of the node; the console
   offers no promotion back. `delete` and `promote` ask for confirmation;
   `--yes` or `-y` skips the question. Without a terminal on stdin and stdout,
   or with `--json`, they need `--yes`.

   Each verb reads the app revision before a write. Only `promote` sends its
   write again, every 2 seconds for up to 20 seconds while the console reports a
   pending probe. A conflict asks you to run the command again.

   The verbs need operator authority. They use AGRO_CONSOLE_TOKEN when it is
   set. Otherwise they use the brain token of the node, which the console refuses
   for these verbs, or else the credentials of `agro auth login`. On a node with
   a brain token, add `--operator` to skip the brain token.
   ```

   Stderr is empty. Exit status: 0.

2. Show the domain help:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js domain --help
   ```

   Output (stdout):

   ```text
   Usage:
     agro domain add <domain> --node <node> [--app <app>] [--operator] [--json]
     agro domain list --node <node> [--operator] [--json]
     agro domain verify <domain> --node <node> [--operator] [--json]
     agro domain remove <domain> --node <node> [--yes] [--operator] [--json]

   A domain is your own hostname for an app of a console node. Without --app,
   `add` attaches the domain to the default app of the node. `add` prints a
   CNAME record and a TXT record: create both at your DNS provider, then run
   `verify`. `verify` exits 0 only when the console finds both records. The
   domain serves traffic only when its state is active and the app is public.
   `remove` asks for confirmation; `--yes` or `-y` skips the question.
   Without a terminal on stdin and stdout, or with `--json`, it needs `--yes`.

   The verbs need operator authority. They use AGRO_CONSOLE_TOKEN when it is
   set. Otherwise they use the brain token of the node, which the console refuses
   for these verbs, or else the credentials of `agro auth login`. On a node with
   a brain token, add `--operator` to skip the brain token.
   ```

   Stderr is empty. Exit status: 0.

3. Failure path. Run a verb with no `--node`:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app list
   ```

   Output (stderr): `agro app list: --node <node> is required`. Stdout is empty. Exit status: 1.

4. Failure path. Give an empty app argument:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app create "" --node otter --port 3000
   ```

   Output (stderr): `agro app create: <app> is empty`. Stdout is empty. Exit status: 1.

## B. App verbs

Prerequisites: the setup. Runs in the sandbox, local.

1. Create the default app:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app create --node otter --port 3000
   ```

   Output (stdout):

   ```text
   created app (default) on node otter
     port: 3000
     state: ready
     visibility: private
     url: -
   the app is private; run agro app publish --node otter to make it public
   ```

   Stderr is empty. Exit status: 0. The URL is `-` because the default create
   response has no `url` field.

2. Create a named app:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app create web --node otter --port 4000
   ```

   Output (stdout):

   ```text
   created app web on node otter
     port: 4000
     state: ready
     visibility: private
     url: https://otter-web.apps.example
   the app is private; run agro app publish web --node otter to make it public
   ```

   Stderr is empty. Exit status: 0.

3. List the apps:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app list --node otter
   ```

   Output (stdout):

   ```text
   APP        PORT  STATE  VISIBILITY  URL
   (default)  3000  ready  private     https://otter.apps.example
   web        4000  ready  private     https://otter-web.apps.example
   ```

   Stderr is empty. Exit status: 0.

4. List the apps as JSON:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app list --node otter --json
   ```

   Output (stdout):

   ```text
   [{"node":"11111111-1111-4111-8111-111111111111","name":"","port":3000,"state":"ready","unavailableReason":null,"visibility":"private","revision":1,"url":"https://otter.apps.example"},{"node":"11111111-1111-4111-8111-111111111111","name":"web","port":4000,"state":"ready","unavailableReason":null,"visibility":"private","revision":1,"url":"https://otter-web.apps.example"}]
   ```

   Stderr is empty. Exit status: 0.

5. Publish the named app:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app publish web --node otter
   ```

   Output (stdout):

   ```text
   published app web on node otter
     port: 4000
     state: ready
     visibility: public
     url: https://otter-web.apps.example
   ```

   Stderr is empty. Exit status: 0.

6. Unpublish the named app:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app unpublish web --node otter
   ```

   Output (stdout):

   ```text
   unpublished app web on node otter
     port: 4000
     state: ready
     visibility: private
     url: https://otter-web.apps.example
   ```

   Stderr is empty. Exit status: 0.

7. Failure path. Delete the named app in a non-interactive run with no `--yes`:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app delete web --node otter </dev/null
   ```

   Output (stderr): `agro app delete: delete needs --yes or -y in a non-interactive run`.
   Stdout is empty. Exit status: 1. The app stays.

8. Failure path. Delete the named app with `--json` and no `--yes`:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app delete web --node otter --json </dev/null
   ```

   Output (stderr): `agro app delete: delete --json needs --yes or -y, because stdout carries only JSON`.
   Stdout is empty. Exit status: 1. The app stays.

## C. Domain verbs

Prerequisites: the setup and section B. Runs in the sandbox, local.

1. Add a domain to the named app:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js domain add shop.example.com --node otter --app web
   ```

   Output (stdout):

   ```text
   added domain shop.example.com to app web on node otter
     state: pending
     CNAME shop.example.com -> fallback.apps.example
     TXT _mifune-verify.shop.example.com = mifune-verify=fake-proof
   the domain serves traffic only when its state is active and app web is public; create both records, then run agro domain verify shop.example.com --node otter
   ```

   Stderr is empty. Exit status: 0.

2. List the domains:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js domain list --node otter
   ```

   Output (stdout):

   ```text
   DOMAIN            APP  STATE    ERROR
   shop.example.com  web  pending  -
   ```

   Stderr is empty. Exit status: 0.

3. Failure path. Verify the domain. The fake finds no TXT record on the first call:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js domain verify shop.example.com --node otter
   ```

   Output (stderr):

   ```text
   agro domain verify: the console did not find each DNS record of domain shop.example.com (state: pending)
     TXT _mifune-verify.shop.example.com: expected mifune-verify=fake-proof
   ```

   Stdout is empty. Exit status: 1.

4. Verify the domain again. The fake finds both records:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js domain verify shop.example.com --node otter
   ```

   Output (stdout):

   ```text
   verified domain shop.example.com on node otter: TXT and CNAME found
     state: verified
   ```

   Stderr is empty. Exit status: 0.

5. Remove the domain:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js domain remove shop.example.com --node otter --yes
   ```

   Output (stdout): `removed domain shop.example.com from node otter`. Stderr is empty. Exit status: 0.

6. List the domains again:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js domain list --node otter
   ```

   Output (stdout): `DOMAIN  APP  STATE  ERROR`, with no rows. Stderr is empty. Exit status: 0.

## D. Console refusals

Prerequisites: the setup. Runs in the sandbox, local.

1. Failure path. A brain-token 403:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app create --node brainy --port 3000
   ```

   Output (stderr): `agro app create: needs operator authority: rerun with --operator`.
   Stdout is empty. Exit status: 1.

2. Failure path. A role 403:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app create --node viewer --port 3000
   ```

   Output (stderr): `agro app create: needs the console role operator: HTTP 403 FORBIDDEN: Forbidden`.
   Stdout is empty. Exit status: 1.

3. Failure path. A disabled flag (404):

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app list --node noflags
   ```

   Output (stderr): `agro app list: HTTP 404 NOT_FOUND: Not found: check that the console turns on features.appAliases and features.multiApps`.
   Stdout is empty. Exit status: 1.

## E. Promote

Prerequisites: the setup and section B. Runs in the sandbox, local.

1. Failure path. Promote to the fork `otter-3`. The fake refuses with `PROMOTE_NOT_READY`:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app promote web --node otter --to otter-3 --yes
   ```

   Output (stderr):

   ```text
   agro app promote: fork otter-3 is not ready to serve app web (HTTP 409 PROMOTE_NOT_READY: The fork is not ready)
     node_running: passed
     node_key: passed
     port: failed
     acknowledged_port: failed
     probe: skipped
   ```

   Stdout is empty. Exit status: 1.

2. Promote to a fork with a pending probe. The command waits 2 seconds and
   sends the write again:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app promote web --node otter --to otter-2 --yes
   ```

   Output (stdout):

   ```text
   promoted app web from node otter to fork otter-2
     url: https://otter-web.apps.example
   ```

   Stderr is empty. Exit status: 0. The fake console log in the second pane
   shows two promote writes for this command. The first write got
   `PROMOTE_PROBE_PENDING`:

   ```text
   GET /api/nodes/otter
   GET /api/nodes/otter-2
   GET /api/nodes/11111111-1111-4111-8111-111111111111/apps
   POST /api/nodes/11111111-1111-4111-8111-111111111111/apps/web/promote
   POST /api/nodes/11111111-1111-4111-8111-111111111111/apps/web/promote
   ```

3. List the apps of the fork:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app list --node otter-2
   ```

   Output (stdout):

   ```text
   APP  PORT  STATE  VISIBILITY  URL
   web  4000  ready  private     https://otter-web.apps.example
   ```

   Stderr is empty. Exit status: 0.

## F. Cleanup

Prerequisites: sections B to E. Runs in the sandbox, local.

1. Delete the named app on the fork:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app delete web --node otter-2 --yes
   ```

   Output (stdout): `deleted app web on node otter-2`. Stderr is empty. Exit status: 0.

2. Delete the default app:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app delete --node otter --yes
   ```

   Output (stdout): `deleted app (default) on node otter`. Stderr is empty. Exit status: 0.

3. List the apps of `otter`:

   ```bash
   HOME=$T AGRO_CONSOLE_URL=http://127.0.0.1:$PORT AGRO_CONSOLE_TOKEN=fake-console-dummy-token node .agro/cli/dist/agro.js app list --node otter
   ```

   Output (stdout): `APP  PORT  STATE  VISIBILITY  URL`, with no rows. Stderr is empty. Exit status: 0.

4. Stop the fake console. Use the PID that the fake printed at start:

   ```bash
   kill 1688130
   ps -p 1688130
   ```

   Observed: `kill` exits 0. `ps -p` prints no process line and exits 1.

5. Delete the temp home:

   ```bash
   rm -rf "$T"
   ```

   Expected exit status: 0. In the observed run, the temp home stayed empty
   until the delete. The CLI wrote no file to it.

## Checks on the observed run

- The dummy token `fake-console-dummy-token` occurs in no stdout, no stderr, and
  no fake console log line of the run.
- The CLI sends each console request to `AGRO_CONSOLE_URL`. The fake console
  log holds each request of the run. When `AGRO_CONSOLE_TOKEN` has a value,
  the CLI reads no brain token and no `agro auth login` credentials.
- The 2-second promote wait is the longest step of the run.

# Manual review: agro node cold-pause (US-004)

The console in this transcript is a local stub. The run called no live console,
and the transcript does not prove the behavior of the real console. The token
`stub-token` is a dummy value.

Each output below comes from one run of the built CLI, `.agro/cli/dist/agro.js`.
The port and each `requestedAt` value change on each run.

The stub holds two nodes:

| Index | Alias | UUID | Status |
|---|---|---|---|
| 7 | `quiet-otter` | `3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05` | `paused` |
| 8 | `busy-heron` | `a41d7e92-08bc-4f63-8b15-6c0e9d3f2a78` | `running` |

<details>
<summary>Stub source: <code>stub-console.mjs</code></summary>

```js
import { createServer } from "node:http";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const nodes = [
  { id: "3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05", orgIndex: 7, alias: "quiet-otter", status: "paused", pauseId: "0b9d5f6e-3c1a-4e57-8a42-9d7c6b5a4f10", requestedAt: null },
  { id: "a41d7e92-08bc-4f63-8b15-6c0e9d3f2a78", orgIndex: 8, alias: "busy-heron", status: "running", pauseId: null, requestedAt: null },
];

const server = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString();
  console.log(`${request.method} ${request.url} ${text || "-"}`);
  const send = (status, body) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  };
  const refuse = (status, code, error) => send(status, { error, code });
  if (request.headers.authorization !== "Bearer stub-token") return refuse(401, "UNAUTHORIZED", "Unauthorized");
  const match = /^\/api\/nodes\/([^/]+)(\/cold-pause)?$/.exec(request.url);
  if (match === null) return refuse(404, "NOT_FOUND", "Not found");
  const ref = decodeURIComponent(match[1]);
  if (match[2] === undefined) {
    const node = nodes.find(({ id, alias, orgIndex }) => [id, alias, String(orgIndex)].includes(ref));
    if (request.method !== "GET" || node === undefined) return refuse(404, "NOT_FOUND", "Computer not found");
    const { id, orgIndex, alias, status } = node;
    return send(200, { node: { id, orgIndex, alias, status } });
  }
  if (!UUID.test(ref)) return refuse(400, "BAD_REQUEST", "Invalid computer id");
  const node = nodes.find(({ id }) => id === ref);
  if (node === undefined) return refuse(404, "NOT_FOUND", "Computer not found");
  if (request.method === "GET") {
    const moveToCold = node.pauseId === null ? "unavailable" : node.requestedAt === null ? "available" : "requested";
    return send(200, { id: node.id, moveToCold, pauseId: node.pauseId, requestedAt: node.requestedAt });
  }
  if (request.method !== "POST") return refuse(405, "METHOD_NOT_ALLOWED", "Method not allowed");
  if (node.status !== "paused") return refuse(409, "NODE_NOT_PAUSED", "Computer is not paused");
  if (JSON.parse(text || "{}").pauseId !== node.pauseId) return refuse(409, "COLD_PAUSE_CHANGED", "The pause changed");
  node.requestedAt ??= new Date().toISOString();
  send(202, { id: node.id, status: node.status, requestedAt: node.requestedAt });
});

server.listen(0, "127.0.0.1", () => console.log(`listening on http://127.0.0.1:${server.address().port}`));
```

</details>

## A. Setup

Prerequisites: a checkout of the AGRO harness, and Node 22 or newer. Run each
command in this file in one shell, in the sandbox, local, from the repository root.

1. Build the CLI:

   ```bash
   pnpm run build
   ```

   Observed output:

   ```text
   dist/agro.js  657.0kb
   ```

   Expected exit status: 0.

2. Make an empty directory for the stub, and a new temporary home in that directory:

   ```bash
   D=$(mktemp -d)
   T=$(mktemp -d "$D/home.XXXXXX")
   ```

   Expected exit status: 0.

3. Save the stub source above as `$D/stub-console.mjs`.

4. Start the stub in the background:

   ```bash
   node "$D/stub-console.mjs" >"$D/requests.log" & STUB=$!
   sleep 1
   cat "$D/requests.log"
   ```

   Observed output:

   ```text
   listening on http://127.0.0.1:43653
   ```

   Expected exit status: 0.

5. Define a function that runs the built CLI with the temporary home and the stub URL:

   ```bash
   URL=$(sed -n 's/^listening on //p' "$D/requests.log")
   agro_stub() { env -i PATH="$PATH" HOME="$T" AGRO_CONSOLE_URL="$URL" AGRO_CONSOLE_TOKEN=stub-token node .agro/cli/dist/agro.js "$@"; }
   ```

   Expected exit status: 0.

## B. Read and request the move

Prerequisites: the shell and the stub from part A.

1. Read the state of the move:

   ```bash
   agro_stub node cold-pause quiet-otter --status --operator
   ```

   Observed output:

   ```text
   hand: #7 quiet-otter
   move to cold: available
   pause id: 0b9d5f6e-3c1a-4e57-8a42-9d7c6b5a4f10
   requested at: -
   ```

   Expected exit status: 0.

2. Request the move:

   ```bash
   agro_stub node cold-pause quiet-otter --operator
   ```

   Observed output:

   ```text
   requested cold storage for hand quiet-otter at 2027-01-01T22:52:03.221Z
   ```

   Expected exit status: 0.

3. Repeat the request:

   ```bash
   agro_stub node cold-pause quiet-otter --operator
   ```

   Observed output:

   ```text
   requested cold storage for hand quiet-otter at 2027-01-01T22:52:03.221Z
   ```

   The `requestedAt` value is the value of step 2. Expected exit status: 0.

4. Read the state as JSON:

   ```bash
   agro_stub node cold-pause quiet-otter --status --json --operator
   ```

   Observed output:

   ```text
   {"id":"3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05","index":7,"alias":"quiet-otter","moveToCold":"requested","pauseId":"0b9d5f6e-3c1a-4e57-8a42-9d7c6b5a4f10","requestedAt":"2027-01-01T22:52:03.221Z"}
   ```

   Expected exit status: 0.

5. Request the move with JSON output:

   ```bash
   agro_stub node cold-pause quiet-otter --json --operator
   ```

   Observed output:

   ```text
   {"id":"3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05","index":7,"alias":"quiet-otter","status":"paused","requestedAt":"2027-01-01T22:52:03.221Z"}
   ```

   Expected exit status: 0.

6. Read the state by index:

   ```bash
   agro_stub node cold-pause 7 --status --operator
   ```

   Observed output:

   ```text
   hand: #7 quiet-otter
   move to cold: requested
   pause id: 0b9d5f6e-3c1a-4e57-8a42-9d7c6b5a4f10
   requested at: 2027-01-01T22:52:03.221Z
   ```

   Expected exit status: 0.

## C. Failure paths

Prerequisites: the shell and the stub from part A.

1. Send an alias directly to the `/cold-pause` route of the stub:

   ```bash
   curl -s -w '\nHTTP %{http_code}\n' -H 'authorization: Bearer stub-token' "$URL/api/nodes/quiet-otter/cold-pause"
   ```

   Observed output:

   ```text
   {"error":"Invalid computer id","code":"BAD_REQUEST"}
   HTTP 400
   ```

   The stub refuses an alias, so part B passes only with the UUID. Expected exit status: 0.

2. Request the move of a running hand:

   ```bash
   agro_stub node cold-pause busy-heron --operator
   ```

   Observed output:

   ```text
   agro node cold-pause: hand busy-heron is running: cold-pause needs a paused hand
   ```

   Expected exit status: 1.

3. Use an unknown flag:

   ```bash
   agro_stub node cold-pause quiet-otter --force --operator
   ```

   Observed output:

   ```text
   agro node cold-pause: unknown flag "--force"
   ```

   Expected exit status: 1.

4. Use the docker provider:

   ```bash
   agro_stub node cold-pause quiet-otter --provider docker
   ```

   Observed output:

   ```text
   agro node cold-pause: cold-pause applies only to console hands
   ```

   Expected exit status: 1.

5. Run the command without a token:

   ```bash
   env -i PATH="$PATH" HOME="$T" AGRO_CONSOLE_URL="$URL" node .agro/cli/dist/agro.js node cold-pause quiet-otter --operator
   ```

   Observed output:

   ```text
   not logged in to agro-console: run agro auth login
   ```

   Expected exit status: 2.

## D. Request log

Prerequisites: parts B and C are complete.

1. Print the requests that the stub received. Each line is `METHOD path body`, and `-` is an empty body:

   ```bash
   grep -v listening "$D/requests.log"
   ```

   Observed output:

   ```text
   GET /api/nodes/quiet-otter -
   GET /api/nodes/3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05/cold-pause -
   GET /api/nodes/quiet-otter -
   GET /api/nodes/3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05/cold-pause -
   POST /api/nodes/3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05/cold-pause {"pauseId":"0b9d5f6e-3c1a-4e57-8a42-9d7c6b5a4f10"}
   GET /api/nodes/quiet-otter -
   GET /api/nodes/3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05/cold-pause -
   POST /api/nodes/3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05/cold-pause {"pauseId":"0b9d5f6e-3c1a-4e57-8a42-9d7c6b5a4f10"}
   GET /api/nodes/quiet-otter -
   GET /api/nodes/3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05/cold-pause -
   GET /api/nodes/quiet-otter -
   GET /api/nodes/3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05/cold-pause -
   POST /api/nodes/3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05/cold-pause {"pauseId":"0b9d5f6e-3c1a-4e57-8a42-9d7c6b5a4f10"}
   GET /api/nodes/7 -
   GET /api/nodes/3f2b8c1e-5d47-4a90-9c36-1e8f7a2b4d05/cold-pause -
   GET /api/nodes/quiet-otter/cold-pause -
   GET /api/nodes/busy-heron -
   GET /api/nodes/a41d7e92-08bc-4f63-8b15-6c0e9d3f2a78/cold-pause -
   ```

   Expected exit status: 0.

The log shows these facts:

- The CLI resolves each alias or index before each `/cold-pause` request.
- Each `/cold-pause` request from the CLI carries the UUID. The one line with
  `quiet-otter/cold-pause` is the `curl` command of part C, step 1.
- The `--status` form sends no `POST`.
- The running hand gets no `POST`.
- Steps 3, 4, and 5 of part C send no request.

## E. Cleanup

1. Stop the stub:

   ```bash
   kill "$STUB"; wait "$STUB"
   ```

   Expected exit status: 143.

2. Confirm that the port is free:

   ```bash
   curl -sS --max-time 2 "$URL/"
   ```

   Observed output:

   ```text
   curl: (7) Failed to connect to 127.0.0.1 port 43653 after 0 ms: Could not connect to server
   ```

   Expected exit status: 7.

3. Delete the temporary directory:

   ```bash
   rm -r "$D"
   ```

   Expected exit status: 0.

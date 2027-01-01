import { execFile, spawn, spawnSync } from "node:child_process";
import { EventEmitter, once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { request as httpRequest, Server as HttpServer, type IncomingHttpHeaders, type OutgoingHttpHeaders } from "node:http";
import {
  constants,
  createServer as createHttp2Server,
  type Http2Session,
  type IncomingHttpHeaders as StreamHeaders,
  type ServerHttp2Stream,
  type SessionOptions,
} from "node:http2";
import { createConnection, createServer, Server, type AddressInfo, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buffer, text } from "node:stream/consumers";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runAccess } from "../../commands/access.js";
import {
  isConsoleConnector,
  isPeerOfUser,
  readHelperStatus,
  startAccessHelper,
  type AccessHelper,
  type AccessHelperOptions,
} from "../access-channel.js";

const CANARY = "canary-7f3a";
const NO_CONNECTION = "Console has no connection to this node. Run `agro access status`.";
const FAILED = "The access service did not complete the request.";
const MIB = 1024 * 1024;

let root: string;
let socketPath: string;
let logs: string[];
const closers: Array<() => unknown> = [];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "access-"));
  socketPath = join(root, "run", "access.sock");
  logs = [];
});

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
  rmSync(root, { recursive: true, force: true });
});

async function freePort(): Promise<number> {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, "close");
  return port;
}

type RunningHelper = AccessHelper & { port: number; gitPort: number };

async function startHelper(options: Partial<AccessHelperOptions> = {}): Promise<RunningHelper> {
  const port = options.port ?? (await freePort());
  const gitPort = options.gitPort ?? (await freePort());
  const helper = await startAccessHelper({
    log: (line) => logs.push(line),
    socketPath,
    acceptsPeer: () => true,
    acceptsGitPeer: () => true,
    ...options,
    port,
    gitPort,
  });
  closers.push(() => helper.close());
  return { ...helper, port, gitPort };
}

async function closeOf(socket: Socket): Promise<void> {
  if (!socket.closed) await once(socket, "close");
}

async function until(condition: () => boolean): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("condition not reached");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

interface Call {
  stream: ServerHttp2Stream;
  headers: StreamHeaders;
}

function dial(port: number): Socket {
  const socket = createConnection({ host: "127.0.0.1", port });
  closers.push(() => socket.destroy());
  socket.on("error", () => {});
  return socket;
}

async function connect(port: number, onCall: (call: Call) => void = () => {}, options: SessionOptions = {}) {
  const before = logs.length;
  const calls: Call[] = [];
  const server = createHttp2Server(options);
  const sessions: Http2Session[] = [];
  server.on("session", (session) => {
    sessions.push(session);
    session.on("error", () => {});
  });
  server.on("stream", (stream, headers) => {
    stream.on("error", () => {});
    calls.push({ stream, headers });
    onCall({ stream, headers });
  });
  const socket = dial(port);
  await once(socket, "connect");
  server.emit("connection", socket);
  await until(() => logs.length > before);
  return {
    socket,
    calls,
    session: sessions[0],
    call: async (index: number): Promise<Call> => {
      await until(() => calls.length > index);
      return calls[index];
    },
  };
}

interface LocalCall {
  path?: string;
  method?: string;
  headers?: OutgoingHttpHeaders;
}

function open({ path = "/user", method = "GET", headers = {} }: LocalCall = {}, gitPort?: number) {
  const place = gitPort === undefined ? { socketPath } : { host: "127.0.0.1", port: gitPort };
  const request = httpRequest({ ...place, path, method, headers: { host: "api.github.com", ...headers }, agent: false });
  closers.push(() => request.destroy());
  const answer = new Promise<{ status?: number; headers: IncomingHttpHeaders; body: Promise<Buffer> }>((resolve, reject) => {
    request.on("error", reject);
    request.on("response", (response) => {
      const body = buffer(response);
      body.catch(() => {});
      resolve({ status: response.statusCode, headers: response.headers, body });
    });
  });
  answer.catch(() => {});
  return { request, answer };
}

async function read(call: LocalCall = {}, gitPort?: number) {
  const { request, answer } = open(call, gitPort);
  request.end();
  const { status, headers, body } = await answer;
  return { status, headers, body: (await body).toString() };
}

const gitCall = (path: string): LocalCall => ({ path, headers: { host: CANARY } });
const ok = ({ stream }: Call): void => {
  stream.respond({ ":status": 200 });
  stream.end("ok");
};

describe("access helper requests", () => {
  it("sends the method, the host, the path and the end-to-end headers of gh", async () => {
    const connector = await connect((await startHelper()).port, ({ stream }) => {
      stream.respond({ ":status": 201, "content-type": "application/json", "set-cookie": ["a=1", "b=2"], link: "<next>" });
      stream.end("{}");
    });
    const result = await read({
      path: "/repos/octo/demo?page=2",
      method: "PATCH",
      headers: {
        authorization: `token ${CANARY}`,
        connection: "close, X-Private",
        "x-private": CANARY,
        "keep-alive": "timeout=5",
        "proxy-authorization": CANARY,
        "proxy-connection": "close",
        te: "trailers",
        trailer: "x-sum",
        upgrade: "h2c",
        "http2-settings": "AAMAAABk",
        accept: "application/json",
      },
    });
    expect(result).toMatchObject({ status: 201, body: "{}" });
    expect(result.headers).toMatchObject({ "content-type": "application/json", "set-cookie": ["a=1", "b=2"], link: "<next>" });
    expect(Object.fromEntries(Object.entries(connector.calls[0].headers))).toEqual({
      ":method": "PATCH",
      ":scheme": "https",
      ":authority": "api.github.com",
      ":path": "/repos/octo/demo?page=2",
      accept: "application/json",
    });
    expect(logs).toEqual([expect.stringContaining("listening"), "connector connected"]);
  });

  it("sends the agreed settings and window sizes", async () => {
    const connector = await connect((await startHelper()).port, ok);
    await read();
    expect(connector.session.remoteSettings).toMatchObject({ enablePush: false, initialWindowSize: MIB });
    await until(() => connector.session.state.remoteWindowSize === 2 * MIB - 2);
  });

  it("answers the Expect header itself", async () => {
    const connector = await connect((await startHelper()).port, ok);
    const { request, answer } = open({ method: "POST", headers: { expect: "100-continue", "content-length": 2 } });
    request.flushHeaders();
    await once(request, "continue");
    request.end("hi");
    expect((await answer).status).toBe(200);
    expect(connector.calls[0].headers.expect).toBeUndefined();
  });

  it("streams a large body in both directions with back pressure", async () => {
    const connector = await connect((await startHelper()).port);
    const sent = Buffer.alloc(8 * MIB, "abcdefg");
    const { request, answer } = open({ method: "POST" });
    let flushed = false;
    request.write(sent, () => { flushed = true; });
    const { stream } = await connector.call(0);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(flushed).toBe(false);
    request.end();
    stream.respond({ ":status": 200 });
    stream.pipe(stream);
    expect((await (await answer).body).equals(sent)).toBe(true);
  });

  it("opens at most 16 streams and starts the others in order", async () => {
    const connector = await connect((await startHelper()).port);
    const results = [];
    for (let index = 0; index < 16; index += 1) results.push(read({ path: `/${index}` }));
    await connector.call(15);
    results.push(read({ path: "/first" }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    const gone = open({ path: "/gone" });
    gone.request.end();
    await new Promise((resolve) => setTimeout(resolve, 30));
    results.push(read({ path: "/second" }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    gone.request.destroy();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(connector.calls).toHaveLength(16);
    ok(connector.calls[0]);
    expect((await connector.call(16)).headers[":path"]).toBe("/first");
    ok(connector.calls[1]);
    expect((await connector.call(17)).headers[":path"]).toBe("/second");
    for (const call of connector.calls.slice(2)) ok(call);
    expect((await Promise.all(results)).every(({ status }) => status === 200)).toBe(true);
    expect(connector.calls).toHaveLength(18);
  });

  it("answers 503 for a refused stream", async () => {
    await connect((await startHelper()).port, ({ stream }) => stream.close(constants.NGHTTP2_REFUSED_STREAM));
    expect((await read()).status).toBe(503);
  });

  it.each([constants.NGHTTP2_INTERNAL_ERROR, constants.NGHTTP2_NO_ERROR])("answers 502 for reset %i before an answer", async (code) => {
    await connect((await startHelper()).port, ({ stream }) => stream.close(code));
    const result = await read();
    expect(result.status).toBe(502);
    expect(JSON.parse(result.body)).toEqual({ message: FAILED });
  });

  it("answers 504 after the idle limit and resets the stream", async () => {
    const connector = await connect((await startHelper({ idleMs: 100 })).port);
    expect((await read()).status).toBe(504);
    await until(() => connector.calls[0].stream.destroyed);
  });

  it("destroys an answer that stops for the idle limit, and keeps a slow answer", async () => {
    const connector = await connect((await startHelper({ idleMs: 300 })).port);
    const { request, answer } = open();
    request.end();
    const { stream } = await connector.call(0);
    stream.respond({ ":status": 200 });
    for (let index = 0; index < 5; index += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      stream.write("x");
    }
    const { status, body } = await answer;
    expect(status).toBe(200);
    expect(stream.destroyed).toBe(false);
    await expect(body).rejects.toThrow("aborted");
  });
});

describe("access helper cancellation", () => {
  it("resets only the stream of a client that goes away, and ends no cut upload", async () => {
    const connector = await connect((await startHelper()).port);
    const other = open({ path: "/other" });
    other.request.end();
    const kept = await connector.call(0);
    const upload = open({ method: "POST" });
    upload.request.write("part");
    const { stream } = await connector.call(1);
    let ended = false;
    stream.on("data", () => upload.request.destroy());
    stream.on("end", () => { ended = !stream.aborted && stream.rstCode === 0; });
    await until(() => stream.closed && stream.destroyed);
    expect(ended).toBe(false);
    expect(stream.rstCode).not.toBe(constants.NGHTTP2_NO_ERROR);
    ok(kept);
    expect((await other.answer).status).toBe(200);
  });

  it("gives the whole early answer when the server resets a running upload", async () => {
    const early = Buffer.alloc(3 * MIB, "denied ");
    const { port, gitPort } = await startHelper();
    await connect(port, ({ stream }) => {
      stream.respond({ ":status": 403 });
      stream.end(early);
      stream.on("finish", () => stream.close(constants.NGHTTP2_NO_ERROR));
    });
    const upload = { path: "http://github.com/octo/demo", method: "POST", headers: { connection: "keep-alive" } };
    const { request, answer } = open(upload, gitPort);
    request.write(Buffer.alloc(4 * MIB));
    const { status, body } = await answer;
    expect(status).toBe(403);
    expect((await body).equals(early)).toBe(true);
    request.end(Buffer.alloc(4 * MIB));
    await once(request, "finish");
  });

  it.each<[string, (stream: ServerHttp2Stream, socket: Socket) => void]>([
    ["a reset stream", (stream) => stream.destroy(new Error("cut"))],
    ["a cancelled stream", (stream) => stream.destroy(new DOMException("cut", "AbortError"))],
    ["a killed connection", (_stream, socket) => socket.destroy()],
  ])("breaks the chunked answer of %s", async (_name, cut) => {
    const connector = await connect((await startHelper()).port);
    const { request, answer } = open();
    request.end();
    const { stream } = await connector.call(0);
    stream.respond({ ":status": 200 });
    stream.write("part");
    const { headers, body } = await answer;
    expect(headers["transfer-encoding"]).toBe("chunked");
    cut(stream, connector.socket);
    await expect(body).rejects.toThrow("aborted");
  });
});

describe("access helper connections", () => {
  it("fails running and waiting requests when the connector goes away", async () => {
    const connector = await connect((await startHelper()).port);
    const running = Array.from({ length: 16 }, () => read());
    await connector.call(15);
    const waiting = read({ path: "/waiting" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    connector.socket.destroy();
    expect((await Promise.all(running)).map(({ status }) => status)).toEqual(Array(16).fill(502));
    expect((await waiting).status).toBe(503);
    expect(connector.calls).toHaveLength(16);
    await until(() => logs.at(-1) === "connector disconnected");
  });

  it("replaces the connector and repeats no request", async () => {
    const { port } = await startHelper();
    const old = await connect(port);
    const result = read();
    await old.call(0);
    const replacement = await connect(port, ok);
    expect(logs.at(-1)).toBe("connector replaced");
    expect((await result).status).toBe(502);
    await closeOf(old.socket);
    expect(replacement.calls).toEqual([]);
    expect((await read()).status).toBe(200);
    expect(logs).not.toContain("connector disconnected");
  });

  it("keeps the connector while a new connection sends no settings, and drops that connection", async () => {
    const { port } = await startHelper({ settingsMs: 150 });
    await connect(port, ok);
    const silent = dial(port);
    silent.resume();
    await closeOf(silent);
    await until(() => logs.at(-1) === "connection dropped");
    expect(logs.slice(1)).toEqual(["connector connected", "connection dropped"]);
    expect((await read()).status).toBe(200);
  });

  it("is not connected before the settings arrive", async () => {
    const { port } = await startHelper();
    const silent = dial(port);
    await once(silent, "data");
    expect(await readHelperStatus(socketPath)).toEqual({ helper: true, connector: false });
    expect((await read()).status).toBe(503);
  });

  it("drops a connector that breaks the protocol", async () => {
    const { port } = await startHelper();
    const connector = dial(port);
    connector.resume();
    connector.write(Buffer.from("000000040000000000", "hex"));
    await until(() => logs.at(-1) === "connector connected");
    connector.write(Buffer.from("00000100000000000000", "hex"));
    await closeOf(connector);
    await until(() => logs.at(-1) === "connector disconnected");
    expect((await read()).status).toBe(503);
  });

  it("sends no new request after GOAWAY and completes the running request", async () => {
    const connector = await connect((await startHelper()).port);
    const running = read();
    const call = await connector.call(0);
    connector.session.goaway(constants.NGHTTP2_NO_ERROR, call.stream.id);
    while ((await readHelperStatus(socketPath)).connector);
    expect((await read()).status).toBe(503);
    ok(call);
    expect((await running).status).toBe(200);
    expect(connector.calls).toHaveLength(1);
  });

  it("stops while a connector that sent GOAWAY keeps its end open", async () => {
    const helper = await startHelper();
    const stalled = createConnection({ host: "127.0.0.1", port: helper.port, allowHalfOpen: true });
    closers.push(() => stalled.destroy());
    stalled.on("error", () => {});
    stalled.resume();
    stalled.write(Buffer.from("000000040000000000", "hex"));
    await until(() => logs.at(-1) === "connector connected");
    stalled.write(Buffer.from("0000080700000000000000000000000000", "hex"));
    await once(stalled, "end");
    await helper.close();
    expect(stalled.writable).toBe(true);
  });

  it("answers 503 on both endpoints without a connector", async () => {
    const { gitPort } = await startHelper();
    const gh = await read();
    expect(gh).toMatchObject({ status: 503, headers: { "content-type": "application/json" } });
    expect(JSON.parse(gh.body)).toEqual({ message: NO_CONNECTION });
    const git = await read(gitCall("http://github.com/octo/demo"), gitPort);
    expect(git).toMatchObject({ status: 503, headers: { "content-type": "text/plain" }, body: `${NO_CONNECTION}\n` });
  });
});

describe("access helper git port", () => {
  it.each([
    ["http://github.com/octo/demo.git/info/refs?service=git-upload-pack", "/octo/demo.git/info/refs?service=git-upload-pack"],
    ["http://GitHub.com:80/octo/demo", "/octo/demo"],
  ])("sends %s to github.com", async (target, path) => {
    const { port, gitPort } = await startHelper();
    const connector = await connect(port, ok);
    expect((await read(gitCall(target), gitPort)).status).toBe(200);
    expect(connector.calls[0].headers).toMatchObject({ ":scheme": "https", ":authority": "github.com", ":path": path });
  });

  it.each([
    "/octo/demo",
    "https://github.com/octo/demo",
    "http://github.com",
    "http://github.com:8080/octo/demo",
    "http://github.com.example/octo/demo",
    "http://github.com@example.com/octo/demo",
    "http://user@github.com/octo/demo",
    "http://api.github.com/user",
  ])("refuses %s", async (target) => {
    const { port, gitPort } = await startHelper();
    const connector = await connect(port, ok);
    const result = await read({ path: target, headers: { host: "github.com" } }, gitPort);
    expect(result).toMatchObject({ status: 403, headers: { "content-type": "text/plain" } });
    expect(connector.calls).toEqual([]);
  });

  it("refuses an upgrade and CONNECT", async () => {
    const { port, gitPort } = await startHelper();
    const connector = await connect(port, ok);
    const upgrade = { path: "http://github.com/octo/demo", headers: { connection: "upgrade", upgrade: "websocket" } };
    expect((await read(upgrade, gitPort)).status).toBe(403);
    const tunnel = dial(gitPort);
    tunnel.write("CONNECT github.com:443 HTTP/1.1\r\nhost: github.com:443\r\n\r\n");
    expect(await text(tunnel)).toMatch(/^HTTP\/1\.1 403 /);
    expect(connector.calls).toEqual([]);
  });

  it("closes the connection of another user without an answer", async () => {
    const { port, gitPort } = await startHelper({ acceptsGitPeer: () => false });
    const connector = await connect(port, ok);
    await expect(read(gitCall("http://github.com/octo/demo"), gitPort)).rejects.toThrow();
    expect(connector.calls).toEqual([]);
  });

  it.runIf(process.platform === "linux")("accepts the user of the helper by default", async () => {
    const { port, gitPort } = await startHelper({ acceptsGitPeer: undefined });
    await connect(port, ok);
    expect((await read(gitCall("http://github.com/octo/demo"), gitPort)).status).toBe(200);
  });

  it("carries a clone and a push of git", { timeout: 30_000 }, async ({ skip }) => {
    if (spawnSync("git", ["--version"]).status !== 0) skip();
    const env = { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0" };
    const { port, gitPort } = await startHelper();
    const git = (...args: string[]) =>
      promisify(execFile)("git", ["-c", "user.name=a", "-c", "user.email=a@example.com", "-c", `http.proxy=http://127.0.0.1:${gitPort}`, ...args], { cwd: root, env });
    await git("init", "-q", "--bare", "served/octo/demo.git");
    await git("-C", "served/octo/demo.git", "config", "http.receivepack", "true");
    await git("init", "-q", "first");
    writeFileSync(join(root, "first", "large"), Buffer.from(Array.from({ length: 3 * MIB }, () => Math.random() * 256)));
    await git("-C", "first", "add", "large");
    await git("-C", "first", "commit", "-qm", "first");

    await connect(port, ({ stream, headers }) => {
      const url = new URL(String(headers[":path"]), "http://github.com");
      const backend = spawn("git", ["http-backend"], {
        env: {
          ...env,
          GIT_PROJECT_ROOT: join(root, "served"),
          GIT_HTTP_EXPORT_ALL: "1",
          REQUEST_METHOD: String(headers[":method"]),
          PATH_INFO: url.pathname,
          QUERY_STRING: url.search.slice(1),
          CONTENT_TYPE: headers["content-type"] ?? "",
          HTTP_CONTENT_ENCODING: String(headers["content-encoding"] ?? ""),
          HTTP_GIT_PROTOCOL: String(headers["git-protocol"] ?? ""),
        },
      });
      stream.pipe(backend.stdin);
      void buffer(backend.stdout).then((output) => {
        const end = output.indexOf("\r\n\r\n");
        const fields = output.subarray(0, end).toString().split("\r\n").map((line) => line.split(": "));
        const { Status: status = "200", ...rest } = Object.fromEntries(fields) as Record<string, string>;
        stream.respond({ ":status": parseInt(status, 10), ...rest });
        stream.end(output.subarray(end + 4));
      });
    });
    await git("-C", "first", "push", "-q", "http://github.com/octo/demo.git", "HEAD:refs/heads/main");
    await git("clone", "-q", "-b", "main", "http://github.com/octo/demo.git", "second");
    const pushed = readFileSync(join(root, "first", "large"));
    expect(readFileSync(join(root, "second", "large")).equals(pushed)).toBe(true);
  });
});

describe("access helper peer check", () => {
  const header = "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode";
  const row = (local: string, remote: string, uid: number, state = "01") =>
    `   0: ${local} ${remote} ${state} 00000000:00000000 00:00000000 00000000 ${String(uid).padStart(5)}        0 115774903 1 0000000000000000 20 4 30 10 -1`;
  const table = (...rows: string[]) => `${[header, ...rows].map((line) => line.padEnd(149)).join("\n")}\n`;
  const listening = row("0100007F:45E5", "00000000:0000", 1000, "0A");
  const accepted = (uid: number) => row("0100007F:45E5", "0100007F:9C4B", uid);
  const peer = (uid: number) => row("0100007F:9C4B", "0100007F:45E5", uid);
  const passwd = (uid: string) => `root:x:0:0:root:/root:/bin/bash\nnotagroaccess:x:1000:1000::/:/bin/sh\nagroaccess:x:${uid}:998::/nonexistent:/usr/sbin/nologin\n`;
  const ends = { remoteAddress: "127.0.0.1", remotePort: 40011, localAddress: "127.0.0.1", localPort: 17893 };
  const reader = (files: Record<string, string>) => (path: string) => {
    if (files[path] === undefined) throw new Error("ENOENT");
    return files[path];
  };
  const check = (files: Record<string, string>, socket: Parameters<typeof isConsoleConnector>[0] = ends) =>
    isConsoleConnector(socket, reader(files));
  const files = (tcp: string, accounts = passwd("997")) => ({ "/proc/net/tcp": tcp, "/etc/passwd": accounts });

  it("accepts the connection of the access account", () => {
    expect(check(files(table(listening, accepted(1000), peer(997))))).toBe(true);
  });

  it.each<[string, string]>([
    ["another user", table(listening, accepted(997), peer(1000))],
    ["root", table(listening, accepted(997), peer(0))],
    ["another peer port", table(listening, row("0100007F:9C4C", "0100007F:45E5", 997))],
    ["another listener port", table(listening, row("0100007F:9C4B", "0100007F:45E6", 997))],
    ["another peer address", table(listening, row("0200007F:9C4B", "0100007F:45E5", 997))],
    ["a peer that closed", table(listening, row("0100007F:9C4B", "0100007F:45E5", 997, "06"))],
    ["only the accepted end", table(listening, accepted(997))],
    ["no row of the peer", table(listening)],
    ["only a header", table()],
    ["an empty table", ""],
    ["a cut row", `${table(listening)}   1: 0100007F:9C4B 0100007F:45E5 01`],
  ])("refuses %s", (_name, tcp) => {
    expect(check(files(tcp))).toBe(false);
  });

  it.each<[string, Record<string, string>]>([
    ["a missing account", files(table(peer(1000)), "root:x:0:0::/root:/bin/sh\nnotagroaccess:x:1000:1000::/:/bin/sh\n")],
    ["an account with the user ID of root", files(table(peer(0)), passwd("0"))],
    ["an account without a user ID", files(table(peer(997)), "agroaccess\n")],
    ["a missing account file", { "/proc/net/tcp": table(peer(997)) }],
    ["a missing connection table", { "/etc/passwd": passwd("997") }],
  ])("refuses each connection with %s", (_name, available) => {
    expect(check(available)).toBe(false);
  });

  it("refuses a connection that is already closed", () => {
    expect(check(files(table(peer(997))), { ...ends, remoteAddress: undefined })).toBe(false);
  });

  it.each<[string | undefined, boolean]>([["1000", true], ["1001", false], [undefined, false]])(
    "compares the peer with user %s",
    (uid, expected) => {
      expect(isPeerOfUser(ends, uid, reader(files(table(listening, peer(1000)))))).toBe(expected);
    },
  );

  const ownUid = process.getuid?.() ?? 0;
  it.runIf(process.platform === "linux" && ownUid !== 0).each([
    ["accepts", ownUid, "connector connected"],
    ["refuses", ownUid + 1, "connection refused"],
  ])("%s a real connection when the access account has user ID %i", async (_name, uid, line) => {
    const readText = (path: string) => (path === "/etc/passwd" ? passwd(String(uid)) : readFileSync(path, "utf8"));
    const { port } = await startHelper({ acceptsPeer: (socket) => isConsoleConnector(socket, readText) });
    await connect(port);
    expect(logs.at(-1)).toBe(line);
  });

  it("keeps the connector and its running request when it refuses a connection", async () => {
    let genuine = true;
    const { port } = await startHelper({ acceptsPeer: () => genuine });
    const connector = await connect(port);
    const result = read();
    const call = await connector.call(0);
    genuine = false;
    const forged = dial(port);
    forged.resume();
    await closeOf(forged);
    expect(logs.slice(1)).toEqual(["connector connected", "connection refused"]);
    ok(call);
    expect((await result).status).toBe(200);
  });
});

describe("access helper status", () => {
  it("names an absent helper, a missing connector and a connector", async () => {
    expect(await readHelperStatus(socketPath)).toEqual({ helper: false, connector: false });
    const { port } = await startHelper();
    expect(await readHelperStatus(socketPath)).toEqual({ helper: true, connector: false });
    const connector = await connect(port, ok);
    expect(await readHelperStatus(socketPath)).toEqual({ helper: true, connector: true });
    expect((await read({ path: "/other", headers: { host: "AGRO.invalid" } })).status).toBe(404);
    expect(connector.calls).toEqual([]);
  });

  it.each<[string, (socket: Socket) => void]>([
    ["sends nothing", () => {}],
    ["sends another answer", (socket) => socket.end("HTTP/1.1 200 OK\r\ncontent-length: 2\r\n\r\n{}")],
  ])("names no helper when it %s", async (_name, onConnection) => {
    mkdirSync(join(root, "run"));
    const sockets: Socket[] = [];
    const server = createServer((socket) => {
      sockets.push(socket);
      onConnection(socket);
    }).listen(socketPath);
    await once(server, "listening");
    closers.push(() => {
      for (const socket of sockets) socket.destroy();
      server.close();
    });
    expect(await readHelperStatus(socketPath, 200)).toEqual({ helper: false, connector: false });
  });
});

describe("access helper start and stop", () => {
  it("limits the socket to its user and removes it on close", async () => {
    mkdirSync(join(root, "run"), { mode: 0o755 });
    const helper = await startHelper();
    expect(statSync(join(root, "run")).mode & 0o777).toBe(0o700);
    expect(statSync(socketPath).mode & 0o777).toBe(0o600);
    const connector = await connect(helper.port);
    const result = read();
    result.catch(() => {});
    await connector.call(0);
    await helper.close();
    await expect(result).rejects.toThrow();
    expect(existsSync(socketPath)).toBe(false);
  });

  it("replaces the socket file of a dead helper", async () => {
    mkdirSync(join(root, "run"));
    const script = "require('node:net').createServer().listen(process.argv[1], () => process.kill(process.pid, 'SIGKILL'))";
    expect(spawnSync(process.execPath, ["-e", script, socketPath]).signal).toBe("SIGKILL");
    expect(existsSync(socketPath)).toBe(true);
    await connect((await startHelper()).port, ok);
    expect((await read()).status).toBe(200);
  });

  it("keeps the first helper when a second helper starts", async () => {
    const { port } = await startHelper();
    await expect(startHelper()).rejects.toThrow(`another helper uses ${socketPath}`);
    await connect(port, ok);
    expect((await read()).status).toBe(200);
  });

  it.each(["port", "gitPort"] as const)("names a %s in use, leaves no socket and frees the other port", async (name) => {
    const used = (await startHelper())[name];
    const free = await freePort();
    const other = join(root, "other", "access.sock");
    const ports = { port: free, gitPort: free, [name]: used };
    await expect(startHelper({ ...ports, socketPath: other })).rejects.toThrow(`port ${used} on 127.0.0.1 is in use`);
    expect(existsSync(other)).toBe(false);
    const server = createServer().listen(free, "127.0.0.1");
    await once(server, "listening");
    server.close();
  });

  it("limits the local connections and headers but not the time of an upload, and survives a failed accept", async () => {
    const listenSpy = vi.spyOn(Server.prototype, "listen");
    closers.push(() => listenSpy.mockRestore());
    const port = await freePort();
    const gitPort = await freePort();
    listenSpy.mockClear();
    await startHelper({ port, gitPort });
    const servers = [...listenSpy.mock.contexts] as Server[];
    expect(servers).toHaveLength(3);
    const local = servers.filter((server) => server instanceof HttpServer);
    expect(local).toHaveLength(2);
    for (const server of local) {
      expect(server).toMatchObject({ requestTimeout: 0, headersTimeout: 60_000, maxConnections: 64 });
    }
    for (const server of servers) server.emit("error", Object.assign(new Error(CANARY), { code: "EMFILE" }));
    expect(logs.slice(1)).toEqual([
      "cannot accept a connection from Console",
      "cannot accept a local connection",
      "cannot accept a local connection",
    ]);
    await connect(port, ok);
    expect((await read()).status).toBe(200);
  });

  it("keeps a file that is not a socket", async () => {
    mkdirSync(join(root, "run"));
    writeFileSync(socketPath, "data");
    await expect(startHelper()).rejects.toThrow(`${socketPath} is not a socket`);
    expect(existsSync(socketPath)).toBe(true);
  });
});

describe("agro access listen", () => {
  const listen = (port: number, gitPort: number) => {
    const signals = new EventEmitter();
    const output = { stdout: "", stderr: "" };
    const io = {
      stdout: (line: string) => { output.stdout += line; },
      stderr: (line: string) => { output.stderr += line; },
    };
    const startOnPorts = (options: AccessHelperOptions) => startAccessHelper({ ...options, socketPath, port, gitPort });
    return { signals, output, code: runAccess(["listen"], io, { startHelper: startOnPorts, signals }) };
  };

  it.each(["SIGTERM", "SIGINT"])("stops cleanly on %s", async (signal) => {
    const port = await freePort();
    const gitPort = await freePort();
    const { signals, output, code } = listen(port, gitPort);
    await until(() => output.stdout.includes("listening"));
    signals.emit(signal);
    expect(await code).toBe(0);
    expect(output).toEqual({
      stdout: `agro access listen: listening on 127.0.0.1:${port}, 127.0.0.1:${gitPort} and ${socketPath}\n`,
      stderr: "",
    });
    expect(existsSync(socketPath)).toBe(false);
    expect(signals.eventNames()).toEqual([]);
  });

  it.runIf(process.platform === "linux")("refuses a connector of the user that runs the tests", async () => {
    const port = await freePort();
    const { signals, output, code } = listen(port, await freePort());
    await until(() => output.stdout.includes("listening"));
    dial(port).resume();
    await until(() => output.stdout.split("\n").length > 2);
    expect(output.stdout.split("\n")[1]).toBe("agro access listen: connection refused");
    expect(await readHelperStatus(socketPath)).toEqual({ helper: true, connector: false });
    signals.emit("SIGTERM");
    expect(await code).toBe(0);
  });

  it("exits 1 when the port is in use", async () => {
    const { port } = await startHelper({ socketPath: join(root, "first", "access.sock") });
    const { output, code } = listen(port, await freePort());
    expect(await code).toBe(1);
    expect(output).toEqual({ stdout: "", stderr: `agro access listen: port ${port} on 127.0.0.1 is in use\n` });
  });
});

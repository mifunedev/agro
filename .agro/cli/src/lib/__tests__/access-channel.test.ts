import { EventEmitter, once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createConnection, createServer, Server, type AddressInfo, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runAccess } from "../../commands/access.js";
import { isConsoleConnector, localAccessChannel, startAccessHelper, type AccessHelper, type AccessHelperOptions } from "../access-channel.js";

const TITLE = "canary-7f3a";
const UNAVAILABLE = { ok: false, error: "unavailable" };
const DENIED = { ok: false, error: "denied" };
const NO_CHANNEL = {
  code: 4,
  stdout: "",
  stderr: "agro access issue: this node has no access channel\n",
};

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

async function startHelper(options: Partial<AccessHelperOptions> = {}): Promise<AccessHelper & { port: number }> {
  const port = options.port ?? (await freePort());
  const helper = await startAccessHelper({ log: (line) => logs.push(line), socketPath, port, acceptsPeer: () => true, ...options });
  closers.push(() => helper.close());
  return { ...helper, port };
}

const closeOf = (socket: Socket) => new Promise<void>((resolve) => socket.once("close", () => resolve()));

async function until(condition: () => boolean): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("condition not reached");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

interface SentRequest {
  id: number;
  request: { operation: string; number: number };
}

async function connect(port: number) {
  const before = logs.length;
  const socket: Socket = createConnection({ host: "127.0.0.1", port });
  closers.push(() => socket.destroy());
  let text = "";
  socket.on("data", (chunk) => { text += chunk.toString("utf8"); });
  socket.on("error", () => {});
  await until(() => logs.length > before);
  const lines = (): string[] => text.split("\n").slice(0, -1);
  return {
    socket,
    lines,
    requests: async (count: number): Promise<SentRequest[]> => {
      await until(() => lines().length >= count);
      return lines().map((line) => JSON.parse(line) as SentRequest);
    },
    send: (value: unknown) => socket.write(`${JSON.stringify(value)}\n`),
  };
}

const issue = (number: number, title = TITLE) => ({ ok: true, issue: { number, title, state: "open" } });
const read = (number: number) => localAccessChannel({ socketPath })({ operation: "issue.read", number });

async function command(args: string[]) {
  let stdout = "";
  let stderr = "";
  const io = {
    stdout: (text: string) => { stdout += text; },
    stderr: (text: string) => { stderr += text; },
  };
  const code = await runAccess(args, io, { channel: localAccessChannel({ socketPath }) });
  return { code, stdout, stderr };
}

describe("access helper reads", () => {
  it("sends only the number and the typed request, and prints the answer", async () => {
    const connector = await connect((await startHelper()).port);
    const result = command(["issue", "42"]);
    const [request] = await connector.requests(1);
    expect(connector.lines()).toEqual([`{"id":${request.id},"request":{"operation":"issue.read","number":42}}`]);
    connector.send({ id: request.id, answer: issue(42) });
    expect(await result).toEqual({ code: 0, stdout: `42 open ${TITLE}\n`, stderr: "" });
    expect(logs.join("\n")).not.toContain(TITLE);
  });

  it("gives two clients their own answers in any order", async () => {
    const connector = await connect((await startHelper()).port);
    const first = read(1);
    const second = read(2);
    const requests = await connector.requests(2);
    expect(new Set(requests.map(({ id }) => id)).size).toBe(2);
    for (const { id, request } of [...requests].reverse()) {
      connector.send({ id, answer: issue(request.number, `title ${request.number}`) });
    }
    expect(await Promise.all([first, second])).toEqual([issue(1, "title 1"), issue(2, "title 2")]);
  });

  it("reports a denial", async () => {
    const connector = await connect((await startHelper()).port);
    const result = command(["issue", "42"]);
    const [{ id }] = await connector.requests(1);
    connector.send({ id, answer: DENIED });
    expect(await result).toMatchObject({ code: 3, stdout: "" });
  });

  it("accepts the longest title and an answer in many chunks", async () => {
    const connector = await connect((await startHelper()).port);
    const title = "\u0001".repeat(1024);
    const result = read(42);
    const [{ id }] = await connector.requests(1);
    const line = Buffer.from(`${JSON.stringify({ id, answer: issue(42, title) })}\n`);
    connector.socket.setNoDelay(true);
    for (let start = 0; start < line.length; start += 1000) {
      connector.socket.write(line.subarray(start, start + 1000));
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    expect(await result).toEqual(issue(42, title));
  });

  it("drops an answer with an unknown number and keeps the connection", async () => {
    const connector = await connect((await startHelper()).port);
    const result = read(42);
    const [{ id }] = await connector.requests(1);
    connector.send({ id: id + 1, answer: issue(42, "wrong") });
    connector.send({ id, answer: issue(42) });
    expect(await result).toEqual(issue(42));
  });

  it("drops a valid late denial and keeps the connection", async () => {
    const connector = await connect((await startHelper()).port);
    const result = read(42);
    const [{ id }] = await connector.requests(1);
    connector.send({ id: id + 1, answer: DENIED });
    connector.send({ id: 2_147_483_647, answer: UNAVAILABLE });
    connector.send({ id, answer: issue(42) });
    expect(await result).toEqual(issue(42));
  });

  it.each<[string, unknown]>([
    ["an unknown answer field", { id: 999, answer: { ok: true, token: TITLE } }],
    ["an unknown issue field", { id: 999, answer: { ok: true, issue: { ...issue(42).issue, body: TITLE } } }],
    ["an unknown error", { id: 999, answer: { ok: false, error: TITLE } }],
    ["an issue number out of range", { id: 999, answer: issue(0) }],
    ["an empty title", { id: 999, answer: issue(42, "") }],
    ["a null answer", { id: 999, answer: null }],
    ["request number 0", { id: 0, answer: null }],
    ["request number 0 and a valid answer", { id: 0, answer: DENIED }],
    ["a negative request number", { id: -1, answer: DENIED }],
    ["a request number above the maximum", { id: 2_147_483_648, answer: DENIED }],
    ["a fractional request number", { id: 1.5, answer: DENIED }],
  ])("closes the connection when no read waits for %s", async (_name, line) => {
    const connector = await connect((await startHelper()).port);
    const closed = closeOf(connector.socket);
    const result = read(42);
    await connector.requests(1);
    connector.send(line);
    expect(await result).toEqual(UNAVAILABLE);
    await closed;
    expect(logs.join("\n")).not.toContain(TITLE);
  });

  it.each<[string, (id: number) => string]>([
    ["an oversized line", (id) => `${JSON.stringify({ id, answer: issue(42) })}${" ".repeat(8192)}\n`],
    ["an endless line", () => "x".repeat(8192)],
    ["a line that is not JSON", () => `${TITLE}\n`],
    ["an unknown field", (id) => `${JSON.stringify({ id, answer: issue(42), token: TITLE })}\n`],
    ["a string number", (id) => `${JSON.stringify({ id: String(id), answer: issue(42) })}\n`],
    ["an unknown answer field", (id) => `${JSON.stringify({ id, answer: { ...issue(42), body: TITLE } })}\n`],
    ["another issue", (id) => `${JSON.stringify({ id, answer: issue(43) })}\n`],
  ])("closes the connection and fails the read for %s", async (_name, line) => {
    const connector = await connect((await startHelper()).port);
    const closed = closeOf(connector.socket);
    const result = read(42);
    const [{ id }] = await connector.requests(1);
    connector.socket.write(line(id));
    expect(await result).toEqual(UNAVAILABLE);
    await closed;
    await until(() => logs.at(-1) === "connector disconnected");
    expect(logs.join("\n")).not.toContain(TITLE);
    expect(await command(["issue", "42"])).toEqual(NO_CHANNEL);
  });

  it("closes the connection for invalid UTF-8", async () => {
    const connector = await connect((await startHelper()).port);
    const result = read(42);
    const [{ id }] = await connector.requests(1);
    const [head, tail] = JSON.stringify({ id, answer: issue(42, "|") }).split("|");
    connector.socket.write(Buffer.concat([Buffer.from(head), Buffer.from([0xff]), Buffer.from(`${tail}\n`)]));
    expect(await result).toEqual(UNAVAILABLE);
  });

  it("fails a read without an answer and drops the late answer", async () => {
    const connector = await connect((await startHelper({ waitMs: 1000 })).port);
    const late = read(1);
    const [{ id }] = await connector.requests(1);
    expect(await late).toEqual(UNAVAILABLE);
    connector.send({ id, answer: issue(1) });
    const next = read(2);
    const [, request] = await connector.requests(2);
    expect(request.id).not.toBe(id);
    connector.send({ id: request.id, answer: issue(2) });
    expect(await next).toEqual(issue(2));
  });

  it("holds at most 16 waiting requests", async () => {
    const connector = await connect((await startHelper()).port);
    const waiting = Array.from({ length: 16 }, (_, index) => read(index + 1));
    const requests = await connector.requests(16);
    expect(await read(17)).toEqual(UNAVAILABLE);
    expect(connector.lines()).toHaveLength(16);
    for (const { id, request } of requests) connector.send({ id, answer: issue(request.number) });
    expect(await Promise.all(waiting)).toEqual(waiting.map((_, index) => issue(index + 1)));
  });
});

describe("access helper connections", () => {
  it("fails a waiting read when the connector goes away", async () => {
    const connector = await connect((await startHelper()).port);
    const result = command(["issue", "42"]);
    await connector.requests(1);
    connector.socket.destroy();
    expect(await result).toMatchObject({ code: 4, stderr: "agro access issue: the access service is unavailable\n" });
  });

  it("replaces the connector and repeats no request", async () => {
    const { port } = await startHelper();
    const old = await connect(port);
    const closed = closeOf(old.socket);
    const results = [read(1), read(2)];
    const [{ id: oldId }] = await old.requests(2);
    const replacement = await connect(port);
    expect(logs.at(-1)).toBe("connector replaced");
    expect(await Promise.all(results)).toEqual([UNAVAILABLE, UNAVAILABLE]);
    await closed;

    const next = read(3);
    const requests = await replacement.requests(1);
    expect(requests.map(({ request }) => request.number)).toEqual([3]);
    expect(requests[0].id).not.toBe(oldId);
    replacement.send({ id: requests[0].id, answer: issue(3) });
    expect(await next).toEqual(issue(3));
    expect(replacement.lines()).toHaveLength(1);
    expect(logs).not.toContain("connector disconnected");
  });

  it("exits 4 without a helper and without a connector", async () => {
    expect(await command(["issue", "42"])).toEqual(NO_CHANNEL);
    await startHelper();
    expect(await command(["issue", "42"])).toEqual(NO_CHANNEL);
  });

  it("bounds the wait of the command", async () => {
    mkdirSync(join(root, "run"));
    const silent = createServer(() => {}).listen(socketPath);
    await once(silent, "listening");
    closers.push(() => silent.close());
    const channel = localAccessChannel({ socketPath, waitMs: 50 });
    await expect(channel({ operation: "issue.read", number: 42 })).rejects.toThrow("the helper did not answer");
  });

  it.each([
    ["an unknown field", '{"operation":"issue.read","number":42,"node":"otter"}\n'],
    ["another operation", '{"operation":"issue.write","number":42}\n'],
    ["a number out of range", '{"operation":"issue.read","number":2147483648}\n'],
    ["an oversized line", " ".repeat(512)],
  ])("sends nothing for a local request with %s", async (_name, line) => {
    const connector = await connect((await startHelper()).port);
    const client = createConnection(socketPath);
    client.on("error", () => {});
    client.resume();
    client.write(line);
    await closeOf(client);
    expect(connector.lines()).toEqual([]);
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
  const check = (files: Record<string, string>, socket: Parameters<typeof isConsoleConnector>[0] = ends) =>
    isConsoleConnector(socket, (path) => {
      if (files[path] === undefined) throw new Error("ENOENT");
      return files[path];
    });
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

  it("keeps the connector and its waiting read when it refuses a connection", async () => {
    let genuine = true;
    const { port } = await startHelper({ acceptsPeer: () => genuine });
    const connector = await connect(port);
    const result = read(42);
    const [{ id }] = await connector.requests(1);
    genuine = false;
    const forged = createConnection({ host: "127.0.0.1", port });
    forged.on("error", () => {});
    forged.resume();
    forged.write(`${JSON.stringify({ id, answer: issue(42, "forged") })}\n`);
    await closeOf(forged);
    expect(logs.slice(1)).toEqual(["connector connected", "connection refused"]);
    connector.send({ id, answer: issue(42) });
    expect(await result).toEqual(issue(42));
    const next = read(43);
    const [, request] = await connector.requests(2);
    connector.send({ id: request.id, answer: issue(43) });
    expect(await next).toEqual(issue(43));
  });
});

describe("access helper start and stop", () => {
  it("limits the socket to its user and removes it on close", async () => {
    mkdirSync(join(root, "run"), { mode: 0o755 });
    const helper = await startHelper();
    expect(statSync(join(root, "run")).mode & 0o777).toBe(0o700);
    expect(statSync(socketPath).mode & 0o777).toBe(0o600);
    const connector = await connect(helper.port);
    const result = read(42);
    await connector.requests(1);
    await helper.close();
    expect(await result).toEqual(UNAVAILABLE);
    expect(existsSync(socketPath)).toBe(false);
  });

  it("replaces the socket file of a dead helper", async () => {
    mkdirSync(join(root, "run"));
    const script = "require('node:net').createServer().listen(process.argv[1], () => process.kill(process.pid, 'SIGKILL'))";
    expect(spawnSync(process.execPath, ["-e", script, socketPath]).signal).toBe("SIGKILL");
    expect(existsSync(socketPath)).toBe(true);
    const connector = await connect((await startHelper()).port);
    const result = read(42);
    const [{ id }] = await connector.requests(1);
    connector.send({ id, answer: issue(42) });
    expect(await result).toEqual(issue(42));
  });

  it("keeps the first helper when a second helper starts", async () => {
    const { port } = await startHelper();
    await expect(startHelper()).rejects.toThrow(`another helper uses ${socketPath}`);
    const connector = await connect(port);
    const result = read(42);
    const [{ id }] = await connector.requests(1);
    connector.send({ id, answer: issue(42) });
    expect(await result).toEqual(issue(42));
  });

  it("names a port in use and leaves no socket", async () => {
    const { port } = await startHelper();
    const other = join(root, "other", "access.sock");
    await expect(startHelper({ port, socketPath: other })).rejects.toThrow(`port ${port} on 127.0.0.1 is in use`);
    expect(existsSync(other)).toBe(false);
  });

  it("logs a failed accept on each server and continues", async () => {
    const port = await freePort();
    const listenSpy = vi.spyOn(Server.prototype, "listen");
    closers.push(() => listenSpy.mockRestore());
    await startHelper({ port });
    const servers = [...listenSpy.mock.contexts] as Server[];
    expect(servers).toHaveLength(2);
    for (const server of servers) server.emit("error", Object.assign(new Error(TITLE), { code: "EMFILE" }));
    expect(logs.slice(1)).toEqual(["cannot accept a connection from Console", "cannot accept a local connection"]);
    const connector = await connect(port);
    const result = read(42);
    const [{ id }] = await connector.requests(1);
    connector.send({ id, answer: issue(42) });
    expect(await result).toEqual(issue(42));
  });

  it("keeps a file that is not a socket", async () => {
    mkdirSync(join(root, "run"));
    writeFileSync(socketPath, "data");
    await expect(startHelper()).rejects.toThrow(`${socketPath} is not a socket`);
    expect(existsSync(socketPath)).toBe(true);
  });
});

describe("agro access listen", () => {
  const listen = (args: string[], port: number) => {
    const signals = new EventEmitter();
    const output = { stdout: "", stderr: "" };
    const io = {
      stdout: (text: string) => { output.stdout += text; },
      stderr: (text: string) => { output.stderr += text; },
    };
    const startOnPort = (options: AccessHelperOptions) => startAccessHelper({ ...options, socketPath, port });
    return { signals, output, code: runAccess(["listen", ...args], io, { startHelper: startOnPort, signals }) };
  };

  it.each(["SIGTERM", "SIGINT"])("stops cleanly on %s", async (signal) => {
    const port = await freePort();
    const { signals, output, code } = listen([], port);
    await until(() => output.stdout.includes("listening"));
    signals.emit(signal);
    expect(await code).toBe(0);
    expect(output).toEqual({
      stdout: `agro access listen: listening on 127.0.0.1:${port} and ${socketPath}\n`,
      stderr: "",
    });
    expect(existsSync(socketPath)).toBe(false);
    expect(signals.eventNames()).toEqual([]);
  });

  it.runIf(process.platform === "linux")("refuses a connection of the user that runs the tests", async () => {
    const port = await freePort();
    const { signals, output, code } = listen([], port);
    await until(() => output.stdout.includes("listening"));
    const socket = createConnection({ host: "127.0.0.1", port });
    closers.push(() => socket.destroy());
    socket.on("error", () => {});
    socket.resume();
    await until(() => output.stdout.split("\n").length > 2);
    expect(output.stdout.split("\n")[1]).toBe("agro access listen: connection refused");
    expect(await command(["issue", "42"])).toEqual(NO_CHANNEL);
    signals.emit("SIGTERM");
    expect(await code).toBe(0);
  });

  it("exits 1 when the port is in use", async () => {
    const { port } = await startHelper({ socketPath: join(root, "first", "access.sock") });
    const { output, code } = listen([], port);
    expect(await code).toBe(1);
    expect(output).toEqual({ stdout: "", stderr: `agro access listen: port ${port} on 127.0.0.1 is in use\n` });
  });

  it("takes no argument", async () => {
    const { output, code } = listen(["--port=1"], 0);
    expect(await code).toBe(2);
    expect(output).toEqual({ stdout: "", stderr: "agro access listen: the command takes no argument\n" });
  });
});

import { once } from "node:events";
import { chmodSync, lstatSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import {
  createServer as createHttpServer,
  request as httpRequest,
  type IncomingMessage,
  type Server as HttpServer,
  type ServerResponse,
} from "node:http";
import { createConnection, createServer, type ListenOptions, type Server, type Socket } from "node:net";
import { dirname, join } from "node:path";
import { json } from "node:stream/consumers";
import { connectorLink, type Refuse } from "./access-link.js";
import { resolveUserStateHome } from "./layout.js";

export const ACCESS_PORT = 17893;
export const GIT_PORT = 17894;
const ACCESS_USER = "agroaccess";

const MAX_LOCAL_CLIENTS = 64;
const HEADERS_WAIT_MS = 60_000;
const IDLE_MS = 90_000;
const SETTINGS_WAIT_MS = 15_000;
const STATUS_WAIT_MS = 5_000;

const STATUS_HOST = "agro.invalid";
const STATUS_PATH = "/status";
const GIT_TARGET = /^http:\/\/github\.com(?::80)?(\/.*)$/i;
const GIT_REFUSAL = "This proxy accepts only requests for http://github.com/.";
const ESTABLISHED = "01";

export class AccessHelperError extends Error {}

export interface AccessHelper {
  close: () => Promise<void>;
}

export interface AccessHelperOptions {
  log: (line: string) => void;
  socketPath?: string;
  port?: number;
  gitPort?: number;
  idleMs?: number;
  settingsMs?: number;
  acceptsPeer?: (socket: Socket) => boolean;
  acceptsGitPeer?: (socket: Socket) => boolean;
}

export type HelperStatus = "absent" | { connected: boolean };

type ConnectionEnds = Pick<Socket, "remoteAddress" | "remotePort" | "localAddress" | "localPort">;
type ReadText = (path: string) => string;

const readSystemFile: ReadText = (path) => readFileSync(path, "utf8");

export function accessSocketPath(env?: NodeJS.ProcessEnv, home?: string): string {
  return join(resolveUserStateHome(env, home), "run", "access.sock");
}

function errorCode(error: unknown): string {
  return (error as NodeJS.ErrnoException).code ?? "unknown error";
}

function procAddress(address: string, port: number): string {
  const octets = address.split(".").reverse().map(Number);
  return `${Buffer.from(octets).toString("hex")}:${port.toString(16).padStart(4, "0")}`.toUpperCase();
}

function socketOwner(tcpTable: string, local: string, remote: string): string | undefined {
  const rows = tcpTable.split("\n").slice(1).map((line) => line.trim().split(/\s+/));
  return rows.find((fields) => fields[1] === local && fields[2] === remote && fields[3] === ESTABLISHED)?.[7];
}

function accountUid(passwd: string, name: string): string | undefined {
  return passwd.split("\n").map((line) => line.split(":")).find((fields) => fields[0] === name)?.[2];
}

export function isPeerOfUser(
  { remoteAddress, remotePort, localAddress, localPort }: ConnectionEnds,
  uid: string | undefined,
  readText: ReadText = readSystemFile,
): boolean {
  if (uid === undefined || !remoteAddress || !remotePort || !localAddress || !localPort) return false;
  try {
    const peer = procAddress(remoteAddress, remotePort);
    const listener = procAddress(localAddress, localPort);
    return socketOwner(readText("/proc/net/tcp"), peer, listener) === uid;
  } catch {
    return false;
  }
}

export function isConsoleConnector(ends: ConnectionEnds, readText: ReadText = readSystemFile): boolean {
  try {
    const uid = accountUid(readText("/etc/passwd"), ACCESS_USER);
    return uid !== undefined && /^[1-9]\d*$/.test(uid) && isPeerOfUser(ends, uid, readText);
  } catch {
    return false;
  }
}

function listen(server: Server, options: ListenOptions, onAcceptError: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(options, () => {
      server.off("error", reject);
      server.on("error", onAcceptError);
      resolve();
    });
  });
}

async function listenOnPort(server: Server, port: number, onAcceptError: () => void): Promise<void> {
  try {
    await listen(server, { host: "127.0.0.1", port }, onAcceptError);
  } catch (error) {
    const code = errorCode(error);
    throw new AccessHelperError(
      code === "EADDRINUSE" ? `port ${port} on 127.0.0.1 is in use` : `cannot listen on 127.0.0.1:${port}: ${code}`,
    );
  }
}

async function listenOnSocket(server: Server, socketPath: string, onAcceptError: () => void): Promise<void> {
  try {
    rmSync(socketPath, { force: true });
    await listen(server, { path: socketPath }, onAcceptError);
    chmodSync(socketPath, 0o600);
  } catch (error) {
    throw new AccessHelperError(`cannot listen on ${socketPath}: ${errorCode(error)}`);
  }
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

async function hasLiveHelper(socketPath: string): Promise<boolean> {
  const stats = lstatSync(socketPath, { throwIfNoEntry: false });
  if (stats === undefined) return false;
  if (!stats.isSocket()) throw new AccessHelperError(`${socketPath} is not a socket`);
  return await new Promise((resolve, reject) => {
    const socket = createConnection(socketPath);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", (error) => {
      const code = errorCode(error);
      if (code === "ECONNREFUSED" || code === "ENOENT") resolve(false);
      else reject(new AccessHelperError(`cannot use ${socketPath}: ${code}`));
    });
  });
}

function prepareSocketFolder(socketPath: string): void {
  const folder = dirname(socketPath);
  try {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    chmodSync(folder, 0o700);
  } catch (error) {
    throw new AccessHelperError(`cannot use ${folder}: ${errorCode(error)}`);
  }
}

function sendText(response: ServerResponse, status: number, type: string, text: string): void {
  response.writeHead(status, { "content-type": type, "content-length": Buffer.byteLength(text) }).end(text);
}

function sendJson(response: ServerResponse, status: number, value: unknown): void {
  sendText(response, status, "application/json", JSON.stringify(value));
}

const refuseGh: Refuse = (response, status, message) => sendJson(response, status, { message });
const refuseGit: Refuse = (response, status, message) => sendText(response, status, "text/plain", `${message}\n`);

function refuseTunnel(_request: IncomingMessage, socket: Socket): void {
  socket.on("error", () => socket.destroy());
  socket.write("HTTP/1.1 403 Forbidden\r\nconnection: close\r\ncontent-length: 0\r\n\r\n");
  socket.destroySoon();
}

function createLocalServer(handle: (request: IncomingMessage, response: ServerResponse) => void): HttpServer {
  const server = createHttpServer({ requestTimeout: 0, headersTimeout: HEADERS_WAIT_MS }, handle);
  server.maxConnections = MAX_LOCAL_CLIENTS;
  server.on("connect", refuseTunnel);
  return server;
}

export async function startAccessHelper(options: AccessHelperOptions): Promise<AccessHelper> {
  const {
    log,
    socketPath = accessSocketPath(),
    port = ACCESS_PORT,
    gitPort = GIT_PORT,
    idleMs = IDLE_MS,
    settingsMs = SETTINGS_WAIT_MS,
    acceptsPeer = isConsoleConnector,
    acceptsGitPeer = (socket) => isPeerOfUser(socket, process.getuid?.().toString()),
  } = options;
  const link = connectorLink({ log, idleMs, settingsMs, acceptsPeer });

  const connectorServer = createServer((socket) => link.accept(socket));
  const ghServer = createLocalServer((request, response) => {
    const { url: path = "", headers: { host: authority } } = request;
    if (!authority || !path.startsWith("/")) {
      refuseGh(response, 400, "The request needs a Host header and a path.");
    } else if (authority.toLowerCase() === STATUS_HOST) {
      if (path === STATUS_PATH) sendJson(response, 200, { connected: link.isConnected() });
      else refuseGh(response, 404, "The helper has no such path.");
    } else {
      link.forward(request, response, { authority, path }, refuseGh);
    }
  });
  const gitServer = createLocalServer((request, response) => {
    const path = GIT_TARGET.exec(request.url ?? "")?.[1];
    if (path === undefined || request.headers.upgrade !== undefined) refuseGit(response, 403, GIT_REFUSAL);
    else link.forward(request, response, { authority: "github.com", path }, refuseGit);
  });
  gitServer.on("connection", (socket) => {
    if (!acceptsGitPeer(socket)) socket.destroy();
  });

  const close = async (): Promise<void> => {
    const closed = [connectorServer, gitServer, ghServer].filter((server) => server.listening).map(closeServer);
    link.close();
    gitServer.closeAllConnections();
    ghServer.closeAllConnections();
    await Promise.all(closed);
  };

  prepareSocketFolder(socketPath);
  if (await hasLiveHelper(socketPath)) throw new AccessHelperError(`another helper uses ${socketPath}`);
  const onLocalError = (): void => log("cannot accept a local connection");
  try {
    await listenOnPort(connectorServer, port, () => log("cannot accept a connection from Console"));
    await listenOnPort(gitServer, gitPort, onLocalError);
    await listenOnSocket(ghServer, socketPath, onLocalError);
  } catch (error) {
    await close();
    throw error;
  }
  log(`listening on 127.0.0.1:${port}, 127.0.0.1:${gitPort} and ${socketPath}`);
  return { close };
}

export async function readHelperStatus(socketPath = accessSocketPath(), waitMs = STATUS_WAIT_MS): Promise<HelperStatus> {
  const request = httpRequest({
    socketPath,
    path: STATUS_PATH,
    headers: { host: STATUS_HOST },
    agent: false,
    signal: AbortSignal.timeout(waitMs),
  });
  request.on("error", () => {});
  try {
    const answered = once(request, "response") as Promise<[IncomingMessage]>;
    request.end();
    const [answer] = await answered;
    const { connected } = (await json(answer)) as { connected?: unknown };
    if (typeof connected === "boolean") return { connected };
  } catch (error) {
    if (["ENOENT", "ECONNREFUSED"].includes(errorCode(error))) return "absent";
  }
  throw new AccessHelperError("the helper did not send its status");
}

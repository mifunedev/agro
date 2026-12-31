import { chmodSync, lstatSync, mkdirSync, rmSync } from "node:fs";
import { createConnection, createServer, type ListenOptions, type Server, type Socket } from "node:net";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  hasExactFields,
  issueReadRequest,
  NoAccessChannelError,
  parseIssueReadAnswer,
  parseIssueReadRequest,
  type AccessChannel,
  type IssueReadAnswer,
  type IssueReadRequest,
} from "./access-schema.js";
import { resolveUserStateHome } from "./layout.js";

export const ACCESS_PORT = 17893;
export const MAX_WAITING_REQUESTS = 16;

const MAX_REQUEST_LINE_BYTES = 512;
const MAX_ANSWER_LINE_BYTES = 8192;
const MAX_LOCAL_CLIENTS = 64;
const MAX_REQUEST_ID = 2_147_483_647;
const ANSWER_WAIT_MS = 15_000;
const COMMAND_WAIT_MS = 20_000;
const NEWLINE = 0x0a;
const UNAVAILABLE: IssueReadAnswer = { ok: false, error: "unavailable" };
const NO_CONNECTOR = { connected: false };

export class AccessHelperError extends Error {}

export interface AccessHelper {
  close: () => Promise<void>;
}

export interface AccessHelperOptions {
  log: (line: string) => void;
  socketPath?: string;
  port?: number;
  waitMs?: number;
}

interface WaitingRead {
  number: number;
  settle: (answer: IssueReadAnswer) => void;
}

interface Connector {
  socket: Socket;
  waiting: Map<number, WaitingRead>;
}

export function accessSocketPath(): string {
  return join(resolveUserStateHome(), "run", "access.sock");
}

function errorCode(error: unknown): string {
  return (error as NodeJS.ErrnoException).code ?? "unknown error";
}

function encodeLine(value: unknown): string {
  return `${JSON.stringify(value)}\n`;
}

function parseJsonLine(line: Buffer): unknown {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(line));
  } catch {
    return undefined;
  }
}

function readJsonLines(socket: Socket, maxBytes: number, onLine: (value: unknown) => void): void {
  let buffered: Buffer = Buffer.alloc(0);
  socket.on("data", (chunk: Buffer) => {
    buffered = Buffer.concat([buffered, chunk]);
    while (!socket.destroyed && buffered.length > 0) {
      const end = buffered.subarray(0, maxBytes).indexOf(NEWLINE);
      if (end === -1) {
        if (buffered.length >= maxBytes) socket.destroy();
        return;
      }
      const line = buffered.subarray(0, end);
      buffered = buffered.subarray(end + 1);
      onLine(parseJsonLine(line));
    }
  });
}

function connectorLink(log: (line: string) => void, waitMs: number) {
  let current: Connector | undefined;
  let lastId = 0;

  const release = (connector: Connector): boolean => {
    const wasCurrent = current === connector;
    if (wasCurrent) current = undefined;
    connector.socket.destroy();
    for (const read of [...connector.waiting.values()]) read.settle(UNAVAILABLE);
    return wasCurrent;
  };

  const receive = (connector: Connector, message: unknown): void => {
    if (!hasExactFields(message, ["id", "answer"]) || !Number.isInteger(message.id)) {
      connector.socket.destroy();
      return;
    }
    const read = connector.waiting.get(message.id as number);
    if (read === undefined) return;
    const answer = parseIssueReadAnswer(message.answer, read.number);
    if (isDeepStrictEqual(answer, message.answer)) read.settle(answer);
    else connector.socket.destroy();
  };

  return {
    accept(socket: Socket): void {
      const replaced = current !== undefined && release(current);
      const connector: Connector = { socket, waiting: new Map() };
      current = connector;
      log(replaced ? "connector replaced" : "connector connected");
      socket.on("error", () => socket.destroy());
      socket.on("close", () => {
        if (release(connector)) log("connector disconnected");
      });
      readJsonLines(socket, MAX_ANSWER_LINE_BYTES, (message) => receive(connector, message));
    },

    read(request: IssueReadRequest, respond: (reply: unknown) => void): void {
      const connector = current;
      if (connector === undefined) {
        respond(NO_CONNECTOR);
        return;
      }
      if (connector.waiting.size >= MAX_WAITING_REQUESTS) {
        respond({ answer: UNAVAILABLE });
        return;
      }
      do lastId = (lastId % MAX_REQUEST_ID) + 1;
      while (connector.waiting.has(lastId));
      const id = lastId;
      const settle = (answer: IssueReadAnswer): void => {
        clearTimeout(timer);
        connector.waiting.delete(id);
        respond({ answer });
      };
      const timer = setTimeout(() => settle(UNAVAILABLE), waitMs);
      connector.waiting.set(id, { number: request.number, settle });
      connector.socket.write(encodeLine({ id, request }));
    },

    close(): void {
      if (current !== undefined) release(current);
    },
  };
}

function listen(server: Server, options: ListenOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(options, () => {
      server.off("error", reject);
      resolve();
    });
  });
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

export async function startAccessHelper(options: AccessHelperOptions): Promise<AccessHelper> {
  const { log, socketPath = accessSocketPath(), port = ACCESS_PORT, waitMs = ANSWER_WAIT_MS } = options;
  const link = connectorLink(log, waitMs);
  const clients = new Set<Socket>();

  const connectorServer = createServer((socket) => link.accept(socket));
  const localServer = createServer((socket) => {
    clients.add(socket);
    const deadline = setTimeout(() => socket.destroy(), waitMs);
    let requested = false;
    socket.on("error", () => socket.destroy());
    socket.on("close", () => {
      clearTimeout(deadline);
      clients.delete(socket);
    });
    readJsonLines(socket, MAX_REQUEST_LINE_BYTES, (message) => {
      const request = parseIssueReadRequest(message);
      if (requested || request === undefined) {
        socket.destroy();
        return;
      }
      requested = true;
      clearTimeout(deadline);
      link.read(request, (reply) => {
        if (!socket.destroyed) socket.end(encodeLine(reply), () => socket.destroy());
      });
    });
  });
  localServer.maxConnections = MAX_LOCAL_CLIENTS;

  prepareSocketFolder(socketPath);
  if (await hasLiveHelper(socketPath)) throw new AccessHelperError(`another helper uses ${socketPath}`);
  try {
    await listen(connectorServer, { host: "127.0.0.1", port });
  } catch (error) {
    const code = errorCode(error);
    throw new AccessHelperError(
      code === "EADDRINUSE" ? `port ${port} on 127.0.0.1 is in use` : `cannot listen on 127.0.0.1:${port}: ${code}`,
    );
  }
  try {
    rmSync(socketPath, { force: true });
    await listen(localServer, { path: socketPath });
    chmodSync(socketPath, 0o600);
  } catch (error) {
    link.close();
    if (localServer.listening) await closeServer(localServer);
    await closeServer(connectorServer);
    throw new AccessHelperError(`cannot listen on ${socketPath}: ${errorCode(error)}`);
  }
  log(`listening on 127.0.0.1:${port} and ${socketPath}`);

  return {
    async close() {
      const localClosed = closeServer(localServer);
      const connectorClosed = closeServer(connectorServer);
      link.close();
      for (const client of clients) if (!client.writableEnded) client.destroy();
      await Promise.all([localClosed, connectorClosed]);
    },
  };
}

export function localAccessChannel(options: { socketPath?: string; waitMs?: number } = {}): AccessChannel {
  return (request) =>
    new Promise((resolve, reject) => {
      const socket = createConnection(options.socketPath ?? accessSocketPath());
      const finish = (complete: () => void): void => {
        clearTimeout(timer);
        complete();
        socket.destroy();
      };
      const fail = (error: Error): void => finish(() => reject(error));
      const timer = setTimeout(() => fail(new Error("the helper did not answer")), options.waitMs ?? COMMAND_WAIT_MS);
      socket.on("error", (error) => {
        const absent = ["ENOENT", "ECONNREFUSED"].includes(errorCode(error));
        fail(absent ? new NoAccessChannelError() : error);
      });
      socket.on("close", () => fail(new Error("the helper closed the connection")));
      readJsonLines(socket, MAX_ANSWER_LINE_BYTES, (reply) => {
        if (hasExactFields(reply, ["answer"])) finish(() => resolve(reply.answer));
        else if (isDeepStrictEqual(reply, NO_CONNECTOR)) fail(new NoAccessChannelError());
        else fail(new Error("the helper sent an invalid reply"));
      });
      socket.write(encodeLine(issueReadRequest(request.number)));
    });
}

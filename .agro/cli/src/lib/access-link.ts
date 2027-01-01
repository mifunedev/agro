import type { IncomingMessage, ServerResponse } from "node:http";
import { connect, constants, type ClientHttp2Session, type ClientHttp2Stream } from "node:http2";
import type { Socket } from "node:net";

const MAX_STREAMS = 16;
const STREAM_WINDOW_BYTES = 1024 * 1024;
const SESSION_WINDOW_BYTES = 2 * STREAM_WINDOW_BYTES;

const HOP_BY_HOP_HEADERS = [
  "connection",
  "http2-settings",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
];
const REQUEST_ONLY_HEADERS = ["authorization", "expect", "host"];

const NO_CONNECTION = "Console has no connection to this node. Run `agro access status`.";
const REFUSED = "The access service has too many open requests. Try again.";
const CONNECTION_FAILED = "The access service did not complete the request.";
const TIMED_OUT = "The access service did not answer in time.";

export interface AccessTarget {
  authority: string;
  path: string;
}

export type Refuse = (response: ServerResponse, status: number, message: string) => void;

export interface ConnectorLinkOptions {
  log: (line: string) => void;
  idleMs: number;
  settingsMs: number;
  acceptsPeer: (socket: Socket) => boolean;
}

interface WaitingRequest {
  start: () => void;
  fail: (status: number, message: string) => void;
}

interface Connector {
  socket: Socket;
  session: ClientHttp2Session;
  openStreams: number;
  waiting: WaitingRequest[];
}

type HeaderValues = Record<string, string | string[] | undefined>;

function endToEndHeaders(headers: HeaderValues, alsoDropped: string[] = []): HeaderValues {
  const named = String(headers.connection ?? "").toLowerCase().split(",").map((name) => name.trim());
  const dropped = new Set([...HOP_BY_HOP_HEADERS, ...alsoDropped, ...named]);
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !name.startsWith(":") && !dropped.has(name)));
}

function hasBody({ headers }: IncomingMessage): boolean {
  return headers["transfer-encoding"] !== undefined || Number(headers["content-length"] ?? 0) > 0;
}

function failWaiting(connector: Connector): void {
  for (const waiting of connector.waiting.splice(0)) waiting.fail(503, NO_CONNECTION);
}

function isUsable({ session }: Connector): boolean {
  return !session.closed && !session.destroyed;
}

function startWaiting(connector: Connector): void {
  if (!isUsable(connector)) failWaiting(connector);
  while (connector.openStreams < MAX_STREAMS) {
    const next = connector.waiting.shift();
    if (next === undefined) return;
    next.start();
  }
}

export function connectorLink({ log, idleMs, settingsMs, acceptsPeer }: ConnectorLinkOptions) {
  let current: Connector | undefined;
  let pending: Connector | undefined;

  const usable = (): Connector | undefined => (current !== undefined && isUsable(current) ? current : undefined);

  const release = (connector: Connector | undefined): void => {
    if (connector === undefined) return;
    if (current === connector) current = undefined;
    if (pending === connector) pending = undefined;
    connector.session.destroy(new Error("the connector is gone"), constants.NGHTTP2_CANCEL);
    connector.socket.destroy();
    failWaiting(connector);
  };

  return {
    accept(socket: Socket): void {
      socket.on("error", () => socket.destroy());
      if (!acceptsPeer(socket)) {
        socket.destroy();
        log("connection refused");
        return;
      }
      const session = connect("https://access.invalid", {
        createConnection: () => socket,
        settings: { enablePush: false, initialWindowSize: STREAM_WINDOW_BYTES },
      });
      const connector: Connector = { socket, session, openStreams: 0, waiting: [] };
      release(pending);
      pending = connector;
      const deadline = setTimeout(() => session.destroy(), settingsMs);
      session.on("error", () => {});
      session.on("connect", () => session.setLocalWindowSize(SESSION_WINDOW_BYTES));
      session.on("goaway", () => failWaiting(connector));
      session.once("remoteSettings", () => {
        if (pending !== connector) return;
        clearTimeout(deadline);
        pending = undefined;
        const replaced = current;
        release(replaced);
        current = connector;
        log(replaced === undefined ? "connector connected" : "connector replaced");
      });
      session.on("close", () => {
        clearTimeout(deadline);
        const line = current === connector ? "connector disconnected" : pending === connector ? "connection dropped" : undefined;
        release(connector);
        if (line !== undefined) log(line);
      });
    },

    isConnected(): boolean {
      return usable() !== undefined;
    },

    forward(request: IncomingMessage, response: ServerResponse, target: AccessTarget, refuse: Refuse): void {
      const connector = usable();
      if (connector === undefined) {
        refuse(response, 503, NO_CONNECTION);
        return;
      }
      let stream: ClientHttp2Stream | undefined;
      let settled = false;

      const fail = (status: number, message: string): void => {
        if (settled) return;
        settled = true;
        clearTimeout(idle);
        if (response.headersSent) response.destroy();
        else refuse(response, status, message);
      };

      const cancel = (): void => {
        settled = true;
        clearTimeout(idle);
        const index = connector.waiting.indexOf(waiting);
        if (index !== -1) connector.waiting.splice(index, 1);
        stream?.destroy(new Error("the local request is gone"));
      };

      const idle = setTimeout(() => {
        fail(504, TIMED_OUT);
        cancel();
      }, idleMs);
      const markActive = (): void => {
        idle.refresh();
      };

      const start = (): void => {
        const upload = hasBody(request);
        const opened = connector.session.request(
          {
            ...endToEndHeaders(request.headers, REQUEST_ONLY_HEADERS),
            ":method": request.method,
            ":scheme": "https",
            ":authority": target.authority,
            ":path": target.path,
          },
          { endStream: !upload },
        );
        stream = opened;
        connector.openStreams += 1;
        opened.on("error", () => {});
        opened.on("response", (headers) => {
          markActive();
          response.writeHead(Number(headers[":status"]), endToEndHeaders(headers as HeaderValues));
          opened.on("data", markActive);
          opened.pipe(response, { end: false });
        });
        opened.on("end", () => {
          if (settled || !response.headersSent || opened.rstCode !== constants.NGHTTP2_NO_ERROR) return;
          settled = true;
          response.end();
        });
        opened.on("close", () => {
          clearTimeout(idle);
          connector.openStreams -= 1;
          if (opened.rstCode === constants.NGHTTP2_REFUSED_STREAM) fail(503, REFUSED);
          else fail(502, CONNECTION_FAILED);
          request.off("data", markActive);
          request.unpipe(opened);
          request.resume();
          startWaiting(connector);
        });
        if (upload) {
          request.on("data", markActive);
          request.pipe(opened);
        }
      };

      const waiting: WaitingRequest = { start, fail };
      response.on("close", () => {
        if (!response.writableFinished) cancel();
      });
      request.on("close", () => {
        if (!request.complete) cancel();
      });
      connector.waiting.push(waiting);
      startWaiting(connector);
    },

    close(): void {
      release(pending);
      release(current);
    },
  };
}

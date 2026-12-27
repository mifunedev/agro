import { createServer } from "node:http";

const TOKEN = process.env.FAKE_CONSOLE_TOKEN ?? "fake-console-dummy-token";
const IDLE_EXIT_MS = 120_000;

const nodes = [
  { id: "11111111-1111-4111-8111-111111111111", name: "otter", status: "running" },
  { id: "44444444-4444-4444-8444-444444444444", name: "otter-2", status: "running" },
  { id: "66666666-6666-4666-8666-666666666666", name: "otter-3", status: "running" },
  { id: "77777777-7777-4777-8777-777777777777", name: "brainy", status: "running" },
  { id: "88888888-8888-4888-8888-888888888888", name: "viewer", status: "running" },
  { id: "99999999-9999-4999-8999-999999999999", name: "noflags", status: "running" },
];

const refusalOf = {
  brainy: { status: 403, code: "BRAIN_TOKEN_FORBIDDEN", error: "Brain tokens cannot manage apps" },
  viewer: { status: 403, code: "FORBIDDEN", error: "Forbidden" },
};

const apps = new Map(nodes.map((node) => [node.id, []]));
const domains = new Map(nodes.map((node) => [node.id, []]));
let sequence = 0;
const verifyCalls = new Map();
const promoteCalls = new Map();

function uuid() {
  sequence += 1;
  return `22222222-2222-4222-8222-${String(sequence).padStart(12, "0")}`;
}

function nodeOf(ref) {
  return nodes.find((node) => node.id === ref || node.name === ref);
}

function view(app) {
  return { ...app, url: `https://${app.hostname}.apps.example` };
}

function endpoint(node, { hostname: _hostname, ...app }) {
  return { ...app, orgId: "33333333-3333-4333-8333-333333333333", nodeId: node.id, acknowledgedPort: app.port };
}

function newApp(node, name, port) {
  const hostname = name === "" ? node.name : `${node.name}-${name}`;
  return { id: uuid(), name, hostname, port, state: "ready", unavailableReason: null, visibility: "private", revision: 1 };
}

function newDomain(hostname, appName, appId) {
  return {
    id: uuid(),
    appEndpointId: appId,
    appName,
    hostname,
    state: "pending",
    cname: { name: hostname, target: "fallback.apps.example" },
    txt: { name: `_mifune-verify.${hostname}`, value: "mifune-verify=fake-proof" },
    providerHostnameStatus: null,
    providerSslStatus: null,
    lastError: null,
    checkDeadlineAt: "2026-12-27T00:00:00.000Z",
    verifiedAt: null,
    activatedAt: null,
    revision: 1,
    createdAt: "2026-12-26T00:00:00.000Z",
  };
}

const CHECKS_PENDING = [
  { check: "node_running", result: "passed" },
  { check: "node_key", result: "passed" },
  { check: "port", result: "passed" },
  { check: "acknowledged_port", result: "passed" },
  { check: "probe", result: "pending" },
];

const CHECKS_NOT_READY = [
  { check: "node_running", result: "passed" },
  { check: "node_key", result: "passed" },
  { check: "port", result: "failed" },
  { check: "acknowledged_port", result: "failed" },
  { check: "probe", result: "skipped" },
];

function send(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

function refuse(response, status, code, error, extra = {}) {
  send(response, status, { error, code, ...extra });
}

function readBody(request) {
  return new Promise((resolve) => {
    let text = "";
    request.on("data", (chunk) => (text += chunk));
    request.on("end", () => {
      try {
        resolve(text === "" ? undefined : JSON.parse(text));
      } catch {
        resolve(undefined);
      }
    });
  });
}

function checkRevision(response, app, body) {
  if (body?.revision === app.revision) return true;
  refuse(response, 409, "REVISION_CONFLICT", "The app changed. Reload and try again");
  return false;
}

function appReply(node, app, named) {
  const listed = apps.get(node.id).map(view);
  return named ? { app: view(app), apps: listed } : endpoint(node, app);
}

function promote(response, node, app, body) {
  const target = nodeOf(body?.targetNodeId ?? "");
  if (target === undefined) return refuse(response, 404, "NOT_FOUND", "Not found");
  if (target.name === "otter-3") {
    return refuse(response, 409, "PROMOTE_NOT_READY", "The fork is not ready", { checks: CHECKS_NOT_READY });
  }
  const key = `${node.id}/${app.name}`;
  const calls = (promoteCalls.get(key) ?? 0) + 1;
  promoteCalls.set(key, calls);
  if (calls === 1) return refuse(response, 409, "PROMOTE_PROBE_PENDING", "The probe is pending", { checks: CHECKS_PENDING });
  const source = apps.get(node.id);
  source.splice(source.indexOf(app), 1);
  const moved = { ...app, id: uuid(), revision: app.revision + 1 };
  apps.get(target.id).push(moved);
  send(response, 200, {
    endpoint: endpoint(target, moved),
    fromNodeId: node.id,
    toNodeId: target.id,
    retiredEndpointId: app.id,
  });
}

async function handleApp(request, response, node, rest) {
  const list = apps.get(node.id);
  const named = rest[0] === "apps" && rest[1] !== undefined;
  const name = named ? rest[1] : "";
  const action = named ? rest[2] : rest[1];
  const body = await readBody(request);
  const refusal = refusalOf[node.name];
  if (request.method !== "GET" && refusal !== undefined) return refuse(response, refusal.status, refusal.code, refusal.error);

  if (rest[0] === "apps" && rest.length === 1 && request.method === "GET") {
    return send(response, 200, { apps: list.map(view) });
  }
  if (rest[0] === "apps" && rest.length === 1 && request.method === "POST") {
    const app = newApp(node, body.name, body.port);
    list.push(app);
    return send(response, 201, appReply(node, app, true));
  }
  if (rest[0] === "app" && rest.length === 1 && request.method === "POST" && list.every((item) => item.name !== "")) {
    const app = newApp(node, "", body.port);
    list.unshift(app);
    return send(response, 201, appReply(node, app, false));
  }
  const app = list.find((item) => item.name === name);
  if (app === undefined) return refuse(response, 404, "NOT_FOUND", "Not found");
  if (!checkRevision(response, app, body)) return;
  if (request.method === "DELETE" && action === undefined) {
    list.splice(list.indexOf(app), 1);
    return send(response, 200, appReply(node, app, named));
  }
  if (request.method === "POST" && (action === "publish" || action === "unpublish")) {
    app.visibility = action === "publish" ? "public" : "private";
    app.revision += 1;
    return send(response, 200, appReply(node, app, named));
  }
  if (request.method === "POST" && action === "promote") return promote(response, node, app, body);
  return refuse(response, 404, "NOT_FOUND", "Not found");
}

async function handleHostnames(request, response, node, rest) {
  const list = domains.get(node.id);
  const body = await readBody(request);
  if (rest.length === 0 && request.method === "GET") {
    return send(response, 200, { domains: list });
  }
  if (rest.length === 0 && request.method === "POST") {
    const app = apps.get(node.id).find((item) => item.name === (body?.app ?? ""));
    if (app === undefined) return refuse(response, 404, "NOT_FOUND", "Not found");
    const domain = newDomain(body.hostname, app.name, app.id);
    list.push(domain);
    return send(response, 201, { domain, domains: list });
  }
  if (rest.length === 0 && request.method === "DELETE") {
    const domain = list.find((item) => item.id === body?.hostnameId);
    if (domain === undefined) return refuse(response, 404, "NOT_FOUND", "Not found");
    list.splice(list.indexOf(domain), 1);
    return send(response, 200, { domain, domains: list });
  }
  const domain = list.find((item) => item.id === rest[0]);
  if (domain === undefined || rest[1] !== "verify" || request.method !== "POST") {
    return refuse(response, 404, "NOT_FOUND", "Not found");
  }
  const calls = (verifyCalls.get(domain.id) ?? 0) + 1;
  verifyCalls.set(domain.id, calls);
  const found = calls > 1;
  if (found) {
    domain.state = "verified";
    domain.verifiedAt = "2026-12-26T00:01:00.000Z";
    domain.revision += 1;
  }
  return send(response, 200, { domain, domains: list, checks: { txt: found, cname: true, provider: false } });
}

async function handle(request, response) {
  if (request.headers.authorization !== `Bearer ${TOKEN}`) return refuse(response, 401, "UNAUTHORIZED", "Unauthorized");
  const url = new URL(request.url, "http://127.0.0.1");
  const parts = url.pathname.split("/").filter((part) => part !== "").map(decodeURIComponent);
  if (parts[0] !== "api" || parts[1] !== "nodes" || parts[2] === undefined) return refuse(response, 404, "NOT_FOUND", "Not found");
  const node = nodeOf(parts[2]);
  if (node === undefined) return refuse(response, 404, "NOT_FOUND", "Node not found");
  const rest = parts.slice(3);
  if (rest.length === 0 && request.method === "GET") return send(response, 200, { node });
  if (node.name === "noflags") return refuse(response, 404, "NOT_FOUND", "Not found");
  if (rest[0] === "app" && rest[1] === "hostnames") return handleHostnames(request, response, node, rest.slice(2));
  if (rest[0] === "app" || rest[0] === "apps") return handleApp(request, response, node, rest);
  return refuse(response, 404, "NOT_FOUND", "Not found");
}

let idle;
function armIdleExit() {
  clearTimeout(idle);
  idle = setTimeout(() => server.close(() => process.exit(0)), IDLE_EXIT_MS);
}

const server = createServer((request, response) => {
  armIdleExit();
  process.stderr.write(`${request.method} ${request.url}\n`);
  handle(request, response).catch((error) => refuse(response, 500, "INTERNAL", String(error)));
});

server.listen(0, "127.0.0.1", () => {
  process.stdout.write(`fake console listening on http://127.0.0.1:${server.address().port} pid ${process.pid}\n`);
  armIdleExit();
});

process.on("SIGTERM", () => server.close(() => process.exit(0)));

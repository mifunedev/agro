import { describe, expect, it } from "vitest";
import type { ConsoleConfig } from "../console-api.js";
import {
  createApp,
  deleteApp,
  listApps,
  OPERATOR_AUTHORITY_LINE,
  planPromotion,
  promoteApp,
  publishApp,
  resolveConsoleNode,
  unpublishApp,
} from "../console-apps.js";

const CONFIG: ConsoleConfig = { url: "https://console.example", token: "mfc_token", source: "env" };
const NODE_ID = "11111111-1111-4111-8111-111111111111";
const NODE = { node: { id: NODE_ID, name: "otter", status: "running" } };

interface Sent {
  method: string;
  path: string;
  body: unknown;
}

type Reply = { status: number; body?: unknown } | Error;

function fakeConsole(replies: Reply[]): { sent: Sent[]; deps: { fetch: typeof fetch } } {
  const sent: Sent[] = [];
  const queue = [...replies];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    sent.push({
      method: init?.method ?? "GET",
      path: `${url.pathname}${url.search}`,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    });
    const reply = queue.shift();
    if (reply === undefined) throw new Error("unexpected request");
    if (reply instanceof Error) throw reply;
    return new Response(reply.body === undefined ? "" : JSON.stringify(reply.body), { status: reply.status });
  }) as typeof globalThis.fetch;
  return { sent, deps: { fetch } };
}

function view(name: string, revision: number, visibility = "private") {
  return {
    id: `22222222-2222-4222-8222-22222222222${revision}`,
    name,
    hostname: name === "" ? "otter" : `otter-${name}`,
    port: 3000,
    state: "ready",
    unavailableReason: null,
    visibility,
    revision,
    url: name === "" ? "https://otter.apps.example" : `https://otter-${name}.apps.example`,
  };
}

function endpoint(name: string, revision: number) {
  const { hostname: _host, url: _url, ...rest } = view(name, revision);
  return { ...rest, orgId: "33333333-3333-4333-8333-333333333333", nodeId: NODE_ID, acknowledgedPort: null };
}

const APPS = { apps: [view("", 3), view("web", 7)] };
const nodeRead = (path = `/api/nodes/otter`): Sent => ({ method: "GET", path, body: undefined });
const appsRead: Sent = { method: "GET", path: `/api/nodes/${NODE_ID}/apps`, body: undefined };
const refusal = (status: number, code: string, error: string) => ({ status, body: { error, code } });

describe("resolveConsoleNode", () => {
  it("reads the node reference, strips a leading # and encodes the segment", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }]);
    const result = await resolveConsoleNode(deps, CONFIG, "#a b/c");
    expect(result).toMatchObject({ ok: true, value: { id: NODE_ID } });
    expect(sent).toEqual([nodeRead("/api/nodes/a%20b%2Fc")]);
  });

  it("maps a 404 to a plain not-found error", async () => {
    const { sent, deps } = fakeConsole([refusal(404, "NOT_FOUND", "Not found")]);
    expect(await resolveConsoleNode(deps, CONFIG, "otter")).toEqual({ ok: false, error: "node otter not found" });
    expect(sent).toHaveLength(1);
  });

  it.each(["BRAIN_TOKEN_FORBIDDEN", "BRAIN_TOKEN_TARGET_FORBIDDEN"])("maps a 403 %s to the operator line", async (code) => {
    const { deps } = fakeConsole([refusal(403, code, "Forbidden")]);
    expect(await resolveConsoleNode(deps, CONFIG, "otter")).toEqual({ ok: false, error: OPERATOR_AUTHORITY_LINE });
    expect(OPERATOR_AUTHORITY_LINE).toBe("needs operator authority: rerun with --operator");
  });
});

describe("listApps", () => {
  it("uses the node UUID from the node read", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: APPS }]);
    const result = await listApps(deps, CONFIG, "otter");
    if (!result.ok) throw new Error(result.error);
    expect(result.value.node.id).toBe(NODE_ID);
    expect(result.value.apps.map((app) => [app.name, app.revision, app.url])).toEqual([
      ["", 3, "https://otter.apps.example"],
      ["web", 7, "https://otter-web.apps.example"],
    ]);
    expect(sent).toEqual([nodeRead(), appsRead]);
  });

  it("names the app flags on a 404 after a successful node read", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, refusal(404, "NOT_FOUND", "Not found")]);
    const result = await listApps(deps, CONFIG, "otter");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("features.appAliases");
    expect(result.error).toContain("features.multiApps");
    expect(result.error).toContain("HTTP 404 NOT_FOUND");
    expect(sent).toHaveLength(2);
  });
});

describe("createApp", () => {
  it("sends {port} to the default app path", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 201, body: endpoint("", 1) }]);
    const result = await createApp(deps, CONFIG, "otter", { port: 3000 });
    expect(result).toMatchObject({
      ok: true,
      value: { node: { id: NODE_ID }, app: { name: "", port: 3000, revision: 1, url: null } },
    });
    expect(sent).toEqual([nodeRead(), { method: "POST", path: `/api/nodes/${NODE_ID}/app`, body: { port: 3000 } }]);
  });

  it("sends {name, port} to the named app path", async () => {
    const { sent, deps } = fakeConsole([
      { status: 200, body: NODE },
      { status: 201, body: { app: view("web", 1), apps: [view("web", 1)] } },
    ]);
    const result = await createApp(deps, CONFIG, "otter", { name: "web", port: 4000 });
    expect(result).toMatchObject({ ok: true, value: { app: { name: "web", url: "https://otter-web.apps.example" } } });
    expect(sent).toEqual([
      nodeRead(),
      { method: "POST", path: `/api/nodes/${NODE_ID}/apps`, body: { name: "web", port: 4000 } },
    ]);
  });

  it("names the console role operator on a 403 FORBIDDEN", async () => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, refusal(403, "FORBIDDEN", "Forbidden")]);
    const result = await createApp(deps, CONFIG, "otter", { port: 3000 });
    expect(result).toEqual({ ok: false, error: "needs the console role operator: HTTP 403 FORBIDDEN: Forbidden" });
  });

  it("maps a brain-token 403 on the write to the operator line", async () => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, refusal(403, "BRAIN_TOKEN_FORBIDDEN", "Forbidden")]);
    expect(await createApp(deps, CONFIG, "otter", { port: 3000 })).toEqual({ ok: false, error: OPERATOR_AUTHORITY_LINE });
  });

  it("states that a write with a network failure has an unknown result and sends it once", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, new Error("socket hang up")]);
    const result = await createApp(deps, CONFIG, "otter", { port: 3000 });
    expect(result).toEqual({
      ok: false,
      error: "the result is unknown (request failed: socket hang up); run agro app list --node otter to check",
    });
    expect(sent).toHaveLength(2);
  });

  it("prints the HTTP status, the code and the message of each other failure", async () => {
    const { deps } = fakeConsole([
      { status: 200, body: NODE },
      refusal(409, "APP_PORT_IN_USE", "Another app of this node uses this port."),
    ]);
    expect(await createApp(deps, CONFIG, "otter", { name: "web", port: 3000 })).toEqual({
      ok: false,
      error: "HTTP 409 APP_PORT_IN_USE: Another app of this node uses this port.",
    });
  });
});

describe.each([
  { verb: "publish", run: publishApp, role: "admin", suffix: "/publish", method: "POST" },
  { verb: "unpublish", run: unpublishApp, role: "operator", suffix: "/unpublish", method: "POST" },
  { verb: "delete", run: deleteApp, role: "admin", suffix: "", method: "DELETE" },
] as const)("$verb", ({ verb, run, role, suffix, method }) => {
  it("sends the listed revision of the default app to the /app path", async () => {
    const { sent, deps } = fakeConsole([
      { status: 200, body: NODE },
      { status: 200, body: APPS },
      { status: 200, body: endpoint("", 4) },
    ]);
    const result = await run(deps, CONFIG, "otter");
    expect(result).toMatchObject({
      ok: true,
      value: { node: { id: NODE_ID }, app: { name: "", revision: 4, hostname: "otter", url: "https://otter.apps.example" } },
    });
    expect(sent).toEqual([nodeRead(), appsRead, { method, path: `/api/nodes/${NODE_ID}/app${suffix}`, body: { revision: 3 } }]);
  });

  it("sends the listed revision of a named app to the /apps/<name> path", async () => {
    const { sent, deps } = fakeConsole([
      { status: 200, body: NODE },
      { status: 200, body: { apps: [view("", 3), view("my app", 9)] } },
      { status: 200, body: { app: view("my app", 10), apps: [] } },
    ]);
    const result = await run(deps, CONFIG, "otter", "my app");
    expect(result).toMatchObject({ ok: true, value: { node: { id: NODE_ID }, app: { name: "my app", revision: 10 } } });
    expect(sent).toEqual([
      nodeRead(),
      appsRead,
      { method, path: `/api/nodes/${NODE_ID}/apps/my%20app${suffix}`, body: { revision: 9 } },
    ]);
  });

  it("sends no write when the list does not hold the app", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: APPS }]);
    expect(await run(deps, CONFIG, "otter", "api")).toEqual({ ok: false, error: "app api not found on node otter" });
    expect(sent).toEqual([nodeRead(), appsRead]);
  });

  it("names the default app when the list does not hold it", async () => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: { apps: [view("web", 7)] } }]);
    expect(await run(deps, CONFIG, "otter")).toEqual({ ok: false, error: "app (default) not found on node otter" });
  });

  it("names a missing revision and sends no write", async () => {
    const { revision: _, ...unrevised } = view("web", 7);
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: { apps: [unrevised] } }]);
    expect(await run(deps, CONFIG, "otter", "web")).toEqual({
      ok: false,
      error: "the console response has no revision for app web on node otter",
    });
    expect(sent).toHaveLength(2);
  });

  it("tells the user to run the command again on a revision conflict and sends one write", async () => {
    const { sent, deps } = fakeConsole([
      { status: 200, body: NODE },
      { status: 200, body: APPS },
      refusal(409, "REVISION_CONFLICT", "The app changed. Reload and try again"),
    ]);
    const result = await run(deps, CONFIG, "otter", "web");
    expect(result).toEqual({
      ok: false,
      error: "the app changed during the command; run the command again (HTTP 409 REVISION_CONFLICT: The app changed. Reload and try again)",
    });
    expect(sent).toHaveLength(3);
  });

  it(`names the console role ${role} on a 403 FORBIDDEN`, async () => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: APPS }, refusal(403, "FORBIDDEN", "Forbidden")]);
    expect(await run(deps, CONFIG, "otter", "web")).toEqual({
      ok: false,
      error: `needs the console role ${role}: HTTP 403 FORBIDDEN: Forbidden`,
    });
  });

  it("maps a brain-token 403 on the list to the operator line and sends no write", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, refusal(403, "BRAIN_TOKEN_FORBIDDEN", "Forbidden")]);
    expect(await run(deps, CONFIG, "otter", "web")).toEqual({ ok: false, error: OPERATOR_AUTHORITY_LINE });
    expect(sent).toHaveLength(2);
  });

  it("states that a write with a network failure has an unknown result", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: APPS }, new Error("reset")]);
    expect(await run(deps, CONFIG, "#otter", "web")).toEqual({
      ok: false,
      error: "the result is unknown (request failed: reset); run agro app list --node otter to check",
    });
    expect(sent).toHaveLength(3);
  });

  if (verb !== "delete") {
    it("names features.publicApps on a 404 after a successful app read", async () => {
      const { deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: APPS }, refusal(404, "NOT_FOUND", "Not found")]);
      const result = await run(deps, CONFIG, "otter", "web");
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error).toContain("features.publicApps");
      expect(result.error).toContain("HTTP 404 NOT_FOUND");
    });
  }
});

const FORK_ID = "44444444-4444-4444-8444-444444444444";
const FORK = { node: { id: FORK_ID, name: "otter-2", status: "running" } };
const CHECKS = [
  { check: "node_running", result: "passed" },
  { check: "node_key", result: "passed" },
  { check: "port", result: "passed" },
  { check: "acknowledged_port", result: "passed" },
  { check: "probe", result: "pending" },
];
const promoted = (name: string) => ({
  endpoint: { ...endpoint(name, 8), visibility: "public" },
  fromNodeId: NODE_ID,
  toNodeId: FORK_ID,
  retiredEndpointId: "55555555-5555-4555-8555-555555555555",
});

function clock() {
  let at = 1_000_000;
  const sleeps: number[] = [];
  return {
    sleeps,
    deps: {
      now: () => at,
      sleep: async (ms: number) => {
        sleeps.push(ms);
        at += ms;
      },
    },
  };
}

async function planned(name = "web") {
  const { deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: FORK }, { status: 200, body: APPS }]);
  const plan = await planPromotion(deps, CONFIG, "otter", "otter-2", name);
  if (!plan.ok) throw new Error(plan.error);
  return plan.value;
}

describe("planPromotion", () => {
  it("reads the source, the fork and the app list", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: FORK }, { status: 200, body: APPS }]);
    const plan = await planPromotion(deps, CONFIG, "#otter", "otter-2", "web");
    expect(plan).toMatchObject({
      ok: true,
      value: { source: { id: NODE_ID }, target: { id: FORK_ID }, app: { name: "web", revision: 7 } },
    });
    expect(sent).toEqual([nodeRead(), nodeRead("/api/nodes/otter-2"), appsRead]);
  });

  it("refuses a fork that resolves to the source node before any write", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: NODE }]);
    expect(await planPromotion(deps, CONFIG, "otter", "7", "web")).toEqual({
      ok: false,
      error: "--to 7 is the same node as --node otter",
    });
    expect(sent).toHaveLength(2);
  });

  it("refuses an app that the list does not hold", async () => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: FORK }, { status: 200, body: APPS }]);
    expect(await planPromotion(deps, CONFIG, "otter", "otter-2", "api")).toEqual({
      ok: false,
      error: "app api not found on node otter",
    });
  });
});

describe("promoteApp", () => {
  const refs = { node: "otter", to: "otter-2" };
  const promoteWrite = (path: string, revision: number): Sent => ({
    method: "POST",
    path,
    body: { revision, targetNodeId: FORK_ID },
  });

  it("sends {revision, targetNodeId} to the promote path of a named app", async () => {
    const plan = await planned();
    const { sent, deps } = fakeConsole([{ status: 200, body: promoted("web") }]);
    const result = await promoteApp({ ...deps, ...clock().deps }, CONFIG, plan, refs);
    expect(result).toMatchObject({ ok: true, value: { app: { name: "web", revision: 8, visibility: "public" } } });
    expect(sent).toEqual([promoteWrite(`/api/nodes/${NODE_ID}/apps/web/promote`, 7)]);
  });

  it("uses the /app/promote path for the default app", async () => {
    const plan = await planned("");
    const { sent, deps } = fakeConsole([{ status: 200, body: promoted("") }]);
    await promoteApp({ ...deps, ...clock().deps }, CONFIG, plan, refs);
    expect(sent).toEqual([promoteWrite(`/api/nodes/${NODE_ID}/app/promote`, 3)]);
  });

  it("waits 2 seconds after PROMOTE_PROBE_PENDING and sends the same request again", async () => {
    const plan = await planned();
    const pending = { status: 409, body: { error: "checking", code: "PROMOTE_PROBE_PENDING", checks: CHECKS } };
    const { sent, deps } = fakeConsole([pending, pending, { status: 200, body: promoted("web") }]);
    const time = clock();
    const result = await promoteApp({ ...deps, ...time.deps }, CONFIG, plan, refs);
    expect(result.ok).toBe(true);
    expect(time.sleeps).toEqual([2000, 2000]);
    expect(sent).toHaveLength(3);
    expect(new Set(sent.map((request) => JSON.stringify(request))).size).toBe(1);
  });

  it("stops after 20 seconds of PROMOTE_PROBE_PENDING and returns the checks", async () => {
    const plan = await planned();
    const pending = { status: 409, body: { error: "checking", code: "PROMOTE_PROBE_PENDING", checks: CHECKS } };
    const { sent, deps } = fakeConsole(Array.from({ length: 11 }, () => pending));
    const time = clock();
    const result = await promoteApp({ ...deps, ...time.deps }, CONFIG, plan, refs);
    expect(result).toEqual({
      ok: false,
      error: "the probe of app web on fork otter-2 did not pass within 20 seconds; run the command again",
      checks: CHECKS,
    });
    expect(time.sleeps.reduce((sum, ms) => sum + ms, 0)).toBe(20000);
    expect(sent).toHaveLength(11);
  });

  it("stops on a revision conflict after a pending answer with no further write", async () => {
    const plan = await planned();
    const { sent, deps } = fakeConsole([
      { status: 409, body: { error: "checking", code: "PROMOTE_PROBE_PENDING", checks: CHECKS } },
      { status: 409, body: { error: "The app changed. Reload and try again", code: "REVISION_CONFLICT" } },
    ]);
    const result = await promoteApp({ ...deps, ...clock().deps }, CONFIG, plan, refs);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("run the command again") });
    expect(sent).toHaveLength(2);
  });

  it("returns the checks of PROMOTE_NOT_READY with one request", async () => {
    const plan = await planned();
    const failing = CHECKS.map((item) => (item.check === "node_key" ? { ...item, result: "failed" } : item));
    const { sent, deps } = fakeConsole([
      { status: 409, body: { error: "not ready", code: "PROMOTE_NOT_READY", checks: failing } },
    ]);
    const time = clock();
    expect(await promoteApp({ ...deps, ...time.deps }, CONFIG, plan, refs)).toEqual({
      ok: false,
      error: "fork otter-2 is not ready to serve app web (HTTP 409 PROMOTE_NOT_READY: not ready)",
      checks: failing,
    });
    expect(sent).toHaveLength(1);
    expect(time.sleeps).toEqual([]);
  });

  it.each([
    ["PROMOTE_NO_FORK_COPY", "app web must exist on node otter before the fork; fork node otter again"],
    ["APP_DEFAULT_REQUIRED", "promote the named apps of node otter first, then the default app"],
  ])("explains %s", async (code, message) => {
    const plan = await planned();
    const { deps } = fakeConsole([{ status: 409, body: { error: "refused", code } }]);
    const result = await promoteApp({ ...deps, ...clock().deps }, CONFIG, plan, refs);
    expect(result).toEqual({ ok: false, error: `${message} (HTTP 409 ${code}: refused)` });
  });

  it("states that a network failure has an unknown result for both nodes and sends one request", async () => {
    const plan = await planned();
    const { sent, deps } = fakeConsole([new Error("reset")]);
    const time = clock();
    expect(await promoteApp({ ...deps, ...time.deps }, CONFIG, plan, { node: "#otter", to: "#9" })).toEqual({
      ok: false,
      error:
        "the result is unknown (request failed: reset); run agro app list --node otter and agro app list --node 9 to check",
    });
    expect(sent).toHaveLength(1);
    expect(time.sleeps).toEqual([]);
  });

  it("names features.appPromotion on a 404", async () => {
    const plan = await planned();
    const { deps } = fakeConsole([{ status: 404, body: { error: "Not found", code: "NOT_FOUND" } }]);
    const result = await promoteApp({ ...deps, ...clock().deps }, CONFIG, plan, refs);
    expect(result).toEqual({
      ok: false,
      error: "HTTP 404 NOT_FOUND: Not found: check that the console turns on features.appPromotion",
    });
  });

  it("names the console role admin on a 403 FORBIDDEN", async () => {
    const plan = await planned();
    const { deps } = fakeConsole([{ status: 403, body: { error: "Forbidden", code: "FORBIDDEN" } }]);
    expect(await promoteApp({ ...deps, ...clock().deps }, CONFIG, plan, refs)).toEqual({
      ok: false,
      error: "needs the console role admin: HTTP 403 FORBIDDEN: Forbidden",
    });
  });
});

import { describe, expect, it } from "vitest";
import type { ConsoleConfig } from "../console-api.js";
import { OPERATOR_AUTHORITY_LINE } from "../console-apps.js";
import { addDomain, listDomains, removeDomain, verifyDomain } from "../console-domains.js";

const CONFIG: ConsoleConfig = { url: "https://console.example", token: "mfc_token", source: "env" };
const NODE_ID = "11111111-1111-4111-8111-111111111111";
const NODE = { node: { id: NODE_ID, name: "otter", status: "running" } };
const HOSTNAME_ID = "34343434-3434-4434-8434-343434343434";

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

function domainView(hostname: string, overrides: Record<string, unknown> = {}) {
  return {
    id: HOSTNAME_ID,
    appEndpointId: "22222222-2222-4222-8222-222222222222",
    appName: "web",
    hostname,
    state: "pending",
    cname: { name: hostname, target: "fallback.apps.example" },
    txt: { name: `_mifune-verify.${hostname}`, value: "mifune-verify=first" },
    providerHostnameStatus: null,
    providerSslStatus: null,
    lastError: null,
    checkDeadlineAt: "2026-12-27T00:00:00.000Z",
    verifiedAt: null,
    activatedAt: null,
    revision: 1,
    createdAt: "2026-12-26T00:00:00.000Z",
    ...overrides,
  };
}

const SHOP = domainView("shop.example.com");
const OTHER = { ...domainView("blog.example.com"), id: "56565656-5656-4565-8565-565656565656", appName: "" };
const DOMAINS = { domains: [OTHER, SHOP] };
const nodeRead: Sent = { method: "GET", path: "/api/nodes/otter", body: undefined };
const domainsRead: Sent = { method: "GET", path: `/api/nodes/${NODE_ID}/app/hostnames`, body: undefined };
const refusal = (status: number, code: string, error: string, extra: Record<string, unknown> = {}) => ({
  status,
  body: { error, code, ...extra },
});

describe("listDomains", () => {
  it("reads the node, then the hostnames of the node UUID", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: DOMAINS }]);
    const result = await listDomains(deps, CONFIG, "#otter");
    if (!result.ok) throw new Error(result.error);
    expect(result.value.node.id).toBe(NODE_ID);
    expect(result.value.domains).toEqual([
      {
        id: OTHER.id,
        hostname: "blog.example.com",
        app: "",
        state: "pending",
        error: null,
        cname: { name: "blog.example.com", target: "fallback.apps.example" },
        txt: { name: "_mifune-verify.blog.example.com", value: "mifune-verify=first" },
      },
      expect.objectContaining({ id: HOSTNAME_ID, hostname: "shop.example.com", app: "web" }),
    ]);
    expect(sent).toEqual([nodeRead, domainsRead]);
  });

  it("names the domain flags on a 404 after a successful node read", async () => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, refusal(404, "NOT_FOUND", "Not found")]);
    expect(await listDomains(deps, CONFIG, "otter")).toEqual({
      ok: false,
      error: "HTTP 404 NOT_FOUND: Not found: check that the console turns on features.appAliases and features.customDomains",
    });
  });

  it.each([
    ["BRAIN_TOKEN_FORBIDDEN", OPERATOR_AUTHORITY_LINE],
    ["FORBIDDEN", "needs the console role viewer: HTTP 403 FORBIDDEN: Forbidden"],
  ])("maps a 403 %s", async (code, error) => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, refusal(403, code, "Forbidden")]);
    expect(await listDomains(deps, CONFIG, "otter")).toEqual({ ok: false, error });
  });
});

describe("addDomain", () => {
  it("sends {hostname} for the default app", async () => {
    const created = domainView("shop.example.com", { appName: "" });
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 201, body: { domain: created, domains: [created] } }]);
    const result = await addDomain(deps, CONFIG, "otter", { hostname: "shop.example.com" });
    expect(result).toMatchObject({ ok: true, value: { node: { id: NODE_ID }, domain: { hostname: "shop.example.com", app: "" } } });
    expect(sent).toEqual([
      nodeRead,
      { method: "POST", path: `/api/nodes/${NODE_ID}/app/hostnames`, body: { hostname: "shop.example.com" } },
    ]);
  });

  it("sends {hostname, app} for a named app", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 201, body: { domain: SHOP, domains: [SHOP] } }]);
    const result = await addDomain(deps, CONFIG, "otter", { hostname: "shop.example.com", app: "web" });
    expect(result).toMatchObject({ ok: true, value: { domain: { app: "web", txt: SHOP.txt, cname: SHOP.cname } } });
    expect(sent[1]).toEqual({
      method: "POST",
      path: `/api/nodes/${NODE_ID}/app/hostnames`,
      body: { hostname: "shop.example.com", app: "web" },
    });
    expect(sent).toHaveLength(2);
  });

  it("names the default app and the domain flags on a 404", async () => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, refusal(404, "NOT_FOUND", "Not found")]);
    expect(await addDomain(deps, CONFIG, "otter", { hostname: "shop.example.com" })).toEqual({
      ok: false,
      error:
        "HTTP 404 NOT_FOUND: Not found: check that app (default) exists on node otter and that the console turns on features.appAliases and features.customDomains",
    });
  });

  it("names the app and features.multiApps on a 404 with --app", async () => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, refusal(404, "NOT_FOUND", "Not found")]);
    expect(await addDomain(deps, CONFIG, "otter", { hostname: "shop.example.com", app: "web" })).toEqual({
      ok: false,
      error:
        "HTTP 404 NOT_FOUND: Not found: check that app web exists on node otter and that the console turns on features.appAliases and features.customDomains and features.multiApps",
    });
  });

  it.each([
    ["BRAIN_TOKEN_TARGET_FORBIDDEN", OPERATOR_AUTHORITY_LINE],
    ["FORBIDDEN", "needs the console role admin: HTTP 403 FORBIDDEN: Forbidden"],
  ])("maps a 403 %s", async (code, error) => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, refusal(403, code, "Forbidden")]);
    expect(await addDomain(deps, CONFIG, "otter", { hostname: "shop.example.com" })).toEqual({ ok: false, error });
  });

  it("states that a write with a network failure has an unknown result and sends it once", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, new Error("socket hang up")]);
    expect(await addDomain(deps, CONFIG, "#otter", { hostname: "shop.example.com" })).toEqual({
      ok: false,
      error: "the result is unknown (request failed: socket hang up); run agro domain list --node otter to check",
    });
    expect(sent).toHaveLength(2);
  });

  it("prints the HTTP status, the code and the message of each other failure", async () => {
    const { deps } = fakeConsole([
      { status: 200, body: NODE },
      refusal(409, "CUSTOM_HOSTNAME_TAKEN", "This domain is attached to another app."),
    ]);
    expect(await addDomain(deps, CONFIG, "otter", { hostname: "shop.example.com" })).toEqual({
      ok: false,
      error: "HTTP 409 CUSTOM_HOSTNAME_TAKEN: This domain is attached to another app.",
    });
  });
});

describe("verifyDomain", () => {
  const verifyWrite: Sent = { method: "POST", path: `/api/nodes/${NODE_ID}/app/hostnames/${HOSTNAME_ID}/verify`, body: undefined };

  it("finds the hostname id ignoring case and one final dot, then posts to its verify path", async () => {
    const verified = domainView("shop.example.com", { state: "verified", revision: 2 });
    const checks = { txt: true, cname: true, provider: false };
    const { sent, deps } = fakeConsole([
      { status: 200, body: NODE },
      { status: 200, body: DOMAINS },
      { status: 200, body: { domain: verified, domains: [verified], checks } },
    ]);
    const result = await verifyDomain(deps, CONFIG, "otter", "Shop.Example.COM.");
    expect(result).toMatchObject({
      ok: true,
      value: { node: { id: NODE_ID }, domain: { id: HOSTNAME_ID, state: "verified" }, checks: { txt: true, cname: true } },
    });
    expect(sent).toEqual([nodeRead, domainsRead, verifyWrite]);
  });

  it("treats a response with no checks as failed checks", async () => {
    const { deps } = fakeConsole([
      { status: 200, body: NODE },
      { status: 200, body: DOMAINS },
      { status: 200, body: { domain: SHOP, domains: [SHOP] } },
    ]);
    expect(await verifyDomain(deps, CONFIG, "otter", "shop.example.com")).toMatchObject({
      ok: true,
      value: { checks: { txt: false, cname: false } },
    });
  });

  it("sends no write when the list does not hold the domain", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: DOMAINS }]);
    expect(await verifyDomain(deps, CONFIG, "otter", "shop.example.com..")).toEqual({
      ok: false,
      error: "domain shop.example.com.. not found on node otter",
    });
    expect(sent).toEqual([nodeRead, domainsRead]);
  });

  it("returns the domain with the new TXT record on CUSTOM_HOSTNAME_STALE_PROOF", async () => {
    const rotated = domainView("shop.example.com", { txt: { name: "_mifune-verify.shop.example.com", value: "mifune-verify=second" } });
    const { sent, deps } = fakeConsole([
      { status: 200, body: NODE },
      { status: 200, body: DOMAINS },
      refusal(409, "CUSTOM_HOSTNAME_STALE_PROOF", "The TXT record holds an old ownership token.", { domain: rotated }),
    ]);
    const result = await verifyDomain(deps, CONFIG, "otter", "shop.example.com");
    expect(result).toMatchObject({
      ok: false,
      error: "HTTP 409 CUSTOM_HOSTNAME_STALE_PROOF: The TXT record holds an old ownership token.",
      domain: { txt: { name: "_mifune-verify.shop.example.com", value: "mifune-verify=second" } },
    });
    expect(sent).toHaveLength(3);
  });

  it("states that the domain is gone on a 404 after a successful list", async () => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: DOMAINS }, refusal(404, "NOT_FOUND", "Not found")]);
    expect(await verifyDomain(deps, CONFIG, "otter", "shop.example.com")).toEqual({
      ok: false,
      error: "HTTP 404 NOT_FOUND: Not found: domain shop.example.com is no longer on node otter; run agro domain list --node otter",
    });
  });

  it("names the console role admin on a 403 FORBIDDEN", async () => {
    const { deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: DOMAINS }, refusal(403, "FORBIDDEN", "Forbidden")]);
    expect(await verifyDomain(deps, CONFIG, "otter", "shop.example.com")).toEqual({
      ok: false,
      error: "needs the console role admin: HTTP 403 FORBIDDEN: Forbidden",
    });
  });
});

describe("removeDomain", () => {
  it("sends DELETE with {hostnameId} to the hostnames path", async () => {
    const detached = domainView("shop.example.com", { state: "detached", revision: 2 });
    const { sent, deps } = fakeConsole([
      { status: 200, body: NODE },
      { status: 200, body: DOMAINS },
      { status: 200, body: { domain: detached, domains: [OTHER] } },
    ]);
    const result = await removeDomain(deps, CONFIG, "otter", "SHOP.example.com.");
    expect(result).toMatchObject({ ok: true, value: { domain: { hostname: "shop.example.com", state: "detached" } } });
    expect(sent).toEqual([
      nodeRead,
      domainsRead,
      { method: "DELETE", path: `/api/nodes/${NODE_ID}/app/hostnames`, body: { hostnameId: HOSTNAME_ID } },
    ]);
  });

  it("sends no write when the list does not hold the domain", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: { domains: [OTHER] } }]);
    expect(await removeDomain(deps, CONFIG, "otter", "shop.example.com")).toEqual({
      ok: false,
      error: "domain shop.example.com not found on node otter",
    });
    expect(sent).toHaveLength(2);
  });

  it("maps a brain-token 403 on the list to the operator line and sends no write", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, refusal(403, "BRAIN_TOKEN_FORBIDDEN", "Forbidden")]);
    expect(await removeDomain(deps, CONFIG, "otter", "shop.example.com")).toEqual({ ok: false, error: OPERATOR_AUTHORITY_LINE });
    expect(sent).toHaveLength(2);
  });

  it("states that a write with a network failure has an unknown result", async () => {
    const { sent, deps } = fakeConsole([{ status: 200, body: NODE }, { status: 200, body: DOMAINS }, new Error("reset")]);
    expect(await removeDomain(deps, CONFIG, "otter", "shop.example.com")).toEqual({
      ok: false,
      error: "the result is unknown (request failed: reset); run agro domain list --node otter to check",
    });
    expect(sent).toHaveLength(3);
  });
});

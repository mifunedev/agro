import { describe, expect, it } from "vitest";
import type { ConsoleConfig, ConsolePollDeps } from "../../console-api.js";
import { createConsoleProvider, type HandLifecycle } from "../console-provider.js";

const URL_BASE = "https://console.test";
const UUID = "6f1c2a9e-0d4b-4c41-9a51-3f2b8e7d1c00";
const CONFIG: ConsoleConfig = { url: URL_BASE, token: "tok", source: "env" };

interface Reply {
  status: number;
  body?: unknown;
}

interface RecordedRequest {
  method: string;
  path: string;
  body: unknown;
}

function fakeConsole(replies: Reply[], authority: "operator" | "brain" = "operator") {
  const requests: RecordedRequest[] = [];
  const queue = [...replies];
  const fetchStub = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    requests.push({
      method: init?.method ?? "GET",
      path: url.slice(URL_BASE.length),
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    });
    const reply = queue.shift();
    if (reply === undefined) throw new Error(`unexpected request ${init?.method} ${url}`);
    return new Response(reply.body === undefined ? "" : JSON.stringify(reply.body), { status: reply.status });
  }) as typeof fetch;
  const deps: ConsolePollDeps = {
    fetch: fetchStub,
    sleep: async () => {},
    now: () => 0,
    pollDelayMs: () => 0,
    timeoutMs: 1000,
  };
  const notices: string[] = [];
  const provider = createConsoleProvider(deps, CONFIG, authority, (message) => notices.push(message));
  return { provider, requests, notices };
}

const NODE_REPLY: Reply = {
  status: 200,
  body: { node: { id: UUID, orgIndex: 7, alias: "otter", status: "running", spec: "n8" } },
};

function lifecycleBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    tier: "paid",
    stored: { idleTimeoutMinutes: 45, coldAfterHours: null, autoDeleteDays: null, ttlHours: null },
    effective: { idleTimeoutMinutes: 45, coldAfterHours: 24, autoDeleteDays: null, ttlHours: null },
    caps: {
      idleMinutes: { min: 5, max: 1440, canDisable: true, default: 30 },
      coldAfterHours: { min: 1, max: 720 },
      autoDeleteDays: { min: 1, max: 90 },
      ttlHours: { min: 1, max: 720 },
    },
    lastAutoPauseAt: "2026-12-01T10:00:00.000Z",
    noticePending: false,
    autoPauseApplies: true,
    wakeOnRequest: false,
    autoPauseStatus: null,
    ...overrides,
  };
}

const EXPECTED: HandLifecycle = {
  id: UUID,
  index: 7,
  alias: "otter",
  tier: "paid",
  autoPauseApplies: true,
  idleTimeoutMinutes: 45,
  storedIdleTimeoutMinutes: 45,
  idleMinutes: { min: 5, max: 1440, canDisable: true, default: 30 },
  lastAutoPauseAt: "2026-12-01T10:00:00.000Z",
};

const FORBIDDEN: Reply = { status: 403, body: { error: { code: "BRAIN_TOKEN_FORBIDDEN", message: "forbidden" } } };
const OUT_OF_RANGE: Reply = {
  status: 422,
  body: { error: { code: "LIFECYCLE_SETTING_OUT_OF_RANGE", message: "out of range" } },
};
type ConsoleProvider = ReturnType<typeof createConsoleProvider>;
const OPERATOR_LINE = "lifecycle needs operator authority: rerun with --operator";

describe("console provider lifecycle", () => {
  it("resolves the ref, then reads the lifecycle by UUID", async () => {
    const { provider, requests } = fakeConsole([NODE_REPLY, { status: 200, body: lifecycleBody() }]);
    expect(await provider.lifecycle("#7")).toEqual({ ok: true, value: EXPECTED });
    expect(requests).toEqual([
      { method: "GET", path: "/api/nodes/7", body: undefined },
      { method: "GET", path: `/api/nodes/${UUID}/lifecycle`, body: undefined },
    ]);
  });

  it("reports the effective timeout apart from the stored one", async () => {
    const body = lifecycleBody({
      tier: "free",
      stored: { idleTimeoutMinutes: null, coldAfterHours: null, autoDeleteDays: null, ttlHours: null },
      effective: { idleTimeoutMinutes: null, coldAfterHours: null, autoDeleteDays: null, ttlHours: null },
      autoPauseApplies: false,
      lastAutoPauseAt: null,
    });
    const nodeWithoutIndex: Reply = { status: 200, body: { id: UUID, status: "running" } };
    const { provider } = fakeConsole([nodeWithoutIndex, { status: 200, body }]);
    expect(await provider.lifecycle(UUID)).toEqual({
      ok: true,
      value: {
        ...EXPECTED,
        index: null,
        alias: null,
        tier: "free",
        autoPauseApplies: false,
        idleTimeoutMinutes: null,
        storedIdleTimeoutMinutes: null,
        lastAutoPauseAt: null,
      },
    });
  });

  it("names operator authority on a brain-token refusal", async () => {
    const { provider } = fakeConsole([NODE_REPLY, FORBIDDEN]);
    expect(await provider.lifecycle("otter")).toEqual({ ok: false, error: OPERATOR_LINE });
  });

  it("names operator authority when the resolve step is refused", async () => {
    const { provider, requests } = fakeConsole([FORBIDDEN]);
    expect(await provider.lifecycle("otter")).toEqual({ ok: false, error: OPERATOR_LINE });
    expect(requests).toHaveLength(1);
  });

  it.each([
    ["lifecycle", (provider: ConsoleProvider) => provider.lifecycle("96")],
    ["setIdleTimeout", (provider: ConsoleProvider) => provider.setIdleTimeout("96", 60)],
  ])("names operator authority when %s targets a node outside the brain scope", async (_name, call) => {
    const targetForbidden: Reply = {
      status: 403,
      body: { error: { code: "BRAIN_TOKEN_TARGET_FORBIDDEN", message: "target forbidden" } },
    };
    const { provider, requests } = fakeConsole([targetForbidden]);
    expect(await call(provider)).toEqual({ ok: false, error: OPERATOR_LINE });
    expect(requests).toEqual([{ method: "GET", path: "/api/nodes/96", body: undefined }]);
  });

  it("returns other console errors unchanged", async () => {
    const { provider } = fakeConsole([NODE_REPLY, { status: 500, body: { code: "BOOM", message: "down" } }]);
    expect(await provider.lifecycle("7")).toEqual({ ok: false, error: "HTTP 500 BOOM: down" });
  });

  it("stops when the resolve step fails", async () => {
    const { provider, requests } = fakeConsole([{ status: 404, body: { code: "NOT_FOUND" } }]);
    expect(await provider.lifecycle("9")).toEqual({ ok: false, error: "HTTP 404 NOT_FOUND" });
    expect(requests).toHaveLength(1);
  });
});

describe("console provider cold pause", () => {
  const PAUSE_ID = "0b9d5f6e-3c1a-4e57-8a42-9d7c6b5a4f10";
  const REQUESTED_AT = "2026-12-01T10:00:00.000Z";
  const AUTHORITY_LINE = "cold-pause needs operator authority: rerun with --operator";
  const COLD_PATH = `/api/nodes/${UUID}/cold-pause`;
  const PAUSED_NODE: Reply = { status: 200, body: { node: { id: UUID, orgIndex: 7, alias: "otter", status: "paused" } } };
  const ACCEPTED: Reply = { status: 202, body: { id: UUID, status: "paused", requestedAt: REQUESTED_AT } };
  const READS = [
    { method: "GET", path: "/api/nodes/otter", body: undefined },
    { method: "GET", path: COLD_PATH, body: undefined },
  ];
  const POST = { method: "POST", path: COLD_PATH, body: { pauseId: PAUSE_ID } };
  const NO_STATE = { ok: false, error: "the console response has no cold pause state" };

  function state(overrides: Record<string, unknown> = {}): Reply {
    return { status: 200, body: { id: UUID, moveToCold: "available", pauseId: PAUSE_ID, requestedAt: null, ...overrides } };
  }
  const UNAVAILABLE = state({ moveToCold: "unavailable", pauseId: null });

  it("resolves the ref, then reads the cold pause by UUID", async () => {
    const { provider, requests } = fakeConsole([PAUSED_NODE, state({ moveToCold: "requested", requestedAt: REQUESTED_AT })]);
    expect(await provider.coldPause("otter")).toEqual({
      ok: true,
      value: { id: UUID, index: 7, alias: "otter", moveToCold: "requested", pauseId: PAUSE_ID, requestedAt: REQUESTED_AT },
    });
    expect(requests).toEqual(READS);
  });

  it("reads an unavailable move of a hand without an index or an alias", async () => {
    const { provider } = fakeConsole([{ status: 200, body: { id: UUID, status: "running" } }, UNAVAILABLE]);
    expect(await provider.coldPause(UUID)).toEqual({
      ok: true,
      value: { id: UUID, index: null, alias: null, moveToCold: "unavailable", pauseId: null, requestedAt: null },
    });
  });

  it.each([
    ["available", null],
    ["requested", REQUESTED_AT],
  ])("posts the pause id by UUID when the move is %s", async (moveToCold, requestedAt) => {
    const { provider, requests } = fakeConsole([PAUSED_NODE, state({ moveToCold, requestedAt }), ACCEPTED]);
    expect(await provider.requestColdPause("otter")).toEqual({
      ok: true,
      value: { id: UUID, index: 7, alias: "otter", status: "paused", requestedAt: REQUESTED_AT },
    });
    expect(requests).toEqual([...READS, POST]);
  });

  it.each([["7"], ["#7"], ["otter"]])("sends only the UUID to the cold pause path for %s", async (ref) => {
    const { provider, requests } = fakeConsole([PAUSED_NODE, state(), ACCEPTED]);
    await provider.requestColdPause(ref);
    expect(requests.slice(1).map(({ path }) => path)).toEqual([COLD_PATH, COLD_PATH]);
  });

  it.each([
    ["a running hand", NODE_REPLY, "hand otter is running: cold-pause needs a paused hand"],
    [
      "a paused hand",
      PAUSED_NODE,
      "hand otter has no pause that can move to cold storage now: the pause may not be complete yet, the disk may already be cold or moving, or the console may not allow a move; rerun with --status later",
    ],
  ])("sends no POST without a pause id for %s", async (_name, node, error) => {
    const { provider, requests } = fakeConsole([node, UNAVAILABLE]);
    expect(await provider.requestColdPause("otter")).toEqual({ ok: false, error });
    expect(requests).toEqual(READS);
  });

  describe.each([["BRAIN_TOKEN_FORBIDDEN"], ["BRAIN_TOKEN_TARGET_FORBIDDEN"]])("on %s", (code) => {
    const refused: Reply = { status: 403, body: { error: { code, message: "forbidden" } } };
    it.each([
      ["resolve", []],
      ["read", [PAUSED_NODE]],
      ["request", [PAUSED_NODE, state()]],
    ])("names operator authority when the %s step is refused", async (_step, before) => {
      const { provider, requests } = fakeConsole([...before, refused]);
      expect(await provider.requestColdPause("otter")).toEqual({ ok: false, error: AUTHORITY_LINE });
      expect(requests).toHaveLength(before.length + 1);
    });

    it("names operator authority for coldPause", async () => {
      const { provider } = fakeConsole([PAUSED_NODE, refused]);
      expect(await provider.coldPause("otter")).toEqual({ ok: false, error: AUTHORITY_LINE });
    });
  });

  it.each([
    [409, "NODE_DISPOSABLE"],
    [409, "NODE_NOT_PAUSED"],
    [409, "COLD_PAUSE_CHANGED"],
    [503, "COLD_PAUSE_INACTIVE"],
    [409, "COLD_PAUSE_ALREADY_STARTED"],
    [409, "NODE_OPERATION_CONFLICT"],
    [409, "COLD_PAUSE_NOT_READY"],
  ])("returns the console line for HTTP %s %s unchanged and does not retry", async (status, code) => {
    const { provider, requests } = fakeConsole([PAUSED_NODE, state(), { status, body: { error: "refused", code } }]);
    expect(await provider.requestColdPause("otter")).toEqual({ ok: false, error: `HTTP ${status} ${code}: refused` });
    expect(requests).toEqual([...READS, POST]);
  });

  it("stops when the resolve step fails", async () => {
    const { provider, requests } = fakeConsole([{ status: 404, body: { code: "NOT_FOUND" } }]);
    expect(await provider.requestColdPause("otter")).toEqual({ ok: false, error: "HTTP 404 NOT_FOUND" });
    expect(requests).toHaveLength(1);
  });

  it.each([
    ["an empty body", { status: 200, body: {} }],
    ["an unknown moveToCold", state({ moveToCold: "later" })],
    ["available without a pause id", state({ pauseId: null })],
    ["requested without a pause id", state({ moveToCold: "requested", pauseId: null })],
  ])("refuses a state with %s", async (_name, reply) => {
    const read = fakeConsole([PAUSED_NODE, reply]);
    expect(await read.provider.coldPause("otter")).toEqual(NO_STATE);
    const request = fakeConsole([PAUSED_NODE, reply]);
    expect(await request.provider.requestColdPause("otter")).toEqual(NO_STATE);
    expect(request.requests).toEqual(READS);
  });

  it.each([
    ["status", { id: UUID, requestedAt: REQUESTED_AT }],
    ["requestedAt", { id: UUID, status: "paused" }],
  ])("refuses a request reply without %s", async (_name, body) => {
    const { provider } = fakeConsole([PAUSED_NODE, state(), { status: 202, body }]);
    expect(await provider.requestColdPause("otter")).toEqual(NO_STATE);
  });
});

describe("console provider setIdleTimeout", () => {
  it.each([
    [90, 90],
    [0, 0],
    [null, null],
  ])("patches the lifecycle with idleTimeoutMinutes %s", async (minutes, sent) => {
    const body = lifecycleBody({
      stored: { idleTimeoutMinutes: sent, coldAfterHours: null, autoDeleteDays: null, ttlHours: null },
    });
    const { provider, requests } = fakeConsole([NODE_REPLY, { status: 200, body }]);
    expect(await provider.setIdleTimeout("otter", minutes)).toEqual({
      ok: true,
      value: { ...EXPECTED, storedIdleTimeoutMinutes: sent },
    });
    expect(requests).toEqual([
      { method: "GET", path: "/api/nodes/otter", body: undefined },
      { method: "PATCH", path: `/api/nodes/${UUID}/lifecycle`, body: { idleTimeoutMinutes: sent } },
    ]);
  });

  it("names operator authority on a brain-token refusal", async () => {
    const { provider } = fakeConsole([NODE_REPLY, FORBIDDEN]);
    expect(await provider.setIdleTimeout("otter", 60)).toEqual({ ok: false, error: OPERATOR_LINE });
  });

  it.each([
    [2000, "2000"],
    [0, "off"],
    [null, "default"],
  ])("names the range on an out-of-range %s", async (minutes, shown) => {
    const { provider } = fakeConsole([NODE_REPLY, OUT_OF_RANGE]);
    expect(await provider.setIdleTimeout("#7", minutes)).toEqual({
      ok: false,
      error: `--idle-timeout ${shown} is outside the allowed range for hand #7; run agro node lifecycle 7 --operator to see the range`,
    });
  });

  it("prints a copyable hand ref in the range hint for ref #3", async () => {
    const { provider } = fakeConsole([NODE_REPLY, OUT_OF_RANGE]);
    expect(await provider.setIdleTimeout("#3", 2000)).toEqual({
      ok: false,
      error: "--idle-timeout 2000 is outside the allowed range for hand #3; run agro node lifecycle 3 --operator to see the range",
    });
  });

  it("returns other console errors unchanged", async () => {
    const { provider } = fakeConsole([NODE_REPLY, { status: 409, body: { code: "CONFLICT", message: "busy" } }]);
    expect(await provider.setIdleTimeout("otter", 60)).toEqual({ ok: false, error: "HTTP 409 CONFLICT: busy" });
  });
});

describe("console provider create with an idle timeout", () => {
  const CREATED: Reply = { status: 201, body: { node: { id: UUID, orgIndex: 7, status: "running" } } };

  it.each([
    [45, 45],
    [0, 0],
  ])("adds lifecycle.idleTimeoutMinutes %s to the create body", async (minutes, sent) => {
    const { provider, requests } = fakeConsole([CREATED]);
    const created = await provider.create({ spec: "n8", sshKeyIds: ["k1"], idleTimeoutMinutes: minutes }, () => {});
    expect(created.ok).toBe(true);
    expect(requests).toEqual([
      {
        method: "POST",
        path: "/api/nodes",
        body: { profile: "hand", spec: "n8", sshKeyIds: ["k1"], lifecycle: { idleTimeoutMinutes: sent } },
      },
    ]);
  });

  it("leaves the create body unchanged without an idle timeout", async () => {
    const { provider, requests } = fakeConsole([CREATED]);
    await provider.create({ spec: "n8", sshKeyIds: ["k1"] }, () => {});
    expect(requests[0]).toEqual({
      method: "POST",
      path: "/api/nodes",
      body: { profile: "hand", spec: "n8", sshKeyIds: ["k1"] },
    });
  });

  it("keeps the lifecycle field in the free-tier retry", async () => {
    const { provider, requests } = fakeConsole([
      { status: 402, body: { code: "CREDIT_REQUIRED" } },
      { status: 200, body: { eligible: true } },
      CREATED,
    ]);
    await provider.create({ spec: "n8", sshKeyIds: ["k1"], idleTimeoutMinutes: 30 }, () => {});
    expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "POST /api/nodes",
      "GET /api/free-tier",
      "POST /api/nodes",
    ]);
    expect(requests[2].body).toEqual({
      profile: "hand",
      spec: "n4",
      sshKeyIds: ["k1"],
      lifecycle: { idleTimeoutMinutes: 30 },
      freeTier: true,
    });
  });

  it.each([
    [2000, "2000"],
    [0, "off"],
  ])("names the account range on an out-of-range %s", async (minutes, shown) => {
    const { provider } = fakeConsole([OUT_OF_RANGE]);
    expect(await provider.create({ sshKeyIds: ["k1"], idleTimeoutMinutes: minutes }, () => {})).toEqual({
      ok: false,
      error: `--idle-timeout ${shown} is outside the allowed range for this account; run agro node lifecycle <hand> --operator to see the range`,
    });
  });
});

describe("console provider create profiles", () => {
  const CREATED: Reply = { status: 201, body: { node: { id: UUID, orgIndex: 7, status: "running" } } };

  it.each(["base", "hand", "brain"] as const)("sends the profile %s without a change", async (profile) => {
    const { provider, requests } = fakeConsole([CREATED]);
    await provider.create({ profile, sshKeyIds: ["k1"] }, () => {});
    expect(requests[0].body).toEqual({ profile, sshKeyIds: ["k1"] });
  });

  it("sends the profile hand by default", async () => {
    const { provider, requests } = fakeConsole([CREATED]);
    await provider.create({ sshKeyIds: ["k1"] }, () => {});
    expect(requests[0].body).toEqual({ profile: "hand", sshKeyIds: ["k1"] });
  });

  it.each([
    ["hand", "operator", ["agro", "docker", "desktop"]],
    ["brain", "operator", ["docker", "desktop"]],
    ["hand", "brain", ["agro", "docker", "desktop"]],
    ["brain", "brain", ["agro", "docker", "desktop"]],
  ] as const)("sends the desktop tools of --profile %s under %s authority", async (profile, authority, tools) => {
    const { provider, requests } = fakeConsole([CREATED], authority);
    await provider.create({ profile, desktop: true, sshKeyIds: ["k1"] }, () => {});
    expect(requests[0].body).toEqual({ profile, sshKeyIds: ["k1"], tools });
  });

  it("names the hand on HTTP 422 DISPOSABLE_PROFILE_UNSUPPORTED", async () => {
    const { provider } = fakeConsole([{ status: 422, body: { code: "DISPOSABLE_PROFILE_UNSUPPORTED" } }]);
    expect(await provider.create({ profile: "brain", disposable: true, sshKeyIds: ["k1"] }, () => {})).toEqual({
      ok: false,
      error: "only a hand can be disposable: drop --disposable, or use --profile hand",
    });
  });
});

describe("console provider sshProxy resolution", () => {
  it("keeps sandbox@<sshHost> for a public node without alias", async () => {
    const { provider } = fakeConsole([
      { status: 200, body: { node: { id: UUID, orgIndex: 7, alias: null, status: "running", sshHost: "203.0.113.10" } } },
    ]);
    const resolved = await provider.resolve("#7");
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.value).toMatchObject({
      sshHost: "203.0.113.10",
      sshDest: "sandbox@203.0.113.10",
      hostKeyAlias: UUID,
    });
    expect(resolved.value.sshPort).toBeUndefined();
  });

  it("keeps sandbox@<alias> for a public node with alias even if sshProxy is present", async () => {
    const { provider } = fakeConsole([
      {
        status: 200,
        body: {
          node: {
            id: UUID,
            orgIndex: 7,
            alias: "otter",
            status: "running",
            sshHost: "203.0.113.10",
            sshProxy: { host: "ssh.mifune.dev", port: 2222, user: "otter" },
          },
        },
      },
    ]);
    const resolved = await provider.resolve("otter");
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.value).toMatchObject({
      sshHost: "otter",
      sshDest: "sandbox@otter",
      hostKeyAlias: `${UUID}.tailscale`,
    });
    expect(resolved.value.sshPort).toBeUndefined();
  });

  it("resolves private-network node with standard port 22 to user@host and omits sshPort", async () => {
    const { provider } = fakeConsole([
      {
        status: 200,
        body: {
          node: {
            id: UUID,
            orgIndex: 7,
            alias: "otter",
            status: "running",
            sshHost: null,
            sshProxy: { host: "ssh.mifune.dev", port: 22, user: "otter" },
          },
        },
      },
    ]);
    const resolved = await provider.resolve("otter");
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.value).toMatchObject({
      sshHost: "ssh.mifune.dev",
      sshDest: "otter@ssh.mifune.dev",
      hostKeyAlias: UUID,
    });
    expect(resolved.value.sshPort).toBeUndefined();
  });

  it("resolves private-network node with custom port and sets sshPort", async () => {
    const { provider } = fakeConsole([
      {
        status: 200,
        body: {
          node: {
            id: UUID,
            orgIndex: 7,
            alias: "otter",
            status: "running",
            sshHost: null,
            sshProxy: { host: "ssh.mifune.dev", port: 2222, user: "otter" },
          },
        },
      },
    ]);
    const resolved = await provider.resolve("otter");
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.value).toMatchObject({
      sshHost: "ssh.mifune.dev",
      sshDest: "otter@ssh.mifune.dev",
      sshPort: 2222,
      hostKeyAlias: UUID,
    });
  });

  it("returns null sshHost and sshDest when both sshHost and sshProxy are absent or null", async () => {
    const { provider } = fakeConsole([
      {
        status: 200,
        body: {
          nodes: [
            { id: UUID, orgIndex: 7, alias: "otter", status: "paused", sshHost: null, sshProxy: null },
            { id: "n2", orgIndex: 8, alias: "heron", status: "provisioning", sshHost: null },
            { id: "n3", orgIndex: 9, alias: "bad", status: "running", sshHost: null, sshProxy: { host: "ssh.mifune.dev", port: 0, user: "bad" } },
          ],
        },
      },
    ]);
    const listed = await provider.list();
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    for (const hand of listed.value) {
      expect(hand.sshHost).toBeNull();
      expect(hand.sshDest).toBeNull();
      expect(hand.sshPort).toBeUndefined();
    }
  });
});

describe("console provider hand profile", () => {
  const node = (fields: Record<string, unknown>) => ({ id: UUID, orgIndex: 7, alias: "otter", status: "running", ...fields });

  it.each(["base", "hand", "brain"])("sets the profile from profileName %s and ignores the stored profile", async (profileName) => {
    const { provider } = fakeConsole([{ status: 200, body: { nodes: [node({ profile: "sandbox", profileName })] } }]);
    expect(await provider.list()).toMatchObject({ ok: true, value: [{ profile: profileName }] });
  });

  it.each([
    ["an unknown profileName", { profile: "agro", profileName: "agro" }],
    ["a missing profileName", { profile: "base" }],
  ])("sets no profile for %s", async (_case, fields) => {
    const { provider } = fakeConsole([{ status: 200, body: { node: node(fields) } }]);
    expect(await provider.resolve("#7")).toMatchObject({ ok: true, value: { profile: null } });
  });
});

describe("console provider login user", () => {
  const node = (fields: Record<string, unknown>) => ({
    id: UUID,
    orgIndex: 7,
    alias: "otter",
    status: "running",
    sshHost: "203.0.113.10",
    ...fields,
  });
  const invalid = (value: string) => `the console returned an invalid login user "${value}"`;

  it.each([
    ["loginUser mifune", { loginUser: "mifune", sshUser: "mifune" }, "mifune@otter"],
    ["loginUser ahead of sshUser", { loginUser: "mifune", sshUser: "sandbox" }, "mifune@otter"],
    ["only sshUser sandbox", { sshUser: "sandbox" }, "sandbox@otter"],
    ["neither field", {}, "sandbox@otter"],
  ])("reaches a node with %s as the resolved user over Tailscale", async (_case, fields, sshDest) => {
    const { provider } = fakeConsole([{ status: 200, body: { node: node(fields) } }]);
    expect(await provider.resolve("#7")).toMatchObject({ ok: true, value: { sshDest, hostKeyAlias: `${UUID}.tailscale` } });
  });

  it("reaches a node without an alias as <user>@<sshHost>", async () => {
    const { provider } = fakeConsole([{ status: 200, body: { node: node({ alias: null, loginUser: "mifune" }) } }]);
    expect(await provider.resolve("#7")).toMatchObject({ ok: true, value: { sshDest: "mifune@203.0.113.10", hostKeyAlias: UUID } });
  });

  it("keeps the proxy user for a node with sshProxy", async () => {
    const { provider } = fakeConsole([
      {
        status: 200,
        body: { node: node({ sshHost: null, loginUser: "mifune", sshProxy: { host: "ssh.mifune.dev", port: 22, user: "otter" } }) },
      },
    ]);
    expect(await provider.resolve("#7")).toMatchObject({ ok: true, value: { sshDest: "otter@ssh.mifune.dev" } });
  });

  it("reaches each listed node as its own user", async () => {
    const { provider } = fakeConsole([
      {
        status: 200,
        body: {
          nodes: [
            node({ loginUser: "mifune" }),
            node({ id: "n2", orgIndex: 8, alias: "heron", sshUser: "sandbox" }),
            node({ id: "n3", orgIndex: 9, alias: "lynx" }),
          ],
        },
      },
    ]);
    expect(await provider.list()).toMatchObject({
      ok: true,
      value: [{ sshDest: "mifune@otter" }, { sshDest: "sandbox@heron" }, { sshDest: "sandbox@lynx" }],
    });
  });

  it.each(["Mifune", "1mifune", "mi fune", "root;rm", "a".repeat(33)])("resolves a node with the malformed login user %s without an SSH destination", async (value) => {
    const { provider } = fakeConsole([{ status: 200, body: { node: node({ loginUser: value }) } }]);
    expect(await provider.resolve("#7")).toMatchObject({ ok: true, value: { sshHost: "otter", sshDest: null, sshError: invalid(value) } });
  });

  it("resolves a node with a malformed sshUser and no loginUser without an SSH destination", async () => {
    const { provider } = fakeConsole([{ status: 200, body: { node: node({ sshUser: "Bad" }) } }]);
    expect(await provider.resolve("#7")).toMatchObject({ ok: true, value: { sshDest: null, sshError: invalid("Bad") } });
  });

  it("escapes control characters of a malformed login user", async () => {
    const { provider } = fakeConsole([{ status: 200, body: { node: node({ loginUser: "bad\u001b[31m\nuser" }) } }]);
    const resolved = await provider.resolve("#7");
    expect(resolved).toMatchObject({
      ok: true,
      value: { sshError: 'the console returned an invalid login user "bad\\u001b[31m\\nuser"' },
    });
    if (resolved.ok) expect(resolved.value.sshError).not.toMatch(/[\u0000-\u001f]/);
  });

  it("escapes DEL, C1 controls, bidi overrides, and astral characters of a malformed login user", async () => {
    const { provider } = fakeConsole([{ status: 200, body: { node: node({ loginUser: "a\u009b31m\u007fb\u202ec\u00e9\u{1f600}" }) } }]);
    const resolved = await provider.resolve("#7");
    expect(resolved).toMatchObject({
      ok: true,
      value: { sshError: 'the console returned an invalid login user "a\\u009b31m\\u007fb\\u202ec\\u00e9\\ud83d\\ude00"' },
    });
    if (resolved.ok) expect(resolved.value.sshError).toMatch(/^[\x20-\x7e]*$/);
  });

  it("reaches a proxy node as the proxy user whatever its login user is", async () => {
    const { provider } = fakeConsole([
      {
        status: 200,
        body: { node: node({ sshHost: null, loginUser: "Bad User", sshProxy: { host: "ssh.mifune.dev", port: 2222, user: "otter" } }) },
      },
    ]);
    const resolved = await provider.resolve("#7");
    expect(resolved).toMatchObject({ ok: true, value: { sshDest: "otter@ssh.mifune.dev", sshPort: 2222 } });
    if (resolved.ok) expect(resolved.value).not.toHaveProperty("sshError");
  });

  it("keeps a node with a malformed login user in the list without an SSH destination", async () => {
    const { provider } = fakeConsole([
      { status: 200, body: { nodes: [node({ loginUser: "Bad" }), node({ id: "n2", orgIndex: 8, alias: "heron", loginUser: "mifune" })] } },
    ]);
    const listed = await provider.list();
    expect(listed).toMatchObject({
      ok: true,
      value: [
        { id: UUID, sshHost: "otter", sshDest: null, sshError: invalid("Bad") },
        { id: "n2", sshDest: "mifune@heron" },
      ],
    });
    if (listed.ok) expect(listed.value[1]).not.toHaveProperty("sshError");
  });

  it("creates a node with a malformed login user without an SSH destination", async () => {
    const { provider } = fakeConsole([
      { status: 202, body: { id: UUID, status: "queued" } },
      { status: 200, body: { node: node({ loginUser: "Bad" }) } },
    ]);
    expect(await provider.create({ sshKeyIds: ["k1"] }, () => {})).toMatchObject({
      ok: true,
      value: { id: UUID, status: "running", sshDest: null, sshError: invalid("Bad") },
    });
  });
});

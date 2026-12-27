import { describe, expect, it } from "vitest";
import { runApp, type AppDeps } from "../app.js";

const TOKEN = "mfc_app_secret_token";
const NODE_ID = "11111111-1111-4111-8111-111111111111";
const NODE = { node: { id: NODE_ID, name: "otter", status: "running" } };

interface Sent {
  method: string;
  path: string;
  body: unknown;
}

type Reply = { status: number; body?: unknown } | Error;

function view(name: string, revision: number, visibility = "private", url: string | null = null) {
  return {
    id: `22222222-2222-4222-8222-22222222222${revision}`,
    name,
    hostname: name === "" ? "otter" : `otter-${name}`,
    port: name === "" ? 3000 : 4000,
    state: "ready",
    unavailableReason: null,
    visibility,
    revision,
    url,
  };
}

const APPS = {
  apps: [view("", 3, "public", "https://otter.apps.example"), view("web", 7, "private", "https://otter-web.apps.example")],
};

function harness(replies: Reply[], extra: Partial<AppDeps> = {}) {
  const sent: Sent[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const questions: string[] = [];
  const queue = [...replies];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    sent.push({
      method: init?.method ?? "GET",
      path: url.pathname,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    });
    const reply = queue.shift();
    if (reply === undefined) throw new Error("unexpected request");
    if (reply instanceof Error) throw reply;
    return new Response(reply.body === undefined ? "" : JSON.stringify(reply.body), { status: reply.status });
  }) as typeof globalThis.fetch;
  const deps: Partial<AppDeps> = {
    fetch,
    env: { AGRO_CONSOLE_TOKEN: TOKEN, AGRO_CONSOLE_URL: "https://console.example" },
    homeDir: () => "/home/op",
    readFile: () => undefined,
    readCredentials: () => undefined,
    interactive: () => true,
    now: () => 0,
    sleep: async () => {
      throw new Error("unexpected sleep");
    },
    confirm: async (question) => {
      questions.push(question);
      return false;
    },
    ...extra,
  };
  const run = async (...args: string[]) => {
    const code = await runApp(args, { stdout: (s) => out.push(s), stderr: (s) => err.push(s) }, deps);
    const stdout = out.join("");
    const stderr = err.join("");
    expect(stdout).not.toContain(TOKEN);
    expect(stderr).not.toContain(TOKEN);
    return { code, stdout, stderr };
  };
  return { sent, questions, run };
}

describe("runApp usage", () => {
  it("prints the usage and exits 0 for --help", async () => {
    const { run, sent } = harness([]);
    for (const args of [["--help"], ["-h"], ["help"], ["list", "--help"]]) {
      const result = await run(...args);
      expect(result.code).toBe(0);
      expect(result.stdout).toContain("app create [<app>] --node <node> --port <port>");
    }
    expect(sent).toEqual([]);
  });

  it("prints the usage and exits 1 without a verb", async () => {
    const { run } = harness([]);
    const result = await run();
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("Usage:");
  });

  it("lists only the verbs that work", async () => {
    const { run } = harness([]);
    const { stdout } = await run("--help");
    for (const verb of ["create", "list", "publish", "unpublish", "delete", "promote"]) expect(stdout).toContain(`app ${verb}`);
    expect(stdout).toContain("app promote [<app>] --node <node> --to <fork>");
  });

  it("states that the verbs need operator authority", async () => {
    const { run } = harness([]);
    const { stdout } = await run("--help");
    expect(stdout).toContain("The verbs need operator authority.");
    expect(stdout).toContain("or with `--json`, they need `--yes`");
    expect(stdout).not.toContain("the brain token, or");
  });

  it.each([
    [["deploy"], 'unknown subcommand "deploy"'],
    [["list"], "--node"],
    [["list", "--node"], "--node needs a value"],
    [["list", "--node", "--json"], "--node needs a value"],
    [["list", "--node="], "--node needs a value"],
    [["list", "--node", "a", "--node", "b"], "--node given twice"],
    [["list", "--node", "a", "web"], 'unexpected argument "web"'],
    [["publish", "web", "api", "--node", "a"], 'unexpected argument "api"'],
    [["list", "--node", "a", "--verbose"], "unknown flag --verbose"],
    [["list", "--node", "a", "--port", "3000"], "--port does not apply to agro app list"],
    [["publish", "--node", "a", "--yes"], "--yes does not apply to agro app publish"],
    [["list", "--node", "a", "--json=1"], "--json takes no value"],
    [["delete", "", "--node", "a", "--yes"], "<app> is empty"],
    [["publish", "--node", "a", ""], "<app> is empty"],
    [["create", "--node", "a"], "--port"],
    [["create", "--node", "a", "--port", "0"], "--port must be a positive integer"],
    [["create", "--node", "a", "--port", "3.5"], "--port must be a positive integer"],
    [["create", "--node", "a", "--port=abc"], "--port must be a positive integer"],
    [["delete", "--node", "a", "-y", "--yes"], "--yes given twice"],
    [["promote", "--node", "a"], "--to"],
    [["promote", "--node", "a", "--to"], "--to needs a value"],
    [["promote", "--node", "a", "--to", "--yes"], "--to needs a value"],
    [["list", "--node", "a", "--to", "b"], "--to does not apply to agro app list"],
  ])("refuses %j with exit 1, names the offender and sends no request", async (args, message) => {
    const { run, sent, questions } = harness([]);
    const result = await run(...args);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(message);
    expect(sent).toEqual([]);
    expect(questions).toEqual([]);
  });

  it("exits 2 for a missing credential and sends no request", async () => {
    const { run, sent } = harness([], { env: {} });
    const result = await run("list", "--node", "otter", "--operator");
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("agro auth login");
    expect(sent).toEqual([]);
  });
});

describe("runApp create", () => {
  it("prints the app and states that it is private", async () => {
    const { run, sent } = harness([{ status: 200, body: NODE }, { status: 201, body: { app: view("web", 1), apps: [] } }]);
    const result = await run("create", "web", "--node=#otter", "--port", "4000");
    expect(result.code).toBe(0);
    expect(sent.map(({ method, path, body }) => [method, path, body])).toEqual([
      ["GET", "/api/nodes/otter", undefined],
      ["POST", `/api/nodes/${NODE_ID}/apps`, { name: "web", port: 4000 }],
    ]);
    expect(result.stdout).toBe(
      [
        "created app web on node otter",
        "  port: 4000",
        "  state: ready",
        "  visibility: private",
        "  url: -",
        "the app is private; run agro app publish web --node otter to make it public",
        "",
      ].join("\n"),
    );
  });

  it("prints one JSON object with the resolved node UUID", async () => {
    const { run } = harness([{ status: 200, body: NODE }, { status: 201, body: view("", 1) }]);
    const result = await run("create", "--node", "otter", "--port", "3000", "--json");
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      node: NODE_ID,
      name: "",
      port: 3000,
      state: "ready",
      unavailableReason: null,
      visibility: "private",
      revision: 1,
      url: null,
    });
    expect(result.stderr).toContain("agro app publish --node otter");
  });

  it("exits 1 on a console refusal", async () => {
    const { run } = harness([{ status: 200, body: NODE }, { status: 403, body: { error: "Forbidden", code: "FORBIDDEN" } }]);
    const result = await run("create", "--node", "otter", "--port", "3000");
    expect(result.code).toBe(1);
    expect(result.stderr).toBe("agro app create: needs the console role operator: HTTP 403 FORBIDDEN: Forbidden\n");
  });

  it("redacts the token in a console message", async () => {
    const { run } = harness([{ status: 500, body: { error: `bad token ${TOKEN}`, code: "BOOM" } }]);
    const result = await run("create", "--node", "otter", "--port", "3000");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("[redacted]");
  });
});

describe("runApp list", () => {
  it("prints the columns and shows the default app as (default)", async () => {
    const { run, sent } = harness([{ status: 200, body: NODE }, { status: 200, body: APPS }]);
    const result = await run("list", "--node", "otter");
    expect(result.code).toBe(0);
    expect(sent).toHaveLength(2);
    expect(result.stdout).toBe(
      [
        "APP        PORT  STATE  VISIBILITY  URL",
        "(default)  3000  ready  public      https://otter.apps.example",
        "web        4000  ready  private     https://otter-web.apps.example",
        "",
      ].join("\n"),
    );
  });

  it("prints one JSON array", async () => {
    const { run } = harness([{ status: 200, body: NODE }, { status: 200, body: APPS }]);
    const result = await run("list", "--json", "--node", "otter");
    const parsed = JSON.parse(result.stdout);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toEqual({
      node: NODE_ID,
      name: "",
      port: 3000,
      state: "ready",
      unavailableReason: null,
      visibility: "public",
      revision: 3,
      url: "https://otter.apps.example",
    });
  });
});

describe("runApp publish and unpublish", () => {
  it("publishes with the listed revision and prints the URL from the list", async () => {
    const { run, sent } = harness([
      { status: 200, body: NODE },
      { status: 200, body: APPS },
      { status: 200, body: { ...view("", 4, "public"), hostname: undefined, url: undefined } },
    ]);
    const result = await run("publish", "--node", "otter");
    expect(result.code).toBe(0);
    expect(sent[2]).toEqual({ method: "POST", path: `/api/nodes/${NODE_ID}/app/publish`, body: { revision: 3 } });
    expect(result.stdout).toContain("published app (default) on node otter");
    expect(result.stdout).toContain("  url: https://otter.apps.example");
  });

  it("unpublishes a named app and prints one JSON object", async () => {
    const { run, sent } = harness([
      { status: 200, body: NODE },
      { status: 200, body: APPS },
      { status: 200, body: { app: view("web", 8, "private", "https://otter-web.apps.example"), apps: [] } },
    ]);
    const result = await run("unpublish", "web", "--node", "otter", "--json", "--operator");
    expect(result.code).toBe(0);
    expect(sent[2]).toEqual({ method: "POST", path: `/api/nodes/${NODE_ID}/apps/web/unpublish`, body: { revision: 7 } });
    expect(JSON.parse(result.stdout)).toMatchObject({ node: NODE_ID, name: "web", revision: 8, visibility: "private" });
  });
});

describe("runApp delete", () => {
  it("asks before the write and sends no write on a refusal", async () => {
    const { run, sent, questions } = harness([]);
    const result = await run("delete", "web", "--node", "otter");
    expect(result.code).toBe(1);
    expect(questions).toEqual(["Delete app web on node otter?"]);
    expect(result.stderr).toContain("aborted");
    expect(sent).toEqual([]);
  });

  it("refuses a non-interactive run without --yes", async () => {
    const { run, sent, questions } = harness([], { interactive: () => false });
    const result = await run("delete", "--node", "otter");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("--yes");
    expect(questions).toEqual([]);
    expect(sent).toEqual([]);
  });

  it.each(["--yes", "-y"])("skips the question with %s", async (yes) => {
    const { run, sent, questions } = harness(
      [
        { status: 200, body: NODE },
        { status: 200, body: APPS },
        { status: 200, body: { endpoint: { ...view("web", 8), hostname: undefined, url: undefined }, retiredAliases: [] } },
      ],
      { interactive: () => false },
    );
    const result = await run("delete", "web", "--node", "otter", yes);
    expect(result.code).toBe(0);
    expect(questions).toEqual([]);
    expect(sent[2]).toEqual({ method: "DELETE", path: `/api/nodes/${NODE_ID}/apps/web`, body: { revision: 7 } });
    expect(result.stdout).toBe("deleted app web on node otter\n");
  });

  it.each([
    ["delete", "web", "--node", "otter", "--json"],
    ["promote", "web", "--node", "otter", "--to", "otter-2", "--json"],
  ])("refuses %s --json without --yes before any request", async (...args) => {
    const { run, sent, questions } = harness([], { confirm: async () => true });
    const result = await run(...args);
    expect(result.code).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe(`agro app ${args[0]}: ${args[0]} --json needs --yes or -y, because stdout carries only JSON\n`);
    expect(sent).toEqual([]);
    expect(questions).toEqual([]);
  });

  it("deletes with --yes and prints one JSON object", async () => {
    const { run, sent } = harness(
      [
        { status: 200, body: NODE },
        { status: 200, body: APPS },
        { status: 200, body: { endpoint: view("", 4), retiredAliases: [] } },
      ],
      { confirm: async () => true },
    );
    const result = await run("delete", "--node", "otter", "--json", "--yes");
    expect(result.code).toBe(0);
    expect(sent[2]).toEqual({ method: "DELETE", path: `/api/nodes/${NODE_ID}/app`, body: { revision: 3 } });
    expect(JSON.parse(result.stdout)).toMatchObject({ node: NODE_ID, name: "", url: "https://otter.apps.example" });
  });
});

describe("runApp promote", () => {
  const FORK_ID = "44444444-4444-4444-8444-444444444444";
  const FORK = { node: { id: FORK_ID, name: "otter-2", status: "running" } };
  const reads: Reply[] = [{ status: 200, body: NODE }, { status: 200, body: FORK }, { status: 200, body: APPS }];
  const promoted = {
    endpoint: { ...view("web", 8, "private"), hostname: undefined, url: undefined },
    fromNodeId: NODE_ID,
    toNodeId: FORK_ID,
    retiredEndpointId: "55555555-5555-4555-8555-555555555555",
  };
  const CHECKS = [
    { check: "node_running", result: "passed" },
    { check: "node_key", result: "failed" },
    { check: "port", result: "passed" },
    { check: "acknowledged_port", result: "passed" },
    { check: "probe", result: "unchecked" },
  ];

  it("asks a question that names the source, the fork and the missing way back, then writes", async () => {
    const questions: string[] = [];
    const { run, sent } = harness([...reads, { status: 200, body: promoted }], {
      confirm: async (question) => {
        questions.push(question);
        return true;
      },
    });
    const result = await run("promote", "web", "--node", "otter", "--to", "otter-2");
    expect(result.code).toBe(0);
    expect(questions).toEqual([
      "Promote app web from node otter to fork otter-2? The console offers no promotion back to node otter.",
    ]);
    expect(sent.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "GET /api/nodes/otter",
      "GET /api/nodes/otter-2",
      `GET /api/nodes/${NODE_ID}/apps`,
      `POST /api/nodes/${NODE_ID}/apps/web/promote`,
    ]);
    expect(sent[3].body).toEqual({ revision: 7, targetNodeId: FORK_ID });
    expect(result.stdout).toBe("promoted app web from node otter to fork otter-2\n  url: https://otter-web.apps.example\n");
  });

  it("sends no write when the answer is no", async () => {
    const { run, sent } = harness(reads);
    const result = await run("promote", "web", "--node", "otter", "--to", "otter-2");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("aborted");
    expect(sent).toHaveLength(3);
  });

  it("refuses a non-interactive run without --yes and sends no request", async () => {
    const { run, sent, questions } = harness([], { interactive: () => false });
    const result = await run("promote", "--node", "otter", "--to", "otter-2");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("--yes");
    expect(sent).toEqual([]);
    expect(questions).toEqual([]);
  });

  it.each(["--yes", "-y"])("skips the question with %s and prints one JSON object", async (yes) => {
    const { run, questions } = harness([...reads, { status: 200, body: promoted }], { interactive: () => false });
    const result = await run("promote", "web", "--node", "otter", "--to=otter-2", yes, "--json");
    expect(result.code).toBe(0);
    expect(questions).toEqual([]);
    expect(JSON.parse(result.stdout)).toEqual({
      name: "web",
      from: NODE_ID,
      to: FORK_ID,
      visibility: "private",
      revision: 8,
      url: "https://otter-web.apps.example",
    });
  });

  it("refuses a fork that is the source node and sends no write", async () => {
    const { run, sent, questions } = harness([{ status: 200, body: NODE }, { status: 200, body: NODE }]);
    const result = await run("promote", "web", "--node", "otter", "--to", "1", "--yes");
    expect(result.code).toBe(1);
    expect(result.stderr).toBe("agro app promote: --to 1 is the same node as --node otter\n");
    expect(sent).toHaveLength(2);
    expect(questions).toEqual([]);
  });

  it("prints each check on stderr for PROMOTE_NOT_READY and exits 1", async () => {
    const { run, sent } = harness([
      ...reads,
      { status: 409, body: { error: "The target node is not ready to serve this app.", code: "PROMOTE_NOT_READY", checks: CHECKS } },
    ]);
    const result = await run("promote", "web", "--node", "otter", "--to", "otter-2", "--yes");
    expect(result.code).toBe(1);
    expect(sent).toHaveLength(4);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe(
      [
        "agro app promote: fork otter-2 is not ready to serve app web (HTTP 409 PROMOTE_NOT_READY: The target node is not ready to serve this app.)",
        "  node_running: passed",
        "  node_key: failed",
        "  port: passed",
        "  acknowledged_port: passed",
        "  probe: unchecked",
        "",
      ].join("\n"),
    );
  });

  it("retries a pending probe with the injected clock and prints the checks after the limit", async () => {
    let at = 0;
    const sleeps: number[] = [];
    const pending = { status: 409, body: { error: "checking", code: "PROMOTE_PROBE_PENDING", checks: CHECKS } };
    const { run, sent } = harness([...reads, ...Array.from({ length: 11 }, () => pending)], {
      now: () => at,
      sleep: async (ms) => {
        sleeps.push(ms);
        at += ms;
      },
    });
    const result = await run("promote", "web", "--node", "otter", "--to", "otter-2", "--yes");
    expect(result.code).toBe(1);
    expect(sent).toHaveLength(14);
    expect(sleeps).toEqual(Array.from({ length: 10 }, () => 2000));
    expect(result.stderr).toContain("did not pass within 20 seconds");
    expect(result.stderr).toContain("  probe: unchecked\n");
  });

  it("exits 1 with an unknown result on a network failure during the write", async () => {
    const { run, sent } = harness([...reads, new Error("reset")]);
    const result = await run("promote", "web", "--node", "otter", "--to", "otter-2", "-y");
    expect(result.code).toBe(1);
    expect(sent).toHaveLength(4);
    expect(result.stderr).toContain("agro app list --node otter and agro app list --node otter-2");
  });
});

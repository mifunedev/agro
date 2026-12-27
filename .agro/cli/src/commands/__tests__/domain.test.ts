import { describe, expect, it } from "vitest";
import { runDomain, type DomainDeps } from "../domain.js";

const TOKEN = "mfc_domain_secret_token";
const NODE_ID = "11111111-1111-4111-8111-111111111111";
const NODE = { node: { id: NODE_ID, name: "otter", status: "running" } };
const HOSTNAME_ID = "34343434-3434-4434-8434-343434343434";

interface Sent {
  method: string;
  path: string;
  body: unknown;
}

type Reply = { status: number; body?: unknown } | Error;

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
const BLOG = {
  ...domainView("blog.example.com", { appName: "", state: "verification_failed", lastError: "CNAME blog.example.com does not point to fallback.apps.example" }),
  id: "56565656-5656-4565-8565-565656565656",
};
const DOMAINS = { domains: [BLOG, SHOP] };

function harness(replies: Reply[], extra: Partial<DomainDeps> = {}) {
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
  const deps: Partial<DomainDeps> = {
    fetch,
    env: { AGRO_CONSOLE_TOKEN: TOKEN, AGRO_CONSOLE_URL: "https://console.example" },
    homeDir: () => "/home/op",
    readFile: () => undefined,
    readCredentials: () => undefined,
    interactive: () => true,
    confirm: async (question) => {
      questions.push(question);
      return false;
    },
    ...extra,
  };
  const run = async (...args: string[]) => {
    const code = await runDomain(args, { stdout: (s) => out.push(s), stderr: (s) => err.push(s) }, deps);
    const stdout = out.join("");
    const stderr = err.join("");
    expect(stdout).not.toContain(TOKEN);
    expect(stderr).not.toContain(TOKEN);
    return { code, stdout, stderr };
  };
  return { sent, questions, run };
}

describe("runDomain usage", () => {
  it("prints the usage and exits 0 for --help", async () => {
    const { run, sent } = harness([]);
    for (const args of [["--help"], ["-h"], ["help"], ["add", "--help"]]) {
      const result = await run(...args);
      expect(result.code).toBe(0);
      expect(result.stdout).toContain("domain add <domain> --node <node> [--app <app>]");
    }
    expect(sent).toEqual([]);
  });

  it("prints the usage and exits 1 without a verb", async () => {
    const { run } = harness([]);
    const result = await run();
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("Usage:");
  });

  it("lists each verb and claims no certificate", async () => {
    const { run } = harness([]);
    const { stdout } = await run("--help");
    for (const verb of ["add", "list", "verify", "remove"]) expect(stdout).toContain(`domain ${verb}`);
    expect(stdout.toLowerCase()).not.toContain("certificate");
    expect(stdout).toContain("The verbs need operator authority.");
    expect(stdout).toContain("or with `--json`, it needs `--yes`");
    expect(stdout).not.toContain("the brain token, or");
  });

  it.each([
    [["attach"], 'unknown subcommand "attach"'],
    [["list"], "--node <node> is required"],
    [["add", "shop.example.com"], "--node <node> is required"],
    [["add", "--node", "a"], "<domain> is required"],
    [["verify", "--node", "a"], "<domain> is required"],
    [["remove", "--node", "a", "--yes"], "<domain> is required"],
    [["list", "--node", "a", "shop.example.com"], 'unexpected argument "shop.example.com"'],
    [["add", "a.example.com", "b.example.com", "--node", "a"], 'unexpected argument "b.example.com"'],
    [["add", "shop.example.com", "--node", "a", "--app"], "--app needs a value"],
    [["verify", "shop.example.com", "--node", "a", "--app", "web"], "--app does not apply to agro domain verify"],
    [["add", "shop.example.com", "--node", "a", "--yes"], "--yes does not apply to agro domain add"],
    [["add", "shop.example.com", "--node", "a", "--port", "3000"], "unknown flag --port"],
    [["remove", "shop.example.com", "--node", "a", "-y", "--yes"], "--yes given twice"],
    [["list", "--node", "a", "--json=1"], "--json takes no value"],
    [["add", "", "--node", "a"], "<domain> is empty"],
    [["remove", "", "--node", "a", "--yes"], "<domain> is empty"],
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

  it("maps a brain-token 403 to the operator line", async () => {
    const { run } = harness([{ status: 200, body: NODE }, { status: 403, body: { error: "Forbidden", code: "BRAIN_TOKEN_FORBIDDEN" } }]);
    const result = await run("list", "--node", "otter");
    expect(result.code).toBe(1);
    expect(result.stderr).toBe("agro domain list: needs operator authority: rerun with --operator\n");
  });
});

describe("runDomain add", () => {
  const added = (domain: ReturnType<typeof domainView>) => ({ status: 201, body: { domain, domains: [domain] } });

  it("prints the domain, the app, the state and both DNS records", async () => {
    const { run, sent } = harness([{ status: 200, body: NODE }, added(SHOP)]);
    const result = await run("add", "shop.example.com", "--node", "#otter", "--app=web", "--operator");
    expect(result.code).toBe(0);
    expect(sent.map(({ method, path, body }) => [method, path, body])).toEqual([
      ["GET", "/api/nodes/otter", undefined],
      ["POST", `/api/nodes/${NODE_ID}/app/hostnames`, { hostname: "shop.example.com", app: "web" }],
    ]);
    expect(result.stdout).toBe(
      [
        "added domain shop.example.com to app web on node otter",
        "  state: pending",
        "  CNAME shop.example.com -> fallback.apps.example",
        "  TXT _mifune-verify.shop.example.com = mifune-verify=first",
        "the domain serves traffic only when its state is active and app web is public; create both records, then run agro domain verify shop.example.com --node otter",
        "",
      ].join("\n"),
    );
    expect(result.stdout.toLowerCase()).not.toContain("certificate");
  });

  it("sends {hostname} without --app and prints one JSON object with fixed keys", async () => {
    const { run, sent } = harness([{ status: 200, body: NODE }, added({ ...SHOP, appName: "" })]);
    const result = await run("add", "shop.example.com", "--node", "otter", "--json");
    expect(result.code).toBe(0);
    expect(sent[1].body).toEqual({ hostname: "shop.example.com" });
    expect(JSON.parse(result.stdout)).toEqual({
      node: NODE_ID,
      domain: "shop.example.com",
      app: "",
      state: "pending",
      error: null,
      cname: { name: "shop.example.com", target: "fallback.apps.example" },
      txt: { name: "_mifune-verify.shop.example.com", value: "mifune-verify=first" },
    });
    expect(result.stderr).toContain("only when its state is active and app (default) is public");
  });

  it("exits 1 on a console refusal", async () => {
    const { run } = harness([{ status: 200, body: NODE }, { status: 403, body: { error: "Forbidden", code: "FORBIDDEN" } }]);
    const result = await run("add", "shop.example.com", "--node", "otter");
    expect(result.code).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("agro domain add: needs the console role admin: HTTP 403 FORBIDDEN: Forbidden\n");
  });

  it("states that the result is unknown on a network failure during the write", async () => {
    const { run, sent } = harness([{ status: 200, body: NODE }, new Error("reset")]);
    const result = await run("add", "shop.example.com", "--node", "otter");
    expect(result.code).toBe(1);
    expect(sent).toHaveLength(2);
    expect(result.stderr).toContain("the result is unknown");
    expect(result.stderr).toContain("agro domain list --node otter");
  });

  it("redacts the token in a console message", async () => {
    const { run } = harness([{ status: 500, body: { error: `bad token ${TOKEN}`, code: "BOOM" } }]);
    const result = await run("add", "shop.example.com", "--node", "otter");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("[redacted]");
  });
});

describe("runDomain list", () => {
  it("prints the columns", async () => {
    const { run, sent } = harness([{ status: 200, body: NODE }, { status: 200, body: DOMAINS }]);
    const result = await run("list", "--node", "otter");
    expect(result.code).toBe(0);
    expect(sent).toHaveLength(2);
    expect(result.stdout).toBe(
      [
        "DOMAIN            APP        STATE                ERROR",
        "blog.example.com  (default)  verification_failed  CNAME blog.example.com does not point to fallback.apps.example",
        "shop.example.com  web        pending              -",
        "",
      ].join("\n"),
    );
  });

  it("prints one JSON array with the DNS records of each domain", async () => {
    const { run } = harness([{ status: 200, body: NODE }, { status: 200, body: DOMAINS }]);
    const result = await run("list", "--json", "--node", "otter");
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout);
    expect(parsed).toHaveLength(2);
    expect(parsed[1]).toEqual({
      node: NODE_ID,
      domain: "shop.example.com",
      app: "web",
      state: "pending",
      error: null,
      cname: { name: "shop.example.com", target: "fallback.apps.example" },
      txt: { name: "_mifune-verify.shop.example.com", value: "mifune-verify=first" },
    });
  });
});

describe("runDomain verify", () => {
  const reads: Reply[] = [{ status: 200, body: NODE }, { status: 200, body: DOMAINS }];
  const verified = (checks: { txt: boolean; cname: boolean }, overrides: Record<string, unknown> = {}) => {
    const domain = domainView("shop.example.com", overrides);
    return { status: 200, body: { domain, domains: [domain], checks: { ...checks, provider: false } } };
  };

  it("exits 0 when the TXT and CNAME checks pass", async () => {
    const { run, sent } = harness([...reads, verified({ txt: true, cname: true }, { state: "verified" })]);
    const result = await run("verify", "Shop.Example.com.", "--node", "otter");
    expect(result.code).toBe(0);
    expect(sent[2]).toEqual({ method: "POST", path: `/api/nodes/${NODE_ID}/app/hostnames/${HOSTNAME_ID}/verify`, body: undefined });
    expect(result.stdout).toBe("verified domain shop.example.com on node otter: TXT and CNAME found\n  state: verified\n");
  });

  it("exits 0 for an active domain whose records still pass", async () => {
    const { run } = harness([...reads, verified({ txt: true, cname: true }, { state: "active" })]);
    const result = await run("verify", "shop.example.com", "--node", "otter");
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("  state: active\n");
  });

  it("exits 1 and prints each failed record with its expected value", async () => {
    const { run } = harness([...reads, verified({ txt: false, cname: false })]);
    const result = await run("verify", "shop.example.com", "--node", "otter");
    expect(result.code).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe(
      [
        "agro domain verify: the console did not find each DNS record of domain shop.example.com (state: pending)",
        "  TXT _mifune-verify.shop.example.com: expected mifune-verify=first",
        "  CNAME shop.example.com: expected fallback.apps.example",
        "",
      ].join("\n"),
    );
  });

  it("prints only the failed record", async () => {
    const { run } = harness([...reads, verified({ txt: true, cname: false })]);
    const result = await run("verify", "shop.example.com", "--node", "otter");
    expect(result.code).toBe(1);
    expect(result.stderr).not.toContain("TXT _mifune-verify");
    expect(result.stderr).toContain("  CNAME shop.example.com: expected fallback.apps.example\n");
  });

  it("prints one JSON object with the checks and exits 1 when a check fails", async () => {
    const { run } = harness([...reads, verified({ txt: false, cname: true })]);
    const result = await run("verify", "shop.example.com", "--node", "otter", "--json");
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout)).toEqual({
      node: NODE_ID,
      domain: "shop.example.com",
      app: "web",
      state: "pending",
      error: null,
      cname: { name: "shop.example.com", target: "fallback.apps.example" },
      txt: { name: "_mifune-verify.shop.example.com", value: "mifune-verify=first" },
      checks: { txt: false, cname: true },
    });
    expect(result.stderr).toContain("  TXT _mifune-verify.shop.example.com: expected mifune-verify=first\n");
  });

  it("prints the new TXT record on CUSTOM_HOSTNAME_STALE_PROOF and exits 1", async () => {
    const rotated = domainView("shop.example.com", { txt: { name: "_mifune-verify.shop.example.com", value: "mifune-verify=second" } });
    const { run, sent } = harness([
      ...reads,
      { status: 409, body: { error: "Replace the TXT value, then verify again.", code: "CUSTOM_HOSTNAME_STALE_PROOF", domain: rotated } },
    ]);
    const result = await run("verify", "shop.example.com", "--node", "otter");
    expect(result.code).toBe(1);
    expect(sent).toHaveLength(3);
    expect(result.stderr).toBe(
      [
        "agro domain verify: HTTP 409 CUSTOM_HOSTNAME_STALE_PROOF: Replace the TXT value, then verify again.",
        "  TXT _mifune-verify.shop.example.com: expected mifune-verify=second",
        "",
      ].join("\n"),
    );
  });

  it("exits 1 and sends no write for an absent domain", async () => {
    const { run, sent } = harness(reads);
    const result = await run("verify", "api.example.com", "--node", "otter");
    expect(result.code).toBe(1);
    expect(sent).toHaveLength(2);
    expect(result.stderr).toBe("agro domain verify: domain api.example.com not found on node otter\n");
  });
});

describe("runDomain remove", () => {
  const reads: Reply[] = [{ status: 200, body: NODE }, { status: 200, body: DOMAINS }];
  const detached = domainView("shop.example.com", { state: "detached", revision: 2 });
  const removed: Reply = { status: 200, body: { domain: detached, domains: [BLOG] } };

  it("asks before any request and sends nothing on the default answer", async () => {
    const { run, sent, questions } = harness([]);
    const result = await run("remove", "shop.example.com", "--node", "otter");
    expect(result.code).toBe(1);
    expect(questions).toEqual(["Remove domain shop.example.com from node otter?"]);
    expect(result.stderr).toContain("aborted");
    expect(sent).toEqual([]);
  });

  it("refuses a non-interactive run without --yes and sends no request", async () => {
    const { run, sent, questions } = harness([], { interactive: () => false });
    const result = await run("remove", "shop.example.com", "--node", "otter");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("--yes");
    expect(questions).toEqual([]);
    expect(sent).toEqual([]);
  });

  it.each(["--yes", "-y"])("skips the question with %s and sends DELETE with the hostname id", async (yes) => {
    const { run, sent, questions } = harness([...reads, removed], { interactive: () => false });
    const result = await run("remove", "shop.example.com", "--node", "otter", yes);
    expect(result.code).toBe(0);
    expect(questions).toEqual([]);
    expect(sent).toHaveLength(3);
    expect(sent[2]).toEqual({ method: "DELETE", path: `/api/nodes/${NODE_ID}/app/hostnames`, body: { hostnameId: HOSTNAME_ID } });
    expect(result.stdout).toBe("removed domain shop.example.com from node otter\n");
  });

  it("refuses remove --json without --yes before any request", async () => {
    const { run, sent, questions } = harness([], { confirm: async () => true });
    const result = await run("remove", "shop.example.com", "--node", "otter", "--json");
    expect(result.code).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("agro domain remove: remove --json needs --yes or -y, because stdout carries only JSON\n");
    expect(sent).toEqual([]);
    expect(questions).toEqual([]);
  });

  it("removes with --yes and prints one JSON object", async () => {
    const { run } = harness([...reads, removed], { confirm: async () => true });
    const result = await run("remove", "shop.example.com", "--node", "otter", "--json", "--yes");
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ node: NODE_ID, domain: "shop.example.com", state: "detached" });
  });

  it("exits 1 and sends no write for an absent domain", async () => {
    const { run, sent } = harness(reads, { confirm: async () => true });
    const result = await run("remove", "api.example.com", "--node", "otter");
    expect(result.code).toBe(1);
    expect(sent).toHaveLength(2);
    expect(result.stderr).toBe("agro domain remove: domain api.example.com not found on node otter\n");
  });
});

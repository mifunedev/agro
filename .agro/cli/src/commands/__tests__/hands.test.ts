import { afterAll, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readConsoleCredentials, type ConsoleCredentials } from "../../lib/console-auth.js";
import { CONSOLE_CONFIG_MISSING, resolveConsoleConfig } from "../../lib/console-api.js";
import { HANDS_VERBS, NODE_VERBS } from "../../command-table.js";
import {
  brainHome,
  consoleTokenMissing,
  HAND_MISSING,
  handsHelp,
  normalizeHandRef,
  resolveHandsConsoleConfig,
  createMany,
  LIST_TIMEOUT_MS,
  listAllHands,
  PREFLIGHT_TIMEOUT_MS,
  runHands,
  type HandSource,
  type HandsDeps,
} from "../hands.js";
import type { Hand, HandOutcome, HandProvider, HandStatusReport } from "../../lib/hands/provider.js";
import type { LifecycleRunner, RunResult } from "../../lib/execution/runner.js";
import { descriptionsPath, readDescriptions } from "../../lib/hands/descriptions.js";

const TOKEN = "brn_known_secret_token_4f2a";
const TOKEN_PATH = "/home/sandbox/.agro/brain-token";
const URL_PATH = "/home/sandbox/.agro/brain-console-url";
const USER_HOME = mkdtempSync(join(tmpdir(), "agro-hands-home-"));
afterAll(() => rmSync(USER_HOME, { recursive: true, force: true }));

interface Recorded {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

type Reply = { status: number; body?: unknown };

function brainFiles(files: Record<string, string>) {
  const reads: string[] = [];
  return {
    reads,
    readFile: (path: string) => {
      reads.push(path);
      return files[path];
    },
  };
}

function harness(replies: Reply[], overrides: Partial<HandsDeps> = {}) {
  const calls: Recorded[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const sleeps: number[] = [];
  const questions: string[] = [];
  let clock = 0;
  const files = brainFiles({ [TOKEN_PATH]: `${TOKEN}\n`, [URL_PATH]: "https://brain-console.example/\n" });
  const fetchStub = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      method: init?.method ?? "GET",
      url: String(input),
      headers: { ...(init?.headers as Record<string, string>) },
      body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
    });
    const reply = replies.length > 1 ? replies.shift()! : replies[0];
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  const deps: Partial<HandsDeps> = {
    fetch: fetchStub,
    env: {},
    homeDir: () => "/home/sandbox",
    userHome: () => USER_HOME,
    readFile: files.readFile,
    readCredentials: () => undefined,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    now: () => clock,
    timeoutMs: 15 * 60 * 1000,
    confirm: async (question) => {
      questions.push(question);
      return false;
    },
    run: (command) => ({ status: null, error: { code: "ENOENT", message: `spawn ${command} ENOENT` } }),
    ...overrides,
  };
  const io = { stdout: (s: string) => out.push(s), stderr: (s: string) => err.push(s) };
  return {
    calls,
    sleeps,
    questions,
    reads: files.reads,
    io,
    deps,
    stdout: () => out.join(""),
    stderr: () => err.join(""),
    all: () => out.join("") + err.join(""),
  };
}

const HOME = () => "/home/sandbox";
const CONSOLE_TOKEN_MISSING = consoleTokenMissing(HOME());
const BRAIN = { [TOKEN_PATH]: `${TOKEN}\n`, [URL_PATH]: "https://brain.example/\n" };
const ENV_TOKEN = { AGRO_CONSOLE_TOKEN: "env_token" };
const ENV_BOTH = { AGRO_CONSOLE_TOKEN: "env_token", AGRO_CONSOLE_URL: "https://env.example/" };

function credentials(token: string, url = "https://login.example/"): () => ConsoleCredentials {
  return () => ({ url, token, tokenId: "t1", tokenPrefix: "agro_", login: "octo" });
}

const noCredentials = () => undefined;

describe("hands console config source order", () => {
  it.each([
    ["env token and env URL beat every file", ENV_BOTH, BRAIN, credentials("cred"), "env_token", "https://env.example", "env", "brain"],
    ["env token takes the brain URL file when the brain token file exists", ENV_TOKEN, BRAIN, credentials("cred"), "env_token", "https://brain.example", "env", "brain"],
    ["env token without a brain token file takes the brain URL file and brain authority", ENV_TOKEN, { [URL_PATH]: "https://brain.example/" }, credentials("cred"), "env_token", "https://brain.example", "env", "brain"],
    ["brain token takes the brain URL file", {}, BRAIN, credentials("cred"), TOKEN, "https://brain.example", "file", "brain"],
    ["brain token takes AGRO_CONSOLE_URL over the brain URL file", { AGRO_CONSOLE_URL: "https://env.example" }, BRAIN, noCredentials, TOKEN, "https://env.example", "file", "brain"],
    ["credentials token takes the credentials URL", {}, {}, credentials("cred"), "cred", "https://login.example", "file", "operator"],
    ["credentials token keeps the credentials URL over AGRO_CONSOLE_URL", { AGRO_CONSOLE_URL: "https://env.example" }, {}, credentials("cred"), "cred", "https://login.example", "file", "operator"],
    ["credentials token with an empty URL takes the public console", {}, {}, credentials("cred", " "), "cred", "https://console.mifune.dev", "file", "operator"],
  ] as const)("%s", (_, env, files, readCredentials, token, url, source, authority) => {
    expect(resolveHandsConsoleConfig(env, HOME, brainFiles(files).readFile, readCredentials, false)).toEqual({
      ok: true,
      config: { url, token, source },
      authority,
    });
  });

  it("trims the brain token and the brain URL", () => {
    const files = brainFiles({ [TOKEN_PATH]: ` ${TOKEN}\n`, [URL_PATH]: "https://c.example//\n" });
    expect(resolveHandsConsoleConfig({}, HOME, files.readFile, noCredentials, false)).toEqual({
      ok: true,
      config: { url: "https://c.example", token: TOKEN, source: "file" },
      authority: "brain",
    });
  });

  it("fails without any token and names the brain token path and agro auth login", () => {
    const result = resolveHandsConsoleConfig({}, HOME, brainFiles({ [URL_PATH]: "https://c" }).readFile, noCredentials, false);
    expect(result).toEqual({ ok: false, error: CONSOLE_TOKEN_MISSING });
    expect(CONSOLE_TOKEN_MISSING).toContain(TOKEN_PATH);
    expect(CONSOLE_TOKEN_MISSING).toContain("agro auth login");
  });

  it.each(["/home/sandbox", "/home/mifune"])("reads the brain token and URL under the brain home %s", (home) => {
    const files = { [`${home}/.agro/brain-token`]: `${TOKEN}\n`, [`${home}/.agro/brain-console-url`]: "https://brain.example/\n" };
    expect(resolveHandsConsoleConfig({}, () => home, brainFiles(files).readFile, noCredentials, false)).toEqual({
      ok: true,
      config: { url: "https://brain.example", token: TOKEN, source: "file" },
      authority: "brain",
    });
    expect(resolveHandsConsoleConfig({}, () => home, brainFiles({}).readFile, noCredentials, false)).toEqual({
      ok: false,
      error: consoleTokenMissing(home),
    });
    expect(consoleTokenMissing(home)).toContain(`${home}/.agro/brain-token`);
  });

  it("finds the brain token in the uid 1000 home when HOME is /root", () => {
    const passwd = () => "root:x:0:0:root:/root:/bin/bash\nmifune:x:1000:1000::/home/mifune:/bin/zsh\n";
    const home = brainHome(passwd, () => "/root", () => 0);
    expect(home).toBe("/home/mifune");
    const files = {
      "/home/mifune/.agro/brain-token": `${TOKEN}\n`,
      "/home/mifune/.agro/brain-console-url": "https://brain.example/\n",
      "/root/.agro/brain-token": "wrong\n",
    };
    expect(resolveHandsConsoleConfig({ HOME: "/root" }, () => home, brainFiles(files).readFile, credentials("cred"), false)).toMatchObject({
      ok: true,
      config: { url: "https://brain.example", token: TOKEN, source: "file" },
      authority: "brain",
    });
  });

  it("finds the brain home of a remapped node user through the project root under root", () => {
    const passwd = () => "root:x:0:0:root:/root:/bin/bash\nmifune:x:501:20::/home/mifune:/bin/zsh\n";
    expect(brainHome(passwd, () => "/root", () => 0, { AGRO_PROJECT_ROOT: "/home/mifune/harness" })).toBe("/home/mifune");
    expect(brainHome(passwd, () => "/root", () => 0, { AGRO_PROJECT_ROOT: "/home/mifune/projects/x" })).toBe("/home/mifune");
    expect(brainHome(passwd, () => "/root", () => 0, {})).toBe("/home/mifune");
    expect(brainHome(passwd, () => "/root", () => 0, { AGRO_PROJECT_ROOT: "/home/ghost/harness" })).toBe("/home/mifune");
    expect(brainHome(() => "root:x:0:0:root:/root:/bin/bash\n", () => "/root", () => 0, {})).toBe("/root");
    expect(brainHome(passwd, () => "/home/op", () => 1001, { AGRO_PROJECT_ROOT: "/home/mifune/harness" })).toBe("/home/op");
  });

  it("keeps the process home for a non-root process even with a uid 1000 account", () => {
    const passwd = () => "op:x:1001:1001::/home/op:/bin/bash\nmifune:x:1000:1000::/home/mifune:/bin/zsh\n";
    expect(brainHome(passwd, () => "/home/op", () => 1001)).toBe("/home/op");
  });

  it("takes the process home under root when no uid 1000 account exists", () => {
    expect(brainHome(() => "root:x:0:0:root:/root:/bin/bash\n", () => "/root", () => 0)).toBe("/root");
    expect(brainHome(() => {
      throw new Error("ENOENT");
    }, () => "/root", () => 0)).toBe("/root");
  });

  it("names the brain files under ~ in the help", () => {
    const help = handsHelp("agro");
    expect(help).toContain("~/.agro/brain-token");
    expect(help).toContain("~/.agro/brain-console-url");
    expect(help).not.toContain("/home/sandbox");
  });

  it("fails without the URL file and AGRO_CONSOLE_URL instead of using the public console", () => {
    const result = resolveHandsConsoleConfig({}, HOME, brainFiles({ [TOKEN_PATH]: TOKEN }).readFile, credentials("cred"), false);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain(URL_PATH);
      expect(result.error).toContain("AGRO_CONSOLE_URL");
    }
  });

  it.each([
    ["the brain token file", { [TOKEN_PATH]: TOKEN }],
    ["no brain token file", {}],
  ])("fails with an env token, %s, and no brain URL source", (_, files) => {
    const result = resolveHandsConsoleConfig(ENV_TOKEN, HOME, brainFiles(files).readFile, credentials("cred"), false);
    expect(result).toEqual({
      ok: false,
      error: `no brain console URL: ${URL_PATH} not found and AGRO_CONSOLE_URL is unset`,
    });
  });

  it.each([
    ["env token and env URL", ENV_BOTH, credentials("cred"), "env_token", "https://env.example", "env"],
    ["env token without env URL takes the public console", ENV_TOKEN, credentials("cred"), "env_token", "https://console.mifune.dev", "env"],
    ["credentials token and URL", {}, credentials("cred"), "cred", "https://login.example", "file"],
    ["credentials token with an empty URL", {}, credentials("cred", " "), "cred", "https://console.mifune.dev", "file"],
  ] as const)("--operator resolves %s like agro auth and ignores the brain files", (_, env, readCredentials, token, url, source) => {
    const files = brainFiles(BRAIN);
    const expected = { ok: true, config: { url, token, source }, authority: "operator" };
    expect(resolveHandsConsoleConfig(env, HOME, files.readFile, readCredentials, true)).toEqual(expected);
    expect(resolveConsoleConfig(env, readCredentials)).toEqual(expected.config);
    expect(files.reads).toEqual([]);
  });

  it("--operator fails without credentials and names agro auth login", () => {
    expect(resolveHandsConsoleConfig({}, HOME, brainFiles(BRAIN).readFile, noCredentials, true)).toEqual({
      ok: false,
      error: CONSOLE_CONFIG_MISSING,
    });
    expect(CONSOLE_CONFIG_MISSING).toContain("agro auth login");
  });

  it("strips only a leading # from a hand ref", () => {
    expect(normalizeHandRef("#4")).toBe("4");
    expect(normalizeHandRef("4")).toBe("4");
    expect(normalizeHandRef("quiet-otter")).toBe("quiet-otter");
    expect(normalizeHandRef("3f1c2d4e-0000-4000-8000-000000000001")).toBe("3f1c2d4e-0000-4000-8000-000000000001");
  });
});

describe("agro hands config errors", () => {
  it("exits 2 and sends no request without any token", async () => {
    const h = harness([{ status: 200, body: [] }], { readFile: brainFiles({ [URL_PATH]: "https://c" }).readFile });
    expect(await runHands(["list", "--provider", "console"], h.io, h.deps)).toBe(2);
    expect(h.stderr()).toBe(`${CONSOLE_TOKEN_MISSING}\n`);
    expect(h.calls).toEqual([]);
  });

  it("exits 2 and sends no request when the URL file is missing", async () => {
    const h = harness([{ status: 200, body: [] }], { readFile: brainFiles({ [TOKEN_PATH]: TOKEN }).readFile });
    expect(await runHands(["list", "--provider", "console"], h.io, h.deps)).toBe(2);
    expect(h.stderr()).toContain(URL_PATH);
    expect(h.calls).toEqual([]);
    expect(h.all()).not.toContain(TOKEN);
  });

  it("uses the environment token and URL over the files", async () => {
    const h = harness([{ status: 200, body: [] }], {
      env: { AGRO_CONSOLE_TOKEN: "env_token", AGRO_CONSOLE_URL: "https://env.example" },
    });
    expect(await runHands(["list"], h.io, h.deps)).toBe(0);
    expect(h.calls[0].url).toBe("https://env.example/api/nodes");
    expect(h.calls[0].headers.Authorization).toBe("Bearer env_token");
  });

  it("uses the agro auth login credentials without a brain token", async () => {
    const h = harness([{ status: 200, body: [] }], {
      readFile: brainFiles({}).readFile,
      readCredentials: credentials("agro_operator_secret"),
    });
    expect(await runHands(["list"], h.io, h.deps)).toBe(0);
    expect(h.calls[0].url).toBe("https://login.example/api/nodes");
    expect(h.calls[0].headers.Authorization).toBe("Bearer agro_operator_secret");
  });
});

describe("agro hands authority", () => {
  const KEY_PATH = join(USER_HOME, ".ssh", "id_ed25519.pub");
  const KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIlocal op@laptop\n";
  const QUEUED_REPLY: Reply = { status: 202, body: { id: "u9", status: "queued" } };
  const RUNNING_REPLY: Reply = { status: 200, body: { id: "u9", status: "running", orgIndex: 7, sshHost: "h" } };
  const route = (calls: Recorded[]) => calls.map((c) => `${c.method} ${c.url}`);

  it("gives brain authority to an env token without a brain token file and sends no ssh-keys call on create", async () => {
    const files = brainFiles({ [KEY_PATH]: KEY });
    const h = harness([QUEUED_REPLY, RUNNING_REPLY], {
      env: ENV_BOTH,
      readFile: files.readFile,
      readCredentials: credentials("cred"),
      hostname: () => "laptop",
    });
    expect(await runHands(["create"], h.io, h.deps)).toBe(0);
    expect(files.reads).not.toContain(KEY_PATH);
    expect(route(h.calls)).toEqual(["POST https://env.example/api/nodes", "GET https://env.example/api/nodes/u9"]);
    expect(h.calls[0].body).toEqual({ profile: "hand" });
    expect(h.calls[0].headers.Authorization).toBe("Bearer env_token");
  });

  it.each([[["--operator", "create"]], [["create", "--operator"]]])(
    "uses the credentials and registers the local key with %j on a host with a brain token file",
    async (args) => {
      const files = brainFiles({ ...BRAIN, [KEY_PATH]: KEY });
      const h = harness(
        [{ status: 200, body: { sshKeys: [] } }, { status: 201, body: { id: "new-key" } }, QUEUED_REPLY, RUNNING_REPLY],
        { readFile: files.readFile, readCredentials: credentials("agro_operator_secret"), hostname: () => "laptop" },
      );
      expect(await runHands(args, h.io, h.deps)).toBe(0);
      expect(files.reads).not.toContain(TOKEN_PATH);
      expect(route(h.calls)).toEqual([
        "GET https://login.example/api/ssh-keys",
        "POST https://login.example/api/ssh-keys",
        "POST https://login.example/api/nodes",
        "GET https://login.example/api/nodes/u9",
      ]);
      expect(h.calls.every((c) => c.headers.Authorization === "Bearer agro_operator_secret")).toBe(true);
      expect(h.calls[2].body).toEqual({ profile: "hand", sshKeyIds: ["new-key"] });
    },
  );

  it("--operator takes the public console for an env token without an env URL", async () => {
    const h = harness([{ status: 200, body: [] }], { env: ENV_TOKEN, readCredentials: credentials("cred") });
    expect(await runHands(["list", "--operator"], h.io, h.deps)).toBe(0);
    expect(route(h.calls)).toEqual(["GET https://console.mifune.dev/api/nodes"]);
    expect(h.calls[0].headers.Authorization).toBe("Bearer env_token");
  });

  it("--operator exits 2 without credentials and sends no request", async () => {
    const h = harness([{ status: 200, body: [] }]);
    expect(await runHands(["--operator", "--provider", "console", "list"], h.io, h.deps)).toBe(2);
    expect(h.stderr()).toBe(`${CONSOLE_CONFIG_MISSING}\n`);
    expect(h.calls).toEqual([]);
  });

  it.each([[["--operator", "--provider", "exedev", "list"]], [["list", "--provider=exedev", "--operator"]]])(
    "refuses --operator with the exedev provider before any ssh call: %j",
    async (args) => {
      const runs: string[] = [];
      const h = harness([{ status: 200, body: [] }], {
        run: (command) => {
          runs.push(command);
          return { status: 0 };
        },
      });
      expect(await runHands(args, h.io, h.deps)).toBe(1);
      expect(h.stderr()).toBe("agro node list: --operator applies only to console hands\n");
      expect(runs).toEqual([]);
      expect(h.calls).toEqual([]);
    },
  );

  it.each([
    ["--provider", ["create", "--name", "--provider"]],
    ["--operator", ["create", "--name", "--operator"]],
    ["--provider", ["create", "--name=x", "--spec", "--provider", "--ssh-key", "k1"]],
  ])("keeps %s as the value of a verb flag", async (value, args) => {
    const h = harness([QUEUED_REPLY, RUNNING_REPLY]);
    expect(await runHands(args, h.io, h.deps)).toBe(0);
    expect(h.calls[0].url).toBe("https://brain-console.example/api/nodes");
    expect(Object.values(h.calls[0].body as Record<string, unknown>)).toContain(value);
  });
});

describe("agro hands docker size flags", () => {
  it.each([
    ["console", "create", "--cpus", "2"],
    ["console", "create", "--memory", "4g"],
    ["console", "fork", "--cpus", "2"],
    ["console", "fork", "--memory=4g"],
    ["exedev", "create", "--cpus", "2"],
    ["exedev", "create", "--memory", "4g"],
    ["exedev", "fork", "--cpus=2"],
    ["exedev", "fork", "--memory", "4g"],
  ])("refuses --provider %s %s %s and calls nothing", async (provider, verb, ...flag) => {
    const runs: string[] = [];
    const h = harness([], {
      run: (command) => {
        runs.push(command);
        return { status: 0 };
      },
    });
    const args = [verb, ...(verb === "fork" ? ["alpha"] : []), ...flag, "--provider", provider];
    expect(await runHands(args, h.io, h.deps)).toBe(1);
    const name = flag[0].split("=")[0];
    expect(h.stderr()).toBe(`agro node ${verb}: ${name} applies only to docker hands; use --provider docker\n`);
    expect(runs).toEqual([]);
    expect(h.calls).toEqual([]);
  });
});

describe("agro hands --provider", () => {
  function exedevHome(): string {
    const dir = mkdtempSync(join(tmpdir(), "agro-hands-provider-"));
    mkdirSync(join(dir, ".agro"), { recursive: true });
    writeFileSync(join(dir, ".agro", "config.json"), JSON.stringify({ version: 1, hands: { provider: "exedev" } }), "utf8");
    return dir;
  }

  it.each([
    [["--provider", "console", "list"]],
    [["list", "--provider", "console"]],
    [["--provider=console", "list"]],
    [["list", "--provider=console"]],
  ])("overrides a host config that selects exedev: %j", async (args) => {
    const home = exedevHome();
    try {
      const runs: string[] = [];
      const h = harness([{ status: 200, body: HANDS }], {
        userHome: () => home,
        run: (command) => {
          runs.push(command);
          return { status: 255 };
        },
      });
      expect(await runHands(args, h.io, h.deps)).toBe(0);
      expect(runs).toEqual([]);
      expect(h.calls).toHaveLength(1);
      expect(h.calls[0].url).toBe("https://brain-console.example/api/nodes");
      expect(h.stdout()).toContain("quiet-otter");
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it.each([[["--provider", "exedev", "list"]], [["list", "--provider=exedev"]]])(
    "selects exedev over the default console provider: %j",
    async (args) => {
      const runs: string[][] = [];
      const h = harness([{ status: 200, body: HANDS }], {
        run: (command, commandArgs) => {
          runs.push([command, ...commandArgs]);
          return { status: 255, stderr: "no exe.dev\n" };
        },
      });
      expect(await runHands(args, h.io, h.deps)).toBe(2);
      expect(runs[0][0]).toBe("ssh");
      expect(runs[0]).toContain("exe.dev");
      expect(h.calls).toEqual([]);
    },
  );

  it("exits 1 and names both providers for an unknown provider", async () => {
    const h = harness([{ status: 200, body: HANDS }]);
    expect(await runHands(["list", "--provider", "desktop"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("console");
    expect(h.stderr()).toContain("exedev");
    expect(h.calls).toEqual([]);
  });

  it("exits 1 when --provider has no value", async () => {
    const h = harness([{ status: 200, body: HANDS }]);
    expect(await runHands(["list", "--provider"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node: --provider requires a value\n");
    expect(h.calls).toEqual([]);
  });

  it("keeps --provider after -- in the exec command", async () => {
    const runs: string[][] = [];
    const h = harness([{ status: 200, body: HANDS[0] }], {
      run: (command, commandArgs) => {
        runs.push([command, ...commandArgs]);
        return { status: 0 };
      },
    });
    const status = await runHands(["exec", "4", "--provider", "console", "--", "echo", "--provider", "x"], h.io, h.deps);
    expect(h.stderr()).toBe("");
    expect(status).toBe(0);
    expect(runs).toHaveLength(1);
    expect(runs[0].at(-1)).toContain("echo --provider x");
  });
});

describe("agro hands help", () => {
  it("lists every verb", async () => {
    const help = handsHelp("agro");
    for (const verb of HANDS_VERBS) expect(help).toContain(`agro node ${verb}`);
    const h = harness([{ status: 200 }]);
    expect(await runHands(["--help"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(help);
    expect(await runHands([], h.io, h.deps)).toBe(1);
    expect(h.calls).toEqual([]);
  });

  it("rejects an unknown verb", async () => {
    const h = harness([{ status: 200 }]);
    expect(await runHands(["ssh"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain('unknown subcommand "ssh"');
    expect(h.calls).toEqual([]);
  });
});

describe("agro node noun", () => {
  it("prints the node usage block with the noun node on each usage line", async () => {
    const help = handsHelp("agro");
    const start = help.indexOf("Usage:\n") + "Usage:\n".length;
    const usage = help.slice(start, help.indexOf("\n\n", start)).split("\n");
    for (const verb of NODE_VERBS) expect(help).toContain(`agro node ${verb}`);
    for (const line of usage) expect(line).toMatch(/^ {2}agro node /);
    expect(help).not.toContain("agro hands ");
    const h = harness([{ status: 200 }]);
    expect(await runHands(["--help"], h.io, h.deps, "agro")).toBe(0);
    expect(h.stdout()).toBe(help);
  });

  it("prints the usage block and exits 1 without a verb", async () => {
    const h = harness([{ status: 200 }]);
    expect(await runHands([], h.io, h.deps, "agro")).toBe(1);
    expect(h.stdout()).toBe(handsHelp("agro"));
    expect(h.calls).toEqual([]);
  });

  it("rejects an unknown verb and names the expected verbs", async () => {
    const h = harness([{ status: 200 }]);
    expect(await runHands(["bogus"], h.io, h.deps, "agro")).toBe(1);
    expect(h.stderr()).toBe(`agro node: unknown subcommand "bogus" — expected ${NODE_VERBS.join(", ")}\n`);
    expect(h.calls).toEqual([]);
  });

  it("prefixes exec errors with agro node exec", async () => {
    const missing = harness([{ status: 202 }]);
    expect(await runHands(["exec"], missing.io, missing.deps, "agro")).toBe(1);
    expect(missing.stderr()).toBe(`agro node exec: ${HAND_MISSING}\n`);
    const usage = harness([{ status: 202 }]);
    expect(await runHands(["exec", "4"], usage.io, usage.deps, "agro")).toBe(1);
    expect(usage.stderr().startsWith("agro node exec: usage:")).toBe(true);
    expect(usage.calls).toEqual([]);
  });

  it("runs node list --provider docker --json through the hands list path", async () => {
    const hands = fleet([{ status: 200 }]);
    const node = fleet([{ status: 200 }]);
    const handsStatus = await runHands(["list", "--provider", "docker", "--json"], hands.io, hands.deps);
    const nodeStatus = await runHands(["list", "--provider", "docker", "--json"], node.io, node.deps, "agro");
    expect(nodeStatus).toBe(0);
    expect(nodeStatus).toBe(handsStatus);
    expect(node.stdout()).toContain('"provider":"docker"');
    expect(node.stdout()).toBe(hands.stdout());
    expect(node.runner.order()).toEqual(hands.runner.order());
  });

  it("names node in a docker preflight failure", async () => {
    const f = fleet([{ status: 200 }], { docker: true });
    expect(await runHands(["list", "--provider", "docker"], f.io, f.deps, "agro")).toBe(2);
    expect(f.stderr()).toContain("agro node: docker is not reachable");
    expect(f.stderr()).not.toContain("agro hands");
  });
});

const HANDS = [
  { id: "u1", orgIndex: 4, alias: "quiet-otter", name: "otter-box", profile: "sandbox", profileName: "hand", status: "running", spec: "n4", sshHost: "hand-4.example" },
  { id: "u2", orgIndex: 12, alias: "bold-heron", status: "paused", spec: "n8", sshHost: null },
];

describe("agro hands list --provider console", () => {
  it("prints one table with the console profile and spec with the bearer token", async () => {
    const h = harness([{ status: 200, body: HANDS }], { userHome: () => freshHome() });
    expect(await runHands(["list", "--provider", "console"], h.io, h.deps)).toBe(0);
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0]).toMatchObject({ method: "GET", url: "https://brain-console.example/api/nodes" });
    expect(h.calls[0].headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(h.stdout()).toBe(
      [
        "NAME         PROVIDER  PROFILE  SIZE  STATUS",
        "quiet-otter  console   hand     n4    running",
        "bold-heron   console   -        n8    paused",
        "",
      ].join("\n"),
    );
    expect(h.all()).not.toContain(TOKEN);
  });

  it("prints JSON with --json and adds provider, profile, size, and desc", async () => {
    const h = harness([{ status: 200, body: { nodes: HANDS } }], { userHome: () => freshHome() });
    expect(await runHands(["list", "--provider", "console", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout())).toEqual([
      { id: "u1", index: 4, alias: "quiet-otter", name: "otter-box", profile: "hand", status: "running", spec: "n4", sshHost: "quiet-otter", provider: "console", size: "n4", desc: null },
      { id: "u2", index: 12, alias: "bold-heron", name: null, profile: null, status: "paused", spec: "n8", sshHost: null, provider: "console", size: "n8", desc: null },
    ]);
  });

  it("prints no hands for an empty list", async () => {
    const h = harness([{ status: 200, body: [] }], { userHome: () => freshHome() });
    expect(await runHands(["list", "--provider", "console"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("no hands\n");
  });

  it("runs no exedev or docker command", async () => {
    const runs: string[] = [];
    const h = harness([{ status: 200, body: HANDS }], {
      userHome: () => freshHome(),
      run: (command) => {
        runs.push(command);
        return { status: 0 };
      },
    });
    expect(await runHands(["list", "--provider", "console"], h.io, h.deps)).toBe(0);
    expect(runs).toEqual([]);
  });

  it("rejects an unknown flag", async () => {
    const h = harness([{ status: 200, body: [] }]);
    expect(await runHands(["list", "--everything"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain('unknown flag "--everything"');
    expect(h.calls).toEqual([]);
  });

  it("hides destroyed hands by default and shows them with --all", async () => {
    const h = harness([{ status: 200, body: MIXED_HANDS }], { userHome: () => freshHome() });
    expect(await runHands(["list", "--provider", "console"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(
      [
        "NAME   PROVIDER  PROFILE  SIZE  STATUS",
        "run    console   -        n2    running",
        "pause  console   -        n2    paused",
        "exit   console   -        n2    exited",
        "queue  console   -        n2    queued",
        "",
      ].join("\n"),
    );
    const all = harness([{ status: 200, body: MIXED_HANDS }], { userHome: () => freshHome() });
    expect(await runHands(["list", "--provider", "console", "--all"], all.io, all.deps)).toBe(0);
    expect(all.stdout()).toContain("gone   console   -        n2    destroyed");
  });

  it("hides destroyed hands from --json by default and shows them with --all", async () => {
    const h = harness([{ status: 200, body: MIXED_HANDS }], { userHome: () => freshHome() });
    expect(await runHands(["list", "--provider", "console", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout()).map((row: { status: string }) => row.status)).toEqual(["running", "paused", "exited", "queued"]);
    const all = harness([{ status: 200, body: MIXED_HANDS }], { userHome: () => freshHome() });
    expect(await runHands(["list", "--provider", "console", "--all", "--json"], all.io, all.deps)).toBe(0);
    expect(JSON.parse(all.stdout()).map((row: { status: string }) => row.status)).toEqual(["running", "paused", "exited", "queued", "destroyed"]);
  });
});

const MIXED_HANDS = [
  { id: "m1", orgIndex: 1, alias: "run", status: "running", spec: "n2", sshHost: null },
  { id: "m2", orgIndex: 2, alias: "pause", status: "paused", spec: "n2", sshHost: null },
  { id: "m3", orgIndex: 3, alias: "exit", status: "exited", spec: "n2", sshHost: null },
  { id: "m4", orgIndex: 4, alias: "queue", status: "queued", spec: "n2", sshHost: null },
  { id: "m5", orgIndex: 5, alias: "gone", status: "destroyed", spec: "n2", sshHost: null },
];

const DOCKER_ID = "a1".repeat(32);
const EXEDEV_LS = JSON.stringify({
  vms: [{ vm_name: "vm-a", ssh_dest: "vm-a.exe.xyz", status: "running", tags: ["agro-hand"] }],
});

interface FleetCall {
  cmd: string;
  args: string[];
  timeoutMs?: number;
}

function fleetRunner(down: { exedev?: boolean; docker?: boolean } = {}) {
  const calls: FleetCall[] = [];
  const ok = (stdout: string): RunResult => ({ status: 0, stdout, stderr: "" });
  const run: LifecycleRunner = (cmd, args, opts) => {
    calls.push({ cmd, args, timeoutMs: opts.timeoutMs });
    if (cmd === "ssh" && args.includes("exe.dev")) {
      if (down.exedev) return { status: 255, stderr: "exe.dev unreachable\n" };
      if (args.includes("whoami")) return ok("{}");
      if (args.includes("ls")) return ok(EXEDEV_LS);
    }
    if (cmd === "docker") {
      if (down.docker) return { status: 1, stderr: "Cannot connect to the Docker daemon\n" };
      if (args[0] === "version") return ok("27.3.1\n");
      if (args[0] === "context") return ok("unix:///var/run/docker.sock\n");
      if (args[0] === "ps") return ok(`${DOCKER_ID}\talpha\trunning\talpha\tn2\thost\n`);
      if (args[0] === "port") return ok("127.0.0.1:49153\n");
      return { status: 1, stdout: "", stderr: "Error: No such container: x\n" };
    }
    return { status: 1 };
  };
  const order = () => calls.map((call) => (call.cmd === "docker" ? `docker ${call.args[0]}` : `exedev ${call.args.at(-2) === "ls" ? "ls" : call.args.at(-2)}`));
  return { calls, run, order };
}

function freshHome(): string {
  const dir = mkdtempSync(join(tmpdir(), "agro-hands-fleet-"));
  cleanupHomes.push(dir);
  return dir;
}

const cleanupHomes: string[] = [];
afterAll(() => {
  for (const dir of cleanupHomes) rmSync(dir, { recursive: true, force: true });
});

function writeDescriptions(home: string, descriptions: Record<string, string>): void {
  const path = descriptionsPath({}, home);
  mkdirSync(join(home, ".agro"), { recursive: true });
  writeFileSync(path, JSON.stringify(descriptions), "utf8");
}

function fleet(replies: Reply[], down: { exedev?: boolean; docker?: boolean } = {}, overrides: Partial<HandsDeps> = {}) {
  const home = freshHome();
  const runner = fleetRunner(down);
  const h = harness(replies, { userHome: () => home, run: runner.run, hostname: () => "brain-host", exists: () => false, ...overrides });
  return { ...h, home, runner };
}

describe("agro hands list across providers", () => {
  it("lists console, exedev, and docker in one table with - for an absent profile or size and no description", async () => {
    const f = fleet([{ status: 200, body: HANDS }]);
    writeDescriptions(f.home, { "console:quiet-otter": "api work", "docker:alpha": "local tests" });
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(f.stderr()).toBe("");
    expect(f.stdout()).toBe(
      [
        "NAME         PROVIDER  PROFILE  SIZE  STATUS",
        "quiet-otter  console   hand     n4    running",
        "bold-heron   console   -        n8    paused",
        "vm-a         exedev    -        -     running",
        "alpha        docker    -        -     running",
        "",
      ].join("\n"),
    );
    expect(f.calls).toHaveLength(1);
  });

  it("runs the preflight and list of console, exedev, and docker in that order", async () => {
    const order: string[] = [];
    const f = fleet([{ status: 200, body: [] }]);
    const fetch = f.deps.fetch!;
    const run = f.runner.run;
    f.deps.fetch = ((input: string | URL | Request, init?: RequestInit) => {
      order.push("console list");
      return fetch(input, init);
    }) as typeof globalThis.fetch;
    f.deps.run = (cmd, args, opts) => {
      order.push(cmd === "docker" ? `docker ${args[0]}` : `exedev ${args.includes("whoami") ? "whoami" : "ls"}`);
      return run(cmd, args, opts);
    };
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(order.filter((step) => step !== "docker context" && step !== "docker port")).toEqual([
      "console list",
      "exedev whoami",
      "exedev ls",
      "docker version",
      "docker ps",
      "docker container",
    ]);
  });

  it("ignores hands.provider in the host config", async () => {
    const f = fleet([{ status: 200, body: HANDS }]);
    mkdirSync(join(f.home, ".agro"), { recursive: true });
    writeFileSync(join(f.home, ".agro", "config.json"), JSON.stringify({ version: 1, hands: { provider: "docker" } }), "utf8");
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toContain("quiet-otter  console");
    expect(f.stdout()).toContain("vm-a         exedev");
  });

  it("skips console without a sign-in and still lists the other providers", async () => {
    const f = fleet([{ status: 200, body: HANDS }], {}, { readFile: brainFiles({}).readFile });
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(f.stderr()).toBe(`skipped console: ${CONSOLE_TOKEN_MISSING}\n`);
    expect(f.calls).toEqual([]);
    expect(f.stdout()).toBe(
      [
        "NAME   PROVIDER  PROFILE  SIZE  STATUS",
        "vm-a   exedev    -        -     running",
        "alpha  docker    -        -     running",
        "",
      ].join("\n"),
    );
  });

  it("prints one skipped line for each failed provider and exits 0 when one provider answers", async () => {
    const f = fleet([{ status: 200, body: HANDS }], { exedev: true, docker: true });
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(f.stderr()).toBe(
      "skipped exedev: ssh exe.dev whoami failed with status 255: exe.dev unreachable\n" +
        "skipped docker: docker is not reachable: Cannot connect to the Docker daemon; start Docker or mount the Docker socket into this brain\n",
    );
    expect(f.stdout()).toContain("quiet-otter  console");
  });

  it("skips a provider whose list fails after its preflight", async () => {
    const f = fleet([{ status: 500, body: { error: "boom" } }]);
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(f.stderr()).toMatch(/^skipped console: .+\n$/);
    expect(f.stdout()).toContain("vm-a");
  });

  it("exits 1 when no provider answers", async () => {
    const f = fleet([{ status: 200, body: HANDS }], { exedev: true, docker: true }, { readFile: brainFiles({}).readFile });
    expect(await runHands(["list"], f.io, f.deps)).toBe(1);
    expect(f.stderr().split("\n").filter(Boolean).map((line) => line.split(":")[0])).toEqual([
      "skipped console",
      "skipped exedev",
      "skipped docker",
    ]);
    expect(f.stdout()).toBe("");
  });

  it("bounds each preflight command to 5 seconds and each list command to 15 seconds", async () => {
    const f = fleet([{ status: 200, body: [] }]);
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    const bound = (name: string) => f.runner.calls.find((call) => (call.cmd === "docker" ? call.args[0] : call.args.at(-2)) === name)!.timeoutMs!;
    expect(bound("whoami")).toBeGreaterThan(0);
    expect(bound("whoami")).toBeLessThanOrEqual(PREFLIGHT_TIMEOUT_MS);
    expect(bound("version")).toBeLessThanOrEqual(PREFLIGHT_TIMEOUT_MS);
    expect(bound("ls")).toBeGreaterThan(PREFLIGHT_TIMEOUT_MS);
    expect(bound("ls")).toBeLessThanOrEqual(LIST_TIMEOUT_MS);
    expect(bound("ps")).toBeGreaterThan(PREFLIGHT_TIMEOUT_MS);
    expect(bound("ps")).toBeLessThanOrEqual(LIST_TIMEOUT_MS);
    expect(PREFLIGHT_TIMEOUT_MS).toBe(5_000);
    expect(LIST_TIMEOUT_MS).toBe(15_000);
  });

  it("gives the console list request an abort signal", async () => {
    const signals: (AbortSignal | null | undefined)[] = [];
    const f = fleet([{ status: 200, body: [] }]);
    const fetch = f.deps.fetch!;
    f.deps.fetch = ((input: string | URL | Request, init?: RequestInit) => {
      signals.push(init?.signal);
      return fetch(input, init);
    }) as typeof globalThis.fetch;
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(signals).toHaveLength(1);
    expect(signals[0]).toBeInstanceOf(AbortSignal);
  });

  it("prints JSON rows with the keys of each provider plus provider, profile, size, and desc", async () => {
    const f = fleet([{ status: 200, body: [HANDS[0]] }]);
    writeDescriptions(f.home, { "exedev:vm-a": "remote build" });
    expect(await runHands(["list", "--json"], f.io, f.deps)).toBe(0);
    expect(JSON.parse(f.stdout())).toEqual([
      { id: "u1", index: 4, alias: "quiet-otter", name: "otter-box", profile: "hand", status: "running", spec: "n4", sshHost: "quiet-otter", provider: "console", size: "n4", desc: null },
      { name: "vm-a", status: "running", sshHost: "vm-a.exe.xyz", provider: "exedev", profile: null, size: null, desc: "remote build" },
      { name: "alpha", status: "running", spec: "n2", sshHost: "127.0.0.1", sshPort: 49153, installSet: null, provider: "docker", profile: null, size: null, desc: null },
    ]);
  });

  it("prunes descriptions of providers that answered and keeps those of a failed provider", async () => {
    const f = fleet([{ status: 200, body: [HANDS[0]] }], { docker: true });
    writeDescriptions(f.home, {
      "console:quiet-otter": "keep",
      "exedev:vm-gone": "drop",
      "exedev:vm-a": "keep",
      "docker:old": "keep while docker is down",
    });
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({
      "console:quiet-otter": "keep",
      "exedev:vm-a": "keep",
      "docker:old": "keep while docker is down",
    });
  });

  it("keeps the description of an operator console hand that the brain-token listing does not return", async () => {
    const f = fleet([{ status: 200, body: [HANDS[0]] }]);
    writeDescriptions(f.home, { "console:operator-hand": "created with --operator", "docker:gone": "drop" });
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ "console:operator-hand": "created with --operator" });
  });

  it("removes a console description only when every console row of the name is destroyed", async () => {
    const f = fleet([
      {
        status: 200,
        body: [
          HANDS[0],
          { id: "u3", orgIndex: 5, alias: "dead-crow", status: "destroyed", spec: "n2", sshHost: null },
          { id: "u4", orgIndex: 6, alias: "twice", status: "destroyed", spec: "n2", sshHost: null },
          { id: "u5", orgIndex: 7, alias: "twice", status: "running", spec: "n2", sshHost: null },
        ],
      },
    ]);
    writeDescriptions(f.home, {
      "console:quiet-otter": "keep",
      "console:dead-crow": "drop",
      "console:twice": "keep",
      "console:unlisted": "keep",
    });
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({
      "console:quiet-otter": "keep",
      "console:twice": "keep",
      "console:unlisted": "keep",
    });
  });

  it("hides destroyed rows by default in the table and --json", async () => {
    const f = fleet([{ status: 200, body: MIXED_HANDS }]);
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toBe(
      [
        "NAME   PROVIDER  PROFILE  SIZE  STATUS",
        "run    console   -        n2    running",
        "pause  console   -        n2    paused",
        "exit   console   -        n2    exited",
        "queue  console   -        n2    queued",
        "vm-a   exedev    -        -     running",
        "alpha  docker    -        -     running",
        "",
      ].join("\n"),
    );
    const json = fleet([{ status: 200, body: MIXED_HANDS }]);
    expect(await runHands(["list", "--json"], json.io, json.deps)).toBe(0);
    expect(JSON.parse(json.stdout()).map((row: { status: string }) => row.status)).toEqual([
      "running",
      "paused",
      "exited",
      "queued",
      "running",
      "running",
    ]);
  });

  it("shows destroyed rows with --all in the table and --json", async () => {
    const f = fleet([{ status: 200, body: MIXED_HANDS }]);
    expect(await runHands(["list", "--all"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toContain("gone   console   -        n2    destroyed");
    const json = fleet([{ status: 200, body: MIXED_HANDS }]);
    expect(await runHands(["list", "--all", "--json"], json.io, json.deps)).toBe(0);
    const rows = JSON.parse(json.stdout()) as { status: string }[];
    expect(rows).toHaveLength(7);
    expect(rows.map((row) => row.status)).toContain("destroyed");
  });

  it("prunes from every console row while the default listing hides destroyed rows", async () => {
    const f = fleet([
      {
        status: 200,
        body: [
          { id: "u3", orgIndex: 5, alias: "dead-crow", status: "destroyed", spec: "n2", sshHost: null },
          { id: "u4", orgIndex: 6, alias: "twice", status: "destroyed", spec: "n2", sshHost: null },
          { id: "u5", orgIndex: 7, alias: "twice", status: "running", spec: "n2", sshHost: null },
        ],
      },
    ]);
    writeDescriptions(f.home, { "console:dead-crow": "drop", "console:twice": "keep" });
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).not.toContain("dead-crow");
    expect(f.stdout()).not.toContain("destroyed");
    expect(f.stdout()).toContain("twice  console   -        n2    running");
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ "console:twice": "keep" });
  });

  it("creates no description file when none exists", async () => {
    const f = fleet([{ status: 200, body: HANDS }]);
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(existsSync(descriptionsPath({}, f.home))).toBe(false);
  });

  it("leaves the description file unchanged when no key is stale", async () => {
    const f = fleet([{ status: 200, body: [HANDS[0]] }]);
    writeDescriptions(f.home, { "console:quiet-otter": "keep" });
    const before = readFileSync(descriptionsPath({}, f.home), "utf8");
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(readFileSync(descriptionsPath({}, f.home), "utf8")).toBe(before);
  });

  it("reports a malformed description file on stderr and still lists", async () => {
    const f = fleet([{ status: 200, body: [HANDS[0]] }]);
    mkdirSync(join(f.home, ".agro"), { recursive: true });
    writeFileSync(descriptionsPath({}, f.home), "{", "utf8");
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(f.stderr()).toContain(`agro node list: ${descriptionsPath({}, f.home)}: malformed JSON`);
    expect(f.stdout()).toContain("quiet-otter  console   hand     n4    running");
  });

  it("applies --operator to the console provider", async () => {
    const f = fleet([{ status: 200, body: [] }], {}, { env: ENV_TOKEN, readCredentials: credentials("cred") });
    expect(await runHands(["list", "--operator"], f.io, f.deps)).toBe(0);
    expect(f.calls.map((c) => c.url)).toEqual(["https://console.mifune.dev/api/nodes"]);
  });

  it("never prints the console token in a skipped line", async () => {
    const failing = (async () => {
      throw new Error(`connect refused for ${TOKEN}`);
    }) as typeof fetch;
    const f = fleet([{ status: 200 }], {}, { fetch: failing });
    expect(await runHands(["list"], f.io, f.deps)).toBe(0);
    expect(f.stderr()).toContain("skipped console: request failed");
    expect(f.all()).not.toContain(TOKEN);
  });
});

describe("agro hands list with --provider", () => {
  it("lists only the named provider", async () => {
    const f = fleet([{ status: 200, body: HANDS }]);
    expect(await runHands(["list", "--provider", "exedev"], f.io, f.deps)).toBe(0);
    expect(f.calls).toEqual([]);
    expect(f.runner.calls.every((call) => call.cmd === "ssh")).toBe(true);
    expect(f.stdout()).toBe(["NAME  PROVIDER  PROFILE  SIZE  STATUS", "vm-a  exedev    -        -     running", ""].join("\n"));
  });

  it("exits 2 when the preflight of the named provider fails", async () => {
    const f = fleet([{ status: 200, body: HANDS }], { docker: true });
    expect(await runHands(["list", "--provider", "docker"], f.io, f.deps)).toBe(2);
    expect(f.stderr()).toContain("agro node: docker is not reachable");
    expect(f.stdout()).toBe("");
  });

  it("hides destroyed rows of the named provider by default and shows them with --all", async () => {
    const f = fleet([{ status: 200, body: MIXED_HANDS }]);
    expect(await runHands(["list", "--provider", "console"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).not.toContain("destroyed");
    expect(f.stdout()).toContain("queue  console   -        n2    queued");
    const all = fleet([{ status: 200, body: MIXED_HANDS }]);
    expect(await runHands(["list", "--provider", "console", "--all"], all.io, all.deps)).toBe(0);
    expect(all.stdout()).toContain("gone   console   -        n2    destroyed");
    expect(all.stdout()).not.toContain("exedev");
  });

  it("lists --all in the help", () => {
    expect(handsHelp("agro")).toContain("agro node list [--provider console|exedev|docker] [--all] [--json]");
  });

  it("names the five columns, the - rule, the limit form, and the JSON keys in the help and no DESC column", () => {
    const help = handsHelp("agro").replace(/\s+/g, " ");
    expect(help).toContain("one table with NAME, PROVIDER, PROFILE, SIZE, and STATUS.");
    expect(help).toContain("A - marks a value that the provider does not supply or that agro cannot read.");
    expect(help).toContain("SIZE is the limits, for example 2c/4g for 2 CPUs and 4 GiB.");
    expect(help).toContain("plus provider, profile, size, and desc.");
    expect(help).not.toMatch(/\bDESC\b/);
  });

  it("prunes only the named provider", async () => {
    const f = fleet([{ status: 200, body: HANDS }]);
    writeDescriptions(f.home, { "exedev:vm-gone": "drop", "console:gone": "keep" });
    expect(await runHands(["list", "--provider", "exedev"], f.io, f.deps)).toBe(0);
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ "console:gone": "keep" });
  });
});

function source(
  provider: HandSource["provider"],
  events: string[],
  behavior: { preflight?: () => Promise<HandOutcome<void>>; list?: () => Promise<HandOutcome<Hand[]>> } = {},
): HandSource {
  return {
    provider,
    preflight: (timeoutMs) => {
      events.push(`${provider} preflight ${timeoutMs}`);
      return behavior.preflight?.() ?? Promise.resolve({ ok: true, value: undefined });
    },
    list: (timeoutMs) => {
      events.push(`${provider} list ${timeoutMs}`);
      return behavior.list?.() ?? Promise.resolve({ ok: true, value: [listedHand(`${provider}-1`)] });
    },
  };
}

const never = <T,>(): Promise<T> => new Promise<T>(() => {});

function listedHand(id: string): Hand {
  return {
    id,
    label: id,
    index: null,
    alias: null,
    name: id,
    profile: null,
    status: "running",
    spec: null,
    sshHost: null,
    sshDest: null,
    hostKeyAlias: id,
    remoteName: null,
  };
}

describe("listAllHands", () => {
  it("runs each preflight and list in source order with the default limits", async () => {
    const events: string[] = [];
    const lines: string[] = [];
    const result = await listAllHands({
      sources: [source("console", events), source("exedev", events), source("docker", events)],
      stderr: (line) => lines.push(line),
    });
    expect(events).toEqual([
      "console preflight 5000",
      "console list 15000",
      "exedev preflight 5000",
      "exedev list 15000",
      "docker preflight 5000",
      "docker list 15000",
    ]);
    expect(result.rows.map((row) => [row.provider, row.hand.id])).toEqual([
      ["console", "console-1"],
      ["exedev", "exedev-1"],
      ["docker", "docker-1"],
    ]);
    expect(result.failures).toEqual([]);
    expect(result.answered).toEqual(["console", "exedev", "docker"]);
    expect(lines).toEqual([]);
  });

  it("counts a hung preflight as a failure and skips its list", async () => {
    const events: string[] = [];
    const lines: string[] = [];
    const result = await listAllHands({
      sources: [source("console", events, { preflight: never }), source("docker", events)],
      stderr: (line) => lines.push(line),
      preflightMs: 10,
      listMs: 10,
    });
    expect(events).toEqual(["console preflight 10", "docker preflight 10", "docker list 10"]);
    expect(result.failures).toEqual([{ provider: "console", reason: "preflight timed out after 10 ms" }]);
    expect(result.answered).toEqual(["docker"]);
    expect(lines).toEqual(["skipped console: preflight timed out after 10 ms\n"]);
  });

  it("counts a hung list as a failure", async () => {
    const events: string[] = [];
    const lines: string[] = [];
    const result = await listAllHands({
      sources: [source("exedev", events, { list: never }), source("docker", events)],
      stderr: (line) => lines.push(line),
      preflightMs: 10,
      listMs: 10,
    });
    expect(result.rows.map((row) => row.provider)).toEqual(["docker"]);
    expect(result.failures).toEqual([{ provider: "exedev", reason: "list timed out after 10 ms" }]);
    expect(lines).toEqual(["skipped exedev: list timed out after 10 ms\n"]);
  });

  it("counts a thrown preflight or list as a failure", async () => {
    const lines: string[] = [];
    const result = await listAllHands({
      sources: [
        source("console", [], { preflight: () => Promise.reject(new Error("no sign-in")) }),
        source("exedev", [], { list: () => Promise.reject(new Error("bad json")) }),
        source("docker", [], { list: async () => ({ ok: false, error: "docker ps failed" }) }),
      ],
      stderr: (line) => lines.push(line),
    });
    expect(result.rows).toEqual([]);
    expect(result.answered).toEqual([]);
    expect(lines).toEqual(["skipped console: no sign-in\n", "skipped exedev: bad json\n", "skipped docker: docker ps failed\n"]);
  });
});

describe("agro hands create", () => {
  it("posts a sandbox hand, waits until it runs, and prints index, alias, and SSH host", async () => {
    const h = harness([
      { status: 202, body: { id: "u9", status: "queued" } },
      { status: 200, body: { id: "u9", status: "provisioning", orgIndex: 7, slug: "calm-lynx" } },
      { status: 200, body: { id: "u9", status: "running", orgIndex: 7, slug: "calm-lynx", sshHost: "hand-7.example" } },
    ]);
    expect(await runHands(["create", "--name", "worker", "--spec=n8"], h.io, h.deps)).toBe(0);
    expect(h.calls[0]).toMatchObject({
      method: "POST",
      url: "https://brain-console.example/api/nodes",
      body: { profile: "hand", name: "worker", spec: "n8" },
    });
    expect(h.calls.slice(1).map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET https://brain-console.example/api/nodes/u9",
      "GET https://brain-console.example/api/nodes/u9",
    ]);
    expect(h.calls.every((c) => c.headers.Authorization === `Bearer ${TOKEN}`)).toBe(true);
    expect(h.sleeps).toEqual([1000, 1000]);
    expect(h.stdout()).toBe("index: 7\nalias: calm-lynx\nssh host: calm-lynx\n");
    expect(h.all()).not.toContain(TOKEN);
  });

  it("retries n4 in the free tier after HTTP 402 CREDIT_REQUIRED when the brain token cannot read the free tier", async () => {
    const h = harness([
      { status: 402, body: { error: "Add credit to create a paid node.", code: "CREDIT_REQUIRED" } },
      { status: 403, body: { error: "brain tokens may not read this route", code: "BRAIN_TOKEN_ROUTE_FORBIDDEN" } },
      { status: 202, body: { id: "u9", status: "queued" } },
      { status: 200, body: { id: "u9", status: "running", orgIndex: 7, slug: "calm-lynx", sshHost: "hand-7.example" } },
    ]);
    expect(await runHands(["create", "--name", "worker", "--spec=n8"], h.io, h.deps)).toBe(0);
    expect(h.calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "POST https://brain-console.example/api/nodes",
      "GET https://brain-console.example/api/free-tier",
      "POST https://brain-console.example/api/nodes",
      "GET https://brain-console.example/api/nodes/u9",
    ]);
    expect(h.calls[2].body).toEqual({ profile: "hand", name: "worker", spec: "n4", freeTier: true });
    expect(h.stderr()).toContain("agro node create: spec n8 is not in the free tier; creating n4\n");
    expect(h.stderr()).not.toContain("top up credit");
    expect(h.stdout()).toBe("index: 7\nalias: calm-lynx\nssh host: calm-lynx\n");
  });

  it("prints the top-up link when the free tier retry fails after HTTP 402 CREDIT_REQUIRED", async () => {
    const h = harness([
      { status: 402, body: { error: "Add credit to create a paid node.", code: "CREDIT_REQUIRED" } },
      { status: 403, body: { code: "BRAIN_TOKEN_ROUTE_FORBIDDEN" } },
      { status: 403, body: { error: "a free node is live", code: "FREE_TIER_INELIGIBLE" } },
    ]);
    expect(await runHands(["create", "--spec=n8"], h.io, h.deps)).toBe(1);
    expect(h.calls).toHaveLength(3);
    expect(h.stderr()).toContain("agro node create: top up credit at https://brain-console.example/billing\n");
    expect(h.stderr()).toContain("HTTP 403 FREE_TIER_INELIGIBLE: a free node is live");
    expect(h.stdout()).toBe("");
  });

  it("sends only the profile without flags", async () => {
    const h = harness([
      { status: 202, body: { id: "u9", status: "queued" } },
      { status: 200, body: { id: "u9", status: "running", orgIndex: 7, alias: "calm-lynx", sshHost: "h" } },
    ]);
    expect(await runHands(["create"], h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).toEqual({ profile: "hand" });
  });

  it("exits 1 when the hand fails", async () => {
    const h = harness([
      { status: 202, body: { id: "u9", status: "queued" } },
      { status: 200, body: { id: "u9", status: "failed" } },
    ]);
    expect(await runHands(["create"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("failed");
  });

  it("exits 1 when the hand does not run before the timeout", async () => {
    const h = harness(
      [
        { status: 202, body: { id: "u9", status: "queued" } },
        { status: 200, body: { id: "u9", status: "provisioning" } },
      ],
      { timeoutMs: 3000 },
    );
    expect(await runHands(["create"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("not running");
  });

  it("rejects an unknown flag before any request", async () => {
    const h = harness([{ status: 202 }]);
    expect(await runHands(["create", "--bogus"], h.io, h.deps)).toBe(1);
    expect(await runHands(["create", "--spec"], h.io, h.deps)).toBe(1);
    expect(h.calls).toEqual([]);
  });
});

describe("agro hands fork, pause, resume, and destroy", () => {
  for (const verb of ["pause", "resume"] as const) {
    it(`${verb} posts to the matching route for each ref form`, async () => {
      for (const [ref, path] of [
        ["#4", "4"],
        ["4", "4"],
        ["quiet-otter", "quiet-otter"],
        ["3f1c2d4e-0000-4000-8000-000000000001", "3f1c2d4e-0000-4000-8000-000000000001"],
      ]) {
        const h = harness([{ status: 202, body: { id: "u5", status: "queued" } }]);
        expect(await runHands([verb, ref], h.io, h.deps)).toBe(0);
        expect(h.calls).toHaveLength(1);
        expect(h.calls[0]).toMatchObject({
          method: "POST",
          url: `https://brain-console.example/api/nodes/${path}/${verb}`,
        });
        expect(h.calls[0].headers.Authorization).toBe(`Bearer ${TOKEN}`);
        expect(h.all()).not.toContain(TOKEN);
      }
    });
  }

  const SOURCE = { id: "u4", status: "running", orgIndex: 4, alias: "quiet-otter", spec: "n8", sshHost: "hand-4.example" };

  it("fork reads the source spec and sends it in the body", async () => {
    const h = harness([
      { status: 200, body: SOURCE },
      { status: 202, body: { id: "u4", status: "running", jobId: "job-1" } },
    ]);
    expect(await runHands(["fork", "#4"], h.io, h.deps)).toBe(0);
    expect(h.calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET https://brain-console.example/api/nodes/4",
      "POST https://brain-console.example/api/nodes/4/fork",
    ]);
    expect(h.calls[1].body).toEqual({ spec: "n8" });
    expect(h.calls.every((c) => c.headers.Authorization === `Bearer ${TOKEN}`)).toBe(true);
  });

  it("fork --spec overrides the source spec and --name names the fork", async () => {
    const h = harness([{ status: 202, body: { id: "u4", status: "running", jobId: "job-1" } }]);
    expect(await runHands(["fork", "quiet-otter", "--spec", "n16", "--name=copy"], h.io, h.deps)).toBe(0);
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0]).toMatchObject({
      method: "POST",
      url: "https://brain-console.example/api/nodes/quiet-otter/fork",
      body: { spec: "n16", name: "copy" },
    });
  });

  it("fork waits for the fork when the console returns forkId", async () => {
    const h = harness([
      { status: 200, body: SOURCE },
      { status: 202, body: { id: "u4", status: "running", jobId: "job-1", forkId: "u9" } },
      { status: 200, body: { id: "u9", status: "provisioning", orgIndex: 9 } },
      { status: 200, body: { id: "u9", status: "running", orgIndex: 9, slug: "ample-sparrow", sshHost: "hand-9.example" } },
    ]);
    expect(await runHands(["fork", "4"], h.io, h.deps)).toBe(0);
    expect(h.calls.slice(2).map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET https://brain-console.example/api/nodes/u9",
      "GET https://brain-console.example/api/nodes/u9",
    ]);
    expect(h.stdout()).toBe("index: 9\nalias: ample-sparrow\nssh host: ample-sparrow\n");
    expect(h.all()).not.toContain("u4");
  });

  it("fork treats 404 as pending until the fork node appears", async () => {
    const h = harness([
      { status: 200, body: SOURCE },
      { status: 202, body: { id: "u4", status: "running", jobId: "job-1", forkId: "u9" } },
      { status: 404, body: { code: "NOT_FOUND" } },
      { status: 404, body: { code: "NOT_FOUND" } },
      { status: 200, body: { id: "u9", status: "running", orgIndex: 9, alias: "ample-sparrow", sshHost: "hand-9.example" } },
    ]);
    expect(await runHands(["fork", "4"], h.io, h.deps)).toBe(0);
    expect(h.calls.slice(2).map((c) => c.url)).toEqual([
      "https://brain-console.example/api/nodes/u9",
      "https://brain-console.example/api/nodes/u9",
      "https://brain-console.example/api/nodes/u9",
    ]);
    expect(h.stdout()).toBe("index: 9\nalias: ample-sparrow\nssh host: ample-sparrow\n");
  });

  it("fork exits 1 with the job id when the fork never appears before the timeout", async () => {
    const h = harness(
      [
        { status: 200, body: SOURCE },
        { status: 202, body: { id: "u4", status: "running", jobId: "job-1", forkId: "u9" } },
        { status: 404, body: { code: "NOT_FOUND" } },
      ],
      { timeoutMs: 5000 },
    );
    expect(await runHands(["fork", "4"], h.io, h.deps)).toBe(1);
    expect(h.sleeps.reduce((sum, ms) => sum + ms, 0)).toBe(5000);
    expect(h.stderr()).toContain("agro node fork: fork u9 never appeared after 15 minutes (job job-1)\n");
    expect(h.stdout()).toBe("");
  });

  it("create still fails on a 404 poll", async () => {
    const h = harness([
      { status: 202, body: { id: "u9", status: "queued" } },
      { status: 404, body: { code: "NOT_FOUND" } },
    ]);
    expect(await runHands(["create"], h.io, h.deps)).toBe(1);
    expect(h.calls).toHaveLength(2);
    expect(h.stderr()).toContain("HTTP 404 NOT_FOUND");
  });

  it("fork exits 1 when the fork fails", async () => {
    const h = harness([
      { status: 200, body: SOURCE },
      { status: 202, body: { id: "u4", status: "running", forkId: "u9" } },
      { status: 200, body: { id: "u9", status: "failed" } },
    ]);
    expect(await runHands(["fork", "4"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("hand u9 failed");
  });

  it("fork without forkId prints the source, the job, and a list hint, not the source as the fork", async () => {
    const h = harness([
      { status: 200, body: SOURCE },
      { status: 202, body: { id: "u4", status: "running", jobId: "job-1" } },
    ]);
    expect(await runHands(["fork", "#4"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("fork of #4 requested (job job-1); run agro node list to find the fork\n");
    expect(h.all()).not.toContain("u4");
    expect(h.calls).toHaveLength(2);
  });

  it("fork fails before the POST when the source has no spec and no --spec is given", async () => {
    const h = harness([{ status: 200, body: { ...SOURCE, spec: null } }]);
    expect(await runHands(["fork", "4"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("--spec");
    expect(h.calls).toHaveLength(1);
  });

  it("fork rejects an unknown flag or a missing flag value before any request", async () => {
    const h = harness([{ status: 202 }]);
    expect(await runHands(["fork", "4", "--profile", "agro"], h.io, h.deps)).toBe(1);
    expect(await runHands(["fork", "4", "--spec"], h.io, h.deps)).toBe(1);
    expect(await runHands(["fork", "4", "5"], h.io, h.deps)).toBe(1);
    expect(h.calls).toEqual([]);
  });

  it("fork prints the 403 code of the fork request and does not retry", async () => {
    const h = harness([
      { status: 200, body: SOURCE },
      { status: 403, body: { code: "BRAIN_TOKEN_TARGET_FORBIDDEN" } },
    ]);
    expect(await runHands(["fork", "4"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("BRAIN_TOKEN_TARGET_FORBIDDEN");
    expect(h.calls).toHaveLength(2);
    expect(h.sleeps).toEqual([]);
  });

  it("requires exactly one hand", async () => {
    const h = harness([{ status: 202 }]);
    expect(await runHands(["pause"], h.io, h.deps)).toBe(1);
    expect(await runHands(["pause", "1", "2"], h.io, h.deps)).toBe(1);
    expect(await runHands(["resume", "--now", "1"], h.io, h.deps)).toBe(1);
    expect(h.calls).toEqual([]);
  });

  it("names the unquoted # as the likely cause when no hand arrives", async () => {
    const cases = [["fork"], ["pause"], ["resume"], ["destroy"], ["destroy", "--yes"], ["exec"], ["exec", "--", "ls"], ["fetch"]];
    for (const args of cases) {
      const h = harness([{ status: 202 }]);
      expect(await runHands(args, h.io, h.deps)).toBe(1);
      expect(h.stderr()).toBe(`agro node ${args[0]}: ${HAND_MISSING}\n`);
      expect(h.calls).toEqual([]);
    }
    expect(HAND_MISSING).toBe(
      "no <hand> given — an unquoted #<index> starts a shell comment; write the bare index (4) or quote '#4'",
    );
  });

  it("still accepts a quoted #4", async () => {
    const h = harness([{ status: 202 }]);
    expect(await runHands(["pause", "#4"], h.io, h.deps)).toBe(0);
    expect(h.calls[0].url).toBe("https://brain-console.example/api/nodes/4/pause");
  });

  it("leads the help with the bare index and warns about #", () => {
    const help = handsHelp("agro");
    expect(help).toContain("<hand> is an index (4), an alias, or a uuid.");
    expect(help).toContain("Quote '#4' if you write the # sign");
    expect(help).not.toContain("#<index>, <index>");
  });

  it("destroy asks for confirmation and aborts without a request", async () => {
    const h = harness([{ status: 202 }]);
    expect(await runHands(["destroy", "#4"], h.io, h.deps)).toBe(1);
    expect(h.questions).toEqual(["Destroy hand #4?"]);
    expect(h.stderr()).toContain("aborted");
    expect(h.calls).toEqual([]);
  });

  it("destroy sends DELETE after confirmation", async () => {
    const h = harness([{ status: 202 }], { confirm: async () => true });
    expect(await runHands(["destroy", "#4"], h.io, h.deps)).toBe(0);
    expect(h.calls[0]).toMatchObject({ method: "DELETE", url: "https://brain-console.example/api/nodes/4" });
    expect(h.stdout()).toBe("destroyed #4\n");
  });

  it("destroy --yes skips the confirmation", async () => {
    const h = harness([{ status: 202 }]);
    expect(await runHands(["destroy", "quiet-otter", "--yes"], h.io, h.deps)).toBe(0);
    expect(h.questions).toEqual([]);
    expect(h.calls[0]).toMatchObject({ method: "DELETE", url: "https://brain-console.example/api/nodes/quiet-otter" });
  });
});

describe("agro hands 403", () => {
  const cases: [string[], string][] = [
    [["list"], "BRAIN_TOKEN_FORBIDDEN"],
    [["create"], "BRAIN_TOKEN_FORBIDDEN"],
    [["fork", "#2"], "BRAIN_TOKEN_TARGET_FORBIDDEN"],
    [["pause", "2"], "BRAIN_TOKEN_TARGET_FORBIDDEN"],
    [["resume", "alias-x"], "BRAIN_TOKEN_TARGET_FORBIDDEN"],
    [["destroy", "2", "--yes"], "BRAIN_TOKEN_TARGET_FORBIDDEN"],
  ];
  for (const [args, code] of cases) {
    it(`${args[0]} prints ${code}, exits 1, and does not retry`, async () => {
      const h = harness([{ status: 403, body: { code, error: `token ${TOKEN} may not do that` } }]);
      expect(await runHands(args, h.io, h.deps)).toBe(1);
      expect(h.calls).toHaveLength(1);
      expect(h.sleeps).toEqual([]);
      expect(h.stderr()).toContain(code);
      expect(h.all()).not.toContain(TOKEN);
    });
  }
});

describe("agro hands disposable hands", () => {
  it("create --disposable posts disposable true to the console", async () => {
    const h = harness([
      { status: 202, body: { id: "u9", status: "queued" } },
      { status: 200, body: { id: "u9", status: "running", orgIndex: 7, slug: "calm-lynx", sshHost: "hand-7.example" } },
    ]);
    expect(await runHands(["create", "--name", "worker", "--disposable"], h.io, h.deps)).toBe(0);
    expect(h.calls[0]).toMatchObject({
      method: "POST",
      url: "https://brain-console.example/api/nodes",
      body: { profile: "hand", name: "worker", disposable: true },
    });
  });

  it("create without --disposable posts no disposable key", async () => {
    const h = harness([
      { status: 202, body: { id: "u9", status: "running", orgIndex: 7, slug: "calm-lynx", sshHost: "hand-7.example" } },
    ]);
    expect(await runHands(["create", "--name", "worker"], h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).not.toHaveProperty("disposable");
  });

  it("refuses create --disposable on exedev hands before any provider call", async () => {
    const home = mkdtempSync(join(tmpdir(), "agro-hands-disposable-"));
    try {
      mkdirSync(join(home, ".agro"), { recursive: true });
      writeFileSync(join(home, ".agro", "config.json"), `${JSON.stringify({ version: 1, hands: { provider: "exedev" } })}\n`);
      const runs: string[][] = [];
      const h = harness([{ status: 200 }], {
        userHome: () => home,
        run: (cmd, args) => {
          runs.push([cmd, ...args]);
          return { status: 0, stdout: "{}" };
        },
      });
      expect(await runHands(["create", "--disposable"], h.io, h.deps)).toBe(1);
      expect(h.stderr()).toBe("agro node create: --disposable applies only to console hands\n");
      expect(runs).toEqual([]);
      expect(h.calls).toEqual([]);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  const NODE_DISPOSABLE = { status: 409, body: { error: "Node is disposable", code: "NODE_DISPOSABLE" } };

  it.each([
    [["pause", "4"], "pause", "4"],
    [["resume", "quiet-otter"], "resume", "quiet-otter"],
    [["fork", "4", "--spec", "n8"], "fork", "4"],
  ])("%j prints the disposable line on HTTP 409 NODE_DISPOSABLE", async (args, verb, ref) => {
    const h = harness([NODE_DISPOSABLE]);
    expect(await runHands(args, h.io, h.deps)).toBe(1);
    expect(h.calls).toHaveLength(1);
    expect(h.stderr()).toBe(
      `agro node ${verb}: hand ${ref} is disposable and cannot ${verb}: delete it with agro node destroy ${ref}\n`,
    );
    expect(h.stdout()).toBe("");
  });

  it.each([["pause"], ["resume"]])("%s keeps the console message on another HTTP 409 code", async (verb) => {
    const h = harness([{ status: 409, body: { error: "Node is busy", code: "NODE_BUSY" } }]);
    expect(await runHands([verb, "4"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node ${verb}: HTTP 409 NODE_BUSY: Node is busy\n`);
  });

  it("fork keeps the console message on another HTTP 409 code", async () => {
    const h = harness([{ status: 409, body: { error: "Node is busy", code: "NODE_BUSY" } }]);
    expect(await runHands(["fork", "4", "--spec", "n8"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node fork: HTTP 409 NODE_BUSY: Node is busy\n");
  });

  it("states the disposable rules in the create help", () => {
    const help = handsHelp("agro");
    expect(help).toContain("[--code-server] [--disposable]");
    expect(help).toContain("HTTP 422 DISPOSABLE_PROFILE_UNSUPPORTED");
    expect(help).toContain("--disposable applies only to console hands");
    expect(help).toContain("HTTP 409 NODE_DISPOSABLE");
    for (const verb of ["`pause`", "`resume`", "`fork`"]) expect(help).toContain(verb);
    expect(help).toContain("agro node destroy <hand>");
    expect(help).toContain("credit grace window");
    expect(help).toContain("low-balance email");
    expect(help).toContain("free-tier allowance");
  });
});

describe("agro hands token secrecy", () => {
  it("never prints the token, even when a request fails with it in the message", async () => {
    const failing = (async () => {
      throw new Error(`connect refused for ${TOKEN}`);
    }) as typeof fetch;
    const h = harness([{ status: 200 }], { fetch: failing });
    expect(await runHands(["list"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("request failed");
    expect(h.all()).not.toContain(TOKEN);
  });
});

const LOCAL_KEY_PATH = join(USER_HOME, ".ssh", "id_ed25519.pub");
const LOCAL_KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIlocal op@laptop\n";
const QUEUED: Reply = { status: 202, body: { id: "u9", status: "queued" } };
const RUNNING_HAND = {
  id: "u9",
  status: "running",
  orgIndex: 7,
  alias: "calm-lynx",
  name: "worker",
  profile: "agro",
  spec: "n4",
  sshHost: "hand-7.example",
};
const RUNNING: Reply = { status: 200, body: RUNNING_HAND };
const BASE_CREATE = ["create", "--ssh-key", "key-1"];
const APP_FLAGS = [
  ["--docker", { docker: true }],
  ["--t3", { t3: true }],
  ["--code-server", { runtimeSettings: { codeServerEnabled: true } }],
] as const;
const APP_FLAG_NAMES = APP_FLAGS.map(([flag]) => flag);

function operator(replies: Reply[], files: Record<string, string> = { [LOCAL_KEY_PATH]: LOCAL_KEY }) {
  const read = brainFiles(files);
  return {
    ...harness(replies, {
      env: {},
      readFile: read.readFile,
      readCredentials: credentials(TOKEN, "https://console.example/"),
      hostname: () => "laptop",
    }),
    reads: read.reads,
  };
}

describe("agro hands create profile and app flags", () => {
  it("posts the hand profile and the keys without a new flag", async () => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands(BASE_CREATE, h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).toEqual({ profile: "hand", sshKeyIds: ["key-1"] });
  });

  it.each([
    [["--profile", "base"], "base"],
    [["--profile=base"], "base"],
    [["--profile", "hand"], "hand"],
    [["--profile", "brain"], "brain"],
    [["--profile=brain"], "brain"],
  ])("posts the profile of %j without a change and no app field", async (flag, profile) => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands([...BASE_CREATE, ...flag], h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).toEqual({ profile, sshKeyIds: ["key-1"] });
  });

  it.each([
    [["--profile", "agro"], "--profile agro is now --profile brain"],
    [["--profile=agro"], "--profile agro is now --profile brain"],
    [["--profile", "sandbox"], "--profile sandbox is now --profile hand"],
    [["--profile=sandbox"], "--profile sandbox is now --profile hand"],
  ])("refuses the old profile %j before any request", async (flag, error) => {
    const h = operator([QUEUED, RUNNING]);
    expect(await runHands(["create", ...flag], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node create: ${error}\n`);
    expect(h.reads).not.toContain(LOCAL_KEY_PATH);
    expect(h.calls).toEqual([]);
  });

  it.each([
    ["--desktop", "--desktop excludes --profile base; use --profile hand"],
    ["--disposable", "--disposable excludes --profile base; use --profile hand"],
  ])("refuses --profile base %s before any request", async (flag, error) => {
    const h = operator([QUEUED, RUNNING]);
    expect(await runHands(["create", "--profile", "base", flag], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node create: ${error}\n`);
    expect(h.reads).not.toContain(LOCAL_KEY_PATH);
    expect(h.calls).toEqual([]);
  });

  it("posts docker, t3, and codeServerEnabled with all app flags", async () => {
    const h = harness([QUEUED, RUNNING]);
    const args = [...BASE_CREATE, "--profile", "brain", "--docker", "--t3", "--code-server"];
    expect(await runHands(args, h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).toEqual({
      profile: "brain",
      sshKeyIds: ["key-1"],
      docker: true,
      t3: true,
      runtimeSettings: { codeServerEnabled: true },
    });
  });

  it.each(APP_FLAGS)("posts only the field of %s with --profile brain", async (flag, field) => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands([...BASE_CREATE, "--profile", "brain", flag], h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).toEqual({ profile: "brain", sshKeyIds: ["key-1"], ...field });
  });

  it("rejects a profile other than base, hand, or brain before any request", async () => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands([...BASE_CREATE, "--provider", "console", "--profile", "desktop"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --profile must be base, hand, or brain\n");
    expect(h.calls).toEqual([]);
  });

  it.each(["agro", "sandbox", "base", "hand", "brain"])("refuses --profile %s on an exedev create before any ssh call", async (profile) => {
    const runs: string[] = [];
    const h = harness([QUEUED, RUNNING], {
      run: (command) => {
        runs.push(command);
        return { status: 0 };
      },
    });
    expect(await runHands(["create", "--provider", "exedev", "--profile", profile], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --profile applies only to console and docker hands\n");
    expect(runs).toEqual([]);
    expect(h.calls).toEqual([]);
  });

  it("rejects --profile without a value before any request", async () => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands([...BASE_CREATE, "--profile"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --profile requires a value\n");
    expect(h.calls).toEqual([]);
  });

  it.each(APP_FLAG_NAMES)("rejects %s with the default profile before key resolution", async (flag) => {
    const h = operator([QUEUED, RUNNING]);
    expect(await runHands(["create", flag], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node create: ${flag} requires --profile brain\n`);
    expect(h.reads).not.toContain(LOCAL_KEY_PATH);
    expect(h.calls).toEqual([]);
  });

  it.each(APP_FLAG_NAMES.flatMap((flag) => [["hand", flag], ["base", flag]]))(
    "rejects --profile %s %s before any request",
    async (profile, flag) => {
      const h = harness([QUEUED, RUNNING]);
      expect(await runHands([...BASE_CREATE, "--profile", profile, flag], h.io, h.deps)).toBe(1);
      expect(h.stderr()).toBe(`agro node create: ${flag} requires --profile brain\n`);
      expect(h.calls).toEqual([]);
    },
  );

  it("prints the HTTP status and code when runtime settings are disabled", async () => {
    const h = harness([{ status: 422, body: { error: "Runtime settings are disabled", code: "RUNTIME_SETTINGS_DISABLED" } }]);
    expect(await runHands([...BASE_CREATE, "--profile", "brain", "--code-server"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("HTTP 422 RUNTIME_SETTINGS_DISABLED: Runtime settings are disabled");
    expect(h.calls).toHaveLength(1);
  });

  it("posts --profile brain --disposable and prints the hand-only line on HTTP 422", async () => {
    const h = harness([{ status: 422, body: { error: "Only sandbox nodes can be disposable", code: "DISPOSABLE_PROFILE_UNSUPPORTED" } }]);
    expect(await runHands([...BASE_CREATE, "--profile", "brain", "--disposable"], h.io, h.deps)).toBe(1);
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0].body).toEqual({ profile: "brain", sshKeyIds: ["key-1"], disposable: true });
    expect(h.stderr()).toBe(
      "agro node create: only a hand can be disposable: drop --disposable, or use --profile hand\n",
    );
    expect(h.stdout()).toBe("");
  });

  it("names the console profiles in the help", () => {
    const prose = handsHelp("agro").replace(/\s+/g, " ");
    expect(prose).toContain("For a console node, `--profile base|hand|brain` sets the node profile. The profile defaults to hand.");
    expect(prose).toContain("A docker base has no sshd and no agro CLI. A console base is a hand without the agro CLI; it keeps sshd and Docker.");
    expect(prose).toContain("`update` refuses a console base.");
    expect(prose).not.toContain("On both providers, a base has no sshd");
    expect(prose).not.toContain("The console decides what a base holds.");
    expect(prose).toContain("`create` requests a hand with the profile `hand`");
    expect(prose).not.toContain("requests a sandbox hand");
    expect(prose).toContain("--spec and --profile apply only to console and docker hands.");
    expect(prose).not.toContain("--spec, --disposable, --profile,");
    expect(prose).toContain("Each app flag requires `--profile brain`.");
    expect(prose).toContain("A brain token cannot create `--profile brain`; use `--operator`.");
    expect(prose).toContain("On both providers, `--profile agro` and `--profile sandbox` exit 1 and name the new profile.");
    expect(prose).not.toContain("agro|sandbox");
  });

  it("states the scope of --profile and of --project in the help", () => {
    const prose = handsHelp("agro").replace(/\s+/g, " ");
    expect(prose).toContain("`--profile` applies to `create` for the console and docker providers.");
    expect(prose).not.toContain("--disposable, --profile, --docker, --t3, --code-server, --desktop, --ssh-key, --count, and --json apply only to `create`");
    expect(prose).toContain("`fetch`, `update`, `create --project`, and `create --clone` refuse a base. `exec --project` accepts a base.");
    expect(prose).not.toContain("`fetch`, `update`, `--project`, and `--clone` refuse a base.");
  });

  it("shows the new flags in the help", () => {
    const help = handsHelp("agro");
    expect(help).toContain(
      "agro node create [--name <name>] [--spec <spec>] [--profile base|hand|brain] [--docker] [--t3] [--code-server] [--disposable] [--desktop] [--ssh-key <uuid>]... [--count <N>] [--idle-timeout <minutes|off|default>] [--json] [--project <owner>/<repo> | --clone <owner>/<repo>]",
    );
    for (const flag of ["--profile", "--json", "--ssh-key", "--count", ...APP_FLAG_NAMES]) expect(help).toContain(`\`${flag}`);
    expect(help).toContain("--count must be an integer from 1 to 10");
    expect(help).toContain("hand <k> of <N>: <error>");
    expect(help).toContain("--ssh-key, --count, and --json apply only to console hands.");
    expect(help).toContain("agro, docker, and desktop for the");
    expect(help).toContain("With \`--spec n2\`, \`create\`");
    expect(help).not.toContain("sends the tools docker and desktop");
  });
});

describe("agro hands create ssh key resolution", () => {
  it("reuses a console key whose type and body match the local key", async () => {
    const h = operator([
      {
        status: 200,
        body: {
          sshKeys: [
            { id: "other", name: "x", publicKey: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIother op@laptop" },
            { id: "match", name: "y", publicKey: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIlocal a-different-comment" },
          ],
        },
      },
      QUEUED,
      RUNNING,
    ]);
    expect(await runHands(["create"], h.io, h.deps)).toBe(0);
    expect(h.reads).toContain(LOCAL_KEY_PATH);
    expect(h.calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET https://console.example/api/ssh-keys",
      "POST https://console.example/api/nodes",
      "GET https://console.example/api/nodes/u9",
    ]);
    expect(h.calls[0].headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(h.calls[1].body).toEqual({ profile: "hand", sshKeyIds: ["match"] });
  });

  it("registers the local key when no console key matches", async () => {
    const h = operator([
      { status: 200, body: { sshKeys: [{ id: "other", publicKey: "ssh-rsa AAAAC3NzaC1lZDI1NTE5AAAAIlocal" }] } },
      { status: 201, body: { sshKey: { id: "new-key", name: "agro-cli@laptop" } } },
      QUEUED,
      RUNNING,
    ]);
    expect(await runHands(["create"], h.io, h.deps)).toBe(0);
    expect(h.calls.slice(0, 3).map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET https://console.example/api/ssh-keys",
      "POST https://console.example/api/ssh-keys",
      "POST https://console.example/api/nodes",
    ]);
    expect(h.calls[1].body).toEqual({ name: "agro-cli@laptop", publicKey: LOCAL_KEY.trim() });
    expect(h.calls[2].body).toMatchObject({ sshKeyIds: ["new-key"] });
  });

  it("accepts a top-level id in the register response", async () => {
    const h = operator([{ status: 200, body: { sshKeys: [] } }, { status: 201, body: { id: "top-key" } }, QUEUED, RUNNING]);
    expect(await runHands(["create"], h.io, h.deps)).toBe(0);
    expect(h.calls[2].body).toMatchObject({ sshKeyIds: ["top-key"] });
  });

  it("exits 1 and creates no hand when the local key file does not exist", async () => {
    const h = operator([QUEUED, RUNNING], {});
    expect(await runHands(["create"], h.io, h.deps)).toBe(1);
    expect(h.reads).toContain(LOCAL_KEY_PATH);
    expect(h.stderr()).toBe("agro node create: no --ssh-key given and ~/.ssh/id_ed25519.pub not found\n");
    expect(h.calls).toEqual([]);
    expect(h.stdout()).toBe("");
  });

  it("uses only the given --ssh-key flags and makes no ssh-keys call", async () => {
    const h = operator([QUEUED, RUNNING]);
    expect(await runHands(["create", "--ssh-key", "a", "--ssh-key=b"], h.io, h.deps)).toBe(0);
    expect(h.reads).not.toContain(LOCAL_KEY_PATH);
    expect(h.calls[0]).toMatchObject({ method: "POST", url: "https://console.example/api/nodes" });
    expect(h.calls[0].body).toEqual({ profile: "hand", sshKeyIds: ["a", "b"] });
  });

  it("exits 1 with the API error when the key list fails", async () => {
    const h = operator([{ status: 403, body: { error: "forbidden", code: "FORBIDDEN" } }]);
    expect(await runHands(["create"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("HTTP 403 FORBIDDEN");
    expect(h.calls).toHaveLength(1);
  });

  it("exits 1 when the register response has no key id", async () => {
    const h = operator([{ status: 200, body: { sshKeys: [] } }, { status: 201, body: {} }]);
    expect(await runHands(["create"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("the console response has no SSH key id");
    expect(h.calls).toHaveLength(2);
  });

  it("sends no key from the local file on a brain", async () => {
    const files = brainFiles({
      [TOKEN_PATH]: TOKEN,
      [URL_PATH]: "https://brain-console.example",
      [LOCAL_KEY_PATH]: LOCAL_KEY,
    });
    const h = harness([QUEUED, RUNNING], { readFile: files.readFile });
    expect(await runHands(["create"], h.io, h.deps)).toBe(0);
    expect(files.reads).not.toContain(LOCAL_KEY_PATH);
    expect(h.calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "POST https://brain-console.example/api/nodes",
      "GET https://brain-console.example/api/nodes/u9",
    ]);
    expect(h.calls[0].body).toEqual({ profile: "hand" });
  });

  it("sends --ssh-key ids on a brain", async () => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands(["create", "--ssh-key", "k1"], h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).toEqual({ profile: "hand", sshKeyIds: ["k1"] });
  });

  it("rejects --ssh-key without a value before any request", async () => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands(["create", "--ssh-key"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --ssh-key requires a value\n");
    expect(h.calls).toEqual([]);
  });
});

const CREATED_JSON = {
  id: "u9",
  index: 7,
  alias: "calm-lynx",
  name: "worker",
  status: "running",
  spec: "n4",
  sshHost: "calm-lynx",
  ssh: "ssh sandbox@calm-lynx",
};

describe("agro hands create --json", () => {
  it("prints one JSON line and keeps the status lines on stderr", async () => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands(["create", "--json"], h.io, h.deps)).toBe(0);
    expect(h.stdout().split("\n")).toEqual([JSON.stringify(CREATED_JSON), ""]);
    expect(h.stderr()).toContain("agro node create: hand u9 running\n");
  });

  it("prints ssh null without an SSH host", async () => {
    const h = harness([QUEUED, { status: 200, body: { ...RUNNING_HAND, sshHost: null } }]);
    expect(await runHands(["create", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout())).toEqual({ ...CREATED_JSON, sshHost: null, ssh: null });
  });

  it.each(["failed", "provisioning"])("prints ssh null for a %s hand with an SSH host", async (status) => {
    const h = harness([QUEUED, { status: 200, body: { ...RUNNING_HAND, status } }], { timeoutMs: 3000 });
    expect(await runHands(["create", "--json"], h.io, h.deps)).toBe(1);
    expect(JSON.parse(h.stdout())).toEqual({ ...CREATED_JSON, status, ssh: null });
  });

  it("reports the n4 fallback spec when the console node has no spec", async () => {
    const h = harness([
      { status: 402, body: { error: "Add credit", code: "CREDIT_REQUIRED" } },
      { status: 200, body: { eligible: true } },
      QUEUED,
      { status: 200, body: { ...RUNNING_HAND, spec: null } },
    ]);
    expect(await runHands(["create", "--spec", "n8", "--json"], h.io, h.deps)).toBe(0);
    expect(h.calls[2].body).toMatchObject({ spec: "n4", freeTier: true });
    expect(JSON.parse(h.stdout())).toEqual(CREATED_JSON);
  });

  it("reports the n4 fallback spec on a failed wait", async () => {
    const h = harness([
      { status: 402, body: { error: "Add credit", code: "CREDIT_REQUIRED" } },
      { status: 200, body: { eligible: true } },
      QUEUED,
      { status: 200, body: { id: "u9", status: "failed" } },
    ]);
    expect(await runHands(["create", "--spec", "n8", "--json"], h.io, h.deps)).toBe(1);
    expect(JSON.parse(h.stdout())).toMatchObject({ status: "failed", spec: "n4", ssh: null });
  });

  it("prefers the spec that the console reports", async () => {
    const h = harness([QUEUED, { status: 200, body: { ...RUNNING_HAND, spec: "n16" } }]);
    expect(await runHands(["create", "--spec", "n8", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout())).toMatchObject({ spec: "n16" });
  });

  it("prints the JSON line with the last status before it exits 1 on a timeout", async () => {
    const h = harness([QUEUED, { status: 200, body: { ...RUNNING_HAND, status: "provisioning", sshHost: null } }], {
      timeoutMs: 3000,
    });
    expect(await runHands(["create", "--json"], h.io, h.deps)).toBe(1);
    expect(JSON.parse(h.stdout())).toEqual({ ...CREATED_JSON, status: "provisioning", sshHost: null, ssh: null });
    expect(h.stderr()).toContain("not running after 15 minutes");
  });

  it("prints the JSON line before it exits 1 when the hand fails", async () => {
    const h = harness([QUEUED, { status: 200, body: { id: "u9", status: "failed" } }]);
    expect(await runHands(["create", "--json"], h.io, h.deps)).toBe(1);
    expect(JSON.parse(h.stdout())).toEqual({
      id: "u9",
      index: null,
      alias: null,
      name: null,
      status: "failed",
      spec: null,
      sshHost: null,
      ssh: null,
    });
    expect(h.stderr()).toContain("hand u9 failed");
  });

  it("prints nothing on stdout when the console returns no node", async () => {
    const h = harness([{ status: 500, body: { code: "INTERNAL" } }]);
    expect(await runHands(["create", "--json"], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toBe("");
  });

  it.each([[["--project", "acme/widget"]], [["--clone", "acme/widget"]]])("refuses --json with %j", async (flag) => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands(["create", "--json", ...flag], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --json excludes --project and --clone\n");
    expect(h.calls).toEqual([]);
  });
});

describe("agro node console login user --json", () => {
  const MIFUNE_HAND = { ...RUNNING_HAND, loginUser: "mifune", sshUser: "mifune" };
  const MALFORMED_HAND = { ...RUNNING_HAND, loginUser: "Bad" };
  const typesOf = (row: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value === null ? "null" : typeof value]));

  it("keeps each create key and its type and prints ssh mifune@<alias>", async () => {
    const h = harness([QUEUED, { status: 200, body: MIFUNE_HAND }]);
    expect(await runHands(["create", "--provider", "console", "--json"], h.io, h.deps)).toBe(0);
    const row = JSON.parse(h.stdout());
    expect(row).toEqual({ ...CREATED_JSON, ssh: "ssh mifune@calm-lynx" });
    expect(typesOf(row)).toEqual(typesOf(CREATED_JSON));
  });

  it("creates a malformed node and prints the create JSON line with ssh null", async () => {
    const h = harness([QUEUED, { status: 200, body: MALFORMED_HAND }]);
    expect(await runHands(["create", "--provider", "console", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout())).toEqual({ ...CREATED_JSON, ssh: null });
  });

  it("creates a malformed node and prints ssh host without an SSH call", async () => {
    const h = harness([QUEUED, { status: 200, body: MALFORMED_HAND }]);
    expect(await runHands(["create", "--provider", "console"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toContain("alias: calm-lynx\n");
  });

  it("describes a malformed node", async () => {
    const f = fleet([{ status: 200, body: { ...HANDS[0], loginUser: "Bad User" } }]);
    expect(await runHands(["describe", "--provider", "console", "4", "api work"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toBe("described quiet-otter\n");
    expect(f.stderr()).toBe("");
  });

  it("refuses update without --provider on a malformed node before any SSH call", async () => {
    const ssh: string[][] = [];
    const runner = fleetRunner();
    const run: LifecycleRunner = (cmd, args, opts) => {
      if (cmd === "ssh" && !args.includes("exe.dev")) ssh.push(args);
      return runner.run(cmd, args, opts);
    };
    const f = fleet([{ status: 200, body: [{ ...HANDS[0], loginUser: "Bad User" }, HANDS[1]] }], {}, { run });
    expect(await runHands(["update", "quiet-otter"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toBe('agro node update: hand quiet-otter: the console returned an invalid login user "Bad User"\n');
    expect(ssh).toEqual([]);
  });

  it("keeps each list key and its type for a mifune node and a malformed node", async () => {
    const legacy = harness([{ status: 200, body: { nodes: [RUNNING_HAND] } }], { userHome: () => freshHome() });
    expect(await runHands(["list", "--provider", "console", "--json"], legacy.io, legacy.deps)).toBe(0);
    const [expected] = JSON.parse(legacy.stdout());
    const h = harness([{ status: 200, body: { nodes: [MIFUNE_HAND, { ...MALFORMED_HAND, id: "u10", orgIndex: 8, alias: "bold-heron" }] } }], {
      userHome: () => freshHome(),
    });
    expect(await runHands(["list", "--provider", "console", "--json"], h.io, h.deps)).toBe(0);
    const rows = JSON.parse(h.stdout());
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual(expected);
    expect(rows.map(typesOf)).toEqual([typesOf(expected), typesOf(expected)]);
    expect(rows[1]).toMatchObject({ id: "u10", alias: "bold-heron", sshHost: "bold-heron" });
  });

  it("keeps a malformed node in the list table", async () => {
    const h = harness([{ status: 200, body: { nodes: [MALFORMED_HAND] } }], { userHome: () => freshHome() });
    expect(await runHands(["list", "--provider", "console"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toContain("calm-lynx  console");
  });

  it("prints ssh - in the create row of a malformed node", async () => {
    const h = harness([QUEUED, { status: 200, body: MALFORMED_HAND }, QUEUED, { status: 200, body: MIFUNE_HAND }]);
    expect(await runHands(["create", "--provider", "console", "--count", "2"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toContain("hand 7 alias calm-lynx status running ssh -\n");
    expect(h.stdout()).toContain("hand 7 alias calm-lynx status running ssh mifune@calm-lynx\n");
  });
});

describe("agro hands destroy admin role", () => {
  it("prints the admin role line on HTTP 403 with no error code", async () => {
    const h = operator([{ status: 403, body: { error: "forbidden" } }]);
    expect(await runHands(["destroy", "4", "--yes"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node destroy: destroy needs the admin role in agro-console\n");
  });

  it.each(["ONBOARDING_REQUIRED", "PAYMENTS_DISABLED", "FORBIDDEN"])("prints the console message on HTTP 403 %s", async (code) => {
    const h = operator([{ status: 403, body: { error: "not allowed", code } }]);
    expect(await runHands(["destroy", "4", "--yes"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node destroy: HTTP 403 ${code}: not allowed\n`);
  });
});

describe("agro hands check", () => {
  const LOCAL_KEY = "ssh-ed25519 AAAAlocal op@laptop";
  const LOCAL_KEY_PATH = join(USER_HOME, ".ssh", "id_ed25519.pub");
  const KEYS = { status: 200, body: { sshKeys: [{ id: "key-1", publicKey: "ssh-ed25519 AAAAlocal other@host" }, { id: "key-2", publicKey: "ssh-ed25519 AAAAother" }] } };
  const ELIGIBLE = { status: 200, body: { eligible: true } };
  const balance = (balanceMicros: number, overrides: Record<string, unknown> = {}) => ({
    status: 200,
    body: { balanceMicros, hasCard: false, paymentsEnabled: true, canManage: true, autoTopup: null, ...overrides },
  });
  const FUNDED = balance(12_345_678);
  const AUTO_TOPUP = { amountUsd: 20, thresholdUsd: 5 };
  const RETIRED_FLAG = ["--free", "tier"].join("-");
  const LOCAL_SSH_KEY_MISSING = "no --ssh-key given and ~/.ssh/id_ed25519.pub not found";
  const withLocalKey = { readFile: (path: string) => (path === LOCAL_KEY_PATH ? `${LOCAL_KEY}\n` : undefined) };
  const methods = (calls: Recorded[]) => calls.map((c) => `${c.method} ${c.url}`);
  const BOTH = [
    "GET https://console.example/api/ssh-keys",
    "GET https://console.example/api/free-tier",
    "GET https://console.example/api/billing/balance",
  ];
  const checkHarness = (replies: Reply[], overrides: Partial<HandsDeps> = {}) =>
    harness(replies, {
      env: {},
      readFile: () => undefined,
      readCredentials: credentials(TOKEN, "https://console.example"),
      ...overrides,
    });

  it("finds the local public key by identity and checks the free tier with GET only", async () => {
    const h = checkHarness([KEYS, ELIGIBLE, FUNDED], withLocalKey);
    expect(await runHands(["check"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("ok ssh-key key-1 ~/.ssh/id_ed25519.pub\nok free-tier\nok credit: balance $12.35\n");
    expect(methods(h.calls)).toEqual(BOTH);
    expect(h.calls[0].headers.Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it("fails without a POST when the local public key is not registered", async () => {
    const h = checkHarness([{ status: 200, body: { sshKeys: [{ id: "key-2", publicKey: "ssh-ed25519 AAAAother" }] } }, ELIGIBLE, FUNDED], withLocalKey);
    expect(await runHands(["check"], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toMatch(/^fail ssh-key ~\/\.ssh\/id_ed25519\.pub: not registered in agro-console — .*--ssh-key <uuid>\nok free-tier\nok credit: balance \$12\.35\n$/);
    expect(h.calls.every((c) => c.method === "GET")).toBe(true);
  });

  it("fails with a remedy when the local public key file is missing and reads only the free tier", async () => {
    const h = checkHarness([ELIGIBLE, FUNDED]);
    expect(await runHands(["check"], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toContain(`fail ssh-key: ${LOCAL_SSH_KEY_MISSING} — run ssh-keygen -t ed25519 or pass --ssh-key <uuid>`);
    expect(methods(h.calls)).toEqual(["GET https://console.example/api/free-tier", "GET https://console.example/api/billing/balance"]);
  });

  it("finds each --ssh-key id and fails on an unknown id", async () => {
    const h = checkHarness([KEYS, ELIGIBLE, FUNDED]);
    expect(await runHands(["check", "--ssh-key", "key-2", "--ssh-key=key-9"], h.io, h.deps)).toBe(1);
    expect(h.stdout().split("\n")).toEqual([
      "ok ssh-key key-2",
      "fail ssh-key key-9: not found in agro-console — pass the id of an SSH key in agro-console",
      "ok free-tier",
      "ok credit: balance $12.35",
      "",
    ]);
    expect(methods(h.calls)).toEqual(BOTH);
  });

  it("passes the free tier check when eligible", async () => {
    const h = checkHarness([KEYS, ELIGIBLE, FUNDED]);
    expect(await runHands(["check", "--ssh-key", "key-1"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("ok ssh-key key-1\nok free-tier\nok credit: balance $12.35\n");
    expect(methods(h.calls)).toEqual(BOTH);
  });

  it("warns with the code and the reason when the account is not eligible and keeps exit 0", async () => {
    const h = checkHarness([KEYS, { status: 200, body: { eligible: false, code: "FREE_TIER_INELIGIBLE", reason: "a free node is live" } }, FUNDED]);
    expect(await runHands(["check", "--ssh-key", "key-1"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toContain("ok ssh-key key-1\n");
    expect(h.stdout()).toMatch(/\nwarn free-tier: not eligible \(FREE_TIER_INELIGIBLE: a free node is live\) — .*agro auth login in the personal context\nok credit: balance \$12\.35\n$/);
  });

  it("keeps exit 1 for a failed key check when the account is not eligible", async () => {
    const h = checkHarness([KEYS, { status: 200, body: { eligible: false } }, FUNDED]);
    expect(await runHands(["check", "--ssh-key", "key-9"], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toContain("warn free-tier: not eligible — ");
  });

  it("names onboarding and the personal context on a 403 onboarding reply", async () => {
    const h = checkHarness([KEYS, { status: 403, body: { error: "Onboarding required" } }, FUNDED]);
    expect(await runHands(["check", "--ssh-key", "key-1"], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toContain("fail free-tier: HTTP 403 no code: Onboarding required — finish agro-console onboarding, or run agro auth login in the personal context\n");
  });

  it("never sends a POST or a DELETE across every check outcome", async () => {
    const h = checkHarness([{ status: 200, body: { sshKeys: [] } }, { status: 200, body: { eligible: false } }, balance(0)], withLocalKey);
    expect(await runHands(["check"], h.io, h.deps)).toBe(1);
    expect(h.calls.length).toBe(3);
    expect(h.calls.map((c) => c.method)).toEqual(["GET", "GET", "GET"]);
    expect(h.stdout()).toContain("warn free-tier: not eligible — ");
  });

  it.each([
    ["payments are off", balance(0, { paymentsEnabled: false }), "ok credit: payments are off"],
    ["a positive balance", balance(1_500_000), "ok credit: balance $1.50"],
    ["a positive balance with auto top-up", balance(1_500_000, { autoTopup: AUTO_TOPUP }), "ok credit: balance $1.50, auto top-up on"],
    [
      "a zero balance without auto top-up",
      balance(0),
      "warn credit: no credit (balance $0.00) — top up at https://console.example/billing",
    ],
    [
      "a negative balance without auto top-up",
      balance(-40_000),
      "warn credit: no credit (balance -$0.04) — top up at https://console.example/billing",
    ],
    ["a zero balance with auto top-up", balance(0, { autoTopup: AUTO_TOPUP }), "ok credit: balance $0.00, auto top-up on"],
    ["a negative balance with auto top-up", balance(-40_000, { autoTopup: AUTO_TOPUP }), "ok credit: balance -$0.04, auto top-up on"],
    [
      "a console without the balance route",
      { status: 404, body: { error: "Not found", code: "NOT_FOUND" } },
      "warn credit: HTTP 404 NOT_FOUND: Not found",
    ],
    ["a failed balance read", { status: 500, body: { error: "boom" } }, "warn credit: HTTP 500 no code: boom"],
  ])("prints the credit line for %s with GET only and keeps exit 0", async (_, reply, line) => {
    const h = checkHarness([KEYS, ELIGIBLE, reply]);
    expect(await runHands(["check", "--ssh-key", "key-1"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(`ok ssh-key key-1\nok free-tier\n${line}\n`);
    expect(methods(h.calls)).toEqual(BOTH);
  });

  it("keeps exit 1 on a failed key check whatever the credit line says", async () => {
    const h = checkHarness([KEYS, ELIGIBLE, balance(5_000_000)]);
    expect(await runHands(["check", "--ssh-key", "key-9"], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toContain("ok credit: balance $5.00\n");
  });

  it("names the credit line in the help", () => {
    const help = handsHelp("agro");
    expect(help).toContain("credit line");
    expect(help).toContain("/api/billing/balance");
  });

  it("rejects an unknown flag before any request", async () => {
    const h = checkHarness([KEYS]);
    expect(await runHands(["check", "--spec", "n4"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe('agro node check: unknown flag "--spec"\n');
    expect(h.calls).toEqual([]);
  });

  it("rejects the retired free tier flag before any request", async () => {
    const h = checkHarness([KEYS]);
    expect(await runHands(["check", RETIRED_FLAG], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node check: unknown flag "${RETIRED_FLAG}"\n`);
    expect(h.calls).toEqual([]);
  });

  it("lists check in the verbs and the help", () => {
    expect(HANDS_VERBS).toContain("check");
    expect(handsHelp("agro")).toContain("agro node check [--ssh-key <uuid>]...");
  });

  it("reads the nodes and each --ssh-key id with brain authority and skips the operator reads", async () => {
    const h = harness([{ status: 200, body: [] }, KEYS]);
    expect(await runHands(["check", "--ssh-key", "key-1", "--ssh-key", "key-9"], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toBe(
      "ok console: https://brain-console.example\nok ssh-key key-1\nfail ssh-key key-9: not found in agro-console — pass the id of an SSH key in agro-console\n",
    );
    expect(methods(h.calls)).toEqual([
      "GET https://brain-console.example/api/nodes",
      "GET https://brain-console.example/api/ssh-keys",
    ]);
  });

  it("reads only the nodes with brain authority and no --ssh-key, without the local key", async () => {
    const reads: string[] = [];
    const files = { [TOKEN_PATH]: TOKEN, [URL_PATH]: "https://brain-console.example", [LOCAL_KEY_PATH]: LOCAL_KEY };
    const h = harness([{ status: 200, body: [] }], {
      readFile: (path) => {
        reads.push(path);
        return files[path];
      },
    });
    expect(await runHands(["check"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe("ok console: https://brain-console.example\n");
    expect(methods(h.calls)).toEqual(["GET https://brain-console.example/api/nodes"]);
    expect(reads).not.toContain(LOCAL_KEY_PATH);
  });

  it("fails the console line with brain authority from an env token when the nodes read fails", async () => {
    const h = harness([{ status: 403, body: { error: "revoked", code: "BRAIN_TOKEN_REVOKED" } }], {
      env: { AGRO_CONSOLE_TOKEN: TOKEN, AGRO_CONSOLE_URL: "https://console.example" },
      readFile: () => undefined,
      readCredentials: credentials("cred"),
    });
    expect(await runHands(["check"], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toBe("fail console: HTTP 403 BRAIN_TOKEN_REVOKED: revoked\n");
    expect(methods(h.calls)).toEqual(["GET https://console.example/api/nodes"]);
  });

  it("sends the three operator reads in parallel and prints them in a fixed order", async () => {
    const order: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const replies: Record<string, unknown> = {
      "/api/ssh-keys": KEYS.body,
      "/api/free-tier": ELIGIBLE.body,
      "/api/billing/balance": FUNDED.body,
    };
    const fetchStub = (async (input: string | URL | Request) => {
      const path = new URL(String(input)).pathname;
      order.push(path);
      if (order.length === 3) release();
      await gate;
      return new Response(JSON.stringify(replies[path]), { status: 200 });
    }) as typeof fetch;
    const h = checkHarness([], { fetch: fetchStub });
    expect(await runHands(["check", "--ssh-key", "key-1"], h.io, h.deps)).toBe(0);
    expect(order).toHaveLength(3);
    expect(h.stdout()).toBe("ok ssh-key key-1\nok free-tier\nok credit: balance $12.35\n");
  });

  it("never prints the token in a check line", async () => {
    const h = checkHarness([KEYS, ELIGIBLE, { status: 500, body: { error: `bad token ${TOKEN}` } }]);
    expect(await runHands(["check", "--ssh-key", "key-1"], h.io, h.deps)).toBe(0);
    expect(h.all()).not.toContain(TOKEN);
    expect(h.stdout()).toContain("warn credit: HTTP 500 no code: bad token [redacted]\n");
  });
});

describe("agro hands create --desktop", () => {
  const TAILNET_NAME = "calm-lynx.tail1234.ts.net";
  const TAILNET_ADDRESS = "100.64.0.7";
  const DESKTOP_HAND = { ...RUNNING_HAND, desktop: true, rdpListening: false, tailnetName: null, tailnetAddress: null };
  const DESKTOP_RUNNING: Reply = { status: 200, body: DESKTOP_HAND };
  const RDP_DOWN: Reply = { status: 200, body: DESKTOP_HAND };
  const RDP_UP: Reply = {
    status: 200,
    body: { ...DESKTOP_HAND, rdpListening: true, tailnetName: TAILNET_NAME, tailnetAddress: TAILNET_ADDRESS },
  };
  const SPEC_TOO_SMALL: Reply = {
    status: 422,
    body: { error: "The desktop tool needs a larger spec", code: "SPEC_TOO_SMALL_FOR_TOOL" },
  };
  const IMAGE_UNAVAILABLE: Reply = {
    status: 503,
    body: { error: "No desktop image in this region", code: "DESKTOP_IMAGE_UNAVAILABLE" },
  };
  const NEXT_LINES =
    "next: ssh sandbox@calm-lynx\n" +
    "next: tailscale up\n" +
    "next: sudo passwd sandbox\n" +
    "next: open the Connect card of the hand in the console and download the .rdp file\n";
  const RUNNING_LINES = "index: 7\nalias: calm-lynx\nssh host: calm-lynx\n";
  const TIMEOUT_WARNING =
    "warning: hand u9 is running but xrdp is not listening after 120 s; check with agro node exec u9 -- systemctl status xrdp";

  const OPERATOR = { readCredentials: credentials("cred") };
  const HAND_TOOLS = ["agro", "docker", "desktop"];
  const BRAIN_TOOLS = ["docker", "desktop"];

  it.each([[[]], [["--profile", "hand"]]])("posts the hand role tools and no docker field with %j", async (flag) => {
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_UP]);
    expect(await runHands([...BASE_CREATE, ...flag, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).toEqual({ profile: "hand", sshKeyIds: ["key-1"], tools: HAND_TOOLS });
  });

  it.each([[[]], [["--docker"]]])(
    "posts the brain role tools and no docker field with --profile brain and %j under operator authority",
    async (flag) => {
      const h = harness([QUEUED, DESKTOP_RUNNING, RDP_UP], OPERATOR);
      expect(await runHands(["--operator", ...BASE_CREATE, "--profile", "brain", ...flag, "--desktop"], h.io, h.deps)).toBe(0);
      expect(h.calls[0].body).toEqual({ profile: "brain", sshKeyIds: ["key-1"], tools: BRAIN_TOOLS });
    },
  );

  it("posts the hand role tools under operator authority without --profile", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_UP], OPERATOR);
    expect(await runHands(["--operator", ...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).toEqual({ profile: "hand", sshKeyIds: ["key-1"], tools: HAND_TOOLS });
  });

  it.each([[[]], [["--docker"]]])(
    "posts the hand role tools with --profile brain and %j under brain authority",
    async (flag) => {
      const h = harness([QUEUED, DESKTOP_RUNNING, RDP_UP]);
      expect(await runHands([...BASE_CREATE, "--profile", "brain", ...flag, "--desktop"], h.io, h.deps)).toBe(0);
      expect(h.calls[0].body).toEqual({ profile: "brain", sshKeyIds: ["key-1"], tools: HAND_TOOLS });
    },
  );

  it("sends no spec field with --desktop and no --spec", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_UP]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).not.toHaveProperty("spec");
  });

  it("posts no tools field without --desktop", async () => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands([...BASE_CREATE, "--profile", "brain", "--docker"], h.io, h.deps)).toBe(0);
    expect(h.calls[0].body).toEqual({ profile: "brain", sshKeyIds: ["key-1"], docker: true });
    expect(h.calls).toHaveLength(2);
  });

  it("keeps tools on the n4 free tier retry", async () => {
    const h = harness([
      { status: 402, body: { error: "Add credit", code: "CREDIT_REQUIRED" } },
      { status: 200, body: { eligible: true } },
      QUEUED,
      DESKTOP_RUNNING,
      RDP_UP,
    ]);
    expect(await runHands([...BASE_CREATE, "--spec", "n8", "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.calls[2].body).toEqual({
      profile: "hand",
      sshKeyIds: ["key-1"],
      spec: "n4",
      tools: HAND_TOOLS,
      freeTier: true,
    });
  });

  it("refuses --desktop on exedev hands before any provider call", async () => {
    const home = mkdtempSync(join(tmpdir(), "agro-hands-desktop-"));
    try {
      const runs: string[][] = [];
      const h = harness([{ status: 200 }], {
        userHome: () => home,
        run: (cmd, args) => {
          runs.push([cmd, ...args]);
          return { status: 0, stdout: "{}" };
        },
      });
      expect(await runHands(["--provider", "exedev", "create", "--desktop"], h.io, h.deps)).toBe(1);
      expect(h.stderr()).toBe("agro node create: --desktop applies only to console hands\n");
      expect(runs).toEqual([]);
      expect(h.calls).toEqual([]);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it.each([[BASE_CREATE], [["--operator", "create"]]])(
    "refuses --desktop --spec n2 with the spec line and sends no console request: %j",
    async (args) => {
      const h = harness([SPEC_TOO_SMALL], OPERATOR);
      expect(await runHands([...args, "--spec", "n2", "--desktop"], h.io, h.deps)).toBe(1);
      expect(h.calls).toEqual([]);
      expect(h.stderr()).toBe(
        "agro node create: the desktop needs at least n4 (4 GB); use --spec n4 or larger (n8 recommended)\n",
      );
      expect(h.stdout()).toBe("");
    },
  );

  it("prints the spec line and exits 1 on HTTP 422 SPEC_TOO_SMALL_FOR_TOOL", async () => {
    const h = harness([SPEC_TOO_SMALL]);
    expect(await runHands([...BASE_CREATE, "--spec", "n4", "--desktop"], h.io, h.deps)).toBe(1);
    expect(h.calls).toHaveLength(1);
    expect(h.stderr()).toBe(
      "agro node create: the desktop needs at least n4 (4 GB); use --spec n4 or larger (n8 recommended)\n",
    );
    expect(h.stdout()).toBe("");
  });

  it("prints the image line and exits 1 on HTTP 503 DESKTOP_IMAGE_UNAVAILABLE", async () => {
    const h = harness([IMAGE_UNAVAILABLE]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(1);
    expect(h.calls).toHaveLength(1);
    expect(h.stderr()).toBe("agro node create: desktop hands are unavailable right now: the desktop image is missing\n");
    expect(h.stdout()).toBe("");
  });

  it("polls the node until xrdp listens, then prints the desktop and next lines", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_DOWN, RDP_DOWN, RDP_UP]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.calls.slice(1).map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET https://brain-console.example/api/nodes/u9",
      "GET https://brain-console.example/api/nodes/u9",
      "GET https://brain-console.example/api/nodes/u9",
      "GET https://brain-console.example/api/nodes/u9",
    ]);
    expect(h.sleeps).toEqual([1000, 5000, 5000]);
    expect(h.stdout()).toBe(`${RUNNING_LINES}desktop: xrdp listening on ${TAILNET_NAME}:3389\n${NEXT_LINES}`);
    expect(h.stderr()).not.toContain("warning");
  });

  it.each([
    ["mifune", "next: ssh mifune@calm-lynx\n", "next: sudo passwd mifune\n"],
    ["Bad User", "", 'next: sudo passwd "$USER"\n'],
  ])("names the login user %s in the desktop next steps", async (loginUser, sshLine, passwdLine) => {
    const body = { ...DESKTOP_HAND, loginUser };
    const h = harness([QUEUED, { status: 200, body }, { status: 200, body }]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(
      `${RUNNING_LINES}desktop: xrdp not listening\n${sshLine}next: tailscale up\n${passwdLine}` +
        "next: open the Connect card of the hand in the console and download the .rdp file\n",
    );
  });

  it("names the login user of the hand in the help", () => {
    const prose = handsHelp("agro").replace(/\s+/g, " ");
    expect(prose).toContain("`sudo passwd <user>` on the hand, where <user> is the login user of the hand,");
    expect(prose).not.toContain("sudo passwd sandbox");
  });

  it("warns on stderr and exits 0 when xrdp does not listen after 120 s", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_DOWN]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.stderr()).toContain(`agro node create: ${TIMEOUT_WARNING}\n`);
    expect(h.stdout()).toBe(`${RUNNING_LINES}desktop: xrdp not listening\n${NEXT_LINES}`);
    expect(h.sleeps.slice(1).reduce((sum, ms) => sum + ms, 0)).toBe(120_000);
  });

  it("takes the injected desktop poll interval and timeout", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_DOWN], { desktopPollMs: 10, desktopTimeoutMs: 30 });
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.sleeps.slice(1)).toEqual([10, 10, 10]);
    expect(h.calls.slice(2)).toHaveLength(4);
    expect(h.stderr()).toContain("is running but xrdp is not listening");
  });

  it("states the measured wait in the timeout warning", async () => {
    let clock = 0;
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_DOWN], {
      desktopPollMs: 10_000,
      desktopTimeoutMs: 30_000,
      now: () => clock,
      sleep: async (ms) => {
        clock += ms + 7000;
      },
    });
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.stderr()).toContain(
      "warning: hand u9 is running but xrdp is not listening after 34 s; check with agro node exec u9 -- systemctl status xrdp\n",
    );
  });

  it("stops polling on HTTP 401 and warns with the API error", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, { status: 401, body: { error: "token revoked", code: "UNAUTHORIZED" } }]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.calls.slice(2)).toHaveLength(1);
    expect(h.sleeps).toEqual([1000]);
    expect(h.stderr()).toContain(
      "agro node create: warning: hand u9 desktop state unknown: HTTP 401 UNAUTHORIZED: token revoked\n",
    );
    expect(h.stderr()).not.toContain("xrdp is not listening");
  });

  it("warns with the API error when every desktop read fails", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, { status: 500, body: { error: "boom" } }]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.sleeps.slice(1).reduce((sum, ms) => sum + ms, 0)).toBe(120_000);
    expect(h.stderr()).toContain("agro node create: warning: hand u9 desktop state unknown: HTTP 500 no code: boom\n");
    expect(h.stderr()).not.toContain("xrdp is not listening");
  });

  it("prints no warning after a transient read failure and then xrdp listening", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, { status: 500, body: { error: "boom" } }, RDP_UP]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.stderr()).not.toContain("warning");
    expect(h.stdout()).toContain(`desktop: xrdp listening on ${TAILNET_NAME}:3389\n`);
  });

  it("omits the ssh next line when the hand has no SSH host", async () => {
    const noHost = { ...DESKTOP_HAND, sshHost: null };
    const h = harness([QUEUED, { status: 200, body: noHost }, { status: 200, body: { ...noHost, rdpListening: true } }]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).not.toContain("next: ssh");
    expect(h.stdout()).toContain("next: tailscale up\n");
  });

  it("clones the project before it waits for the desktop", async () => {
    const runAt: number[] = [];
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_DOWN, RDP_UP], {
      run: () => {
        runAt.push(h.calls.length);
        return { status: 0 };
      },
    });
    expect(await runHands([...BASE_CREATE, "--desktop", "--clone", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(runAt).toEqual([2]);
    expect(h.calls).toHaveLength(4);
    expect(h.stdout().indexOf("project: ~/projects/acme/widget\n")).toBeLessThan(h.stdout().indexOf("desktop: "));
  });

  it("pushes the brain project before it waits for the desktop", async () => {
    const runAt: Array<[string, number]> = [];
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_DOWN, RDP_UP], {
      exists: () => true,
      run: (cmd, args) => {
        runAt.push([`${cmd} ${args.includes("symbolic-ref") ? "symbolic-ref" : args.includes("push") ? "push" : ""}`.trim(), h.calls.length]);
        return args.includes("symbolic-ref") ? { status: 0, stdout: "main\n" } : { status: 0 };
      },
    });
    expect(await runHands([...BASE_CREATE, "--desktop", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(runAt).toEqual([
      ["git symbolic-ref", 0],
      ["ssh", 2],
      ["git", 2],
      ["git push", 2],
    ]);
    expect(h.calls).toHaveLength(4);
  });

  it("adds the desktop object to the --json line", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_UP]);
    expect(await runHands([...BASE_CREATE, "--desktop", "--json"], h.io, h.deps)).toBe(0);
    const lines = h.stdout().split("\n");
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0])).toEqual({
      ...CREATED_JSON,
      desktop: { rdpListening: true, tailnetName: TAILNET_NAME, rdpAddress: `${TAILNET_NAME}:3389` },
    });
  });

  it("takes the tailnet address for rdpAddress without a tailnet name", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, { status: 200, body: { ...DESKTOP_HAND, rdpListening: true, tailnetAddress: TAILNET_ADDRESS } }]);
    expect(await runHands([...BASE_CREATE, "--desktop", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout()).desktop).toEqual({
      rdpListening: true,
      tailnetName: null,
      rdpAddress: `${TAILNET_ADDRESS}:3389`,
    });
  });

  it("prints rdpAddress null and the warning when xrdp does not listen with --json", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_DOWN]);
    expect(await runHands([...BASE_CREATE, "--desktop", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout()).desktop).toEqual({ rdpListening: false, tailnetName: null, rdpAddress: null });
    expect(h.stderr()).toContain(TIMEOUT_WARNING);
  });

  it("prints the desktop and next lines and returns the clone status when the clone fails", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_UP], { run: () => ({ status: 128 }) });
    expect(await runHands([...BASE_CREATE, "--desktop", "--clone", "acme/widget"], h.io, h.deps)).toBe(128);
    expect(h.stderr()).toContain("git clone on hand");
    expect(h.stdout()).toBe(
      `${RUNNING_LINES}project: ~/projects/acme/widget\ndesktop: xrdp listening on ${TAILNET_NAME}:3389\n${NEXT_LINES}`,
    );
  });

  it("stops polling and warns when the hand leaves running", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, RDP_DOWN, { status: 200, body: { ...DESKTOP_HAND, status: "stopped" } }]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.calls.slice(2)).toHaveLength(2);
    expect(h.stderr()).toContain("agro node create: warning: hand u9 is stopped; the desktop is not reachable\n");
    expect(h.stderr()).not.toContain("xrdp is not listening");
    expect(h.stdout()).toBe(`${RUNNING_LINES}desktop: xrdp not listening\n${NEXT_LINES}`);
  });

  it("stops polling on HTTP 400", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, { status: 400, body: { error: "bad id", code: "BAD_REQUEST" } }]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.calls.slice(2)).toHaveLength(1);
    expect(h.stderr()).toContain("agro node create: warning: hand u9 desktop state unknown: HTTP 400 BAD_REQUEST: bad id\n");
  });

  it.each([408, 429])("keeps polling after HTTP %i", async (status) => {
    const h = harness([QUEUED, DESKTOP_RUNNING, { status, body: { error: "later" } }, RDP_UP]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.calls.slice(2)).toHaveLength(2);
    expect(h.stderr()).not.toContain("warning");
    expect(h.stdout()).toContain(`desktop: xrdp listening on ${TAILNET_NAME}:3389\n`);
  });

  it("prints rdpAddress null in --json when a tailnet name exists but xrdp does not listen", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, { status: 200, body: { ...DESKTOP_HAND, tailnetName: TAILNET_NAME } }]);
    expect(await runHands([...BASE_CREATE, "--desktop", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout()).desktop).toEqual({ rdpListening: false, tailnetName: TAILNET_NAME, rdpAddress: null });
  });

  it("prints no address in text when a tailnet name exists but xrdp does not listen", async () => {
    const h = harness([QUEUED, DESKTOP_RUNNING, { status: 200, body: { ...DESKTOP_HAND, tailnetName: TAILNET_NAME } }]);
    expect(await runHands([...BASE_CREATE, "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(`${RUNNING_LINES}desktop: xrdp not listening\n${NEXT_LINES}`);
  });

  it("prints no desktop field in the --json line without --desktop", async () => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands(["create", "--json"], h.io, h.deps)).toBe(0);
    expect(JSON.parse(h.stdout())).not.toHaveProperty("desktop");
  });

  it("clones over SSH with a fresh known_hosts path and pins the Tailscale host key under the hand uuid alias", async () => {
    const home = mkdtempSync(join(tmpdir(), "agro-hands-desktop-known-hosts-"));
    try {
      const runs: string[][] = [];
      const h = harness([QUEUED, DESKTOP_RUNNING, RDP_UP], {
        userHome: () => home,
        run: (cmd, args) => {
          runs.push([cmd, ...args]);
          return { status: 0 };
        },
      });
      expect(await runHands([...BASE_CREATE, "--desktop", "--clone", "acme/widget"], h.io, h.deps)).toBe(0);
      expect(existsSync(join(home, ".ssh", "known_hosts"))).toBe(false);
      expect(runs).toHaveLength(1);
      expect(runs[0].slice(0, 5)).toEqual(["ssh", "-o", "StrictHostKeyChecking=accept-new", "-o", "HostKeyAlias=u9.tailscale"]);
      expect(runs[0]).toContain("sandbox@calm-lynx");
      expect(h.stdout()).toContain(`desktop: xrdp listening on ${TAILNET_NAME}:3389\n`);
      expect(h.stdout()).toContain("project: ~/projects/acme/widget\n");
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it("registers the local key under a container-like host name", async () => {
    const h = harness(
      [{ status: 200, body: { sshKeys: [] } }, { status: 201, body: { id: "new-key" } }, QUEUED, DESKTOP_RUNNING, RDP_UP],
      {
        env: {},
        readFile: brainFiles({ [LOCAL_KEY_PATH]: LOCAL_KEY }).readFile,
        readCredentials: credentials(TOKEN, "https://console.example/"),
        hostname: () => "9f3c2a1b7e4d",
        inContainer: () => true,
      },
    );
    expect(await runHands(["create", "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.calls[1].body).toEqual({ name: "agro-cli@9f3c2a1b7e4d", publicKey: LOCAL_KEY.trim() });
    expect(h.calls[2].body).toEqual({ profile: "hand", sshKeyIds: ["new-key"], tools: HAND_TOOLS });
  });

  it("exits 2 through the config error path for a malformed console.json", async () => {
    const configHome = mkdtempSync(join(tmpdir(), "agro-hands-desktop-config-"));
    try {
      mkdirSync(join(configHome, "agro"), { recursive: true });
      writeFileSync(join(configHome, "agro", "console.json"), "{ not json", "utf8");
      const h = harness([QUEUED, DESKTOP_RUNNING, RDP_UP], {
        readCredentials: () => readConsoleCredentials({ XDG_CONFIG_HOME: configHome }, configHome),
      });
      expect(await runHands(["--operator", "create", "--desktop"], h.io, h.deps)).toBe(2);
      expect(h.stderr()).toBe(`${CONSOLE_CONFIG_MISSING}\n`);
      expect(h.calls).toEqual([]);
    } finally {
      rmSync(configHome, { recursive: true, force: true });
    }
  });

  it("documents --desktop in the help", () => {
    const help = handsHelp("agro");
    expect(help).toContain("[--code-server] [--disposable] [--desktop]");
    expect(help).toContain("`--desktop`");
    expect(help).toContain("SPEC_TOO_SMALL_FOR_TOOL");
    expect(help).toContain("DESKTOP_IMAGE_UNAVAILABLE");
    expect(help).toContain("rdpListening");
    expect(help).toContain(":3389 when xrdp listens, else null");
    expect(help).toContain("--code-server, --desktop,\n--ssh-key, --count, and --json apply only to console hands.");
    expect(help).not.toContain("--desktop applies only to console hands");
  });
});

describe("agro hands create --count", () => {
  type NodeBody = Record<string, unknown>;
  const COUNT_TOOLS = ["agro", "docker", "desktop"];
  const COUNT_NEXT_LINES =
    "next: tailscale up\n" +
    "next: sudo passwd sandbox\n" +
    "next: open the Connect card of the hand in the console and download the .rdp file\n";

  function node(k: number, status = "running", extra: NodeBody = {}): NodeBody {
    return {
      id: `u${k}`,
      status,
      orgIndex: 40 + k,
      alias: `alias-${k}`,
      name: null,
      profile: "sandbox",
      spec: "n4",
      sshHost: `hand-${k}.example`,
      ...extra,
    };
  }

  function reply(r: Reply): Response {
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), {
      status: r.status,
      headers: { "content-type": "application/json" },
    });
  }

  function counted(
    nodes: Record<string, NodeBody[]>,
    post: (k: number) => Reply | Promise<Reply> = (k) => ({ status: 202, body: { id: `u${k}`, status: "queued" } }),
    overrides: Partial<HandsDeps> = {},
  ) {
    const posts: Array<Record<string, unknown>> = [];
    const log: string[] = [];
    const fetchStub = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if ((init?.method ?? "GET") === "POST") {
        posts.push(JSON.parse(String(init?.body)));
        const k = posts.length;
        log.push(`POST ${k}`);
        const answer = await post(k);
        log.push(`POST ${k} replied`);
        return reply(answer);
      }
      const id = url.slice(url.lastIndexOf("/") + 1);
      log.push(`GET ${id}`);
      const queue = nodes[id];
      return reply({ status: 200, body: queue.length > 1 ? queue.shift() : queue[0] });
    }) as typeof fetch;
    return { ...harness([], { fetch: fetchStub, ...overrides }), posts, log };
  }

  const THREE_RUNNING = () => ({ u1: [node(1)], u2: [node(2)], u3: [node(3)] });
  const HAND_LINES =
    "hand 41 alias alias-1 status running ssh sandbox@alias-1\n" +
    "hand 42 alias alias-2 status running ssh sandbox@alias-2\n" +
    "hand 43 alias alias-3 status running ssh sandbox@alias-3\n";

  function jsonOf(k: number, status = "running") {
    return {
      id: `u${k}`,
      index: 40 + k,
      alias: `alias-${k}`,
      name: null,
      status,
      spec: "n4",
      sshHost: `alias-${k}`,
      ssh: status === "running" ? `ssh sandbox@alias-${k}` : null,
    };
  }

  it.each(["0", "11", "2.5", "abc", "+3", "03", "-1", ""])("refuses --count %j and sends no console request", async (value) => {
    for (const args of [["--count", value], [`--count=${value}`]]) {
      const h = counted(THREE_RUNNING());
      expect(await runHands([...BASE_CREATE, ...args], h.io, h.deps)).toBe(1);
      expect(h.stderr()).toBe("agro node create: --count must be an integer from 1 to 10\n");
      expect(h.posts).toEqual([]);
    }
  });

  it("refuses --count without a value", async () => {
    const h = counted(THREE_RUNNING());
    expect(await runHands([...BASE_CREATE, "--count"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --count must be an integer from 1 to 10\n");
    expect(h.posts).toEqual([]);
  });

  it.each([[["--count", "10"]], [["--count=10"]]])("accepts the upper bound with %j", async (args) => {
    const nodes = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`u${i + 1}`, [node(i + 1)]]));
    const h = counted(nodes);
    expect(await runHands([...BASE_CREATE, ...args], h.io, h.deps)).toBe(0);
    expect(h.posts).toHaveLength(10);
    expect(h.stdout().split("\n")).toHaveLength(11);
  });

  it.each([[["--count", "2"]], [["--count=2"]]])("refuses %j on exedev hands before any provider call", async (args) => {
    const home = mkdtempSync(join(tmpdir(), "agro-hands-count-"));
    try {
      const runs: string[][] = [];
      const h = counted(THREE_RUNNING(), undefined, {
        userHome: () => home,
        run: (cmd, runArgs) => {
          runs.push([cmd, ...runArgs]);
          return { status: 0, stdout: "{}" };
        },
      });
      expect(await runHands(["--provider", "exedev", "create", ...args], h.io, h.deps)).toBe(1);
      expect(h.stderr()).toBe("agro node create: --count applies only to console hands\n");
      expect(runs).toEqual([]);
      expect(h.posts).toEqual([]);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it.each([[["--project", "acme/widget"]], [["--clone", "acme/widget"]]])("refuses --count 2 with %j", async (flag) => {
    const h = counted(THREE_RUNNING());
    expect(await runHands([...BASE_CREATE, "--count", "2", ...flag], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --count excludes --project and --clone\n");
    expect(h.posts).toEqual([]);
  });

  it("names the hands <name>-1 to <name>-N in request order", async () => {
    const h = counted(THREE_RUNNING());
    expect(await runHands([...BASE_CREATE, "--name", "gate", "--count", "3"], h.io, h.deps)).toBe(0);
    expect(h.posts.map((body) => body.name)).toEqual(["gate-1", "gate-2", "gate-3"]);
  });

  it("keeps the plain name with --count 1", async () => {
    const h = counted(THREE_RUNNING());
    expect(await runHands([...BASE_CREATE, "--name", "gate", "--count", "1"], h.io, h.deps)).toBe(0);
    expect(h.posts.map((body) => body.name)).toEqual(["gate"]);
  });

  it("sends no name field without --name", async () => {
    const h = counted(THREE_RUNNING());
    expect(await runHands([...BASE_CREATE, "--count", "3"], h.io, h.deps)).toBe(0);
    expect(h.posts).toHaveLength(3);
    for (const body of h.posts) expect(body).not.toHaveProperty("name");
  });

  it("sends request k+1 only after request k returns a node id and waits for the hands at the same time", async () => {
    let release!: () => void;
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const nodes = {
      u1: [node(1, "queued"), node(1, "queued"), node(1, "queued"), node(1)],
      u2: [node(2, "queued"), node(2)],
      u3: [node(3)],
    };
    const h = counted(nodes, async (k) => {
      if (k === 1) await gate;
      return { status: 202, body: { id: `u${k}`, status: "queued" } };
    });
    const run = runHands([...BASE_CREATE, "--count", "3"], h.io, h.deps);
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    expect(h.log).toEqual(["POST 1"]);
    release();
    expect(await run).toBe(0);
    const at = (entry: string) => h.log.indexOf(entry);
    expect(at("POST 2")).toBeGreaterThan(at("POST 1 replied"));
    expect(at("POST 3")).toBeGreaterThan(at("POST 2 replied"));
    expect(h.log.lastIndexOf("GET u1")).toBeGreaterThan(at("GET u2"));
    expect(h.log.lastIndexOf("GET u1")).toBeGreaterThan(at("GET u3"));
    expect(h.stdout()).toBe(HAND_LINES);
  });

  it("prints one human line with the console index for each hand in request order", async () => {
    const h = counted(THREE_RUNNING());
    expect(await runHands([...BASE_CREATE, "--count", "3"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(HAND_LINES);
    expect(h.stderr()).toContain("agro node create: hand u2 running\n");
  });

  it("prints a dash for a hand without an index or an SSH host", async () => {
    const h = counted({ u1: [node(1)], u2: [node(2, "running", { sshHost: null, alias: null, orgIndex: null })] });
    expect(await runHands([...BASE_CREATE, "--count", "2"], h.io, h.deps)).toBe(0);
    expect(h.stdout().split("\n")[1]).toBe("hand - alias - status running ssh -");
  });

  it("prints one JSON line for each hand in request order", async () => {
    const h = counted(THREE_RUNNING());
    expect(await runHands([...BASE_CREATE, "--count", "3", "--json"], h.io, h.deps)).toBe(0);
    expect(h.stdout().split("\n")).toEqual([
      JSON.stringify(jsonOf(1)),
      JSON.stringify(jsonOf(2)),
      JSON.stringify(jsonOf(3)),
      "",
    ]);
  });

  it("stops after a refusal at request 2 of 3", async () => {
    const h = counted(THREE_RUNNING(), (k) =>
      k === 2 ? { status: 500, body: { error: "boom", code: "INTERNAL" } } : { status: 202, body: { id: `u${k}`, status: "queued" } },
    );
    expect(await runHands([...BASE_CREATE, "--count", "3"], h.io, h.deps)).toBe(1);
    expect(h.posts).toHaveLength(2);
    expect(h.stdout()).toBe("hand 41 alias alias-1 status running ssh sandbox@alias-1\n");
    expect(h.stderr()).toMatch(/^agro node create: hand 2 of 3: HTTP 500 INTERNAL: boom$/m);
    expect(h.stderr()).not.toContain("hand 3 of 3");
    expect(h.stderr().endsWith("agro node create: hand 2 of 3: HTTP 500 INTERNAL: boom\nagro node create: hand 3 not requested\n")).toBe(true);
  });

  it("names the skipped range after a refusal at request 2 of 4", async () => {
    const nodes = { ...THREE_RUNNING(), u4: [node(4)] };
    const h = counted(nodes, (k) =>
      k === 2 ? { status: 500, body: { error: "boom", code: "INTERNAL" } } : { status: 202, body: { id: `u${k}`, status: "queued" } },
    );
    expect(await runHands([...BASE_CREATE, "--count", "4"], h.io, h.deps)).toBe(1);
    expect(h.posts).toHaveLength(2);
    expect(h.stderr().endsWith("agro node create: hand 2 of 4: HTTP 500 INTERNAL: boom\nagro node create: hands 3 to 4 not requested\n")).toBe(true);
  });

  it("prints the JSON line of hand 1 only after a refusal at request 2 of 3", async () => {
    const h = counted(THREE_RUNNING(), (k) =>
      k === 2 ? { status: 500, body: { error: "boom", code: "INTERNAL" } } : { status: 202, body: { id: `u${k}`, status: "queued" } },
    );
    expect(await runHands([...BASE_CREATE, "--count", "3", "--json"], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toBe(`${JSON.stringify(jsonOf(1))}\n`);
    expect(h.stderr()).toContain("agro node create: hand 3 not requested\n");
  });

  it("prints desktop - for a hand whose wait failed with --desktop", async () => {
    const desktop = (k: number, status = "running") =>
      node(k, status, { desktop: true, rdpListening: true, tailnetName: `alias-${k}.ts.net`, tailnetAddress: null });
    const h = counted({ u1: [desktop(1)], u2: [desktop(2, "failed")], u3: [desktop(3)] });
    expect(await runHands([...BASE_CREATE, "--count", "3", "--desktop"], h.io, h.deps)).toBe(1);
    expect(h.stdout().split("\n")[1]).toBe("hand 42 alias alias-2 status failed ssh - desktop -");
  });

  it("prints every hand and exits 1 after a wait failure at hand 2 of 3", async () => {
    const h = counted({ u1: [node(1)], u2: [node(2, "failed")], u3: [node(3)] });
    expect(await runHands([...BASE_CREATE, "--count", "3"], h.io, h.deps)).toBe(1);
    expect(h.posts).toHaveLength(3);
    expect(h.stdout()).toBe(
      "hand 41 alias alias-1 status running ssh sandbox@alias-1\n" +
        "hand 42 alias alias-2 status failed ssh -\n" +
        "hand 43 alias alias-3 status running ssh sandbox@alias-3\n",
    );
    expect(h.stderr()).toContain("agro node create: hand 2 of 3: hand u2 failed — last status failed\n");
  });

  it("prints ssh - for a hand whose wait failed although its last node has an SSH host", async () => {
    const h = counted({ u1: [node(1)], u2: [node(2, "provisioning")], u3: [node(3)] }, undefined, { timeoutMs: 3000 });
    expect(await runHands([...BASE_CREATE, "--count", "3"], h.io, h.deps)).toBe(1);
    expect(h.stdout().split("\n")[1]).toBe("hand 42 alias alias-2 status provisioning ssh -");
  });

  it("prints the JSON line with the last status after a wait failure at hand 2 of 3", async () => {
    const h = counted({ u1: [node(1)], u2: [node(2, "failed")], u3: [node(3)] });
    expect(await runHands([...BASE_CREATE, "--count", "3", "--json"], h.io, h.deps)).toBe(1);
    expect(h.stdout().split("\n")).toEqual([
      JSON.stringify(jsonOf(1)),
      JSON.stringify(jsonOf(2, "failed")),
      JSON.stringify(jsonOf(3)),
      "",
    ]);
  });

  it("sends three desktop requests and prints desktop fields and the next steps once", async () => {
    const desktop = (k: number, rdpListening: boolean) =>
      node(k, "running", { desktop: true, rdpListening, tailnetName: rdpListening ? `alias-${k}.ts.net` : null, tailnetAddress: null });
    const h = counted(
      { u1: [desktop(1, true)], u2: [desktop(2, false)], u3: [desktop(3, true)] },
      undefined,
      { desktopPollMs: 10, desktopTimeoutMs: 30 },
    );
    expect(await runHands([...BASE_CREATE, "--count", "3", "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.posts).toEqual(Array(3).fill({ profile: "hand", sshKeyIds: ["key-1"], tools: COUNT_TOOLS }));
    expect(h.stdout()).toBe(
      "hand 41 alias alias-1 status running ssh sandbox@alias-1 desktop alias-1.ts.net:3389\n" +
        "hand 42 alias alias-2 status running ssh sandbox@alias-2 desktop not listening\n" +
        "hand 43 alias alias-3 status running ssh sandbox@alias-3 desktop alias-3.ts.net:3389\n" +
        COUNT_NEXT_LINES,
    );
    expect(h.stderr()).toContain("agro node create: warning: hand u2 is running but xrdp is not listening");
  });

  it.each([
    [["mifune", "mifune"], "next: sudo passwd mifune\n"],
    [["mifune", "sandbox"], 'next: sudo passwd "$USER"\n'],
  ])("names the shared login user %j in the next steps of several desktop hands", async (users, passwdLine) => {
    const desktop = (k: number) =>
      node(k, "running", { desktop: true, rdpListening: true, tailnetName: `alias-${k}.ts.net`, tailnetAddress: null, loginUser: users[k - 1] });
    const h = counted({ u1: [desktop(1)], u2: [desktop(2)] }, undefined, { desktopPollMs: 10, desktopTimeoutMs: 30 });
    expect(await runHands([...BASE_CREATE, "--count", "2", "--desktop"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toContain(`next: tailscale up\n${passwdLine}`);
  });

  it("adds the desktop object to each JSON line with --desktop", async () => {
    const desktop = (k: number) =>
      node(k, "running", { desktop: true, rdpListening: true, tailnetName: `alias-${k}.ts.net`, tailnetAddress: null });
    const h = counted({ u1: [desktop(1)], u2: [desktop(2)] });
    expect(await runHands([...BASE_CREATE, "--count", "2", "--desktop", "--json"], h.io, h.deps)).toBe(0);
    const lines = h.stdout().split("\n");
    expect(lines).toHaveLength(3);
    expect(JSON.parse(lines[1])).toEqual({
      ...jsonOf(2),
      desktop: { rdpListening: true, tailnetName: "alias-2.ts.net", rdpAddress: "alias-2.ts.net:3389" },
    });
    expect(h.stdout()).not.toContain("next:");
  });

  it.each([[[]], [["--json"]]])("keeps the output of --count 1 with %j", async (flag) => {
    const plain = harness([QUEUED, RUNNING]);
    expect(await runHands([...BASE_CREATE, ...flag], plain.io, plain.deps)).toBe(0);
    const counted1 = harness([QUEUED, RUNNING]);
    expect(await runHands([...BASE_CREATE, "--count", "1", ...flag], counted1.io, counted1.deps)).toBe(0);
    expect(counted1.stdout()).toBe(plain.stdout());
    expect(counted1.stderr()).toBe(plain.stderr());
  });

  function fakeHand(k: number, status = "running"): Hand {
    return {
      id: `u${k}`,
      index: String(40 + k),
      alias: `alias-${k}`,
      name: null,
      profile: "sandbox",
      status,
      spec: "n4",
      sshHost: `hand-${k}.example`,
      sshDest: `sandbox@hand-${k}.example`,
      remoteName: `hand-${40 + k}`,
      hostKeyAlias: `u${k}`,
      label: `#${40 + k}`,
    } as Hand;
  }

  function fakeProvider(create: (k: number, onStatus: HandStatusReport) => Promise<HandOutcome<Hand>>) {
    let k = 0;
    return { create: (_request: unknown, onStatus: HandStatusReport) => create(++k, onStatus) } as unknown as HandProvider;
  }

  function fakeDeps(h: ReturnType<typeof harness>): HandsDeps {
    return { ...h.deps, desktopPollMs: 10, desktopTimeoutMs: 30 } as HandsDeps;
  }

  it("prints every hand with a node id and exits 1 when create rejects for hand 2 of 3", async () => {
    const h = harness([]);
    let finishFirst!: () => void;
    const first = new Promise<void>((done) => {
      finishFirst = done;
    });
    const provider = fakeProvider(async (k, onStatus) => {
      await Promise.resolve();
      onStatus(fakeHand(k, "queued"));
      if (k === 1) await first;
      if (k === 2) throw new Error("socket closed");
      if (k === 3) finishFirst();
      return { ok: true, value: fakeHand(k) };
    });
    const status = await createMany(h.io, fakeDeps(h), provider, "agro node create", { sshKeyIds: [] }, 3, undefined, false);
    expect(status).toBe(1);
    expect(h.stdout()).toBe(
      "hand 41 alias alias-1 status running ssh sandbox@hand-1.example\n" +
        "hand 42 alias alias-2 status queued ssh -\n" +
        "hand 43 alias alias-3 status running ssh sandbox@hand-3.example\n",
    );
    expect(h.stderr()).toContain("agro node create: hand 2 of 3: socket closed\n");
  });

  it("keeps a running hand and warns when the desktop wait rejects for hand 2 of 3", async () => {
    const h = harness([]);
    const provider = fakeProvider(async (k, onStatus) => {
      await Promise.resolve();
      onStatus(fakeHand(k, "queued"));
      return { ok: true, value: fakeHand(k) };
    });
    const awaitDesktop = async (id: string) => {
      if (id === "u2") throw new Error("desktop read broke");
      return { rdpListening: true, tailnetName: `${id}.ts.net`, tailnetAddress: null, status: "running", apiError: null };
    };
    const status = await createMany(
      h.io,
      fakeDeps(h),
      provider,
      "agro node create",
      { sshKeyIds: [], desktop: true },
      3,
      awaitDesktop,
      false,
    );
    expect(status).toBe(0);
    expect(h.stdout().split("\n").slice(0, 3)).toEqual([
      "hand 41 alias alias-1 status running ssh sandbox@hand-1.example desktop u1.ts.net:3389",
      "hand 42 alias alias-2 status running ssh sandbox@hand-2.example desktop not listening",
      "hand 43 alias alias-3 status running ssh sandbox@hand-3.example desktop u3.ts.net:3389",
    ]);
    expect(h.stderr()).toContain("agro node create: warning: hand u2 desktop state unknown: desktop read broke\n");
    expect(h.stderr()).not.toContain("of 3:");
  });

  it("keeps request order when the provider reports a status before its first await", async () => {
    const h = harness([]);
    const provider = fakeProvider((k, onStatus) => {
      onStatus(fakeHand(k, "queued"));
      return Promise.resolve({ ok: true, value: fakeHand(k) });
    });
    const status = await createMany(h.io, fakeDeps(h), provider, "agro node create", { sshKeyIds: [] }, 3, undefined, true);
    expect(status).toBe(0);
    expect(h.stdout().split("\n").map((line) => (line === "" ? "" : JSON.parse(line).id))).toEqual(["u1", "u2", "u3", ""]);
  });
});

describe("agro hands lifecycle", () => {
  const UUID = "6f1c2a9e-0d4b-4c41-9a51-3f2b8e7d1c00";
  const LIFECYCLE_URL = `https://brain-console.example/api/nodes/${UUID}/lifecycle`;
  const NODE: Reply = {
    status: 200,
    body: { node: { id: UUID, orgIndex: 96, alias: "tranquil-grove-j2r76c", status: "running", spec: "n4" } },
  };
  const IDLE_ERROR = "agro node lifecycle: --idle-timeout must be a whole number of minutes, off, or default\n";
  const route = (calls: Recorded[]) => calls.map((c) => `${c.method} ${c.url}`);

  function view(overrides: Record<string, unknown> = {}): Reply {
    return {
      status: 200,
      body: {
        tier: "paid",
        stored: { idleTimeoutMinutes: null },
        effective: { idleTimeoutMinutes: 30 },
        caps: { idleMinutes: { min: 5, max: 1440, canDisable: true, default: 30 } },
        lastAutoPauseAt: null,
        autoPauseApplies: true,
        ...overrides,
      },
    };
  }

  const lines = (state: string, last = "-", range = "5-1440 min, off allowed") =>
    `hand: #96 tranquil-grove-j2r76c\ntier: paid\nauto-pause: ${state}\nrange: ${range}\nlast auto-pause: ${last}\n`;

  it("lists lifecycle in HANDS_VERBS and states the verb and the create flag in the help", () => {
    expect(HANDS_VERBS).toContain("lifecycle");
    const help = handsHelp("agro");
    expect(help).toContain("agro node lifecycle <hand> [--idle-timeout <minutes|off|default>] [--json]");
    expect(help).toMatch(/agro node create \[.*\[--idle-timeout <minutes\|off\|default>\] \[--json\]/);
    expect(help).toContain(
      [
        "`lifecycle` prints the auto-pause setting of a console hand: the effective",
        "idle timeout, the stored value, the range of the tier, and the last",
        "auto-pause. `--idle-timeout <minutes>` sets the idle timeout. `off` turns",
        "auto-pause off. `default` removes the stored value, so the console default",
        "applies. The console checks the range for the tier and refuses a value",
        "outside it. `lifecycle` needs operator authority.",
      ].join("\n"),
    );
  });

  it("resolves the hand, reads the lifecycle by uuid, and prints five lines", async () => {
    const h = harness([NODE, view()]);
    expect(await runHands(["lifecycle", "96", "--operator"], h.io, { ...h.deps, readCredentials: credentials("cred") })).toBe(0);
    expect(route(h.calls)).toEqual([
      "GET https://login.example/api/nodes/96",
      `GET https://login.example/api/nodes/${UUID}/lifecycle`,
    ]);
    expect(h.stdout()).toBe(lines("after 30 min idle (console default)"));
    expect(h.stderr()).toBe("");
  });

  it.each([
    ["a stored value", { stored: { idleTimeoutMinutes: 60 }, effective: { idleTimeoutMinutes: 60 } }, "after 60 min idle"],
    ["off", { stored: { idleTimeoutMinutes: 0 }, effective: { idleTimeoutMinutes: null } }, "off"],
    [
      "a disposable or monthly hand",
      { autoPauseApplies: false, stored: { idleTimeoutMinutes: 60 }, effective: { idleTimeoutMinutes: null } },
      "does not apply (disposable or monthly hand)",
    ],
  ])("prints the auto-pause state for %s", async (_, overrides, state) => {
    const h = harness([NODE, view(overrides)]);
    expect(await runHands(["lifecycle", "96"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(lines(state));
  });

  it("prints the range without off and the last auto-pause time", async () => {
    const h = harness([
      NODE,
      view({
        tier: "free",
        caps: { idleMinutes: { min: 2, max: 60, canDisable: false, default: 30 } },
        lastAutoPauseAt: "2026-12-01T10:00:00.000Z",
      }),
    ]);
    expect(await runHands(["lifecycle", "96"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(
      lines("after 30 min idle (console default)", "2026-12-01T10:00:00.000Z", "2-60 min, off not allowed").replace(
        "tier: paid",
        "tier: free",
      ),
    );
  });

  it("prints - for a missing index and alias", async () => {
    const h = harness([{ status: 200, body: { id: UUID, status: "running" } }, view()]);
    expect(await runHands(["lifecycle", UUID], h.io, h.deps)).toBe(0);
    expect(h.stdout().split("\n")[0]).toBe("hand: - -");
  });

  it.each([
    [["--idle-timeout", "60"], 60, "after 60 min idle"],
    [["--idle-timeout=60"], 60, "after 60 min idle"],
    [["--idle-timeout", "off"], 0, "off"],
    [["--idle-timeout=default"], null, "after 30 min idle (console default)"],
  ])("sends the PATCH for %j and prints the returned state", async (flag, sent, state) => {
    const stored = { idleTimeoutMinutes: sent };
    const effective = { idleTimeoutMinutes: sent === 0 ? null : (sent ?? 30) };
    const h = harness([NODE, view({ stored, effective })]);
    expect(await runHands(["lifecycle", "96", ...flag], h.io, h.deps)).toBe(0);
    expect(route(h.calls)).toEqual(["GET https://brain-console.example/api/nodes/96", `PATCH ${LIFECYCLE_URL}`]);
    expect(h.calls[1].body).toEqual({ idleTimeoutMinutes: sent });
    expect(h.stdout()).toBe(lines(state));
  });

  it("takes the --idle-timeout value before the hand", async () => {
    const h = harness([NODE, view({ stored: { idleTimeoutMinutes: 45 }, effective: { idleTimeoutMinutes: 45 } })]);
    expect(await runHands(["lifecycle", "--idle-timeout", "45", "96"], h.io, h.deps)).toBe(0);
    expect(h.calls[1].body).toEqual({ idleTimeoutMinutes: 45 });
  });

  it("keeps --provider as the --idle-timeout value", async () => {
    const h = harness([NODE, view()]);
    expect(await runHands(["lifecycle", "96", "--idle-timeout", "--provider"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(IDLE_ERROR);
    expect(h.calls).toEqual([]);
  });

  it("prints one JSON line with the spec fields in order", async () => {
    const h = harness([NODE, view()]);
    expect(await runHands(["lifecycle", "96", "--json"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(
      `{"id":"${UUID}","index":96,"alias":"tranquil-grove-j2r76c","tier":"paid","autoPauseApplies":true,"idleTimeoutMinutes":30,"storedIdleTimeoutMinutes":null,"idleMinutes":{"min":5,"max":1440,"canDisable":true,"default":30},"lastAutoPauseAt":null}\n`,
    );
    expect(h.stderr()).toBe("");
  });

  it("prints the JSON line for the returned state after --idle-timeout", async () => {
    const h = harness([NODE, view({ stored: { idleTimeoutMinutes: 0 }, effective: { idleTimeoutMinutes: null } })]);
    expect(await runHands(["lifecycle", "96", "--json", "--idle-timeout", "off"], h.io, h.deps)).toBe(0);
    expect(h.calls[1].body).toEqual({ idleTimeoutMinutes: 0 });
    expect(JSON.parse(h.stdout())).toMatchObject({ idleTimeoutMinutes: null, storedIdleTimeoutMinutes: 0 });
    expect(h.stdout().split("\n")).toHaveLength(2);
  });

  it.each([
    ["the brain-authority 403", [NODE, { status: 403, body: { code: "BRAIN_TOKEN_FORBIDDEN", error: "forbidden" } }], [], "lifecycle needs operator authority: rerun with --operator"],
    [
      "the 422 range refusal",
      [NODE, { status: 422, body: { code: "LIFECYCLE_SETTING_OUT_OF_RANGE", error: "out of range" } }],
      ["--idle-timeout", "3"],
      "--idle-timeout 3 is outside the allowed range for hand 96; run agro node lifecycle 96 --operator to see the range",
    ],
    ["an unknown hand", [{ status: 404, body: { code: "NOT_FOUND", error: "Not found" } }], [], "HTTP 404 NOT_FOUND: Not found"],
  ] as [string, Reply[], string[], string][])("prints %s as one stderr line with --json and an empty stdout", async (_, replies, flags, line) => {
    for (const json of [[], ["--json"]]) {
      const h = harness([...replies]);
      expect(await runHands(["lifecycle", "96", ...flags, ...json], h.io, h.deps)).toBe(1);
      expect(h.stdout()).toBe("");
      expect(h.stderr()).toBe(`agro node lifecycle: ${line}\n`);
    }
  });

  it.each([["1.5"], ["0"], ["-5"], ["07"], ["OFF"], [""], ["never"]])(
    "refuses --idle-timeout %j and sends no request",
    async (value) => {
      for (const args of [["lifecycle", "96", "--idle-timeout", value], ["lifecycle", "96", `--idle-timeout=${value}`]]) {
        const h = harness([NODE, view()]);
        expect(await runHands(args, h.io, h.deps)).toBe(1);
        expect(h.stderr()).toBe(IDLE_ERROR);
        expect(h.stdout()).toBe("");
        expect(h.calls).toEqual([]);
      }
    },
  );

  it("refuses --idle-timeout without a value and sends no request", async () => {
    const h = harness([NODE, view()]);
    expect(await runHands(["lifecycle", "96", "--idle-timeout"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(IDLE_ERROR);
    expect(h.calls).toEqual([]);
  });

  it.each([
    [["lifecycle"], `agro node lifecycle: ${HAND_MISSING}\n`, ["pause"]],
    [["lifecycle", "4", "5"], "agro node lifecycle: takes exactly one hand\n", ["pause", "4", "5"]],
    [["lifecycle", "4", "--all"], 'agro node lifecycle: unknown flag "--all"\n', ["pause", "4", "--all"]],
  ])("refuses %j with the same message as pause", async (args, message, pauseArgs) => {
    const h = harness([NODE, view()]);
    expect(await runHands(args, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(message);
    expect(h.calls).toEqual([]);
    const p = harness([NODE]);
    expect(await runHands(pauseArgs, p.io, p.deps)).toBe(1);
    expect(p.stderr()).toBe(message.replace("lifecycle", "pause"));
  });

  it.each([
    [["--provider", "exedev", "lifecycle", "box"], "agro node lifecycle: lifecycle applies only to console hands\n"],
    [["--provider", "docker", "lifecycle", "box", "--idle-timeout", "30"], "agro node lifecycle: lifecycle applies only to console hands\n"],
    [["--provider", "exedev", "create", "--idle-timeout", "30"], "agro node create: --idle-timeout applies only to console hands\n"],
    [["create", "--provider", "docker", "--idle-timeout=30"], "agro node create: --idle-timeout applies only to console hands\n"],
  ])("refuses %j before any provider command or request", async (args, message) => {
    const runs: string[][] = [];
    const h = harness([NODE], {
      run: (command, commandArgs) => {
        runs.push([command, ...commandArgs]);
        return { status: 0, stdout: "{}" };
      },
    });
    expect(await runHands(args, h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(message);
    expect(runs).toEqual([]);
    expect(h.calls).toEqual([]);
  });
});

describe("agro hands cold-pause", () => {
  const UUID = "6f1c2a9e-0d4b-4c41-9a51-3f2b8e7d1c00";
  const PAUSE_ID = "0b9d5f6e-3c1a-4e57-8a42-9d7c6b5a4f10";
  const REQUESTED_AT = "2026-12-01T10:00:00.000Z";
  const COLD_URL = `https://brain-console.example/api/nodes/${UUID}/cold-pause`;
  const READS = ["GET https://brain-console.example/api/nodes/quiet-otter", `GET ${COLD_URL}`];
  const NODE: Reply = { status: 200, body: { node: { id: UUID, orgIndex: 96, alias: "quiet-otter", status: "paused" } } };
  const AVAILABLE: Reply = { status: 200, body: { id: UUID, moveToCold: "available", pauseId: PAUSE_ID, requestedAt: null } };
  const REQUESTED: Reply = { status: 200, body: { id: UUID, moveToCold: "requested", pauseId: PAUSE_ID, requestedAt: REQUESTED_AT } };
  const UNAVAILABLE: Reply = { status: 200, body: { id: UUID, moveToCold: "unavailable", pauseId: null, requestedAt: null } };
  const ACCEPTED: Reply = { status: 202, body: { id: UUID, status: "paused", requestedAt: REQUESTED_AT } };
  const route = (calls: Recorded[]) => calls.map((c) => `${c.method} ${c.url}`);

  it("lists cold-pause after resume and states its behavior in the help", () => {
    expect(HANDS_VERBS[HANDS_VERBS.indexOf("resume") + 1]).toBe("cold-pause");
    const help = handsHelp("agro");
    expect(help).toContain("  agro node resume <hand>\n  agro node cold-pause <hand> [--status] [--json]\n");
    const paragraph = help.split("\n\n").find((part) => part.startsWith("`cold-pause` "))?.replace(/\s+/g, " ");
    for (const text of [
      "`--status` sends only GET requests",
      "no time limit",
      "needs operator authority",
      "applies only to console hands",
      "moveToCold",
    ]) {
      expect(paragraph).toContain(text);
    }
  });

  it("requests the move by uuid and prints one line", async () => {
    const h = harness([NODE, AVAILABLE, ACCEPTED]);
    expect(await runHands(["cold-pause", "quiet-otter"], h.io, h.deps)).toBe(0);
    expect(route(h.calls)).toEqual([...READS, `POST ${COLD_URL}`]);
    expect(h.calls[2].body).toEqual({ pauseId: PAUSE_ID });
    expect(h.stdout()).toBe(`requested cold storage for hand quiet-otter at ${REQUESTED_AT}\n`);
    expect(h.stderr()).toBe("");
  });

  it("uses the operator login with --operator", async () => {
    const h = harness([NODE, AVAILABLE, ACCEPTED]);
    const deps = { ...h.deps, readCredentials: credentials("cred") };
    expect(await runHands(["cold-pause", "96", "--operator"], h.io, deps)).toBe(0);
    expect(route(h.calls)).toEqual([
      "GET https://login.example/api/nodes/96",
      `GET https://login.example/api/nodes/${UUID}/cold-pause`,
      `POST https://login.example/api/nodes/${UUID}/cold-pause`,
    ]);
  });

  it.each([
    [NODE, REQUESTED, `hand: #96 quiet-otter\nmove to cold: requested\npause id: ${PAUSE_ID}\nrequested at: ${REQUESTED_AT}\n`],
    [
      { status: 200, body: { id: UUID, status: "running" } },
      UNAVAILABLE,
      "hand: - -\nmove to cold: unavailable\npause id: -\nrequested at: -\n",
    ],
  ] as [Reply, Reply, string][])("prints four lines with --status and sends only GET requests", async (node, state, text) => {
    const h = harness([node, state]);
    expect(await runHands(["cold-pause", "--status", "quiet-otter"], h.io, h.deps)).toBe(0);
    expect(route(h.calls)).toEqual(READS);
    expect(h.stdout()).toBe(text);
    expect(h.stderr()).toBe("");
  });

  it.each([
    [[], [NODE, AVAILABLE, ACCEPTED], `"status":"paused","requestedAt":"${REQUESTED_AT}"`],
    [["--status"], [NODE, AVAILABLE], `"moveToCold":"available","pauseId":"${PAUSE_ID}","requestedAt":null`],
  ] as [string[], Reply[], string][])("prints one JSON line for %j", async (flags, replies, fields) => {
    const h = harness([...replies]);
    expect(await runHands(["cold-pause", "quiet-otter", ...flags, "--json"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(`{"id":"${UUID}","index":96,"alias":"quiet-otter",${fields}}\n`);
    expect(h.stderr()).toBe("");
  });

  it.each([
    [
      "the brain-authority 403",
      [NODE, { status: 403, body: { code: "BRAIN_TOKEN_FORBIDDEN", error: "forbidden" } }],
      ["--status"],
      "cold-pause needs operator authority: rerun with --operator",
    ],
    [
      "a hand that is not paused",
      [{ status: 200, body: { id: UUID, status: "running" } }, UNAVAILABLE],
      [],
      "hand 96 is running: cold-pause needs a paused hand",
    ],
    [
      "a console refusal",
      [NODE, AVAILABLE, { status: 409, body: { code: "COLD_PAUSE_CHANGED", error: "The pause changed" } }],
      [],
      "HTTP 409 COLD_PAUSE_CHANGED: The pause changed",
    ],
  ] as [string, Reply[], string[], string][])("prints %s as one stderr line and an empty stdout", async (_, replies, flags, line) => {
    for (const json of [[], ["--json"]]) {
      const h = harness([...replies]);
      expect(await runHands(["cold-pause", "96", ...flags, ...json], h.io, h.deps)).toBe(1);
      expect(h.stdout()).toBe("");
      expect(h.stderr()).toBe(`agro node cold-pause: ${line}\n`);
    }
  });

  it.each([
    [[], HAND_MISSING],
    [["4", "5"], "takes exactly one hand"],
    [["4", "--all"], 'unknown flag "--all"'],
    [["4", "--idle-timeout", "30"], 'unknown flag "--idle-timeout"'],
  ])("refuses %j before the credential lookup", async (args, message) => {
    const h = harness([NODE], { readFile: brainFiles({}).readFile, readCredentials: noCredentials });
    expect(await runHands(["--operator", "cold-pause", ...args], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toBe("");
    expect(h.stderr()).toBe(`agro node cold-pause: ${message}\n`);
    expect(h.calls).toEqual([]);
  });

  it.each([[[]], [["--status"]]])("exits 2 without console credentials for %j", async (flags) => {
    const h = harness([NODE], { readFile: brainFiles({}).readFile, readCredentials: noCredentials });
    expect(await runHands(["--operator", "cold-pause", "96", ...flags], h.io, h.deps)).toBe(2);
    expect(h.stderr()).toBe(`${CONSOLE_CONFIG_MISSING}\n`);
    expect(h.calls).toEqual([]);
  });

  it.each([["docker"], ["exedev"]])("refuses --provider %s before any provider command or request", async (provider) => {
    const runs: string[][] = [];
    const h = harness([NODE], {
      run: (command, commandArgs) => {
        runs.push([command, ...commandArgs]);
        return { status: 0, stdout: "{}" };
      },
    });
    expect(await runHands(["--provider", provider, "cold-pause", "box"], h.io, h.deps)).toBe(1);
    expect(h.stdout()).toBe("");
    expect(h.stderr()).toBe("agro node cold-pause: cold-pause applies only to console hands\n");
    expect(runs).toEqual([]);
    expect(h.calls).toEqual([]);
  });
});

describe("agro hands argument validation without credentials", () => {
  const IDLE_ERROR = "--idle-timeout must be a whole number of minutes, off, or default";
  const loggedOut = () => harness([{ status: 200, body: {} }], { readFile: brainFiles({}).readFile, readCredentials: noCredentials });

  it.each([
    [["lifecycle", "96", "--idle-timeout", "1.5"], `agro node lifecycle: ${IDLE_ERROR}\n`],
    [["lifecycle"], `agro node lifecycle: ${HAND_MISSING}\n`],
    [["lifecycle", "4", "5"], "agro node lifecycle: takes exactly one hand\n"],
    [["lifecycle", "4", "--all"], 'agro node lifecycle: unknown flag "--all"\n'],
    [["create", "--idle-timeout", "1.5"], `agro node create: ${IDLE_ERROR}\n`],
  ])("refuses %j with exit 1 before the credential lookup", async (args, message) => {
    const h = loggedOut();
    expect(await runHands(["--operator", ...args], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(message);
    expect(h.all()).not.toContain("not logged in to agro-console");
    expect(h.calls).toEqual([]);
  });

  it.each([[["lifecycle", "96"]], [["lifecycle", "96", "--idle-timeout", "45"]], [["create", "--idle-timeout", "120"]]])(
    "exits 2 with the login message for valid %j and sends no request",
    async (args) => {
      const h = loggedOut();
      expect(await runHands(["--operator", ...args], h.io, h.deps)).toBe(2);
      expect(h.stderr()).toBe(`${CONSOLE_CONFIG_MISSING}\n`);
      expect(h.calls).toEqual([]);
    },
  );
});

describe("agro hands create --idle-timeout", () => {
  const QUEUED: Reply = { status: 202, body: { id: "u9", status: "queued" } };
  const RUNNING: Reply = {
    status: 200,
    body: { id: "u9", status: "running", orgIndex: 97, alias: "amber-ridge-x8k2pq", spec: "n4", sshHost: "hand-97.example" },
  };

  it.each([
    [["--idle-timeout", "120"], { lifecycle: { idleTimeoutMinutes: 120 } }],
    [["--idle-timeout=120"], { lifecycle: { idleTimeoutMinutes: 120 } }],
    [["--idle-timeout", "off"], { lifecycle: { idleTimeoutMinutes: 0 } }],
    [["--idle-timeout", "default"], {}],
  ])("sends %j as the lifecycle field", async (flag, field) => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands(["create", "--spec", "n4", ...flag], h.io, h.deps)).toBe(0);
    expect(h.calls[0]).toMatchObject({ method: "POST", url: "https://brain-console.example/api/nodes" });
    expect(h.calls[0].body).toEqual({ profile: "hand", spec: "n4", ...field });
  });

  it("keeps the create --json line unchanged", async () => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands(["create", "--spec", "n4", "--idle-timeout", "120", "--json"], h.io, h.deps)).toBe(0);
    expect(h.stdout()).toBe(
      '{"id":"u9","index":97,"alias":"amber-ridge-x8k2pq","name":null,"status":"running","spec":"n4","sshHost":"amber-ridge-x8k2pq","ssh":"ssh sandbox@amber-ridge-x8k2pq"}\n',
    );
  });

  it.each([["1.5"], ["0"], ["soon"]])("refuses --idle-timeout %j and sends no request", async (value) => {
    const h = harness([QUEUED, RUNNING]);
    expect(await runHands(["create", "--idle-timeout", value], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node create: --idle-timeout must be a whole number of minutes, off, or default\n");
    expect(h.calls).toEqual([]);
  });

  it("prints the account range line on HTTP 422 LIFECYCLE_SETTING_OUT_OF_RANGE and creates no hand", async () => {
    const h = harness([{ status: 422, body: { code: "LIFECYCLE_SETTING_OUT_OF_RANGE", error: "out of range" } }]);
    expect(await runHands(["create", "--idle-timeout", "off"], h.io, h.deps)).toBe(1);
    expect(h.calls).toHaveLength(1);
    expect(h.stderr()).toBe(
      "agro node create: --idle-timeout off is outside the allowed range for this account; run agro node lifecycle <hand> --operator to see the range\n",
    );
    expect(h.stdout()).toBe("");
  });
});

describe("agro hands create --desc", () => {
  const CREATED = { status: 202, body: { id: "u9", status: "queued" } };
  const RUNNING_LYNX = { status: 200, body: { id: "u9", status: "running", orgIndex: 7, alias: "calm-lynx", sshHost: "hand-7.example" } };

  it("stores the description under the console hand that list shows", async () => {
    const f = fleet([CREATED, RUNNING_LYNX]);
    expect(await runHands(["create", "--desc", "api work"], f.io, f.deps)).toBe(0);
    expect(f.calls[0].body).toEqual({ profile: "hand" });
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ "console:calm-lynx": "api work" });
    const listed = fleet([{ status: 200, body: [RUNNING_LYNX.body] }], {}, { userHome: () => f.home });
    expect(await runHands(["list", "--provider", "console", "--json"], listed.io, listed.deps)).toBe(0);
    expect(JSON.parse(listed.stdout())).toMatchObject([{ alias: "calm-lynx", provider: "console", desc: "api work" }]);
  });

  it("accepts --desc=<text>", async () => {
    const f = fleet([CREATED, RUNNING_LYNX]);
    expect(await runHands(["create", "--desc=api work"], f.io, f.deps)).toBe(0);
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ "console:calm-lynx": "api work" });
  });

  it("gives each hand of --count the same description", async () => {
    let posted = 0;
    const fetchStub = (async (input: string | URL | Request, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "POST") {
        posted += 1;
        return new Response(JSON.stringify({ id: `u${posted}`, status: "queued" }), { status: 202 });
      }
      const id = String(input).slice(String(input).lastIndexOf("/") + 1);
      const k = Number(id.slice(1));
      return new Response(JSON.stringify({ id, status: "running", orgIndex: 40 + k, alias: `alias-${k}`, sshHost: "h" }), { status: 200 });
    }) as typeof fetch;
    const f = fleet([], {}, { fetch: fetchStub });
    expect(await runHands(["create", "--ssh-key", "key-1", "--count", "2", "--desc", "batch"], f.io, f.deps)).toBe(0);
    expect(posted).toBe(2);
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ "console:alias-1": "batch", "console:alias-2": "batch" });
  });

  it("stores the description of an exedev hand", async () => {
    const calls: string[][] = [];
    const run: LifecycleRunner = (cmd, args) => {
      calls.push([cmd, ...args]);
      if (args.includes("whoami")) return { status: 0, stdout: "{}" };
      if (args.includes("ls")) {
        return { status: 0, stdout: JSON.stringify({ vms: [{ vm_name: "fresh", ssh_dest: "fresh.exe.xyz", status: "running", tags: ["agro-hand"] }] }) };
      }
      return { status: 0, stdout: JSON.stringify({ vm_name: "fresh", ssh_dest: "fresh.exe.xyz" }) };
    };
    const f = fleet([], {}, { run });
    expect(await runHands(["create", "--provider", "exedev", "--name", "fresh", "--desc", "remote build"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toBe("name: fresh\nssh host: fresh.exe.xyz\n");
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ "exedev:fresh": "remote build" });
  });

  it("stores the description of a docker hand", async () => {
    const version = "0.41.1";
    const ok = (stdout = ""): RunResult => ({ status: 0, stdout, stderr: "" });
    const run: LifecycleRunner = (cmd, args) => {
      if (cmd !== "docker") return { status: 0 };
      const [first, second] = args;
      if (first === "version") return ok("27.3.1\n");
      if (first === "info") return ok(`${25 * 1024 ** 3} 32\n`);
      if (first === "context") return ok("unix:///var/run/docker.sock\n");
      if (first === "ps") return ok("");
      if (first === "container" && second === "inspect") return { status: 1, stdout: "", stderr: "Error: No such container: x\n" };
      if (first === "volume" && second === "inspect" && args[3]?.includes("agro.hand.owner")) return ok("c0ffee\n");
      if (first === "volume" && second === "inspect") {
        return { status: 1, stdout: "", stderr: "Error response from daemon: get x: no such volume\n" };
      }
      if (first === "run") return ok(`${DOCKER_ID}\n`);
      if (first === "exec") return ok(`added 1 package\n${version}\n`);
      if (first === "port") return ok("127.0.0.1:49153\n");
      return ok("");
    };
    const home = freshHome();
    const keyPath = join(home, ".ssh", "id_ed25519.pub");
    const f = fleet([], {}, {
      userHome: () => home,
      run,
      version,
      randomHex: () => "c0ffee",
      exists: (path) => path === keyPath,
      readFile: (path) => (path === keyPath ? "ssh-ed25519 AAAA brain@agro\n" : undefined),
    });
    expect(await runHands(["create", "--provider", "docker", "--name", "dev", "--desc", "local tests"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toContain("name: dev\n");
    expect(readDescriptions({ env: {}, home })).toEqual({ "docker:dev": "local tests" });
  });

  it("reports the created hand and exits 1 when the description write fails", async () => {
    const f = fleet([CREATED, RUNNING_LYNX]);
    mkdirSync(join(f.home, ".agro"), { recursive: true });
    writeFileSync(descriptionsPath({}, f.home), "{", "utf8");
    expect(await runHands(["create", "--desc", "api work"], f.io, f.deps)).toBe(1);
    expect(f.stdout()).toBe("index: 7\nalias: calm-lynx\nssh host: calm-lynx\n");
    expect(f.stderr()).toContain(`agro node create: ${descriptionsPath({}, f.home)}: malformed JSON`);
  });

  it("refuses --desc without a value before any request", async () => {
    const f = fleet([CREATED, RUNNING_LYNX]);
    expect(await runHands(["create", "--desc"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toBe("agro node create: --desc requires a value\n");
    expect(f.calls).toEqual([]);
  });

  it("writes no description without --desc", async () => {
    const f = fleet([CREATED, RUNNING_LYNX]);
    expect(await runHands(["create"], f.io, f.deps)).toBe(0);
    expect(existsSync(descriptionsPath({}, f.home))).toBe(false);
  });
});

describe("agro hands describe", () => {
  const OTTER = { id: "u1", orgIndex: 4, alias: "quiet-otter", status: "running", sshHost: "hand-4.example" };

  it("is a hands verb", () => {
    expect(HANDS_VERBS).toContain("describe");
  });

  it("resolves the hand through the console and stores the description under its list name", async () => {
    const f = fleet([{ status: 200, body: OTTER }]);
    expect(await runHands(["describe", "--provider", "console", "4", "api work"], f.io, f.deps)).toBe(0);
    expect(f.calls.map((c) => `${c.method} ${c.url}`)).toEqual(["GET https://brain-console.example/api/nodes/4"]);
    expect(f.stdout()).toBe("described quiet-otter\n");
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ "console:quiet-otter": "api work" });
  });

  it("uses --provider to select the provider", async () => {
    const f = fleet([{ status: 200 }]);
    expect(await runHands(["describe", "--provider", "exedev", "vm-a", "remote build"], f.io, f.deps)).toBe(0);
    expect(f.calls).toEqual([]);
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ "exedev:vm-a": "remote build" });
  });

  it("ignores hands.provider from the host config and finds the hand on its provider", async () => {
    const f = fleet([{ status: 200 }]);
    mkdirSync(join(f.home, ".agro"), { recursive: true });
    writeFileSync(join(f.home, ".agro", "config.json"), `${JSON.stringify({ version: 1, hands: { provider: "exedev" } })}\n`, "utf8");
    expect(await runHands(["describe", "vm-a", "remote build"], f.io, f.deps)).toBe(0);
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ "exedev:vm-a": "remote build" });
  });

  it("exits 1 and writes nothing when the provider does not resolve the hand", async () => {
    const f = fleet([{ status: 404, body: { error: "not found" } }]);
    expect(await runHands(["describe", "--provider", "console", "99", "nothing"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toContain("agro node describe: ");
    expect(f.stdout()).toBe("");
    expect(existsSync(descriptionsPath({}, f.home))).toBe(false);
  });

  it("exits 1 and writes nothing for an unknown exedev hand", async () => {
    const f = fleet([{ status: 200 }]);
    expect(await runHands(["describe", "--provider", "exedev", "vm-gone", "x"], f.io, f.deps)).toBe(1);
    expect(existsSync(descriptionsPath({}, f.home))).toBe(false);
  });

  it.each([
    [[], HAND_MISSING],
    [["4"], "describe takes <hand> and <text>"],
    [["4", "a", "b"], "describe takes <hand> and <text>"],
    [["4", ""], "describe takes <hand> and <text>"],
    [["4", "--bogus", "a"], 'unknown flag "--bogus"'],
  ])("refuses %j before any request", async (tokens, error) => {
    const f = fleet([{ status: 200, body: OTTER }]);
    expect(await runHands(["describe", ...tokens], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toBe(`agro node describe: ${error}\n`);
    expect(f.calls).toEqual([]);
  });

  it("exits 1 with the store error on stderr", async () => {
    const f = fleet([{ status: 200, body: OTTER }]);
    mkdirSync(join(f.home, ".agro"), { recursive: true });
    writeFileSync(descriptionsPath({}, f.home), "[]", "utf8");
    expect(await runHands(["describe", "--provider", "console", "4", "api work"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toBe(`agro node describe: ${descriptionsPath({}, f.home)}: expected a JSON object of descriptions\n`);
    expect(f.stdout()).toBe("");
  });

  it("is listed with --desc in the help", () => {
    const help = handsHelp("agro");
    expect(help).toContain('agro node describe <hand> "<text>"');
    expect(help).toContain('[--desc "<text>"]');
  });
});

describe("agro hands describe without --provider", () => {
  function configured(home: string, provider: string | undefined): void {
    if (provider === undefined) return;
    mkdirSync(join(home, ".agro"), { recursive: true });
    writeFileSync(join(home, ".agro", "config.json"), `${JSON.stringify({ version: 1, hands: { provider } })}\n`, "utf8");
  }

  it.each([
    ["alpha", "docker", undefined],
    ["alpha", "docker", "console"],
    ["vm-a", "exedev", undefined],
    ["vm-a", "exedev", "console"],
  ])("finds %s on %s while hands.provider is %s", async (hand, provider, setting) => {
    const f = fleet([{ status: 200, body: HANDS }]);
    configured(f.home, setting);
    expect(await runHands(["describe", hand, "local tests"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toBe(`described ${hand}\n`);
    expect(f.stderr()).toBe("");
    expect(readDescriptions({ env: {}, home: f.home })).toEqual({ [`${provider}:${hand}`]: "local tests" });
  });

  it("exits 1, names each provider, and writes nothing when the name is on two providers", async () => {
    const f = fleet([{ status: 200, body: [...HANDS, { id: "u3", orgIndex: 7, alias: "alpha", status: "running", spec: "n2", sshHost: null }] }]);
    expect(await runHands(["describe", "alpha", "x"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toContain("`alpha` is ambiguous: hands with this name exist on console, docker");
    expect(f.stdout()).toBe("");
    expect(existsSync(descriptionsPath({}, f.home))).toBe(false);
  });

  it("exits 1 with a not-found message, the seen hands, and the failed providers", async () => {
    const f = fleet([{ status: 200, body: HANDS }], { docker: true });
    expect(await runHands(["describe", "ghost", "x"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toContain("agro node describe: no hand named `ghost`\n");
    expect(f.stderr()).toContain("  hands: quiet-otter, bold-heron, vm-a\n");
    expect(f.stderr()).toContain("  not checked: docker failed");
    expect(f.all()).not.toMatch(/HTTP|404/);
    expect(f.stdout()).toBe("");
    expect(existsSync(descriptionsPath({}, f.home))).toBe(false);
  });

  it("says in the help that describe without --provider finds the hand on any provider", () => {
    expect(handsHelp("agro")).toMatch(/`describe` without\s+`--provider` finds <hand> on any provider/);
  });
});

describe("agro hands update", () => {
  const BRAIN_VERSION = "0.50.0";
  const NEEDS_IMAGE =
    "agro update: NEEDS-IMAGE: agro 0.50.0 needs baselayer contract 2; this node runs 1; nothing changed\n" +
    "next: agro node recreate keeps the image of the node; replace the node to get a new image\n" +
    "next (docker brain, on the host): agro update --version 0.50.0, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; then agro node destroy alpha --provider docker --keep-volume, then agro node create --provider docker --name alpha --profile brain --volume <volume>\n" +
    "next (console brain): alpha is a console brain and keeps its image; a new image means moving the work off the brain and replacing the brain, with operator approval\n" +
    "next (hand, from its brain): agro update --version 0.50.0, then agro node fetch alpha --provider <provider> --project <owner>/<repo> for each project; " +
    "destroy deletes a home volume and keeps a host folder, so push or fetch any other work first; " +
    "copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; " +
    "then agro node destroy alpha --provider <provider>, then agro node create --provider <provider> --name alpha --project <owner>/<repo>\n";
  const handNext = (hand: string, flags: string) =>
    `agro node fetch ${hand} ${flags} --project <owner>/<repo> for each project; destroy deletes the hand home, so push or fetch any other work first; ` +
    "copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; " +
    `then agro node destroy ${hand} ${flags}, then agro node create ${flags} --name ${hand} --project <owner>/<repo>; ` +
    "agro node recreate keeps the image of the node";
  const NEXT = handNext("alpha", "--provider docker");

  function updating(reply: RunResult, down: { exedev?: boolean; docker?: boolean } = {}, extra: Partial<HandsDeps> = {}) {
    const updates: string[][] = [];
    const runner = fleetRunner(down);
    const run: LifecycleRunner = (cmd, args, opts) => {
      if (cmd === "ssh" && !args.includes("exe.dev")) {
        updates.push(args);
        expect(opts.stdio).toBe("capture");
        return reply;
      }
      return runner.run(cmd, args, opts);
    };
    return { ...fleet([{ status: 200, body: HANDS }], down, { run, version: BRAIN_VERSION, ...extra }), runner, updates };
  }

  it("is a hands verb listed in the help", () => {
    expect(HANDS_VERBS).toContain("update");
    expect(handsHelp("agro")).toContain("agro node update <hand> [--json]");
  });

  it("runs agro update --version <brain version> on the hand over SSH and prints the old and the new version", async () => {
    const f = updating({ status: 0, stdout: "agro update: staged 0.50.0; verified; upgraded from 0.49.0 to 0.50.0\n", stderr: "" });
    expect(await runHands(["update", "alpha"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toBe("alpha: 0.49.0 -> 0.50.0\n");
    expect(f.stderr()).toBe("");
    expect(f.updates).toHaveLength(1);
    const args = f.updates[0];
    expect(args.slice(args.indexOf("--") + 1)).toEqual(["sandbox@127.0.0.1", "bash -lc 'agro update --version 0.50.0'"]);
    expect(args).toContain("Port=49153");
  });

  it("prints already at <version> when the hand runs the brain version", async () => {
    const f = updating({ status: 0, stdout: "agro update: already at 0.50.0\n", stderr: "" });
    expect(await runHands(["update", "alpha"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toBe("alpha: already at 0.50.0\n");
  });

  it("prints updated to <version> when the hand names no old version", async () => {
    const f = updating({ status: 0, stdout: "agro update: upgraded to 0.50.0\n", stderr: "" });
    expect(await runHands(["update", "alpha"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toBe("alpha: updated to 0.50.0\n");
  });

  it("prints the NEEDS-IMAGE line for the hand and the fetch, destroy, and create route as the next step, and exits 1", async () => {
    const f = updating({ status: 1, stdout: "", stderr: NEEDS_IMAGE });
    expect(await runHands(["update", "alpha"], f.io, f.deps)).toBe(1);
    expect(f.stdout()).toBe("");
    expect(f.stderr()).toBe(
      "alpha: NEEDS-IMAGE: agro 0.50.0 needs baselayer contract 2; alpha runs 1; nothing changed\n" + `next: ${NEXT}\n`,
    );
    expect(f.stderr()).not.toContain("node recreate alpha");
  });

  it("puts the provider flag on the fetch of a docker hand", async () => {
    const f = updating({ status: 1, stdout: "", stderr: NEEDS_IMAGE });
    expect(await runHands(["update", "alpha", "--json"], f.io, f.deps)).toBe(1);
    expect(JSON.parse(f.stdout()).next).toContain("agro node fetch alpha --provider docker --project <owner>/<repo>");
  });

  it("prints the brain route and no fetch when the node is a docker brain", async () => {
    const runner = fleetRunner();
    const run: LifecycleRunner = (cmd, args, opts) => {
      if (cmd === "ssh" && !args.includes("exe.dev")) return { status: 1, stdout: "", stderr: NEEDS_IMAGE };
      if (cmd === "docker" && args[0] === "ps") return { status: 0, stdout: `${DOCKER_ID}\talpha\trunning\talpha\tn2\thost\tbrain\tmifune\n`, stderr: "" };
      return runner.run(cmd, args, opts);
    };
    const f = fleet([{ status: 200, body: HANDS }], {}, { run, version: BRAIN_VERSION });
    expect(await runHands(["update", "alpha"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toBe(
      "alpha: NEEDS-IMAGE: agro 0.50.0 needs baselayer contract 2; alpha runs 1; nothing changed\n" +
        "next: on the host: agro update --version 0.50.0, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; " +
        "then agro node destroy alpha --provider docker --keep-volume, then agro node create --provider docker --name alpha --profile brain --volume <volume>; " +
        "agro node recreate keeps the image of the node\n",
    );
    expect(f.stderr()).not.toContain("node fetch");
  });

  it("prints no destroy and no create for a console brain and says the brain keeps its image", async () => {
    const runner = fleetRunner();
    const run: LifecycleRunner = (cmd, args, opts) =>
      cmd === "ssh" && !args.includes("exe.dev") ? { status: 1, stdout: "", stderr: NEEDS_IMAGE } : runner.run(cmd, args, opts);
    const f = fleet([{ status: 200, body: [{ ...HANDS[0], profileName: "brain" }] }], {}, { run, version: BRAIN_VERSION });
    expect(await runHands(["update", "quiet-otter"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toBe(
      "quiet-otter: NEEDS-IMAGE: agro 0.50.0 needs baselayer contract 2; quiet-otter runs 1; nothing changed\n" +
        "next: quiet-otter is a console brain and keeps its image; a new image means moving the work off the brain and replacing the brain, with operator approval\n",
    );
    expect(f.stderr()).not.toMatch(/node (destroy|create|fetch)/);
  });

  it("carries --operator into the destroy and the create of a console hand updated with --operator", async () => {
    const f = updating({ status: 1, stdout: "", stderr: NEEDS_IMAGE }, {}, { readCredentials: credentials("agro_operator_secret") });
    expect(await runHands(["update", "quiet-otter", "--operator", "--json"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toBe("");
    expect(f.updates).toHaveLength(1);
    expect(JSON.parse(f.stdout()).next).toBe(handNext("quiet-otter", "--provider console --operator"));
  });

  it("leaves --operator out of the destroy and the create of a docker hand updated with --operator", async () => {
    const f = updating({ status: 1, stdout: "", stderr: NEEDS_IMAGE }, {}, { readCredentials: credentials("agro_operator_secret") });
    expect(await runHands(["update", "alpha", "--operator", "--json"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toBe("");
    expect(f.updates).toHaveLength(1);
    expect(JSON.parse(f.stdout()).next).toBe(NEXT);
  });

  it("names the hand route and says recreate keeps the image in the help", () => {
    const help = handsHelp("agro");
    expect(help.replace(/\s+/g, " ")).toContain(
      "`next: agro node fetch <hand> --provider <provider> --project <owner>/<repo> for each project; destroy deletes the hand home, so push or fetch any other work first; " +
        "copy the flags of the hand (spec, profile, desc, and app options) from agro node list --json; " +
        "then agro node destroy <hand> --provider <provider>, then agro node create --provider <provider> --name <hand> --project <owner>/<repo>; " +
        "agro node recreate keeps the image of the node`, and exits 1. For a docker brain, next is " +
        "`on the host: agro update --version <version>, then copy the flags of the brain (spec, cpus, memory, and desc) from agro node list --json; " +
        "then agro node destroy <brain> --provider docker --keep-volume, then agro node create --provider docker --name <brain> --profile brain --volume <volume>; " +
        "agro node recreate keeps the image of the node`. For a console brain, next is " +
        "`<brain> is a console brain and keeps its image; a new image means moving the work off the brain and replacing the brain, with operator approval`. With `--operator`, the fetch, the destroy, and the create of a console hand carry `--operator`.",
    );
    expect(help).not.toMatch(/next: agro node recreate <hand>/);
  });

  it("exits 1 and prints the hand error when the update on the hand fails", async () => {
    const f = updating({ status: 1, stdout: "", stderr: "agro update: npm view @mifune/agro@0.50.0 failed (exit 1)\n" });
    expect(await runHands(["update", "alpha"], f.io, f.deps)).toBe(1);
    expect(f.stdout()).toBe("");
    expect(f.stderr()).toBe("alpha: npm view @mifune/agro@0.50.0 failed (exit 1)\n");
    expect(f.updates).toHaveLength(1);
  });

  it("names the exit status when the hand prints no error", async () => {
    const f = updating({ status: 255, stdout: "", stderr: "" });
    expect(await runHands(["update", "alpha"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toBe("alpha: agro update --version 0.50.0 exited 255\n");
  });

  it.each([
    [{ status: 0, stdout: "agro update: staged 0.50.0; verified; upgraded from 0.49.0 to 0.50.0\n", stderr: "" }, 0, { hand: "alpha", from: "0.49.0", to: "0.50.0", status: "updated" }],
    [{ status: 0, stdout: "agro update: already at 0.50.0\n", stderr: "" }, 0, { hand: "alpha", from: "0.50.0", to: "0.50.0", status: "current" }],
    [
      { status: 1, stdout: "", stderr: NEEDS_IMAGE },
      1,
      {
        hand: "alpha",
        to: "0.50.0",
        status: "needs-image",
        error: "NEEDS-IMAGE: agro 0.50.0 needs baselayer contract 2; alpha runs 1; nothing changed",
        next: NEXT,
      },
    ],
    [{ status: 1, stdout: "", stderr: "agro update: no release\n" }, 1, { hand: "alpha", to: "0.50.0", status: "failed", error: "no release" }],
  ])("prints one JSON line with --json for %j", async (reply, code, line) => {
    const f = updating(reply);
    expect(await runHands(["update", "alpha", "--json"], f.io, f.deps)).toBe(code);
    expect(f.stderr()).toBe("");
    expect(f.stdout().endsWith("\n")).toBe(true);
    expect(f.stdout().trim().split("\n")).toHaveLength(1);
    expect(JSON.parse(f.stdout())).toEqual(line);
  });

  it("finds the hand on any provider like agro shell and refuses an ambiguous name", async () => {
    const f = fleet([{ status: 200, body: [...HANDS, { id: "u3", orgIndex: 7, alias: "alpha", status: "running", spec: "n2", sshHost: "h" }] }]);
    expect(await runHands(["update", "alpha"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toContain("`alpha` is ambiguous: hands with this name exist on console, docker");
    expect(f.runner.calls.filter((call) => call.cmd === "ssh" && !call.args.includes("exe.dev"))).toEqual([]);
  });

  it("exits 1 with the seen hands for an unknown hand and runs nothing", async () => {
    const f = updating({ status: 0, stdout: "", stderr: "" });
    expect(await runHands(["update", "ghost"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toContain("agro node update: no hand named `ghost`\n");
    expect(f.stderr()).toContain("  hands: quiet-otter, bold-heron, vm-a, alpha\n");
    expect(f.updates).toEqual([]);
  });

  it("exits 1 for a hand without an SSH host and runs nothing", async () => {
    const f = updating({ status: 0, stdout: "", stderr: "" });
    expect(await runHands(["update", "bold-heron"], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toContain("hand bold-heron has no SSH host (status paused)");
    expect(f.updates).toEqual([]);
  });

  it("resolves the hand with --provider", async () => {
    const f = updating({ status: 0, stdout: "agro update: staged 0.50.0; verified; upgraded from 0.49.0 to 0.50.0\n", stderr: "" });
    expect(await runHands(["update", "vm-a", "--provider", "exedev"], f.io, f.deps)).toBe(0);
    expect(f.stdout()).toBe("vm-a: 0.49.0 -> 0.50.0\n");
    expect(f.updates).toHaveLength(1);
    expect(f.updates[0].slice(-2)).toEqual(["vm-a.exe.xyz", "bash -lc 'agro update --version 0.50.0'"]);
  });

  it.each([
    [[], HAND_MISSING],
    [["alpha", "beta"], "takes exactly one hand"],
    [["alpha", "--bogus"], 'unknown flag "--bogus"'],
    [["alpha", "--version", "0.50.0"], 'unknown flag "--version"'],
  ])("refuses %j before any lookup", async (tokens, error) => {
    const f = updating({ status: 0, stdout: "", stderr: "" });
    expect(await runHands(["update", ...tokens], f.io, f.deps)).toBe(1);
    expect(f.stderr()).toBe(`agro node update: ${error}\n`);
    expect(f.calls).toEqual([]);
    expect(f.runner.calls).toEqual([]);
  });
});

describe("console private-network sshProxy commands", () => {
  const PRIVATE_PORT_22 = {
    id: "priv-1",
    orgIndex: 4,
    alias: "quiet-otter",
    name: "worker-a",
    profile: "sandbox",
    status: "running",
    spec: "n4",
    sshHost: null,
    sshProxy: { host: "ssh.mifune.dev", port: 22, user: "quiet-otter" },
  };
  const PRIVATE_CUSTOM_PORT = {
    ...PRIVATE_PORT_22,
    id: "priv-2",
    orgIndex: 5,
    alias: "swift-fox",
    sshProxy: { host: "ssh.mifune.dev", port: 2222, user: "swift-fox" },
  };

  it("exec connects to user@host without Port= on port 22 and passes -o Port=2222 on custom port", async () => {
    const ran: { cmd: string; args: string[] }[] = [];
    const run: LifecycleRunner = (cmd, args) => {
      ran.push({ cmd, args });
      return { status: 0 };
    };
    const f22 = harness([{ status: 200, body: { node: PRIVATE_PORT_22 } }], { run });
    expect(await runHands(["exec", "quiet-otter", "--provider", "console", "--", "whoami"], f22.io, f22.deps)).toBe(0);
    expect(ran[0]).toEqual({
      cmd: "ssh",
      args: ["-o", "StrictHostKeyChecking=accept-new", "-o", "HostKeyAlias=priv-1", "--", "quiet-otter@ssh.mifune.dev", "whoami"],
    });

    const f2222 = harness([{ status: 200, body: { node: PRIVATE_CUSTOM_PORT } }], { run });
    expect(await runHands(["exec", "swift-fox", "--provider", "console", "--", "whoami"], f2222.io, f2222.deps)).toBe(0);
    expect(ran[1]).toEqual({
      cmd: "ssh",
      args: [
        "-o",
        "StrictHostKeyChecking=accept-new",
        "-o",
        "HostKeyAlias=priv-2",
        "-o",
        "Port=2222",
        "--",
        "swift-fox@ssh.mifune.dev",
        "whoami",
      ],
    });
  });

  it("fetch propagates custom sshProxy port through GIT_SSH_COMMAND and accepts matching proxy host", async () => {
    const gitCalls: { args: string[]; gitSsh?: string }[] = [];
    const run: LifecycleRunner = (_cmd, args, opts) => {
      gitCalls.push({ args, gitSsh: opts?.env?.GIT_SSH_COMMAND });
      if (args.includes("get-url")) return { status: 0, stdout: "swift-fox@ssh.mifune.dev:projects/acme/widget\n" };
      return { status: 0 };
    };
    const f = harness([{ status: 200, body: { node: PRIVATE_CUSTOM_PORT } }], {
      run,
      exists: () => true,
    });
    expect(await runHands(["fetch", "swift-fox", "--provider", "console", "--project", "acme/widget"], f.io, f.deps)).toBe(0);
    const fetchCall = gitCalls.find((call) => call.args.includes("fetch"));
    expect(fetchCall?.gitSsh).toBe("ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=priv-2 -o Port=2222");
  });

  it("list --json and create --json surface sshHost, sshPort, and ssh command for private nodes", async () => {
    const fl = harness([{ status: 200, body: { nodes: [PRIVATE_PORT_22, PRIVATE_CUSTOM_PORT] } }]);
    expect(await runHands(["list", "--provider", "console", "--json"], fl.io, fl.deps)).toBe(0);
    const rows = JSON.parse(fl.stdout());
    expect(rows[0]).toMatchObject({ id: "priv-1", sshHost: "ssh.mifune.dev" });
    expect(rows[0]).not.toHaveProperty("sshPort");
    expect(rows[1]).toMatchObject({ id: "priv-2", sshHost: "ssh.mifune.dev", sshPort: 2222 });

    const fc = harness([{ status: 201, body: { node: PRIVATE_CUSTOM_PORT } }]);
    expect(await runHands(["create", "--provider", "console", "--json"], fc.io, fc.deps)).toBe(0);
    expect(JSON.parse(fc.stdout())).toMatchObject({
      id: "priv-2",
      sshHost: "ssh.mifune.dev",
      ssh: "ssh -p 2222 swift-fox@ssh.mifune.dev",
    });

    const fcText = harness([{ status: 201, body: { node: PRIVATE_CUSTOM_PORT } }]);
    expect(await runHands(["create", "--provider", "console"], fcText.io, fcText.deps)).toBe(0);
    expect(fcText.stdout()).toContain("ssh host: ssh.mifune.dev\nssh port: 2222\n");
  });
});

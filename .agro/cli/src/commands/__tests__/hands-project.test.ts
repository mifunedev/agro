import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { spawnRunner, type LifecycleRunner, type RunResult } from "../../lib/execution/runner.js";
import { parseProjectSlug, runHands, shellQuote, type HandsDeps } from "../hands.js";
import { brainTokenPath } from "../../lib/console-api.js";

const TOKEN = "brn_project_secret_token_77c1";
const HAND_ID = "3f1c2d4e-0000-4000-8000-000000000007";
const TAILSCALE_ALIAS = `${HAND_ID}.tailscale`;
const SSH_OPTIONS = ["-o", "StrictHostKeyChecking=accept-new", "-o", `HostKeyAlias=${TAILSCALE_ALIAS}`];
const GIT_SSH = `ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=${TAILSCALE_ALIAS}`;
const CONSOLE_SSH_OPTIONS = ["-o", "StrictHostKeyChecking=accept-new", "-o", `HostKeyAlias=${HAND_ID}`];

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

function brainHome(withProject = true): { home: string; project: string } {
  const home = mkdtempSync(join(tmpdir(), "agro-hands-"));
  cleanups.push(home);
  const project = join(home, ".agro", "workspaces", "harness", "projects", "acme", "widget");
  if (withProject) {
    mkdirSync(project, { recursive: true });
    git(project, "init", "-q", "-b", "feature/x");
    git(project, "config", "user.email", "t@example.com");
    git(project, "config", "user.name", "t");
    writeFileSync(join(project, "README"), "hi\n");
    git(project, "add", "README");
    git(project, "commit", "-q", "-m", "init");
  }
  return { home, project };
}

interface RunCall {
  cmd: string;
  args: string[];
  stdio: string;
  cwd?: string;
  gitSsh?: string;
}

function fakeRunner(sshStatus = 0, transferStatus = 0) {
  const calls: RunCall[] = [];
  const run: LifecycleRunner = (cmd, args, opts): RunResult => {
    calls.push({ cmd, args, stdio: opts.stdio, cwd: opts.cwd, gitSsh: opts.env?.GIT_SSH_COMMAND });
    if (cmd === "ssh") return { status: sshStatus };
    if (cmd === "git" && (args.includes("push") || args.includes("fetch"))) return { status: transferStatus };
    return spawnRunner(cmd, args, opts);
  };
  return { calls, run };
}

type Reply = { status: number; body?: unknown };

const RUNNING = { id: HAND_ID, status: "running", orgIndex: 7, alias: "calm-lynx", sshHost: "hand-7.example" };

function harness(home: string, replies: Reply[], run: LifecycleRunner, overrides: Partial<HandsDeps> = {}) {
  const requests: { method: string; url: string; body: unknown }[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const fetchStub = (async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({
      method: init?.method ?? "GET",
      url: String(input),
      body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
    });
    const reply = replies.length > 1 ? replies.shift()! : replies[0];
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status });
  }) as typeof fetch;
  const deps: Partial<HandsDeps> = {
    fetch: fetchStub,
    env: { AGRO_CONSOLE_TOKEN: TOKEN, AGRO_CONSOLE_URL: "https://c.example" },
    homeDir: () => home,
    userHome: () => home,
    readFile: (path: string) => (path === brainTokenPath(home) ? TOKEN : undefined),
    readCredentials: () => undefined,
    sleep: async () => {},
    now: () => 0,
    timeoutMs: 60_000,
    confirm: async () => false,
    run,
    ...overrides,
  };
  const io = { stdout: (s: string) => out.push(s), stderr: (s: string) => err.push(s) };
  return { requests, io, deps, stdout: () => out.join(""), stderr: () => err.join(""), all: () => out.join("") + err.join("") };
}

const BASE_NODE = { ...RUNNING, profile: "base", profileName: "base" };

const CREATED: Reply[] = [{ status: 202, body: { id: HAND_ID, status: "queued" } }, { status: 200, body: RUNNING }];

describe("project slug and quoting", () => {
  it("accepts exactly one owner and one repo", () => {
    expect(parseProjectSlug("acme/widget")).toEqual({ owner: "acme", repo: "widget" });
    expect(parseProjectSlug("Acme-1/widget.js_2")).toEqual({ owner: "Acme-1", repo: "widget.js_2" });
    for (const bad of ["acme", "acme/", "/widget", "acme/widget/x", "../widget", "acme/..", "acme/.hidden", "a b/c", "acme/w;rm"]) {
      expect(parseProjectSlug(bad)).toBeUndefined();
    }
  });

  it("quotes shell words", () => {
    expect(shellQuote(["npm", "test"])).toBe("npm test");
    expect(shellQuote(["echo", "a b", "it's", ""])).toBe("echo 'a b' 'it'\\''s' ''");
    expect(shellQuote(["$HOME", "x*"])).toBe("'$HOME' 'x*'");
  });
});

describe("agro hands create --project", () => {
  it("prepares the hand project, adds the hand remote, and pushes the current branch", async () => {
    const { home, project } = brainHome();
    const r = fakeRunner();
    const h = harness(home, [...CREATED], r.run);
    expect(await runHands(["create", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(h.requests[0]).toMatchObject({ method: "POST", body: { profile: "hand" } });
    const ssh = r.calls.filter((c) => c.cmd === "ssh");
    expect(ssh).toHaveLength(1);
    expect(ssh[0].args).toEqual([
      ...SSH_OPTIONS,
      "--",
      "sandbox@calm-lynx",
      "mkdir -p projects/acme && git init -q -b feature/x projects/acme/widget && git -C projects/acme/widget config receive.denyCurrentBranch updateInstead",
    ]);
    expect(ssh[0].args).not.toContain("-i");
    expect(git(project, "remote", "get-url", "hand-7")).toBe("sandbox@calm-lynx:projects/acme/widget");
    const push = r.calls.find((c) => c.cmd === "git" && c.args.includes("push"));
    expect(push).toMatchObject({ args: ["-C", project, "push", "hand-7", "feature/x"], gitSsh: GIT_SSH });
    expect(h.stdout()).toContain("remote: hand-7\n");
    expect(h.stdout()).toContain("project: ~/projects/acme/widget\n");
    expect(h.all()).not.toContain(TOKEN);
  });

  it("fails before the console call when the brain project does not exist", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner();
    const h = harness(home, [...CREATED], r.run);
    expect(await runHands(["create", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(join(home, ".agro", "workspaces", "harness", "projects", "acme", "widget"));
    expect(h.requests).toEqual([]);
    expect(r.calls.filter((c) => c.cmd === "ssh")).toEqual([]);
  });

  it("rejects an invalid slug before any request", async () => {
    const { home } = brainHome();
    const r = fakeRunner();
    const h = harness(home, [...CREATED], r.run);
    expect(await runHands(["create", "--project", "../etc"], h.io, h.deps)).toBe(1);
    expect(await runHands(["create", "--project", "acme/widget", "--clone", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(h.requests).toEqual([]);
    expect(r.calls).toEqual([]);
  });

  it.each(["--project", "--clone"])("accepts --profile base with %s on the console and sets up the project over SSH", async (flag) => {
    const { home } = brainHome();
    const r = fakeRunner();
    const h = harness(home, [{ status: 202, body: { id: HAND_ID, status: "queued" } }, { status: 200, body: BASE_NODE }], r.run);
    expect(await runHands(["create", "--profile", "base", flag, "acme/widget"], h.io, h.deps)).toBe(0);
    expect(h.requests[0]).toMatchObject({ method: "POST", body: { profile: "base" } });
    expect(r.calls.filter((c) => c.cmd === "ssh")).toHaveLength(1);
    expect(h.stderr()).not.toContain("base has no sshd");
  });

  it("exits with the push status when the push fails", async () => {
    const { home } = brainHome();
    const r = fakeRunner(0, 128);
    const h = harness(home, [...CREATED], r.run);
    expect(await runHands(["create", "--project", "acme/widget"], h.io, h.deps)).toBe(128);
    expect(h.stderr()).toContain("hand-7");
  });

  it("exits with the SSH status and pushes nothing when the hand setup fails", async () => {
    const { home, project } = brainHome();
    const r = fakeRunner(255);
    const h = harness(home, [...CREATED], r.run);
    expect(await runHands(["create", "--project", "acme/widget"], h.io, h.deps)).toBe(255);
    expect(r.calls.some((c) => c.args.includes("push"))).toBe(false);
    expect(git(project, "remote")).toBe("");
  });
});

describe("agro hands create --clone", () => {
  it("clones on the hand over HTTPS and pushes nothing from the brain", async () => {
    const { home, project } = brainHome();
    const r = fakeRunner();
    const h = harness(home, [...CREATED], r.run);
    expect(await runHands(["create", "--clone", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(r.calls).toHaveLength(1);
    expect(r.calls[0]).toMatchObject({
      cmd: "ssh",
      args: [
        ...SSH_OPTIONS,
        "--",
        "sandbox@calm-lynx",
        "mkdir -p projects/acme && git clone -q https://github.com/acme/widget.git projects/acme/widget",
      ],
    });
    expect(git(project, "remote")).toBe("");
    expect(h.stdout()).toContain("project: ~/projects/acme/widget\n");
  });

  it("exits with the clone status", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(128);
    const h = harness(home, [...CREATED], r.run);
    expect(await runHands(["create", "--clone", "acme/widget"], h.io, h.deps)).toBe(128);
  });
});

describe("agro hands exec", () => {
  it("resolves the hand and runs the quoted command over SSH with its exit status", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(3);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["exec", "#7", "--", "echo", "a b", `say "hi" it's`], h.io, h.deps)).toBe(3);
    expect(h.requests).toEqual([{ method: "GET", url: "https://c.example/api/nodes/7", body: undefined }]);
    expect(r.calls).toEqual([
      {
        cmd: "ssh",
        args: [...SSH_OPTIONS, "--", "sandbox@calm-lynx", `echo 'a b' 'say "hi" it'\\''s'`],
        stdio: "inherit",
        cwd: undefined,
        gitSsh: undefined,
      },
    ]);
    expect(r.calls[0].args.some((arg) => arg.includes("BatchMode"))).toBe(false);
  });

  it("runs the command on a console base over SSH", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(3);
    const h = harness(home, [{ status: 200, body: BASE_NODE }], r.run);
    expect(await runHands(["exec", "#7", "--project", "acme/widget", "--", "pnpm", "test"], h.io, h.deps)).toBe(3);
    expect(r.calls).toEqual([
      {
        cmd: "ssh",
        args: [...SSH_OPTIONS, "--", "sandbox@calm-lynx", "cd projects/acme/widget && pnpm test"],
        stdio: "inherit",
        cwd: undefined,
        gitSsh: undefined,
      },
    ]);
    expect(h.stderr()).toBe("");
  });

  it("falls back to the console SSH host when the hand has no alias", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: { ...RUNNING, alias: null } }], r.run);
    expect(await runHands(["exec", "#7", "--", "ls"], h.io, h.deps)).toBe(0);
    expect(r.calls[0].args).toEqual([...CONSOLE_SSH_OPTIONS, "--", "sandbox@hand-7.example", "ls"]);
  });

  it("pins the Tailscale host key apart from a console host key pinned under the uuid", async () => {
    const { home } = brainHome(false);
    const keyDir = mkdtempSync(join(tmpdir(), "agro-hands-known-hosts-"));
    cleanups.push(keyDir);
    const keyPath = join(keyDir, "console_host_key");
    const keygen = spawnSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-f", keyPath], { encoding: "utf8" });
    expect(keygen.status).toBe(0);
    const knownHosts = join(keyDir, "known_hosts");
    writeFileSync(knownHosts, `${HAND_ID} ${readFileSync(`${keyPath}.pub`, "utf8")}`);
    const pinned = (alias: string) => spawnSync("ssh-keygen", ["-F", alias, "-f", knownHosts], { encoding: "utf8" }).status;
    const hostKeyAlias = (args: string[]) => args.find((arg) => arg.startsWith("HostKeyAlias="))!.slice("HostKeyAlias=".length);

    const viaAlias = fakeRunner(0);
    const aliased = harness(home, [{ status: 200, body: RUNNING }], viaAlias.run);
    expect(await runHands(["exec", "#7", "--", "ls"], aliased.io, aliased.deps)).toBe(0);
    const tailscaleAlias = hostKeyAlias(viaAlias.calls[0].args);
    expect(tailscaleAlias).toBe(TAILSCALE_ALIAS);
    expect(pinned(tailscaleAlias)).toBe(1);

    const viaConsole = fakeRunner(0);
    const fallback = harness(home, [{ status: 200, body: { ...RUNNING, alias: null } }], viaConsole.run);
    expect(await runHands(["exec", "#7", "--", "ls"], fallback.io, fallback.deps)).toBe(0);
    const consoleAlias = hostKeyAlias(viaConsole.calls[0].args);
    expect(consoleAlias).toBe(HAND_ID);
    expect(pinned(consoleAlias)).toBe(0);
  });

  it("runs in the project folder with --project", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["exec", "calm-lynx", "--project", "acme/widget", "--", "npm", "test"], h.io, h.deps)).toBe(0);
    expect(h.requests[0].url).toBe("https://c.example/api/nodes/calm-lynx");
    expect(r.calls[0].args.at(-1)).toBe("cd projects/acme/widget && npm test");
  });

  it("passes --help after -- to the remote command", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["exec", "#7", "--", "npm", "--help"], h.io, h.deps)).toBe(0);
    expect(r.calls[0].args.at(-1)).toBe("npm --help");
    expect(h.stdout()).toBe("");
  });

  it("requires a hand, --, and a command", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["exec", "#7", "npm", "test"], h.io, h.deps)).toBe(1);
    expect(await runHands(["exec", "#7", "--"], h.io, h.deps)).toBe(1);
    expect(await runHands(["exec", "--", "ls"], h.io, h.deps)).toBe(1);
    expect(await runHands(["exec", "#7", "--project", "a/../b", "--", "ls"], h.io, h.deps)).toBe(1);
    expect(h.requests).toEqual([]);
    expect(r.calls).toEqual([]);
  });

  it("fails when the hand has no SSH host", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: { ...RUNNING, status: "paused", sshHost: null } }], r.run);
    expect(await runHands(["exec", "#7", "--", "ls"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("no SSH host");
    expect(r.calls).toEqual([]);
  });

  it("prints the console error code on 403", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 403, body: { code: "BRAIN_TOKEN_TARGET_FORBIDDEN" } }], r.run);
    expect(await runHands(["exec", "#9", "--", "ls"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("BRAIN_TOKEN_TARGET_FORBIDDEN");
    expect(h.requests).toHaveLength(1);
    expect(r.calls).toEqual([]);
  });
});

describe("agro hands fetch", () => {
  it("fetches the hand remote in the brain project with the hand host key alias", async () => {
    const { home, project } = brainHome();
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["fetch", "calm-lynx", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(r.calls).toEqual([
      { cmd: "git", args: ["-C", project, "remote", "get-url", "hand-7"], stdio: "capture", cwd: undefined, gitSsh: undefined },
      { cmd: "git", args: ["-C", project, "fetch", "hand-7"], stdio: "inherit", cwd: undefined, gitSsh: GIT_SSH },
    ]);
  });

  it("fetches from a console base over SSH", async () => {
    const { home, project } = brainHome();
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: BASE_NODE }], r.run);
    expect(await runHands(["fetch", "calm-lynx", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(r.calls.at(-1)).toEqual({ cmd: "git", args: ["-C", project, "fetch", "hand-7"], stdio: "inherit", cwd: undefined, gitSsh: GIT_SSH });
  });

  it("refuses update on a console base before any SSH call", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: BASE_NODE }], r.run);
    expect(await runHands(["update", "#7", "--provider", "console"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe("agro node update: hand calm-lynx is a base; a console base has no agro CLI\n");
    expect(r.calls).toEqual([]);
  });

  it("fetches a remote that already points at the alias", async () => {
    const { home, project } = brainHome();
    git(project, "remote", "add", "hand-7", "sandbox@calm-lynx:projects/acme/widget");
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(r.calls.at(-1)).toEqual({
      cmd: "git",
      args: ["-C", project, "fetch", "hand-7"],
      stdio: "inherit",
      cwd: undefined,
      gitSsh: GIT_SSH,
    });
    expect(h.stderr()).toBe("");
  });

  it("fetches an ssh:// remote at the alias", async () => {
    const { home, project } = brainHome();
    git(project, "remote", "add", "hand-7", "ssh://sandbox@calm-lynx/~/projects/acme/widget");
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(r.calls.at(-1)?.args).toEqual(["-C", project, "fetch", "hand-7"]);
    expect(h.stderr()).toBe("");
  });

  it.each([
    "sandbox@calm-lynx.tail1234.ts.net:projects/acme/widget",
    "sandbox@CALM-LYNX:projects/acme/widget",
    "sandbox@[fd7a:115c::1]:projects/acme/widget",
  ])("fetches the remote %s", async (url) => {
    const { home, project } = brainHome();
    git(project, "remote", "add", "hand-7", url);
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(0);
    expect(r.calls.at(-1)?.args).toEqual(["-C", project, "fetch", "hand-7"]);
    expect(h.stderr()).toBe("");
  });

  it("refuses a remote at a host that only shares the alias prefix", async () => {
    const { home, project } = brainHome();
    git(project, "remote", "add", "hand-7", "sandbox@calm-lynx-1:projects/acme/widget");
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(r.calls.some((c) => c.args.includes("fetch"))).toBe(false);
    expect(h.stderr()).toContain(`git -C ${project} remote set-url hand-7 sandbox@calm-lynx:projects/acme/widget`);
  });

  it("refuses an ssh:// remote at the console SSH host", async () => {
    const { home, project } = brainHome();
    git(project, "remote", "add", "hand-7", "ssh://sandbox@hand-7.example/~/projects/acme/widget");
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(r.calls.some((c) => c.args.includes("fetch"))).toBe(false);
    expect(h.stderr()).toContain(`git -C ${project} remote set-url hand-7 sandbox@calm-lynx:projects/acme/widget`);
  });

  it("refuses a remote at the console SSH host and prints the set-url command", async () => {
    const { home, project } = brainHome();
    git(project, "remote", "add", "hand-7", "sandbox@hand-7.example:projects/acme/widget");
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(r.calls.some((c) => c.args.includes("fetch"))).toBe(false);
    expect(h.stderr()).toContain("sandbox@hand-7.example:projects/acme/widget");
    expect(h.stderr()).toContain(`git -C ${project} remote set-url hand-7 sandbox@calm-lynx:projects/acme/widget`);
  });

  it("exits with the fetch status", async () => {
    const { home } = brainHome();
    const r = fakeRunner(0, 1);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
  });

  it("requires --project and an existing brain project", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: RUNNING }], r.run);
    expect(await runHands(["fetch", "#7"], h.io, h.deps)).toBe(1);
    expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain("not found");
    expect(h.requests).toEqual([]);
    expect(r.calls).toEqual([]);
  });
});

describe("console login user", () => {
  const MIFUNE = { ...RUNNING, loginUser: "mifune", sshUser: "mifune" };
  const MALFORMED = { ...RUNNING, loginUser: "Bad User", sshUser: "Bad User" };
  const INVALID = 'the console returned an invalid login user "Bad User"';
  const STORED = "sandbox@calm-lynx:projects/acme/widget";
  const EXPECTED = "mifune@calm-lynx:projects/acme/widget";

  it("runs exec as mifune with accept-new and the Tailscale host key alias", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: MIFUNE }], r.run);
    expect(await runHands(["exec", "#7", "--", "ls"], h.io, h.deps)).toBe(0);
    expect(r.calls[0].args).toEqual([...SSH_OPTIONS, "--", "mifune@calm-lynx", "ls"]);
  });

  it("runs exec as mifune at the console SSH host without an alias", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: { ...MIFUNE, alias: null } }], r.run);
    expect(await runHands(["exec", "#7", "--", "ls"], h.io, h.deps)).toBe(0);
    expect(r.calls[0].args).toEqual([...CONSOLE_SSH_OPTIONS, "--", "mifune@hand-7.example", "ls"]);
  });

  it("runs exec as sandbox for a node with only sshUser sandbox", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: { ...RUNNING, sshUser: "sandbox" } }], r.run);
    expect(await runHands(["exec", "#7", "--", "ls"], h.io, h.deps)).toBe(0);
    expect(r.calls[0].args).toEqual([...SSH_OPTIONS, "--", "sandbox@calm-lynx", "ls"]);
  });

  it("refuses fetch from a stored sandbox remote and prints the mifune set-url command", async () => {
    const { home, project } = brainHome();
    git(project, "remote", "add", "hand-7", STORED);
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: MIFUNE }], r.run);
    expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(r.calls.some((c) => c.args.includes("fetch"))).toBe(false);
    expect(h.stderr()).toContain(`git -C ${project} remote set-url hand-7 ${EXPECTED}`);
  });

  it("refuses an unmarked stored sandbox remote on create --project, prints the set-url command, and adds no mark", async () => {
    const { home, project } = brainHome();
    git(project, "remote", "add", "hand-7", STORED);
    const r = fakeRunner();
    const h = harness(home, [{ status: 202, body: { id: HAND_ID, status: "queued" } }, { status: 200, body: MIFUNE }], r.run);
    expect(await runHands(["create", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(git(project, "remote", "get-url", "hand-7")).toBe(STORED);
    expect(h.stderr()).toContain(
      `agro node create: remote hand-7 points at ${STORED}, not mifune@calm-lynx; run: git -C ${project} remote set-url hand-7 ${EXPECTED}; the hand exists: delete it with agro node destroy calm-lynx --provider console\n`,
    );
    expect(spawnSync("git", ["-C", project, "config", "--get", "remote.hand-7.agroHand"]).status).toBe(1);
    expect(r.calls.some((c) => c.cmd === "git" && (c.args.includes("set-url") || c.args.includes("push")))).toBe(false);
  });

  it("keeps a stored remote at another host on create --project", async () => {
    const { home, project } = brainHome();
    git(project, "remote", "add", "hand-7", "sandbox@other-host:projects/acme/widget");
    const r = fakeRunner();
    const h = harness(home, [{ status: 202, body: { id: HAND_ID, status: "queued" } }, { status: 200, body: MIFUNE }], r.run);
    expect(await runHands(["create", "--project", "acme/widget"], h.io, h.deps)).not.toBe(0);
    expect(git(project, "remote", "get-url", "hand-7")).toBe("sandbox@other-host:projects/acme/widget");
  });

  it("refuses exec on a malformed login user before any SSH call", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: MALFORMED }], r.run);
    expect(await runHands(["exec", "#7", "--", "ls"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node exec: hand #7: ${INVALID}\n`);
    expect(r.calls).toEqual([]);
  });

  it("runs exec on a proxy node as the proxy user whatever its login user is", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const proxied = { ...MALFORMED, sshHost: null, sshProxy: { host: "ssh.mifune.dev", port: 22, user: "otter" } };
    const h = harness(home, [{ status: 200, body: proxied }], r.run);
    expect(await runHands(["exec", "#7", "--", "ls"], h.io, h.deps)).toBe(0);
    expect(r.calls[0].args).toEqual([...CONSOLE_SSH_OPTIONS, "--", "otter@ssh.mifune.dev", "ls"]);
    expect(h.stderr()).toBe("");
  });

  it("escapes a control character of a malformed login user in the exec refusal", async () => {
    const { home } = brainHome(false);
    const r = fakeRunner(0);
    const h = harness(home, [{ status: 200, body: { ...RUNNING, loginUser: "x\u001b]0;pwn\u0007" } }], r.run);
    expect(await runHands(["exec", "#7", "--", "ls"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe('agro node exec: hand #7: the console returned an invalid login user "x\\u001b]0;pwn\\u0007"\n');
    expect(r.calls).toEqual([]);
  });

  it("refuses fetch on a malformed login user before any git call", async () => {
    const { home } = brainHome();
    const r = fakeRunner(0, 0);
    const h = harness(home, [{ status: 200, body: MALFORMED }], r.run);
    expect(await runHands(["fetch", "#7", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toBe(`agro node fetch: hand #7: ${INVALID}\n`);
    expect(r.calls).toEqual([]);
  });

  it("fails create --project on a malformed login user and touches no remote", async () => {
    const { home, project } = brainHome();
    const r = fakeRunner();
    const h = harness(home, [{ status: 202, body: { id: HAND_ID, status: "queued" } }, { status: 200, body: MALFORMED }], r.run);
    expect(await runHands(["create", "--project", "acme/widget"], h.io, h.deps)).toBe(1);
    expect(h.stderr()).toContain(
      `agro node create: hand calm-lynx: ${INVALID}; the hand exists: delete it with agro node destroy calm-lynx --provider console\n`,
    );
    expect(r.calls.filter((c) => c.cmd === "ssh")).toEqual([]);
    expect(git(project, "remote")).toBe("");
  });
});

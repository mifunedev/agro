import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:os")>();
  return { ...actual, userInfo: () => ({ ...actual.userInfo(), username: "sandbox", uid: 1000 }) };
});
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  runToolInstall,
  runToolList,
  runToolStatus,
  runToolUninstall,
  type ToolIO,
} from "../commands/tool.js";
import type { LifecycleRunner, RunResult } from "../lib/execution/runner.js";
import {
  TOOL_CATALOG,
  findTool,
  resolveToolUninstallArgv,
} from "../lib/tools/catalog.js";
import { defaultAgroConfig, agroConfigPath } from "../lib/agro-config.js";

const extraTools = vi.hoisted(() => [] as import("../lib/tools/catalog.js").ToolEntry[]);

vi.mock("../lib/tools/catalog.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/tools/catalog.js")>();
  const all = () => [...actual.TOOL_CATALOG, ...extraTools];
  return {
    ...actual,
    findTool: (id: string) => all().find((t) => t.id === id),
    toolIds: () => all().map((t) => t.id),
    installableToolIds: () => all().filter((t) => t.installArgv !== undefined).map((t) => t.id),
    hostCapableToolIds: () => all().filter((t) => t.hostCapable).map((t) => t.id),
    TOOL_CATALOG: new Proxy(actual.TOOL_CATALOG, {
      get: (_target, key) => {
        const list = all();
        const value = Reflect.get(list, key);
        return typeof value === "function" ? value.bind(list) : value;
      },
    }),
  };
});

vi.mock("../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const { parseToolArgs, printToolHelp } = await import("../cli.js");

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
  vi.restoreAllMocks();
});

function makeRepo(): string {
  const d = mkdtempSync(join(tmpdir(), "oh-tool-"));
  cleanups.push(d);
  mkdirSync(join(d, ".agro", "scripts"), { recursive: true });
  mkdirSync(join(d, ".devcontainer"), { recursive: true });
  writeFileSync(agroConfigPath(d), `${JSON.stringify(defaultAgroConfig("probe"), null, 2)}\n`);
  return d;
}

function emptyStateHome(): { dir: string; env: NodeJS.ProcessEnv } {
  const dir = mkdtempSync(join(tmpdir(), "oh-tool-home-"));
  cleanups.push(dir);
  return { dir, env: { ...process.env, AGRO_HOME: dir } };
}

function fakeHome(): { dir: string; homedir: () => string; prefix: string } {
  const dir = mkdtempSync(join(tmpdir(), "oh-tool-userhome-"));
  cleanups.push(dir);
  return { dir, homedir: () => dir, prefix: join(dir, ".local") };
}

function hostConfigFile(dir: string): string {
  return join(dir, "config.json");
}

function defaultRoot(home: { dir: string }): string {
  return join(home.dir, "workspaces", "harness");
}

function seedWorkspace(path: string): string {
  mkdirSync(join(path, ".git"), { recursive: true });
  return path;
}

interface RecordedCall {
  cmd: string;
  args: string[];
  env?: NodeJS.ProcessEnv;
  cwd?: string;
}

function makeRunner(
  reply: (cmd: string, args: string[]) => RunResult | undefined = () => undefined,
): { calls: RecordedCall[]; run: LifecycleRunner } {
  const calls: RecordedCall[] = [];
  const run: LifecycleRunner = (cmd, args, opts) => {
    calls.push({ cmd, args: [...args], ...(opts?.env ? { env: opts.env } : {}) });
    return reply(cmd, args) ?? { status: 0, stdout: "", stderr: "" };
  };
  return { calls, run };
}

function makeIo(confirmWith?: boolean): {
  io: ToolIO;
  out: string[];
  err: string[];
  asked: string[];
} {
  const out: string[] = [];
  const err: string[] = [];
  const asked: string[] = [];
  const io: ToolIO = { stdout: (s) => out.push(s), stderr: (s) => err.push(s) };
  if (confirmWith !== undefined) {
    io.confirm = async (q) => {
      asked.push(q);
      return confirmWith;
    };
  }
  return { io, out, err, asked };
}

const isInspect = (cmd: string, args: string[]): boolean =>
  cmd === "docker" && args[0] === "inspect";
const isExecOf = (cmd: string, args: string[], token: string): boolean =>
  cmd === "docker" && args[0] === "exec" && args.some((a) => a.includes(token));

const running: RunResult = { status: 0, stdout: "running\n", stderr: "" };
const exited: RunResult = { status: 0, stdout: "exited\n", stderr: "" };

function liveHost(extra: (cmd: string, args: string[]) => RunResult | undefined = () => undefined) {
  return makeRunner((cmd, args) => {
    const custom = extra(cmd, args);
    if (custom) return custom;
    if (isInspect(cmd, args)) return running;
    if (isExecOf(cmd, args, "command -v agent-browser")) {
      return { status: 1, stdout: "", stderr: "" };
    }
    return undefined;
  });
}

const isInstallCall = (c: RecordedCall): boolean =>
  c.cmd === "docker" && c.args[0] === "exec" && c.args.some((a) => a.includes("--with-deps"));

const configText = (root: string): string => readFileSync(agroConfigPath(root), "utf8");

describe("agro tool — argument parsing", () => {
  it("shows help with no args", () => {
    const r = parseToolArgs([]);
    expect(r.ok).toBe(true);
    expect(r.ok && r.args.help).toBe(true);
  });

  it("requires a name for install — there is no obvious default", () => {
    const r = parseToolArgs(["install"]);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.showHelp).toBe(true);
    expect(!r.ok && r.error).toBe("agro tool install: a tool name is required");
  });

  it("parses the flags", () => {
    const r = parseToolArgs(["install", "agent-browser", "--yes", "--json"]);
    expect(r.ok && r.args.yes).toBe(true);
    expect(r.ok && r.args.json).toBe(true);
    expect(parseToolArgs(["install", "x", "-y"]).ok).toBe(true);
  });

  it("rejects the retired persistence flags as unknown", () => {
    for (const flag of ["--persist" + "-only", "--no-" + "persist", "--" + "defaults"]) {
      const r = parseToolArgs(["install", "x", flag]);
      expect(r.ok, flag).toBe(false);
      expect(!r.ok && r.error, flag).toMatch(/unknown flag/);
    }
  });

  it("rejects unknown flags, subcommands, and stray arguments", () => {
    expect(parseToolArgs(["list", "--wat"]).ok).toBe(false);
    expect(parseToolArgs(["frobnicate"]).ok).toBe(false);
    expect(parseToolArgs(["list", "gh"]).ok).toBe(false);
    expect(parseToolArgs(["install", "gh", "extra"]).ok).toBe(false);
  });
});

describe("agro tool list / status", () => {
  it("lists every tool with its kind", async () => {
    const root = makeRepo();
    const { io, out } = makeIo();
    expect(await runToolList({ bin: "agro", cwd: root, run: liveHost().run }, io)).toBe(0);
    const text = out.join("");
    for (const id of ["agent-browser", "herdr", "cloudflared", "docker-cli", "gh", "tailscale"]) {
      expect(text, id).toContain(id);
    }
    expect(text).toMatch(/^TOOL\s+KIND\s+INSTALLED$/m);
    expect(text).not.toMatch(/ENABLED/);
    expect(text).toContain("baked-in");
    expect(text).toContain("installable");
  });

  it("reports a version for tools that declare a probe", async () => {
    const root = makeRepo();
    const { run } = liveHost((cmd, args) =>
      isExecOf(cmd, args, "--version")
        ? { status: 0, stdout: "gh version 2.63.2 (2026-01-01)\n", stderr: "" }
        : undefined,
    );
    const { io, out } = makeIo();
    await runToolStatus("gh", { bin: "agro", cwd: root, run, json: true }, io);
    const status = JSON.parse(out.join(""));
    expect(status.version).toContain("2.63.2");
    expect(status.docs).toBe(
      "https://github.com/mifunedev/agro/blob/main/docs/installation.md",
    );
  });

  it("reports null, not a guess, for a tool with no version probe", async () => {
    const root = makeRepo();
    const { io, out } = makeIo();
    await runToolStatus("herdr", { bin: "agro", cwd: root, run: liveHost().run, json: true }, io);
    expect(JSON.parse(out.join("")).version).toBeNull();
  });

  it("never asks an absent binary for its version", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost((cmd, args) =>
      isExecOf(cmd, args, "command -v gh") ? { status: 1, stdout: "", stderr: "" } : undefined,
    );
    const { io } = makeIo();
    await runToolStatus("gh", { bin: "agro", cwd: root, run }, io);
    expect(calls.some((c) => isExecOf(c.cmd, c.args, "gh --version"))).toBe(false);
  });

  it("execs nothing when the container is stopped", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner((cmd, args) => (isInspect(cmd, args) ? exited : undefined));
    const { io, out } = makeIo();
    expect(
      await runToolList(
        { bin: "agro", cwd: root, run, env: emptyStateHome().env, homedir: fakeHome().homedir },
        io,
      ),
    ).toBe(0);
    expect(calls.some((c) => c.args[0] === "exec")).toBe(false);
    expect(out.join("")).toContain(
      "INSTALLED is `?` — the sandbox is not running. Start it on the host with `agro restart <name>` " +
        "(or `docker start <name>`), or with `agro node resume <name>` for a hand.",
    );
    expect(out.join("")).not.toMatch(/agro sandbox\b/);
  });

  it("rejects an unknown tool with the known list", async () => {
    const root = makeRepo();
    const { io, err } = makeIo();
    expect(await runToolStatus("chromium", { bin: "agro", cwd: root, run: liveHost().run }, io)).toBe(1);
    expect(err.join("")).toContain("agent-browser");
  });
});

describe("agro tool install — the ~1 GB download gate", () => {
  it("fails closed when non-interactive without --yes", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost();
    const { io, err } = makeIo();
    expect(await runToolInstall("agent-browser", { bin: "agro", cwd: root, run }, io)).toBe(1);
    expect(calls.some(isInstallCall)).toBe(false);
    const text = err.join("");
    expect(text).toContain("~1 GB");
    expect(text).toContain("--yes");
  });

  it("fails and promises nothing when the download is declined", async () => {
    const root = makeRepo();
    const before = configText(root);
    const { calls, run } = liveHost();
    const { io, out } = makeIo(false);
    expect(await runToolInstall("agent-browser", { bin: "agro", cwd: root, run }, io)).toBe(1);
    expect(calls.some(isInstallCall)).toBe(false);
    expect(configText(root)).toBe(before);
    expect(out.join("")).not.toMatch(/agro\.json|next container start/);
  });

  it("asks before downloading, naming the size", async () => {
    const root = makeRepo();
    const { io, asked } = makeIo(true);
    await runToolInstall("agent-browser", { bin: "agro", cwd: root, run: liveHost().run }, io);
    expect(asked.join("")).toContain("~1 GB");
  });

  it("installs when the prompt is accepted", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost();
    const { io, out } = makeIo(true);
    expect(await runToolInstall("agent-browser", { bin: "agro", cwd: root, run }, io)).toBe(0);
    expect(calls.some(isInstallCall)).toBe(true);
    expect(out.join("")).toContain(
      "https://github.com/mifunedev/agro/blob/main/docs/installation.md",
    );
  });

  it("--yes bypasses the prompt entirely", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost();
    const { io, asked } = makeIo(false);
    expect(await runToolInstall("agent-browser", { bin: "agro", cwd: root, run, yes: true }, io)).toBe(0);
    expect(asked).toEqual([]);
    expect(calls.some(isInstallCall)).toBe(true);
  });

  it("does not ask when the tool is already installed", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost((cmd, args) =>
      isExecOf(cmd, args, "command -v agent-browser")
        ? { status: 0, stdout: "", stderr: "" }
        : undefined,
    );
    const { io, asked, out } = makeIo(true);
    expect(await runToolInstall("agent-browser", { bin: "agro", cwd: root, run }, io)).toBe(0);
    expect(asked).toEqual([]);
    expect(calls.some(isInstallCall)).toBe(false);
    expect(out.join("")).toContain("already installed");
  });

  it("rejects the retired microsandbox tool as unknown", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost();
    const { io, err } = makeIo(true);
    expect(await runToolInstall("microsandbox", { bin: "agro", cwd: root, run, yes: true }, io)).toBe(1);
    expect(err.join("")).toContain('unknown tool "microsandbox"');
    expect(calls.some(isInstallCall)).toBe(false);
  });
});

const HOST_INSTALLERS: ReadonlyArray<readonly [string, string]> = [
  ["agent-browser", "agent-browser-linux-"],
  ["herdr", "herdr-linux-"],
  ["cloudflared", "cloudflared-linux-"],
  ["gh", "cli/cli/releases/download/"],
  ["tailscale", "pkgs.tailscale.com/stable"],
  ["code-server", "coder/code-server/releases/download/"],
  ["ffmpeg", "eugeneware/ffmpeg-static/releases/download/"],
  ["aws", "awscli.amazonaws.com/"],
  ["gws", "googleworkspace/cli/releases/download/"],
];

function hostRunner(
  reply: (cmd: string, args: string[]) => RunResult | undefined = () => undefined,
  inspect: RunResult = exited,
): { calls: RecordedCall[]; run: LifecycleRunner } {
  const calls: RecordedCall[] = [];
  const run: LifecycleRunner = (cmd, args, opts) => {
    calls.push({
      cmd,
      args: [...args],
      ...(opts?.env ? { env: opts.env } : {}),
      ...(opts?.cwd !== undefined ? { cwd: opts.cwd } : {}),
    });
    if (isInspect(cmd, args)) return inspect;
    if (cmd === "git" && args[0] === "clone") {
      mkdirSync(join(args[2], ".git"), { recursive: true });
      writeFileSync(join(args[2], "README.md"), "agro\n");
      return { status: 0, stdout: "", stderr: "" };
    }
    return reply(cmd, args) ?? { status: 0, stdout: "", stderr: "" };
  };
  return { calls, run };
}

const absentOnHost = (binary: string) => (cmd: string, args: string[]): RunResult | undefined =>
  cmd === "bash" && args.join(" ").includes(`command -v ${binary} `)
    ? { status: 1, stdout: "", stderr: "" }
    : undefined;

const installerCalls = (calls: RecordedCall[]): RecordedCall[] =>
  calls.filter((c) => c.cmd === "bash" && c.args.some((a) => a.includes("NPM_USER_PREFIX")));

const hostCwds = (calls: RecordedCall[]): Array<string | undefined> => [
  ...new Set(calls.filter((c) => c.cmd !== "docker").map((c) => c.cwd)),
];

const hostText = (parts: string[]): string => parts.join("");

const readConfig = (dir: string): Record<string, unknown> =>
  JSON.parse(readFileSync(hostConfigFile(dir), "utf8")) as Record<string, unknown>;

const receiptsIn = (dir: string): Record<string, unknown> =>
  (readConfig(dir).hostTools ?? {}) as Record<string, unknown>;

function writeReceipt(dir: string, id: string, prefix: string, binary: string, workspaceRoot?: string): void {
  writeFileSync(
    hostConfigFile(dir),
    `${JSON.stringify(
      {
        version: 1,
        harnessRoot: dir,
        hostTools: {
          [id]: {
            prefix,
            binary,
            binPath: join(prefix, "bin"),
            installedAt: "2026-09-15T00:00:00.000Z",
            ...(workspaceRoot !== undefined ? { workspaceRoot } : {}),
          },
        },
      },
      null,
      2,
    )}\n`,
  );
}

const LINUX: NodeJS.Platform = "linux";

describe.each(["aws", "gws"])("agro tool %s integration", (id) => {
  it("appears in list and reports only the first version line", async () => {
    const root = makeRepo();
    const { run } = liveHost((cmd, args) => isExecOf(cmd, args, "--version") ? { status: 0, stdout: `${id} pinned\nDisclaimer\n`, stderr: "" } : undefined);
    const list = makeIo();
    expect(await runToolList({ bin: "agro", cwd: root, run, json: true }, list.io)).toBe(0);
    expect(JSON.parse(list.out.join("")).some((row: { id: string }) => row.id === id)).toBe(true);
    const status = makeIo();
    expect(await runToolStatus(id, { bin: "agro", cwd: root, run, json: true }, status.io)).toBe(0);
    expect(JSON.parse(status.out.join("")).version).toBe(`${id} pinned`);
  });

  it.each([0, 7])("records a host receipt only on installer success (exit %s)", async (exit) => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner((cmd, args) => {
      if (cmd === "bash" && args.join(" ").includes("NPM_USER_PREFIX")) return { status: exit, stdout: "", stderr: "" };
      return absentOnHost(id)(cmd, args);
    });
    const opts = { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false, host: true, platform: LINUX };
    expect(await runToolInstall(id, opts, makeIo().io)).toBe(exit);
    expect(installerCalls(calls)).toHaveLength(1);
    if (exit === 0) expect(receiptsIn(home.dir)[id]).toMatchObject({ prefix: user.prefix, binary: id });
    else expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it.each([false, true])("honors the sandbox repeat-install marker (%s)", async (marker) => {
    const root = makeRepo();
    const { calls, run } = liveHost((cmd, args) => {
      if (isExecOf(cmd, args, `${id}.installed`) && args.includes("test")) return { status: marker ? 0 : 1, stdout: "", stderr: "" };
      return undefined;
    });
    expect(await runToolInstall(id, { bin: "agro", cwd: root, run }, makeIo().io)).toBe(0);
    const installs = calls.filter((c) => c.args.some((a) => a.includes("NPM_USER_PREFIX")));
    expect(installs).toHaveLength(marker ? 0 : 1);
  });

  it("propagates sandbox install failure without writing a marker", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost((cmd, args) => {
      if (isExecOf(cmd, args, `command -v ${id}`)) return { status: 1, stdout: "", stderr: "" };
      if (isExecOf(cmd, args, "NPM_USER_PREFIX")) return { status: 6, stdout: "", stderr: "" };
      return undefined;
    });
    expect(await runToolInstall(id, { bin: "agro", cwd: root, run }, makeIo().io)).toBe(6);
    expect(calls.some((c) => c.args.some((a) => a.includes(`${id}.installed`)) && c.args.some((a) => a.includes("mkdir -p")))).toBe(false);
  });

  it("refuses host removal without a receipt", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const { calls, run } = hostRunner();
    expect(await runToolUninstall(id, { bin: "agro", cwd: root, run, env: home.env, homedir: fakeHome().homedir }, makeIo().io)).toBe(1);
    expect(calls.some((c) => c.cmd === "rm")).toBe(false);
  });

  it("does not repeat a present host install", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const { calls, run } = hostRunner();
    expect(await runToolInstall(id, { bin: "agro", cwd: root, run, env: home.env, homedir: fakeHome().homedir, host: true, platform: LINUX }, makeIo().io)).toBe(0);
    expect(installerCalls(calls)).toEqual([]);
  });

  it("removes the receipt-owned paths and clears its receipt", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, id, user.prefix, id);
    const { calls, run } = hostRunner();
    expect(await runToolUninstall(id, { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir }, makeIo().io)).toBe(0);
    expect(calls.find((c) => c.cmd === "rm")?.args).toEqual(resolveToolUninstallArgv(findTool(id)!, user.prefix)!.slice(1));
    expect(receiptsIn(home.dir)).toEqual({});
  });
});

describe("agro tool install on the host", () => {
  it.each(HOST_INSTALLERS)(
    "%s: installs into the user's ~/.local from the home directory",
    async (id, fingerprint) => {
      const repo = makeRepo();
      const home = emptyStateHome();
      const user = fakeHome();
      const { calls, run } = hostRunner(absentOnHost(findTool(id)!.binary));
      const { io, out } = makeIo();

      expect(
        await runToolInstall(
          id,
          {
            bin: "agro",
            cwd: repo,
            run,
            env: { ...home.env, PATH: "/usr/bin" },
            homedir: user.homedir,
            interactive: false,
            host: true,
            platform: LINUX,
            yes: true,
          },
          io,
        ),
      ).toBe(0);

      expect(calls.filter((c) => c.cmd === "git")).toHaveLength(0);
      const install = installerCalls(calls).find((c) => c.args.join(" ").includes(fingerprint));
      expect(install, `${id} installer`).toBeDefined();
      expect(install!.env?.NPM_USER_PREFIX).toBe(user.prefix);
      expect(install!.args.join(" ")).not.toContain("/home/sandbox");

      const rendered = hostText(out);
      expect(rendered).toContain(`${id}: installed at ${user.prefix}`);
      expect(rendered).toContain("Add this line to your shell profile:");
      expect(rendered).not.toContain("from the AGRO workspace");
      expect(hostCwds(calls)).toEqual([user.dir]);
    },
  );

  it("installs herdr with --host, no workspace and no git checkout, exit 0", async () => {
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner(absentOnHost("herdr"));
    const { io, out, err } = makeIo();

    const code = await runToolInstall(
      "herdr",
      {
        bin: "agro",
        cwd: makeRepo(),
        run,
        env: { ...home.env, PATH: "/usr/bin" },
        homedir: user.homedir,
        interactive: false,
        host: true,
        platform: LINUX,
      },
      io,
    );

    expect(hostText(err)).toBe("");
    expect(code).toBe(0);
    expect(installerCalls(calls)).toHaveLength(1);
    expect(calls.some((c) => c.cmd === "git")).toBe(false);
    expect(hostCwds(calls)).toEqual([user.dir]);
    expect(hostText(out)).not.toMatch(/workspace|harness root/i);
    expect(hostText(out)).toContain("Add this line to your shell profile:");
  });

  it("outside every AGRO-equipped repo, installs and uninstalls on the host while the default container runs", async () => {
    const home = emptyStateHome();
    const user = fakeHome();
    const opts = { bin: "agro", cwd: fakeHome().dir, env: home.env, homedir: user.homedir, interactive: false };

    const installed = hostRunner(absentOnHost("herdr"), running);
    expect(
      await runToolInstall("herdr", { ...opts, run: installed.run, host: true, platform: LINUX }, makeIo().io),
    ).toBe(0);
    expect(installed.calls.filter((c) => c.cmd === "docker")).toEqual([]);
    expect(installerCalls(installed.calls).map((c) => c.env?.NPM_USER_PREFIX)).toEqual([user.prefix]);
    expect(hostCwds(installed.calls)).toEqual([user.dir]);
    expect(receiptsIn(home.dir).herdr).toMatchObject({ prefix: user.prefix, binary: "herdr" });

    const removed = hostRunner(() => undefined, running);
    expect(await runToolUninstall("herdr", { ...opts, run: removed.run }, makeIo().io)).toBe(0);
    expect(removed.calls.filter((c) => c.cmd === "docker")).toEqual([]);
    expect(removed.calls.find((c) => c.cmd === "rm")?.args).toEqual(["-rf", join(user.prefix, "bin", "herdr")]);
    expect(hostCwds(removed.calls)).toEqual([user.dir]);
    expect(receiptsIn(home.dir)).toEqual({});
  });

  it.each(["herdr", "gh"])(
    "outside every AGRO-equipped repo, refuses a non-interactive %s install without --host",
    async (id) => {
      const home = emptyStateHome();
      const { calls, run } = hostRunner(absentOnHost(id), running);
      const { io, err } = makeIo();
      const opts = { bin: "agro", cwd: fakeHome().dir, run, env: home.env, homedir: fakeHome().homedir, interactive: false, platform: LINUX };
      expect(await runToolInstall(id, opts, io)).toBe(1);
      expect(hostText(err)).toBe(
        "agro tool: no AGRO project is in this directory or above it.\n" +
          "To use a sandbox, re-run this command from its project directory.\n" +
          `Or install on the host with \`agro tool install ${id} --host\`.\n`,
      );
      expect(calls).toEqual([]);
      expect(existsSync(hostConfigFile(home.dir))).toBe(false);
    },
  );

  it("outside every AGRO-equipped repo, states the reason in the consent question", async () => {
    const { calls, run } = hostRunner(absentOnHost("herdr"), running);
    const asked: string[] = [];
    const { io } = makeIo();
    io.ask = async (q) => {
      asked.push(q);
      return "n";
    };
    const opts = { bin: "agro", cwd: fakeHome().dir, run, env: emptyStateHome().env, homedir: fakeHome().homedir, interactive: true, platform: LINUX };
    expect(await runToolInstall("herdr", opts, io)).toBe(1);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("No AGRO project is in this directory or above it. Install Herdr on the host?");
    expect(calls).toEqual([]);
  });

  it("outside every AGRO-equipped repo, keeps the project requirement inside the sandbox", async () => {
    const { calls, run } = makeRunner();
    const opts = { bin: "agro", cwd: fakeHome().dir, run, env: { AGRO_EXECUTION_TARGET: "local" } };
    await expect(runToolInstall("herdr", opts, makeIo().io)).rejects.toThrow("not an AGRO-equipped repo");
    await expect(runToolUninstall("herdr", opts, makeIo().io)).rejects.toThrow("not an AGRO-equipped repo");
    expect(calls).toEqual([]);
  });

  it("names the Chrome download before a non-interactive agent-browser host install", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner(absentOnHost("agent-browser"));
    const { io, err } = makeIo();

    expect(
      await runToolInstall(
        "agent-browser",
        {
          bin: "agro",
          cwd: repo,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          host: true,
          platform: LINUX,
        },
        io,
      ),
    ).toBe(1);
    expect(installerCalls(calls)).toHaveLength(0);
    expect(hostText(err)).toContain("agent-browser downloads ~400 MB");
    expect(hostText(err)).toContain("--yes");
  });

  it("records a receipt under hostTools, keeping harnesses separate", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { run } = hostRunner(absentOnHost("herdr"));

    expect(
      await runToolInstall(
        "herdr",
        {
          bin: "agro",
          cwd: repo,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          host: true,
          platform: LINUX,
        },
        makeIo().io,
      ),
    ).toBe(0);

    const config = readConfig(home.dir);
    expect(config).not.toHaveProperty("harnessRoot");
    expect(config.hostHarnesses).toBeUndefined();
    const receipt = (config.hostTools as Record<string, Record<string, unknown>>).herdr;
    expect(receipt.prefix).toBe(user.prefix);
    expect(receipt.binary).toBe("herdr");
    expect(receipt.binPath).toBe(join(user.prefix, "bin"));
    expect(typeof receipt.installedAt).toBe("string");
    expect(Object.keys(receipt).sort()).toEqual(["binPath", "binary", "installedAt", "prefix"]);
  });

  it("keeps a recorded harnessRoot and neither uses nor prints it", async () => {
    const home = emptyStateHome();
    const user = fakeHome();
    writeFileSync(hostConfigFile(home.dir), JSON.stringify({ version: 1, harnessRoot: "/srv/gone" }));
    const { calls, run } = hostRunner(absentOnHost("herdr"));
    const { io, out } = makeIo();
    const opts = { bin: "agro", cwd: makeRepo(), run, env: home.env, homedir: user.homedir, interactive: false, host: true, platform: LINUX };
    expect(await runToolInstall("herdr", opts, io)).toBe(0);
    expect(readConfig(home.dir).harnessRoot).toBe("/srv/gone");
    expect(Object.keys(receiptsIn(home.dir))).toEqual(["herdr"]);
    expect(hostText(out)).not.toContain("/srv/gone");
    expect(hostCwds(calls)).toEqual([user.dir]);
  });

  it.each(["{not json", JSON.stringify({ version: 1, harnessRoot: "relative" })])(
    "reports an invalid host config before any install: %s",
    async (body) => {
      const home = emptyStateHome();
      writeFileSync(hostConfigFile(home.dir), body);
      const { calls, run } = hostRunner(absentOnHost("herdr"));
      const { io, err } = makeIo();
      const opts = { bin: "agro", cwd: makeRepo(), run, env: home.env, homedir: fakeHome().homedir, interactive: false, host: true, platform: LINUX };
      expect(await runToolInstall("herdr", opts, io)).toBe(1);
      expect(hostText(err)).toMatch(/^agro tool: config\.json/);
      expect(calls.every((c) => c.cmd === "docker")).toBe(true);
      expect(readFileSync(hostConfigFile(home.dir), "utf8")).toBe(body);
    },
  );

  it("writes no receipt when the installer fails", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { run } = hostRunner((cmd, args) => {
      if (cmd === "bash" && args.join(" ").includes("NPM_USER_PREFIX")) {
        return { status: 7, stdout: "", stderr: "network unreachable" };
      }
      return absentOnHost("herdr")(cmd, args);
    });
    const { io, err, out } = makeIo();

    expect(
      await runToolInstall(
        "herdr",
        {
          bin: "agro",
          cwd: repo,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          host: true,
          platform: LINUX,
        },
        io,
      ),
    ).toBe(7);
    expect(hostText(err)).toContain("agro tool: installing herdr failed (exit 7).");
    expect(hostText(out)).not.toContain("from the AGRO workspace");
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("keeps the original refusal for a non-interactive run without --host", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner();
    const { io, err } = makeIo();

    expect(
      await runToolInstall(
        "herdr",
        {
          bin: "agro",
          cwd: repo,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          platform: LINUX,
        },
        io,
      ),
    ).toBe(1);
    expect(hostText(err)).toBe(
      "agro tool: the sandbox is not running (stopped).\n" +
        "Start it on the host with `agro restart <name>` (or `docker start <name>`), " +
        "or with `agro node resume <name>` for a hand, then re-run this command.\n" +
        "Or install on the host with `agro tool install herdr --host`.\n",
    );
    expect(calls.every((c) => c.cmd === "docker")).toBe(true);
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("asks for consent only, then installs on yes", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner(absentOnHost("herdr"));
    const asked: string[] = [];
    const { io } = makeIo();
    io.ask = async (q) => {
      asked.push(q);
      return "y";
    };

    expect(
      await runToolInstall(
        "herdr",
        {
          bin: "agro",
          cwd: repo,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: true,
          platform: LINUX,
        },
        io,
      ),
    ).toBe(0);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("Install Herdr on the host?");
    expect(asked.some((q) => q.startsWith("Harness root"))).toBe(false);
    expect(installerCalls(calls)).toHaveLength(1);
  });

  it("installs nothing when the operator answers no", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner(absentOnHost("herdr"));
    const { io } = makeIo();
    io.ask = async () => "n";

    expect(
      await runToolInstall(
        "herdr",
        {
          bin: "agro",
          cwd: repo,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: true,
          platform: LINUX,
        },
        io,
      ),
    ).toBe(1);
    expect(calls.every((c) => c.cmd === "docker")).toBe(true);
  });

  it("reports an existing host install without spawning an installer", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner();
    const { io, out } = makeIo();

    expect(
      await runToolInstall(
        "herdr",
        {
          bin: "agro",
          cwd: repo,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          host: true,
          platform: LINUX,
        },
        io,
      ),
    ).toBe(0);
    expect(hostText(out)).toContain("herdr: already installed (herdr)");
    expect(installerCalls(calls)).toEqual([]);
    expect(hostCwds(calls)).toEqual([user.dir]);
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });
});

describe("agro tool install tailscale — starts the daemon", () => {
  const START = "scripts/tailscaled.sh";
  const isStart = (c: RecordedCall): boolean => c.args.includes(START);
  const sandboxStart = (c: RecordedCall): boolean =>
    isStart(c) && c.cmd === "docker" && c.args[0] === "exec" &&
    c.args[c.args.indexOf("-u") + 1] === "sandbox" &&
    c.args[c.args.indexOf("bash") + 1] === "-lc" &&
    c.args.includes("/home/sandbox/harness/.agro");
  const isSandboxInstall = (c: RecordedCall): boolean =>
    c.cmd === "docker" && c.args[0] === "exec" && c.args.some((a) => a.includes("pkgs.tailscale.com"));

  it("runs the start script as the sandbox user after a fresh sandbox install", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost((cmd, args) =>
      isExecOf(cmd, args, "command -v tailscale") ? { status: 1, stdout: "", stderr: "" } : undefined,
    );
    expect(await runToolInstall("tailscale", { bin: "agro", cwd: root, run, yes: true }, makeIo().io)).toBe(0);
    const install = calls.findIndex(isSandboxInstall);
    const start = calls.findIndex(sandboxStart);
    expect(install).toBeGreaterThanOrEqual(0);
    expect(start).toBeGreaterThan(install);
    expect(calls.filter(isStart)).toHaveLength(1);
  });

  it("reruns the install script, then the start script once, when the sandbox reports already installed", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost();
    const { io, out } = makeIo();
    expect(await runToolInstall("tailscale", { bin: "agro", cwd: root, run }, io)).toBe(0);
    expect(out.join("")).not.toContain("tailscale: already installed");
    const install = calls.findIndex(isSandboxInstall);
    expect(install).toBeGreaterThanOrEqual(0);
    expect(calls.filter(isSandboxInstall)).toHaveLength(1);
    expect(calls.findIndex(sandboxStart)).toBeGreaterThan(install);
    expect(calls.filter(sandboxStart)).toHaveLength(1);
  });

  it("reruns the installer on the host when a tailscale receipt exists", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "tailscale", user.prefix, "tailscale");
    const { calls, run } = hostRunner();
    const { io, out } = makeIo();
    const opts = { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false, host: true, platform: LINUX };
    expect(await runToolInstall("tailscale", opts, io)).toBe(0);
    expect(hostText(out)).not.toContain("already installed");
    expect(installerCalls(calls)).toHaveLength(1);
    expect(installerCalls(calls)[0].args.join(" ")).toContain("pkgs.tailscale.com/stable");
  });

  it("keeps the already-installed short-circuit for a tailscale outside the prefix with no receipt", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner();
    const { io, out } = makeIo();
    const opts = { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false, host: true, platform: LINUX };
    expect(await runToolInstall("tailscale", opts, io)).toBe(0);
    expect(hostText(out)).toContain("tailscale: already installed (tailscale)");
    expect(installerCalls(calls)).toEqual([]);
  });

  it("reruns the installer on the host for a tailscale in the prefix with no receipt", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    mkdirSync(join(user.prefix, "bin"), { recursive: true });
    writeFileSync(join(user.prefix, "bin", "tailscale"), "");
    const { calls, run } = hostRunner();
    const opts = { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false, host: true, platform: LINUX };
    expect(await runToolInstall("tailscale", opts, makeIo().io)).toBe(0);
    expect(installerCalls(calls)).toHaveLength(1);
  });

  it("keeps the already-installed short-circuit on the host for another tool with a receipt", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "herdr", user.prefix, "herdr");
    const { calls, run } = hostRunner();
    const { io, out } = makeIo();
    const opts = { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false, host: true, platform: LINUX };
    expect(await runToolInstall("herdr", opts, io)).toBe(0);
    expect(hostText(out)).toContain("herdr: already installed (herdr)");
    expect(installerCalls(calls)).toEqual([]);
  });

  it("installs only the binaries on the host and starts no daemon", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner(absentOnHost("tailscale"));
    const opts = { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false, host: true, platform: LINUX, yes: true };
    expect(await runToolInstall("tailscale", opts, makeIo().io)).toBe(0);
    expect(installerCalls(calls)).toHaveLength(1);
    expect(calls.some((c) => c.args.some((a) => a.includes("tailscaled.sh")))).toBe(false);
  });

  it("skips the start with a notice when the control directory has no start script", async () => {
    const root = makeRepo();
    const isProbe = (cmd: string, args: string[]): boolean =>
      isExecOf(cmd, args, "/home/sandbox/harness/.agro/scripts/tailscaled.sh") && args.includes("test");
    const { calls, run } = liveHost((cmd, args) => (isProbe(cmd, args) ? { status: 1, stdout: "", stderr: "" } : undefined));
    const { io, out, err } = makeIo();
    expect(await runToolInstall("tailscale", { bin: "agro", cwd: root, run }, io)).toBe(0);
    expect(calls.some((c) => isProbe(c.cmd, c.args) && c.args[c.args.indexOf("-u") + 1] === "sandbox")).toBe(true);
    expect(calls.some(isStart)).toBe(false);
    expect(out.join("") + err.join("")).toContain("scripts/tailscaled.sh not found");
  });

  it("exits with the start script's code and names it when the script fails", async () => {
    const root = makeRepo();
    const { run } = liveHost((cmd, args) => (args.includes(START) ? { status: 5, stdout: "", stderr: "" } : undefined));
    const { io, err } = makeIo();
    expect(await runToolInstall("tailscale", { bin: "agro", cwd: root, run }, io)).toBe(5);
    expect(err.join("")).toContain("exit 5");
  });

  it("runs no start script for a tool that declares none", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost();
    expect(await runToolInstall("agent-browser", { bin: "agro", cwd: root, run, yes: true }, makeIo().io)).toBe(0);
    expect(calls.some(isStart)).toBe(false);
  });
});

describe("agro tool uninstall", () => {
  it("removes from the sandbox prefix as the sandbox user, reading no receipt", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = makeRunner((cmd, args) => (isInspect(cmd, args) ? running : undefined));
    const { io, out } = makeIo();

    expect(
      await runToolUninstall(
        "herdr",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(0);
    const removal = calls.find((c) => c.args.includes("-rf"))!;
    expect(removal.args.slice(-3)).toEqual(["rm", "-rf", "/home/sandbox/.local/bin/herdr"]);
    expect(removal.args.join(" ")).toContain("-u sandbox");
    expect(hostText(out)).toContain("herdr: removed from /home/sandbox/.local");
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("removes from the receipt's prefix on the host and clears the receipt", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "herdr", user.prefix, "herdr");
    const { calls, run } = hostRunner();
    const { io, out } = makeIo();

    expect(
      await runToolUninstall(
        "herdr",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(0);
    const removal = calls.find((c) => c.cmd === "rm")!;
    expect(removal.args).toEqual(["-rf", join(user.prefix, "bin", "herdr")]);
    expect(hostText(out)).toContain(`herdr: removed from ${user.prefix}`);
    expect(hostText(out)).toContain("herdr: cleared the host install record");
    expect(receiptsIn(home.dir)).toEqual({});
  });

  it("removes a tool whose old receipt names a workspace that does not exist", async () => {
    const home = emptyStateHome();
    const user = fakeHome();
    const gone = join(home.dir, "gone");
    writeReceipt(home.dir, "herdr", user.prefix, "herdr", gone);
    expect(existsSync(gone)).toBe(false);
    const { calls, run } = hostRunner();
    const opts = { bin: "agro", cwd: makeRepo(), run, env: home.env, homedir: user.homedir, interactive: false };
    expect(await runToolUninstall("herdr", opts, makeIo().io)).toBe(0);
    expect(calls.find((c) => c.cmd === "rm")?.args).toEqual(["-rf", join(user.prefix, "bin", "herdr")]);
    expect(hostCwds(calls)).toEqual([user.dir]);
    expect(receiptsIn(home.dir)).toEqual({});
    expect(readConfig(home.dir).harnessRoot).toBe(home.dir);
  });

  it("removes agent-browser and its downloaded browsers from the host", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "agent-browser", user.prefix, "agent-browser");
    const { calls, run } = hostRunner();

    expect(
      await runToolUninstall(
        "agent-browser",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false },
        makeIo().io,
      ),
    ).toBe(0);
    const removal = calls.find((c) => c.cmd === "bash" && c.args[0] === "-c")!;
    expect(removal.args[1]).toBe(
      `rm -rf "${join(user.prefix, "bin", "agent-browser")}" "$HOME/.agent-browser/browsers"`,
    );
    expect(receiptsIn(home.dir)).toEqual({});
  });

  it("uses the recorded prefix even when it differs from the current ~/.local", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const oldHome = mkdtempSync(join(tmpdir(), "oh-tool-oldhome-"));
    cleanups.push(oldHome);
    const recordedPrefix = join(oldHome, ".local");
    writeReceipt(home.dir, "herdr", recordedPrefix, "herdr");
    const { calls, run } = hostRunner();

    expect(
      await runToolUninstall(
        "herdr",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false },
        makeIo().io,
      ),
    ).toBe(0);
    const removal = calls.find((c) => c.cmd === "rm")!;
    expect(removal.args).toContain(join(recordedPrefix, "bin", "herdr"));
    expect(removal.args.some((a) => a.includes(user.dir))).toBe(false);
  });

  it("refuses on the host with no recorded install and names --force", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner();
    const { io, err } = makeIo();

    expect(
      await runToolUninstall(
        "herdr",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(1);
    expect(hostText(err)).toContain("agro tool: no record of installing herdr on this host.");
    expect(hostText(err)).toContain("Removing it could delete a tool you installed yourself.");
    expect(hostText(err)).toContain(`Re-run with \`--force\` to remove it from ${user.prefix}.`);
    expect(calls.every((c) => c.cmd === "docker")).toBe(true);
  });

  it("removes from ~/.local with --force and no recorded install", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner();
    const { io, out } = makeIo();

    expect(
      await runToolUninstall(
        "herdr",
        {
          bin: "agro",
          cwd: repo,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          force: true,
        },
        io,
      ),
    ).toBe(0);
    expect(calls.find((c) => c.cmd === "rm")!.args).toContain(join(user.prefix, "bin", "herdr"));
    expect(hostText(out)).toContain(`herdr: removed from ${user.prefix}`);
  });

  it("keeps the receipt when the removal exits non-zero", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "herdr", user.prefix, "herdr");
    const { run } = hostRunner((cmd) =>
      cmd === "rm" ? { status: 9, stdout: "", stderr: "EACCES" } : undefined,
    );
    const { io, err } = makeIo();

    expect(
      await runToolUninstall(
        "herdr",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(9);
    expect(hostText(err)).toContain("agro tool: removing herdr failed (exit 9).");
    expect(Object.keys(receiptsIn(home.dir))).toEqual(["herdr"]);
  });

  it("reports an absent binary, removes nothing, and clears a stale receipt", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "herdr", user.prefix, "herdr");
    const { calls, run } = hostRunner(absentOnHost("herdr"));
    const { io, out } = makeIo();

    expect(
      await runToolUninstall(
        "herdr",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(0);
    expect(hostText(out)).toContain("herdr: not installed (herdr)");
    expect(calls.some((c) => c.cmd === "rm")).toBe(false);
    expect(receiptsIn(home.dir)).toEqual({});
  });

  it("docker-cli: is uninstallable in the sandbox and on the host alike", async () => {
    const repo = makeRepo();
    for (const inspect of [running, exited]) {
      const { calls, run } = hostRunner(() => undefined, inspect);
      const { io, err } = makeIo();
      expect(
        await runToolUninstall(
          "docker-cli",
          {
            bin: "agro",
            cwd: repo,
            run,
            env: emptyStateHome().env,
            homedir: fakeHome().homedir,
            interactive: false,
          },
          io,
        ),
      ).toBe(1);
      expect(hostText(err)).toContain("agro tool: docker-cli cannot be removed by this command.");
      expect(hostText(err)).toContain("base image");
      expect(calls).toEqual([]);
    }
  });

  it("gh: refuses removal inside the sandbox and runs nothing", async () => {
    const repo = makeRepo();
    const { calls, run } = hostRunner();
    const { io, err } = makeIo();
    expect(
      await runToolUninstall(
        "gh",
        {
          bin: "agro",
          cwd: repo,
          run,
          env: { ...emptyStateHome().env, AGRO_EXECUTION_TARGET: "local" },
          homedir: fakeHome().homedir,
          interactive: false,
          force: true,
        },
        io,
      ),
    ).toBe(1);
    expect(hostText(err)).toContain("agro tool: gh cannot be removed by this command.");
    expect(hostText(err)).toContain("sandbox image");
    expect(calls).toEqual([]);
  });

  it("gh: removes only the host binary while the sandbox runs and runs nothing in the container", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "gh", user.prefix, "gh");
    const { calls, run } = hostRunner(() => undefined, running);
    expect(
      await runToolUninstall(
        "gh",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false },
        makeIo().io,
      ),
    ).toBe(0);
    expect(calls.filter((c) => c.cmd === "rm").map((c) => c.args)).toEqual([["-f", join(user.prefix, "bin", "gh")]]);
    expect(calls.some((c) => c.cmd === "docker")).toBe(false);
    expect(receiptsIn(home.dir)).toEqual({});
  });

  it("gh: refuses removal without a host receipt while the sandbox runs", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const { calls, run } = hostRunner(() => undefined, running);
    const { io, err } = makeIo();
    expect(
      await runToolUninstall(
        "gh",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: fakeHome().homedir, interactive: false },
        io,
      ),
    ).toBe(1);
    expect(hostText(err)).toContain("agro tool: no record of installing gh on this host.");
    expect(hostText(err)).toContain("--force");
    expect(hostText(err)).not.toContain("cannot be removed by this command");
    expect(calls.some((c) => c.cmd === "docker")).toBe(false);
    expect(calls.some((c) => c.cmd === "rm")).toBe(false);
  });

  it("gh: removes only the recorded binary from the host and drops its receipt", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "gh", user.prefix, "gh");
    const { calls, run } = hostRunner();
    expect(
      await runToolUninstall(
        "gh",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir, interactive: false },
        makeIo().io,
      ),
    ).toBe(0);
    const removals = calls.filter((c) => c.cmd === "rm");
    expect(removals.map((c) => c.args)).toEqual([["-f", join(user.prefix, "bin", "gh")]]);
    expect(receiptsIn(home.dir)).toEqual({});
  });

  it("gh: refuses host removal without a receipt", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const { calls, run } = hostRunner();
    const { io, err } = makeIo();
    expect(
      await runToolUninstall(
        "gh",
        { bin: "agro", cwd: repo, run, env: home.env, homedir: fakeHome().homedir, interactive: false },
        io,
      ),
    ).toBe(1);
    expect(hostText(err)).toContain("agro tool: no record of installing gh on this host.");
    expect(calls.some((c) => c.cmd === "rm")).toBe(false);
  });

  it("rejects an unknown tool", async () => {
    const repo = makeRepo();
    const { calls, run } = hostRunner();
    const { io, err } = makeIo();
    expect(await runToolUninstall("chromium", { bin: "agro", cwd: repo, run }, io)).toBe(1);
    expect(hostText(err)).toContain("agent-browser");
    expect(calls).toEqual([]);
  });
});

describe("tool location reporting", () => {
  it("labels every row sandbox when the sandbox is reachable", async () => {
    const repo = makeRepo();
    const { io, out } = makeIo();
    await runToolList(
      {
        bin: "agro",
        cwd: repo,
        run: liveHost().run,
        json: true,
        env: emptyStateHome().env,
        homedir: fakeHome().homedir,
      },
      io,
    );
    for (const row of JSON.parse(out.join(""))) expect(row.location).toBe("sandbox");
  });

  it("labels every row unknown when neither the sandbox nor a host workspace exists", async () => {
    const repo = makeRepo();
    const { run } = hostRunner();
    const { io, out } = makeIo();
    await runToolList(
      {
        bin: "agro",
        cwd: repo,
        run,
        json: true,
        env: emptyStateHome().env,
        homedir: fakeHome().homedir,
      },
      io,
    );
    for (const row of JSON.parse(out.join(""))) {
      expect(row.location).toBe("unknown");
      expect(row.installed).toBeNull();
    }
  });

  it("probes a host that has only a root-level tool receipt", async () => {
    const home = emptyStateHome();
    const user = fakeHome();
    const { run } = hostRunner(absentOnHost("herdr"));
    const opts = { bin: "agro", cwd: makeRepo(), run, json: true, env: home.env, homedir: user.homedir };
    const installedById = async () => {
      const { io, out } = makeIo();
      expect(await runToolList(opts, io)).toBe(0);
      const rows = JSON.parse(hostText(out)) as Array<{ id: string; installed: boolean | null; location: string }>;
      return new Map(rows.map((row) => [row.id, [row.location, row.installed]]));
    };
    const writeTools = (hostTools: Record<string, unknown>) =>
      writeFileSync(hostConfigFile(home.dir), JSON.stringify({ version: 1, hostTools }));

    writeTools({ "docker-engine": { scope: "root", binary: "docker", installedAt: "2026-09-26T00:00:00.000Z" } });
    expect(existsSync(user.prefix)).toBe(false);
    const rows = await installedById();
    expect(rows.get("docker-engine")).toEqual(["host", true]);
    expect(rows.get("herdr")).toEqual(["host", false]);

    writeTools({});
    expect((await installedById()).get("docker-engine")).toEqual(["unknown", null]);
    writeTools({ "docker-engine": { scope: "bad" } });
    expect((await installedById()).get("docker-engine")).toEqual(["unknown", null]);
  });

  it("probes the host prefix and names it in the footnote", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    mkdirSync(join(defaultRoot(home), ".git"), { recursive: true });
    const { calls, run } = hostRunner();
    const { io, out } = makeIo();

    const opts = { bin: "agro", cwd: repo, run, env: home.env, homedir: user.homedir };
    await runToolStatus("herdr", opts, io);
    expect(hostText(out)).toContain(`INSTALLED reports the host prefix ${user.prefix}`);
    expect(calls.some((c) => c.cmd === "git")).toBe(false);

    const json = makeIo();
    await runToolStatus("herdr", { ...opts, json: true }, json.io);
    const parsed = JSON.parse(json.out.join("")) as Record<string, unknown>;
    expect(parsed.location).toBe("host");
    expect(parsed.installed).toBe(true);
    expect(parsed.hostCapable).toBe(true);
  });

  it("carries hostCapable on every row", async () => {
    const repo = makeRepo();
    const { io, out } = makeIo();
    await runToolList(
      {
        bin: "agro",
        cwd: repo,
        run: liveHost().run,
        json: true,
        env: emptyStateHome().env,
        homedir: fakeHome().homedir,
      },
      io,
    );
    const rows = JSON.parse(out.join("")) as Array<Record<string, unknown>>;
    expect(rows.filter((r) => r.hostCapable === true).map((r) => r.id)).toEqual([
      ...HOST_INSTALLERS.slice(0, -2).map(([id]) => id),
      "docker-engine",
      "desktop",
      "aws",
      "gws",
    ]);
  });

  it("reports host facts, not image facts, when it probes the host", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    seedWorkspace(defaultRoot(home));
    const { run } = hostRunner();
    const { io, out } = makeIo();
    await runToolList(
      { bin: "agro", cwd: repo, run, json: true, env: home.env, homedir: fakeHome().homedir },
      io,
    );
    const rows = JSON.parse(out.join("")) as Array<Record<string, unknown>>;
    const row = (id: string) => rows.find((r) => r.id === id)!;
    expect(row("gh")).toMatchObject({ kind: "installable", installable: true, hostCapable: true, location: "host" });
    expect(row("docker-cli")).toMatchObject({ kind: "system", installable: false, location: "host" });
    expect(row("docker-engine")).toMatchObject({ installable: true, location: "host" });
    expect(row("herdr")).toMatchObject({ kind: "installable", installable: true, location: "host" });
  });

  it("keeps the image facts for gh and docker-cli when the sandbox runs", async () => {
    const repo = makeRepo();
    const { io, out } = makeIo();
    await runToolList(
      { bin: "agro", cwd: repo, run: liveHost().run, json: true, env: emptyStateHome().env, homedir: fakeHome().homedir },
      io,
    );
    const rows = JSON.parse(out.join("")) as Array<Record<string, unknown>>;
    for (const id of ["gh", "docker-cli"]) {
      expect(rows.find((r) => r.id === id), id).toMatchObject({
        kind: "baked-in",
        installable: false,
        location: "sandbox",
      });
    }
  });
});

describe("agro tool install gh", () => {
  const hostOpts = (repo: string, home: { env: NodeJS.ProcessEnv }, user: { homedir: () => string }, run: LifecycleRunner) => ({
    bin: "agro",
    cwd: repo,
    run,
    env: { ...home.env, PATH: "/usr/bin" },
    homedir: user.homedir,
    interactive: false,
    host: true,
    platform: LINUX,
    yes: true,
  });

  it("records hostTools.gh after a host install", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { run } = hostRunner(absentOnHost("gh"));
    expect(await runToolInstall("gh", hostOpts(repo, home, user, run), makeIo().io)).toBe(0);
    expect(receiptsIn(home.dir).gh).toMatchObject({ prefix: user.prefix, binary: "gh" });
  });

  it("reports a gh outside the host prefix as installed and records nothing", async () => {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner();
    const { io, out } = makeIo();
    expect(await runToolInstall("gh", hostOpts(repo, home, user, run), io)).toBe(0);
    expect(hostText(out)).toContain("gh: already installed (gh)");
    expect(installerCalls(calls)).toEqual([]);
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("refuses an install into the running sandbox and runs nothing in the container", async () => {
    const repo = makeRepo();
    const { calls, run } = liveHost();
    const { io, err } = makeIo();
    expect(
      await runToolInstall("gh", { bin: "agro", cwd: repo, run, env: emptyStateHome().env, homedir: fakeHome().homedir, yes: true }, io),
    ).toBe(1);
    expect(hostText(err)).toContain("agro tool: gh cannot be installed by this command.");
    expect(hostText(err)).toContain("sandbox image");
    expect(calls.some((c) => c.cmd === "docker" && c.args[0] === "exec")).toBe(false);
  });
});

describe("agro tool — host flags and help", () => {
  it("parses --host, --force and uninstall", () => {
    const host = parseToolArgs(["install", "herdr", "--host"]);
    expect(host.ok && host.args.host).toBe(true);
    const un = parseToolArgs(["uninstall", "herdr", "--force"]);
    expect(un.ok && un.args.subcommand).toBe("uninstall");
    expect(un.ok && un.args.force).toBe(true);
  });

  it("rejects --path as unknown, --host off install, and --force off uninstall", () => {
    const path = parseToolArgs(["install", "herdr", "--path", "/srv/agro"]);
    expect(path.ok).toBe(false);
    expect(!path.ok && path.error).toBe('agro tool: unknown flag "--path"');
    expect(parseToolArgs(["install", "herdr", "--path=/srv/agro"]).ok).toBe(false);
    const list = parseToolArgs(["list", "--host"]);
    expect(list.ok).toBe(false);
    expect(!list.ok && list.error).toBe("agro tool list: --host applies to install only");
    const force = parseToolArgs(["install", "herdr", "--force"]);
    expect(force.ok).toBe(false);
    expect(!force.ok && force.error).toMatch(/applies to uninstall only/);
  });

  it("requires a name for uninstall", () => {
    const r = parseToolArgs(["uninstall"]);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.showHelp).toBe(true);
    expect(!r.ok && r.error).toBe("agro tool uninstall: a tool name is required");
  });

  it("documents the host path, the gate and the Linux limit", () => {
    const w = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    printToolHelp();
    const help = w.mock.calls.map((c) => String(c[0])).join("");
    expect(help).toContain("agro tool uninstall");
    expect(help).toContain("--host");
    expect(help).not.toContain("--path");
    expect(help).toContain("A host install needs no workspace.");
    expect(help).toContain("runs from the home directory");
    expect(help.match(/workspace/gi)).toHaveLength(1);
    expect(help).toContain("--force");
    expect(help).toContain("hostTools");
    expect(help).toContain("needs Linux");
    for (const [id] of HOST_INSTALLERS) expect(help, id).toContain(id);
  });
});

describe("tool uninstall knowledge", () => {
  const HOST_PREFIX = "/home/me/.agro/.local";
  const FOREIGN_PREFIX = "/home/other/.local";

  it("declares removal for every sandbox-installable entry and none for any other", () => {
    for (const t of TOOL_CATALOG) {
      if (t.installArgv !== undefined) {
        expect(t.uninstallArgv, t.id).not.toBeNull();
        expect(resolveToolUninstallArgv(t, HOST_PREFIX), t.id).not.toBeNull();
      } else {
        expect(t.uninstallArgv, t.id).toBeNull();
        expect(resolveToolUninstallArgv(t, HOST_PREFIX), t.id).toBeNull();
      }
    }
  });

  it("deletes idempotently, so removing a half-installed tool cannot fail", () => {
    for (const t of TOOL_CATALOG) {
      const argv = resolveToolUninstallArgv(t, HOST_PREFIX);
      if (argv === null || argv[0] !== "rm") continue;
      expect(argv[1], t.id).toBe("-rf");
      expect(argv.length, t.id).toBeGreaterThan(2);
    }
  });

  it.each(TOOL_CATALOG.map((t) => [t.id, t] as const))(
    "%s: removal never reaches outside the resolved prefix",
    (id, t) => {
      for (const prefix of [HOST_PREFIX, FOREIGN_PREFIX]) {
        const argv = resolveToolUninstallArgv(t, prefix);
        if (argv === null) continue;
        expect(argv.join("\n"), id).not.toContain("{{prefix}}");
        for (const arg of argv) {
          expect(arg, `${id}: bare root argument`).not.toBe("/");
          expect(arg.split("/"), `${id}: ${arg} carries a parent segment`).not.toContain("..");
          if (!arg.startsWith("/")) continue;
          expect(
            arg === prefix || arg.startsWith(`${prefix}/`),
            `${id}: ${arg} escapes ${prefix}`,
          ).toBe(true);
        }
      }
    },
  );
});

describe("agro tool install docker-engine", () => {
  const INSIDE: NodeJS.ProcessEnv = { AGRO_EXECUTION_TARGET: "local" };
  const isDockerInstaller = (c: RecordedCall): boolean =>
    c.args.some((a) => a.includes("docker-compose-plugin"));
  const isSudoProbe = (c: RecordedCall): boolean =>
    c.cmd === "sudo" && c.args.join(" ") === "-n true";

  it.each([false, true])("refuses inside the sandbox (--host %s), naming access.dockerSocket", async (host) => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    const { io, err } = makeIo(true);
    expect(
      await runToolInstall("docker-engine", { bin: "agro", cwd: root, run, env: INSIDE, host, yes: true }, io),
    ).toBe(1);
    expect(hostText(err)).toContain("access.dockerSocket");
    expect(calls).toHaveLength(0);
  });

  it("refuses a container install from the host when the sandbox runs", async () => {
    const root = makeRepo();
    const { calls, run } = liveHost();
    const { io, err } = makeIo(true);
    expect(
      await runToolInstall(
        "docker-engine",
        { bin: "agro", cwd: root, run, env: emptyStateHome().env, homedir: fakeHome().homedir },
        io,
      ),
    ).toBe(1);
    const text = hostText(err);
    expect(text).toContain("access.dockerSocket");
    expect(text).toContain("agro tool install docker-engine --host");
    expect(calls.some(isDockerInstaller)).toBe(false);
    expect(calls.some((c) => c.cmd === "sudo")).toBe(false);
  });

  async function installDockerOnHost(
    reply: (cmd: string, args: string[]) => RunResult | undefined,
    inspect: RunResult = exited,
  ) {
    const repo = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner(reply, inspect);
    const { io, out, err } = makeIo();
    const code = await runToolInstall(
      "docker-engine",
      {
        bin: "agro",
        cwd: repo,
        run,
        env: home.env,
        homedir: user.homedir,
        interactive: false,
        host: true,
        platform: LINUX,
      },
      io,
    );
    return { code, calls, out: hostText(out), err: hostText(err), home, user };
  }

  it.each([
    ["stopped", exited],
    ["running", running],
  ] as const)("runs the root script through sudo -n with --host when the sandbox is %s", async (_state, inspect) => {
    const r = await installDockerOnHost(absentOnHost("docker"), inspect);
    expect(r.code).toBe(0);
    const install = r.calls.filter(isDockerInstaller);
    expect(install).toHaveLength(1);
    expect(install[0].cmd).toBe("sudo");
    expect(install[0].args).toEqual(["-n", "--", ...findTool("docker-engine")!.hostInstallArgv!]);
    expect(r.calls.findIndex(isSudoProbe)).toBeLessThan(r.calls.indexOf(install[0]));
    expect(hostCwds(r.calls)).toEqual([r.user.dir]);
    const receipt = receiptsIn(r.home.dir)["docker-engine"] as Record<string, unknown>;
    expect(Object.keys(receipt).sort()).toEqual(["binary", "installedAt", "scope"]);
    expect(readConfig(r.home.dir)).not.toHaveProperty("harnessRoot");
  });

  it("exits 0 and changes nothing when the engine is already installed", async () => {
    const r = await installDockerOnHost(() => undefined);
    expect(r.code).toBe(0);
    expect(r.out).toContain("docker-engine: already installed (docker)");
    expect(r.calls.some(isDockerInstaller)).toBe(false);
    expect(r.calls.some((c) => c.cmd === "sudo")).toBe(false);
  });
});

describe("agro tool uninstall — a root-level tool", () => {
  const ROOT_RECEIPTS: Record<string, Record<string, unknown>> = {
    "docker-engine": { scope: "root", binary: "docker", installedAt: "2026-09-26T00:00:00.000Z" },
    desktop: {
      prefix: "/home/me/.local",
      binary: "xrdp",
      binPath: "/home/me/.local/bin",
      installedAt: "2026-09-24T00:00:00.000Z",
    },
  };
  const FLAGS = [
    { host: false, force: false },
    { host: true, force: false },
    { host: false, force: true },
    { host: true, force: true },
  ];

  it.each(
    ["docker-engine", "desktop"].flatMap((id) =>
      FLAGS.flatMap((flags) => [
        [id, flags, running],
        [id, flags, exited],
      ] as const),
    ),
  )("%s %o: exits 1, links the removal steps, and keeps the receipt", async (id, flags, inspect) => {
    const repo = makeRepo();
    const home = emptyStateHome();
    writeFileSync(
      hostConfigFile(home.dir),
      `${JSON.stringify({ version: 1, hostTools: ROOT_RECEIPTS }, null, 2)}\n`,
    );
    const before = readFileSync(hostConfigFile(home.dir), "utf8");
    const { calls, run } = hostRunner(() => undefined, inspect);
    const { io, out, err } = makeIo();

    expect(
      await runToolUninstall(
        id,
        { bin: "agro", cwd: repo, run, env: home.env, homedir: fakeHome().homedir, interactive: false, ...flags },
        io,
      ),
    ).toBe(1);

    const text = hostText(err);
    expect(text).toContain(`agro tool: ${id} cannot be removed by this command.`);
    expect(text).toContain("agro does not remove system packages that it installed as root.");
    expect(text).toContain(
      `Remove ${id} by hand: https://github.com/mifunedev/agro/blob/main/docs/installation.md#remove-a-root-level-tool`,
    );
    expect(text).not.toContain(findTool(id)!.notInstallableReason!("agro"));
    expect(text).not.toContain("tool install");
    expect(out).toEqual([]);
    expect(calls).toEqual([]);
    expect(readFileSync(hostConfigFile(home.dir), "utf8")).toBe(before);
  });

  it("refuses --host on uninstall at the parser, which exits 1", () => {
    for (const id of ["docker-engine", "desktop"]) {
      const r = parseToolArgs(["uninstall", id, "--host"]);
      expect(r.ok, id).toBe(false);
      expect(!r.ok && r.error).toBe("agro tool uninstall: --host applies to install only");
    }
  });

  it("links a removal section that exists in docs/installation.md", () => {
    const doc = readFileSync(join(REPO_ROOT, "docs", "installation.md"), "utf8");
    expect(doc).toMatch(/^#### Remove a root-level tool$/m);
    expect(doc).toContain("keep Tailscale and stop here");
    expect(doc).toContain(
      "sudo apt-get purge -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin",
    );
  });

  it("states the refusal in the agro tool help", () => {
    const w = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    printToolHelp();
    const help = w.mock.calls.map((c) => String(c[0])).join("");
    expect(help).toContain("`uninstall` refuses each root-level tool");
  });
});

describe("the node user of the registry sandbox", () => {
  const HOST: NodeJS.ProcessEnv = { ...process.env, AGRO_EXECUTION_TARGET: "docker-compose" };
  const isLabelRead = (cmd: string, args: string[]): boolean =>
    cmd === "docker" && args[0] === "container" && args[1] === "inspect";

  function labeledRunner(label: string): { calls: RecordedCall[]; run: LifecycleRunner } {
    return makeRunner((cmd, args) => {
      if (isInspect(cmd, args)) return running;
      if (isLabelRead(cmd, args)) return { status: 0, stdout: `${label}\n`, stderr: "" };
      if (isExecOf(cmd, args, "command -v tailscale")) return { status: 1, stdout: "", stderr: "" };
      return undefined;
    });
  }

  const execs = (calls: RecordedCall[]): RecordedCall[] =>
    calls.filter((c) => c.cmd === "docker" && c.args[0] === "exec");
  const execUsers = (calls: RecordedCall[]): Set<string> =>
    new Set(execs(calls).map((c) => c.args[c.args.indexOf("-u") + 1]));

  it.each([
    ["an unlabeled", "", "sandbox"],
    ["a labeled", "mifune", "mifune"],
  ])("install, list, and uninstall reach %s container as -u %s", async (_kind, label, user) => {
    const root = makeRepo();
    const homedir = fakeHome().homedir;
    const opts = { bin: "agro", cwd: root, env: HOST, homedir, interactive: false, yes: true };

    const installed = labeledRunner(label);
    expect(await runToolInstall("tailscale", { ...opts, run: installed.run }, makeIo().io)).toBe(0);
    const listed = labeledRunner(label);
    expect(await runToolList({ ...opts, run: listed.run, json: true }, makeIo().io)).toBe(0);
    const removed = labeledRunner(label);
    expect(await runToolUninstall("herdr", { ...opts, run: removed.run }, makeIo().io)).toBe(0);

    for (const calls of [installed.calls, listed.calls, removed.calls]) {
      expect(calls.filter((c) => isLabelRead(c.cmd, c.args))).toHaveLength(1);
      expect(execUsers(calls)).toEqual(new Set([user]));
    }
    expect(execs(installed.calls).some((c) => c.args.includes(`/home/${user}/harness/.agro`))).toBe(true);
    expect(execs(installed.calls).some((c) => c.args.at(-1) === `/home/${user}/.local/share/agro/tools/tailscale.installed`)).toBe(true);
    expect(execs(removed.calls).some((c) => c.args.join(" ").endsWith(`rm -rf /home/${user}/.local/bin/herdr`))).toBe(true);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:os")>();
  return { ...actual, userInfo: () => ({ ...actual.userInfo(), username: "sandbox", uid: 1000 }) };
});
import { join } from "node:path";
import {
  runHarnessInstall,
  runHarnessList,
  runHarnessStatus,
  runHarnessUninstall,
  type HarnessIO,
} from "../commands/harness.js";
import type { LifecycleRunner, RunResult } from "../lib/execution/runner.js";
import {
  HARNESS_CATALOG,
  SANDBOX_HARNESS_PREFIX,
} from "../lib/harnesses/catalog.js";
import { defaultAgroConfig, agroConfigPath } from "../lib/agro-config.js";

vi.mock("../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const { parseHarnessArgs, printHarnessHelp } = await import("../cli.js");

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
  vi.restoreAllMocks();
});

function makeRepo(): string {
  const d = mkdtempSync(join(tmpdir(), "oh-harness-cmd-"));
  cleanups.push(d);
  mkdirSync(join(d, ".agro", "scripts"), { recursive: true });
  mkdirSync(join(d, ".devcontainer"), { recursive: true });
  writeFileSync(agroConfigPath(d), `${JSON.stringify(defaultAgroConfig("probe"), null, 2)}\n`);
  return d;
}

function emptyStateHome(): { dir: string; env: NodeJS.ProcessEnv } {
  const dir = mkdtempSync(join(tmpdir(), "oh-harness-home-"));
  cleanups.push(dir);
  return { dir, env: { ...process.env, HOME: dir, AGRO_HOME: dir } };
}

function fakeHome(): { dir: string; homedir: () => string; prefix: string } {
  const dir = mkdtempSync(join(tmpdir(), "oh-harness-userhome-"));
  cleanups.push(dir);
  return { dir, homedir: () => dir, prefix: join(dir, ".local") };
}

function hostConfigFile(dir: string): string {
  return join(dir, "config.json");
}

interface RecordedCall {
  cmd: string;
  args: string[];
  timeoutMs?: number;
}

function makeRunner(
  reply: (cmd: string, args: string[]) => RunResult | undefined = () => undefined,
): { calls: RecordedCall[]; run: LifecycleRunner } {
  const calls: RecordedCall[] = [];
  const run: LifecycleRunner = (cmd, args, opts) => {
    calls.push({
      cmd,
      args: [...args],
      ...(opts.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
    });
    return reply(cmd, args) ?? { status: 0, stdout: "", stderr: "" };
  };
  return { calls, run };
}

function isInspect(cmd: string, args: string[]): boolean {
  return cmd === "docker" && args[0] === "inspect";
}

function isExecOf(cmd: string, args: string[], token: string): boolean {
  return cmd === "docker" && args[0] === "exec" && args.includes(token);
}

const running: RunResult = { status: 0, stdout: "running\n", stderr: "" };
const exited: RunResult = { status: 0, stdout: "exited\n", stderr: "" };

function makeIo(): { out: string[]; err: string[]; io: HarnessIO } {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, io: { stdout: (s) => out.push(s), stderr: (s) => err.push(s) } };
}

const text = (lines: string[]): string => lines.join("");
const execCalls = (calls: RecordedCall[]): RecordedCall[] =>
  calls.filter((c) => c.cmd === "docker" && c.args[0] === "exec");


describe("parseHarnessArgs", () => {
  it("treats a bare `agro harness` and a help flag as help", () => {
    for (const argv of [[], ["--help"], ["-h"], ["help"]]) {
      const p = parseHarnessArgs(argv);
      expect(p.ok && p.args.help).toBe(true);
    }
  });

  it("parses each subcommand", () => {
    const list = parseHarnessArgs(["list"]);
    expect(list.ok && list.args.subcommand).toBe("list");
    const status = parseHarnessArgs(["status", "hermes"]);
    expect(status.ok && status.args.name).toBe("hermes");
    const install = parseHarnessArgs(["install", "opencode"]);
    expect(install.ok && install.args.subcommand).toBe("install");
  });

  it("parses --json, the only flag left", () => {
    const p = parseHarnessArgs(["status", "hermes", "--json"]);
    expect(p.ok && p.args.json).toBe(true);
    expect(Object.keys(p.ok ? p.args : {}).sort()).toEqual([
      "force",
      "help",
      "json",
      "name",
      "subcommand",
    ]);
  });

  it("rejects the retired persistence flags as unknown", () => {
    for (const flag of ["--persist" + "-only", "--no-" + "persist", "--" + "defaults"]) {
      const p = parseHarnessArgs(["install", "hermes", flag]);
      expect(p.ok, flag).toBe(false);
      expect(!p.ok && p.error, flag).toMatch(/unknown flag/);
    }
  });

  it("requires a name for install", () => {
    const p = parseHarnessArgs(["install"]);
    expect(p.ok).toBe(false);
    expect(!p.ok && p.error).toMatch(/name is required/);
    expect(!p.ok && p.error).toBe("agro harness install: a harness name is required");
  });

  it("parses the uninstall subcommand", () => {
    const p = parseHarnessArgs(["uninstall", "opencode"]);
    expect(p.ok && p.args.subcommand).toBe("uninstall");
  });

  it("rejects an unknown subcommand and an unknown flag", () => {
    expect(parseHarnessArgs(["frobnicate"]).ok).toBe(false);
    expect(parseHarnessArgs(["list", "--wat"]).ok).toBe(false);
  });

  it("rejects extra positionals", () => {
    expect(parseHarnessArgs(["install", "hermes", "extra"]).ok).toBe(false);
    expect(parseHarnessArgs(["list", "hermes"]).ok).toBe(false);
  });
});


function captureStdout(fn: () => void): string {
  const spy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  fn();
  const out = spy.mock.calls.map((c) => String(c[0])).join("");
  spy.mockRestore();
  return out;
}

describe("runHarnessStatus", () => {
  it("with no name behaves like list", async () => {
    const root = makeRepo();
    const { run } = makeRunner((c, a) => (isInspect(c, a) ? exited : undefined));
    const { out, io } = makeIo();

    expect(
      await runHarnessStatus(undefined, { bin: "agro", cwd: root, run, json: true, env: emptyStateHome().env, homedir: fakeHome().homedir }, io),
    ).toBe(0);
    expect(JSON.parse(text(out))).toHaveLength(HARNESS_CATALOG.length);
  });

  it("with a name reports that one harness as an object", async () => {
    const root = makeRepo();
    const { run } = makeRunner((c, a) => (isInspect(c, a) ? exited : undefined));
    const { out, io } = makeIo();

    expect(
      await runHarnessStatus("hermes", { bin: "agro", cwd: root, run, json: true, env: emptyStateHome().env, homedir: fakeHome().homedir }, io),
    ).toBe(0);
    const parsed = JSON.parse(text(out));
    expect(parsed.id).toBe("hermes");
    expect(parsed.docs).toBe(
      "https://github.com/mifunedev/agro/blob/main/docs/harnesses/hermes.md",
    );
  });

  it("rejects an unknown name with the valid ids", async () => {
    const root = makeRepo();
    const { run } = makeRunner();
    const { err, io } = makeIo();

    expect(await runHarnessStatus("emacs", { bin: "agro", cwd: root, run }, io)).toBe(1);
    expect(text(err)).toContain('unknown harness "emacs"');
    expect(text(err)).toContain("  claude\n");
    expect(text(err)).not.toContain("claude-code");
  });
});

describe("the deprecated claude-code alias", () => {
  const INSIDE: NodeJS.ProcessEnv = { AGRO_EXECUTION_TARGET: "local" };
  const DEPRECATION = 'agro harness: "claude-code" is a deprecated alias for "claude"; the alias stops working in 0.29.0\n';

  it("warns on install and installs the claude entry", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    const { io, out, err } = makeIo();
    expect(await runHarnessInstall("claude-code", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(err[0]).toBe(DEPRECATION);
    expect(text(out)).toContain("Claude Code");
    expect(calls.some((c) => c.args.includes("@anthropic-ai/claude-code"))).toBe(true);
  });

  it("warns on uninstall and removes the claude entry", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    const { io, out, err } = makeIo();
    expect(await runHarnessUninstall("claude-code", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(err[0]).toBe(DEPRECATION);
    expect(text(out)).toContain("claude: removed from /home/sandbox/.local");
    expect(calls.some((c) => c.args.includes("uninstall") && c.args.includes("@anthropic-ai/claude-code"))).toBe(true);
  });

  it("warns on status with the caller's bin and reports the claude entry", async () => {
    const root = makeRepo();
    const { run } = makeRunner();
    const { io, out, err } = makeIo();
    expect(await runHarnessStatus("claude-code", { bin: "agro-dev", cwd: root, run, json: true, env: INSIDE }, io)).toBe(0);
    expect(err[0]).toBe(DEPRECATION.replace(/^agro /, "agro-dev "));
    expect(JSON.parse(text(out)).id).toBe("claude");
  });

  it("writes no deprecation line for the canonical id", async () => {
    const root = makeRepo();
    const { run } = makeRunner();
    const { io, err } = makeIo();
    expect(await runHarnessInstall("claude", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(text(err)).not.toContain("deprecated alias");
  });

  it.each([
    ["grok-build", "grok", "Grok Build"],
    ["agy", "antigravity", "Antigravity CLI"],
    ["antigravity-cli", "antigravity", "Antigravity CLI"],
    ["muse-code", "muse", "Muse Code"],
  ])("installs %s as the canonical %s entry with no deprecation line", async (alias, canonical, title) => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    const { io, out, err } = makeIo();
    expect(await runHarnessInstall(alias, { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(err).toEqual([]);
    expect(text(out)).toContain(title);
    expect(calls.some((c) => c.cmd === "sh" && c.args.at(-1)?.endsWith(`/${canonical}.installed`))).toBe(true);
  });

  it("stays out of list and list --json", async () => {
    const root = makeRepo();
    const table = makeIo();
    expect(await runHarnessList({ bin: "agro", cwd: root, run: makeRunner().run, env: INSIDE }, table.io)).toBe(0);
    expect(text(table.out)).toMatch(/^claude\s/m);
    expect(text(table.out)).not.toContain("claude-code ");
    const json = makeIo();
    expect(await runHarnessList({ bin: "agro", cwd: root, run: makeRunner().run, json: true, env: INSIDE }, json.io)).toBe(0);
    const ids = (JSON.parse(text(json.out)) as { id: string }[]).map((h) => h.id);
    expect(ids).toContain("claude");
    expect(ids).not.toContain("claude-code");
  });
});

describe("agro harness — inside the sandbox", () => {
  const INSIDE: NodeJS.ProcessEnv = { AGRO_EXECUTION_TARGET: "local" };

  it("installs live instead of skipping the install", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner((cmd) =>
      cmd === "opencode" ? { status: 1, stdout: "", stderr: "" } : undefined,
    );
    const { io, out } = makeIo();
    expect(await runHarnessInstall("opencode", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(text(out)).toContain("installed");
    // #908: this previously asserted `cmd === "sudo"`, codifying the very defect
    // that made `agro harness install opencode` hang inside the sandbox —
    // stdio:"inherit" selects plain `sudo --`, and sandbox has no NOPASSWD.
    expect(calls.some((c) => c.cmd === "sudo")).toBe(false);
    expect(calls.some((c) => c.args.includes("opencode-ai"))).toBe(true);
  });

  it("runs the install again for a harness AGRO installed", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    const { io, out } = makeIo();
    expect(await runHarnessInstall("pi", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(text(out)).toContain("updating Pi in the sandbox…");
    expect(text(out)).not.toContain("already installed");
    expect(calls.filter((c) => c.args.includes("@earendil-works/pi-coding-agent"))).toHaveLength(1);
    expect(calls.some((c) => c.args.some((a) => a.endsWith("pi.installed")) && c.args.includes("mkdir -p \"$(dirname \"$1\")\" && : > \"$1\""))).toBe(true);
  });

  it("configures Hermes after it runs the install again", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    const { io, out } = makeIo();
    expect(await runHarnessInstall("hermes", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(text(out)).toContain("updating Hermes in the sandbox…");
    const install = calls.findIndex((c) => c.args.some((a) => a.includes("install.sh")));
    const configure = calls.findIndex((c) => c.args.includes("configure"));
    expect(install).toBeGreaterThanOrEqual(0);
    expect(configure).toBeGreaterThan(install);
  });

  it("installs when the binary exists without the install marker", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner((cmd, args) =>
      cmd === "test" && args.some((a) => a.endsWith("pi.installed"))
        ? { status: 1, stdout: "", stderr: "" }
        : undefined,
    );
    const { io, out } = makeIo();
    expect(await runHarnessInstall("pi", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(text(out)).toContain("installing Pi into the sandbox…");
    expect(calls.filter((c) => c.args.includes("@earendil-works/pi-coding-agent"))).toHaveLength(1);
  });

  const MARKERS = `${SANDBOX_HARNESS_PREFIX}/share/agro/harnesses`;
  const touched = (calls: RecordedCall[], marker: string): boolean =>
    calls.some((c) => c.cmd === "sh" && c.args.at(-1) === `${MARKERS}/${marker}`);
  const removed = (calls: RecordedCall[], marker: string): boolean =>
    calls.some((c) => c.cmd === "rm" && c.args.includes(`${MARKERS}/${marker}`));

  it("updates claude when only the claude-code marker exists", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner((cmd, args) =>
      cmd === "test" && args.includes(`${MARKERS}/claude.installed`)
        ? { status: 1, stdout: "", stderr: "" }
        : undefined,
    );
    const { io, out } = makeIo();
    expect(await runHarnessInstall("claude", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(text(out)).toContain("updating Claude Code in the sandbox…");
    expect(touched(calls, "claude.installed")).toBe(true);
    expect(removed(calls, "claude-code.installed")).toBe(true);
    expect(touched(calls, "claude-code.installed")).toBe(false);
  });

  it("installs claude when neither claude marker exists", async () => {
    const root = makeRepo();
    const { run } = makeRunner((cmd) => (cmd === "test" ? { status: 1, stdout: "", stderr: "" } : undefined));
    const { io, out } = makeIo();
    expect(await runHarnessInstall("claude", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(text(out)).toContain("installing Claude Code into the sandbox…");
  });

  it("clears both claude markers on a sandbox uninstall", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    expect(await runHarnessUninstall("claude", { bin: "agro", cwd: root, run, env: INSIDE }, makeIo().io)).toBe(0);
    expect(removed(calls, "claude.installed")).toBe(true);
    expect(removed(calls, "claude-code.installed")).toBe(true);
  });

  it("updates muse when only the muse-code marker exists and retires that marker", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner((cmd, args) =>
      cmd === "test" && args.includes(`${MARKERS}/muse.installed`)
        ? { status: 1, stdout: "", stderr: "" }
        : undefined,
    );
    const { io, out } = makeIo();
    expect(await runHarnessInstall("muse", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(text(out)).toContain("updating Muse Code in the sandbox…");
    expect(touched(calls, "muse.installed")).toBe(true);
    expect(removed(calls, "muse-code.installed")).toBe(true);
  });

  it("clears every antigravity alias marker on a sandbox uninstall", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    expect(await runHarnessUninstall("antigravity", { bin: "agro", cwd: root, run, env: INSIDE }, makeIo().io)).toBe(0);
    expect(removed(calls, "antigravity.installed")).toBe(true);
    expect(removed(calls, "antigravity-cli.installed")).toBe(true);
    expect(removed(calls, "agy.installed")).toBe(true);
  });

  it("touches only its own marker for a harness with no alias", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    expect(await runHarnessInstall("pi", { bin: "agro", cwd: root, run, env: INSIDE }, makeIo().io)).toBe(0);
    expect(calls.filter((c) => c.cmd === "test")).toHaveLength(1);
    expect(calls.some((c) => c.cmd === "rm")).toBe(false);
  });

  it("verifies as the sandbox user, never through sudo", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    const { io } = makeIo();
    expect(await runHarnessList({ bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(calls.some((c) => c.cmd === "sudo")).toBe(false);
    expect(calls.some((c) => c.cmd === "claude" && c.args.includes("--version"))).toBe(true);
  });

  it("reports real INSTALLED values without a docker inspect", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    const { io, out } = makeIo();
    expect(await runHarnessStatus("claude", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    expect(calls.some((c) => isInspect(c.cmd, c.args))).toBe(false);
    expect(text(out)).not.toContain("INSTALLED is `?`");
  });
});


describe("runHarnessInstall when the sandbox is not running", () => {
  it.each([true, false])("refuses on the host and names agro shell (interactive=%s)", async (interactive) => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = makeRunner((c, a) => (isInspect(c, a) ? exited : undefined));
    const { out, err, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive },
        { ...io, ask: async () => "y" },
      ),
    ).toBe(1);
    expect(text(err)).toContain("agro harness: The sandbox is not running (stopped).");
    expect(text(err)).toContain("Run `agro shell <name>`, then run `agro harness install claude` in the node.");
    expect(text(out)).toBe("");
    expect(calls.filter((c) => !isInspect(c.cmd, c.args))).toEqual([]);
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("still installs into /home/sandbox/.local when the sandbox is reachable", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = makeRunner((c, a) => {
      if (isInspect(c, a)) return running;
      if (isExecOf(c, a, "--version")) return { status: 1, stdout: "", stderr: "not found" };
      return undefined;
    });
    const { out, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        {
          bin: "agro",
          cwd: root,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: true,
        },
        io,
      ),
    ).toBe(0);
    const install = execCalls(calls).find((c) => c.args.includes("@anthropic-ai/claude-code"))!;
    expect(install.args.slice(-5)).toEqual([
      "--prefix",
      "/home/sandbox/.local",
      "install",
      "-g",
      "@anthropic-ai/claude-code",
    ]);
    expect(text(out)).toContain("into the sandbox");
    expect(text(out)).not.toContain("from the AGRO workspace");
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });
});

describe("parseHarnessArgs retired host flags", () => {
  it("rejects --host, --workspace, --path, --force, and --yes as unknown flags", () => {
    for (const verb of ["install", "uninstall"]) {
      for (const flags of [["--host"], ["--workspace", "acme"], ["--workspace=acme"], ["--path", "/srv/agro"], ["--path=/srv/agro"], ["--force"], ["--yes"]]) {
        const p = parseHarnessArgs([verb, "pi", ...flags]);
        expect(p.ok, `${verb} ${flags.join(" ")}`).toBe(false);
        expect(!p.ok && p.error).toBe(`agro harness: unknown flag "${flags[0]}"`);
      }
    }
  });

  it("names agro shell and no host install in the help text", () => {
    const help = captureStdout(printHarnessHelp);
    expect(help).toContain("`agro shell <name>`");
    expect(help).not.toMatch(/--host|--workspace|--path|--force|harnessRoot|workspace create/);
  });
});

describe("runHarnessUninstall", () => {
  function hostRunner(
    reply: (cmd: string, args: string[]) => RunResult | undefined = () => undefined,
  ): { calls: RecordedCall[]; run: LifecycleRunner } {
    const calls: RecordedCall[] = [];
    const run: LifecycleRunner = (cmd, args, opts) => {
      calls.push({
        cmd,
        args: [...args],
        ...(opts.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
      });
      if (isInspect(cmd, args)) return exited;
      return reply(cmd, args) ?? { status: 0, stdout: "", stderr: "" };
    };
    return { calls, run };
  }

  const removals = (calls: RecordedCall[]): RecordedCall[] =>
    calls.filter((c) => c.args.includes("uninstall") || c.cmd === "rm");

  it("removes from the sandbox prefix as the sandbox user, reading no receipt", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = makeRunner((c, a) => (isInspect(c, a) ? running : undefined));
    const { out, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(0);

    const removal = execCalls(calls).find((c) => c.args.includes("uninstall"))!;
    expect(removal.args.slice(-5)).toEqual([
      "--prefix",
      "/home/sandbox/.local",
      "uninstall",
      "-g",
      "@anthropic-ai/claude-code",
    ]);
    expect(removal.args).toContain("sandbox");
    const cleared = execCalls(calls).at(-1)!;
    expect(cleared.args.slice(-3)).toEqual(["rm", "-f", `${SANDBOX_HARNESS_PREFIX}/share/agro/harnesses/claude.installed`]);
    expect(text(out)).toContain("claude: removed from /home/sandbox/.local");
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("removes nothing for an on-demand harness in the sandbox", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = makeRunner((c, a) => (isInspect(c, a) ? running : undefined));
    const { out, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "t3code",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(0);
    expect(text(out)).toContain("t3code: nothing to remove — npx fetches it at each run");
    expect(removals(calls)).toEqual([]);
  });

  it("removes a host install that an earlier release recorded in hostHarnesses, then clears the receipt", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeFileSync(
      hostConfigFile(home.dir),
      JSON.stringify({
        version: 1,
        harnessRoot: "/srv/agro",
        hostHarnesses: {
          claude: {
            prefix: user.prefix,
            binary: "claude",
            binPath: join(user.prefix, "bin"),
            installedAt: "2026-09-15T00:00:00.000Z",
            workspaceRoot: "/srv/agro",
          },
        },
      }),
    );
    const { calls, run } = hostRunner();
    const { out, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(0);
    const removal = removals(calls).find((c) => c.cmd !== "docker")!;
    expect(removal.args.slice(-5)).toEqual(["--prefix", user.prefix, "uninstall", "-g", "@anthropic-ai/claude-code"]);
    expect(text(out)).toContain(`claude: removed from ${user.prefix}`);
    expect(text(out)).toContain("claude: cleared the host install record");
    expect(JSON.parse(readFileSync(hostConfigFile(home.dir), "utf8"))).toEqual({ version: 1, hostHarnesses: {} });
  });

  it("refuses on the host without a hostHarnesses receipt", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner();
    const { err, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(1);
    expect(text(err)).toContain("`agro harness uninstall claude` runs only in a node.");
    expect(removals(calls)).toEqual([]);
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it.each([
    ["install", runHarnessInstall, "t3code: no installation is needed — npx fetches it at each run"],
    ["uninstall", runHarnessUninstall, "t3code: nothing to remove — npx fetches it at each run"],
  ] as const)("exits 0 on %s of an on-demand harness on the host without a node", async (_verb, runVerb, notice) => {
    const root = makeRepo();
    const home = emptyStateHome();
    const { calls, run } = hostRunner();
    const { out, err, io } = makeIo();

    expect(
      await runVerb("t3code", { bin: "agro", cwd: root, run, env: home.env, homedir: fakeHome().homedir, interactive: false }, io),
    ).toBe(0);
    expect(text(out)).toContain(notice);
    expect(text(err)).toBe("");
    expect(calls.filter((c) => !isInspect(c.cmd, c.args))).toEqual([]);
  });

  it("rejects an unknown harness", async () => {
    const root = makeRepo();
    const { calls, run } = hostRunner();
    const { err, io } = makeIo();

    expect(await runHarnessUninstall("emacs", { bin: "agro", cwd: root, run }, io)).toBe(1);
    expect(text(err)).toContain('unknown harness "emacs"');
    expect(calls).toEqual([]);
  });
});


describe("a host with no container runtime", () => {
  const spawnFailure: LifecycleRunner = () => ({
    status: null,
    error: Object.assign(new Error("spawn docker ENOENT"), { code: "ENOENT" }),
  });

  function noRuntime(
    reply: (cmd: string, args: string[]) => RunResult | undefined = () => undefined,
  ): { calls: RecordedCall[]; run: LifecycleRunner } {
    const calls: RecordedCall[] = [];
    const run: LifecycleRunner = (cmd, args, opts) => {
      calls.push({
        cmd,
        args: [...args],
        ...(opts.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
      });
      if (cmd === "docker") return spawnFailure(cmd, args, opts);
      return reply(cmd, args) ?? { status: 0, stdout: "", stderr: "" };
    };
    return { calls, run };
  }

  it.each([
    ["install", runHarnessInstall],
    ["uninstall", runHarnessUninstall],
  ] as const)("refuses %s with no runtime and names agro shell", async (verb, runVerb) => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = noRuntime();
    const { err, io } = makeIo();

    expect(
      await runVerb("claude", { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: true }, io),
    ).toBe(1);
    expect(text(err)).toContain("agro harness: No container runtime is on PATH.");
    expect(text(err)).toContain(`Run \`agro shell <name>\`, then run \`agro harness ${verb} claude\` in the node.`);
    expect(calls.filter((c) => c.cmd !== "docker")).toEqual([]);
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("leaves list probing the host prefix", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    mkdirSync(user.prefix, { recursive: true });
    const { run } = noRuntime();
    const { out, io } = makeIo();

    expect(
      await runHarnessList(
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, json: true },
        io,
      ),
    ).toBe(0);
    for (const row of JSON.parse(text(out))) expect(row.location).toBe("host");
  });

  it("propagates a failure that is not an ExecutionSpawnError from both verbs", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const boom: LifecycleRunner = () => {
      throw new Error("kernel panic");
    };
    const opts = {
      bin: "agro",
      cwd: root,
      run: boom,
      env: home.env,
      homedir: fakeHome().homedir,
      interactive: false,
    };

    await expect(runHarnessInstall("claude", opts, makeIo().io)).rejects.toThrow(/kernel panic/);
    await expect(runHarnessUninstall("claude", opts, makeIo().io)).rejects.toThrow(/kernel panic/);
  });
});

describe("harness commands on the host with a registered sandbox", () => {
  const HOST: NodeJS.ProcessEnv = { ...process.env, AGRO_EXECUTION_TARGET: "docker-compose" };

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function registeredSandbox(name: string): string {
    const home = mkdtempSync(join(tmpdir(), "oh-harness-registry-"));
    cleanups.push(home);
    const agroHome = join(home, ".agro");
    vi.stubEnv("AGRO_HOME", agroHome);
    vi.stubEnv("SANDBOX_NAME", undefined);
    const entry = join(agroHome, "sandboxes", name);
    mkdirSync(join(entry, ".agro"), { recursive: true });
    writeFileSync(agroConfigPath(entry), `${JSON.stringify(defaultAgroConfig(name), null, 2)}\n`);
    return home;
  }

  function sandboxRunner(): { calls: RecordedCall[]; run: LifecycleRunner } {
    return makeRunner((cmd, args) => (isInspect(cmd, args) ? running : undefined));
  }

  const containersOf = (calls: RecordedCall[]): string[] =>
    calls
      .filter((c) => c.cmd === "docker" && (c.args[0] === "inspect" || c.args[0] === "exec"))
      .map((c) => c.args.find((a) => a.startsWith("agro")) ?? "");

  it("install probes the running registered sandbox from outside a checkout", async () => {
    const cwd = registeredSandbox("agro-sbx-1");
    const { calls, run } = sandboxRunner();
    const { err, io } = makeIo();

    await runHarnessInstall("claude", { bin: "agro", cwd, run, env: HOST, homedir: fakeHome().homedir }, io);

    expect(text(err)).not.toContain("the sandbox is not running");
    const inspect = calls.find((c) => isInspect(c.cmd, c.args))!;
    expect(inspect.args).toContain("agro-sbx-1");
    expect(inspect.args).not.toContain("agro");
    expect(execCalls(calls).length).toBeGreaterThan(0);
    expect(new Set(containersOf(calls))).toEqual(new Set(["agro-sbx-1"]));
  });

  it("list, status, and uninstall probe the same registered sandbox", async () => {
    const cwd = registeredSandbox("agro-sbx-1");
    const home = fakeHome().homedir;
    const listed = sandboxRunner();
    await runHarnessList({ bin: "agro", cwd, run: listed.run, json: true, env: HOST, homedir: home }, makeIo().io);
    const status = sandboxRunner();
    await runHarnessStatus("claude", { bin: "agro", cwd, run: status.run, json: true, env: HOST, homedir: home }, makeIo().io);
    const removed = sandboxRunner();
    await runHarnessUninstall("claude", { bin: "agro", cwd, run: removed.run, env: HOST, homedir: home }, makeIo().io);

    for (const calls of [listed.calls, status.calls, removed.calls]) {
      expect(containersOf(calls).length).toBeGreaterThan(0);
      expect(new Set(containersOf(calls))).toEqual(new Set(["agro-sbx-1"]));
    }
  });

  it("targets the registered entry's name, not an inherited SANDBOX_NAME", async () => {
    const cwd = registeredSandbox("agro-sbx-1");
    vi.stubEnv("SANDBOX_NAME", "other");
    const { calls, run } = sandboxRunner();

    await runHarnessInstall("claude", { bin: "agro", cwd, run, env: HOST, homedir: fakeHome().homedir }, makeIo().io);

    expect(calls.find((c) => isInspect(c.cmd, c.args))!.args).toContain("agro-sbx-1");
    expect(new Set(containersOf(calls))).toEqual(new Set(["agro-sbx-1"]));
  });

  it("targets the project config name, not an inherited SANDBOX_NAME", async () => {
    registeredSandbox("agro-sbx-1");
    vi.stubEnv("SANDBOX_NAME", "other");
    const repo = makeRepo();
    const { calls, run } = sandboxRunner();

    await runHarnessInstall("claude", { bin: "agro", cwd: repo, run, env: HOST, homedir: fakeHome().homedir }, makeIo().io);

    const inspect = calls.find((c) => isInspect(c.cmd, c.args))!;
    expect(inspect.args).toContain("probe");
    expect(inspect.args).not.toContain("other");
  });

  it("keeps the container that the project config name sets", async () => {
    registeredSandbox("agro-sbx-1");
    const repo = makeRepo();
    const { calls, run } = sandboxRunner();

    await runHarnessInstall("claude", { bin: "agro", cwd: repo, run, env: HOST, homedir: fakeHome().homedir }, makeIo().io);

    expect(calls.find((c) => isInspect(c.cmd, c.args))!.args).toContain("probe");
  });
});

describe("OpenClaw workspace binding", () => {
  const SCRIPT = join(import.meta.dirname, "../../../scripts/openclaw-workspace.sh");

  interface EnvCall {
    cmd: string;
    args: string[];
    env?: NodeJS.ProcessEnv;
  }

  function openclawRunner({ installed = false, configExit = 0, docker = false } = {}): { calls: EnvCall[]; run: LifecycleRunner } {
    const calls: EnvCall[] = [];
    let probes = 0;
    const run: LifecycleRunner = (cmd, args, opts) => {
      calls.push({ cmd, args: [...args], env: opts.env });
      if (isInspect(cmd, args)) return docker ? running : exited;
      if (args.includes("scripts/openclaw-workspace.sh") && args.includes("check")) {
        if (docker) return { status: 0, stdout: "", stderr: "" };
        return spawnSync("bash", [SCRIPT, ...args.slice(args.indexOf("check"))], { encoding: "utf8", env: opts.env });
      }
      if (args.includes("scripts/openclaw-workspace.sh") && args.includes("configure")) {
        return { status: configExit, stdout: "", stderr: "" };
      }
      if ((cmd === "openclaw" || args.includes("openclaw")) && args.includes("--version")) {
        return { status: probes++ === 0 && !installed ? 1 : 0, stdout: "", stderr: "" };
      }
      return { status: 0, stdout: "", stderr: "" };
    };
    return { calls, run };
  }

  const isConfigure = (c: EnvCall): boolean => c.args.includes("scripts/openclaw-workspace.sh") && c.args.includes("configure");
  const isNpmInstall = (c: EnvCall): boolean => c.args.includes("openclaw@2026.9.9");
  const success = /installed at|installed —|already installed/;

  function sandboxRoot(): string {
    const root = mkdtempSync(join(tmpdir(), "oh-openclaw-root-"));
    cleanups.push(root);
    mkdirSync(join(root, ".agro"));
    return root;
  }

  function inside(root: string, extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
    return { PATH: process.env.PATH, HOME: join(root, "user"), AGRO_EXECUTION_TARGET: "local", AGRO_PROJECT_ROOT: root, ...extra };
  }

  it.each([false, true])("uses /home/sandbox/harness through Docker (installed=%s)", async installed => {
    const repo = makeRepo();
    const { calls, run } = openclawRunner({ installed, docker: true });
    const { io, out } = makeIo();
    expect(await runHarnessInstall("openclaw", {
      bin: "agro", cwd: repo, run, env: { AGRO_EXECUTION_TARGET: "docker-compose" },
    }, io)).toBe(0);
    const check = calls.find(c => c.args.includes("scripts/openclaw-workspace.sh") && c.args.includes("check"))!;
    expect(check.args).toContain("OPENCLAW_STATE_DIR=/home/sandbox/harness/.openclaw");
    const configure = calls.find(isConfigure)!;
    expect(configure.args.slice(-4)).toEqual(["configure", "/home/sandbox/harness", "/home/sandbox/harness/.openclaw", "openclaw"]);
    expect(configure.args).toContain("OPENCLAW_STATE_DIR=/home/sandbox/harness/.openclaw");
    expect(calls.some(isNpmInstall)).toBe(true);
    expect(calls.indexOf(configure)).toBeGreaterThan(calls.findIndex(isNpmInstall));
    expect(calls.flatMap(c => c.args).some(arg => arg.includes(repo))).toBe(false);
    expect(text(out)).toContain("OPENCLAW_STATE_DIR=/home/sandbox/harness/.openclaw openclaw\n");
  });

  it("anchors to the sandbox project root and configures after the install", async () => {
    const root = sandboxRoot();
    const { calls, run } = openclawRunner();
    const { io, out } = makeIo();
    expect(await runHarnessInstall("openclaw", { bin: "agro", cwd: tmpdir(), run, env: inside(root) }, io)).toBe(0);
    const install = calls.find(isNpmInstall)!;
    expect(install.env?.OPENCLAW_STATE_DIR).toBe(join(root, ".openclaw"));
    const configure = calls.find(isConfigure)!;
    expect(configure.args.slice(-4)).toEqual(["configure", root, join(root, ".openclaw"), "openclaw"]);
    expect(calls.indexOf(configure)).toBeGreaterThan(calls.indexOf(install));
    expect(text(out)).toContain("openclaw: installed —");
    expect(text(out)).toContain(`OPENCLAW_STATE_DIR=${root}/.openclaw openclaw\n`);
  });

  it("updates an installed OpenClaw and configures it once", async () => {
    const root = sandboxRoot();
    const { calls, run } = openclawRunner({ installed: true });
    const { io, out } = makeIo();
    expect(await runHarnessInstall("openclaw", { bin: "agro", cwd: tmpdir(), run, env: inside(root) }, io)).toBe(0);
    expect(calls.some(isNpmInstall)).toBe(true);
    expect(calls.filter(isConfigure)).toHaveLength(1);
    expect(text(out)).toContain("updating OpenClaw in the sandbox…");
  });

  it.each([false, true])("reports no success when the configuration fails (installed=%s)", async installed => {
    const root = sandboxRoot();
    const { run } = openclawRunner({ installed, configExit: 7 });
    const { io, out, err } = makeIo();
    expect(await runHarnessInstall("openclaw", { bin: "agro", cwd: tmpdir(), run, env: inside(root) }, io)).toBe(7);
    expect(text(out)).not.toMatch(success);
    expect(text(out)).not.toContain("OPENCLAW_STATE_DIR=");
    expect(text(err)).toContain("OpenClaw workspace configuration failed (exit 7)");
  });

  it("refuses a conflicting inherited state directory before any change", async () => {
    const root = sandboxRoot();
    const { calls, run } = openclawRunner();
    const { io, out, err } = makeIo();
    expect(await runHarnessInstall("openclaw", {
      bin: "agro", cwd: tmpdir(), run, env: inside(root, { OPENCLAW_STATE_DIR: "/foreign/openclaw" }),
    }, io)).toBe(1);
    expect(calls).toHaveLength(1);
    expect(text(err)).toContain("/foreign/openclaw");
    expect(text(err)).toContain(`${root}/.openclaw`);
    expect(text(out)).not.toMatch(success);
  });

  it("accepts an inherited state directory that normalizes to the workspace state directory", async () => {
    const root = sandboxRoot();
    const { run } = openclawRunner({ installed: true });
    const { io } = makeIo();
    expect(await runHarnessInstall("openclaw", {
      bin: "agro", cwd: tmpdir(), run, env: inside(root, { OPENCLAW_STATE_DIR: `${root}//nested/../.openclaw/` }),
    }, io)).toBe(0);
  });

  it.each([0, 7])("sets the workspace, skipBootstrap, and gateway.mode through the config CLI (exit %s)", status => {
    const root = sandboxRoot();
    const log = join(root, "config-calls");
    const binary = join(root, "openclaw");
    writeFileSync(binary, `#!/usr/bin/env bash\nprintf '%s|%s\\n' "$OPENCLAW_STATE_DIR" "$*" >> "$CONFIG_LOG"\nexit ${status}\n`, { mode: 0o755 });
    const stateDir = join(root, ".openclaw");
    const result = spawnSync("bash", [SCRIPT, "configure", root, stateDir, binary], {
      encoding: "utf8", env: { PATH: process.env.PATH, CONFIG_LOG: log },
    });
    expect(result.status).toBe(status);
    const expected = [`${stateDir}|config set agents.defaults.workspace ${root}`];
    if (status === 0) {
      expected.push(`${stateDir}|config set agents.defaults.skipBootstrap true --strict-json`);
      expected.push(`${stateDir}|config set gateway.mode local`);
    }
    expect(readFileSync(log, "utf8")).toBe(`${expected.join("\n")}\n`);
    if (status) expect(result.stderr).toContain("could not configure");
  });

  it("fails with a recovery command when only gateway.mode cannot be set", () => {
    const root = sandboxRoot();
    const binary = join(root, "openclaw");
    writeFileSync(binary, `#!/usr/bin/env bash\n[ "$3" = gateway.mode ] && exit 5\nexit 0\n`, { mode: 0o755 });
    const result = spawnSync("bash", [SCRIPT, "configure", root, join(root, ".openclaw"), binary], {
      encoding: "utf8", env: { PATH: process.env.PATH },
    });
    expect(result.status).toBe(5);
    expect(result.stderr).toContain("config set gateway.mode local");
  });

  it("names both paths when the check refuses a foreign state directory", () => {
    const root = sandboxRoot();
    const result = spawnSync("bash", [SCRIPT, "check", root, join(root, ".openclaw"), "/elsewhere/.openclaw"], {
      encoding: "utf8", env: { PATH: process.env.PATH },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("/elsewhere/.openclaw");
    expect(result.stderr).toContain(join(root, ".openclaw"));
  });
});

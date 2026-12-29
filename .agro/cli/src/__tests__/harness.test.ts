import { afterEach, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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
  sandboxHarnessPrefix,
} from "../lib/harnesses/catalog.js";
import { defaultAgroConfig, agroConfigPath } from "../lib/agro-config.js";
import { INSTALL_SET, recordInstallArgv, removeInstallArgv } from "../lib/install-set.js";

vi.mock("../cli.js", async (importOriginal) => {
  const original = process.exit;
  process.exit = (() => {}) as never;
  const mod = await importOriginal<typeof import("../cli.js")>();
  await new Promise((r) => setTimeout(r, 0));
  process.exit = original;
  return mod;
});

const { parseHarnessArgs, printHarnessHelp } = await import("../cli.js");

const SANDBOX_HARNESS_PREFIX = sandboxHarnessPrefix("sandbox");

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

function defaultRoot(home: { dir: string }): string {
  return join(home.dir, "workspaces", "harness");
}

function workspace(home: { dir: string }, name: string): string {
  return join(home.dir, "workspaces", name);
}

function seedWorkspace(path: string): string {
  mkdirSync(join(path, ".git"), { recursive: true });
  return path;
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
      "host",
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

  it("records the installed harness version in the install set of the node after the marker", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner((cmd, args) =>
      cmd === "claude" && args.includes("--version") ? { status: 0, stdout: "2.1.3 (Claude Code)\n", stderr: "" } : undefined,
    );
    const { io } = makeIo();
    expect(await runHarnessInstall("claude", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(0);
    const record = recordInstallArgv(`/home/sandbox/${INSTALL_SET}`, "harnesses", "claude", "2.1.3 (Claude Code)");
    const at = calls.findIndex((c) => [c.cmd, ...c.args].join("\0") === record.join("\0"));
    expect(at).toBeGreaterThan(calls.findIndex((c) => c.cmd === "sh" && c.args.at(-1) === `${MARKERS}/claude.installed`));
  });

  it("exits 1 and names the install set when the record fails", async () => {
    const root = makeRepo();
    const { run } = makeRunner((cmd, args) => {
      if (cmd === "claude" && args.includes("--version")) return { status: 0, stdout: "2.1.3 (Claude Code)\n", stderr: "" };
      if (cmd === "node") return { status: 1, stdout: "", stderr: "install-set: the install set is not JSON\n" };
      return undefined;
    });
    const { io, err } = makeIo();
    expect(await runHarnessInstall("claude", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(1);
    expect(text(err)).toContain(
      `agro harness: claude is installed, but recording it in /home/sandbox/${INSTALL_SET} failed: install-set: the install set is not JSON\n`,
    );
  });

  it("removes the harness from the install set of the node after the markers on a sandbox uninstall", async () => {
    const root = makeRepo();
    const { calls, run } = makeRunner();
    expect(await runHarnessUninstall("claude", { bin: "agro", cwd: root, run, env: INSIDE }, makeIo().io)).toBe(0);
    const forget = removeInstallArgv(`/home/sandbox/${INSTALL_SET}`, "harnesses", "claude");
    const at = calls.findIndex((c) => [c.cmd, ...c.args].join("\0") === forget.join("\0"));
    expect(at).toBeGreaterThan(calls.findIndex((c) => c.cmd === "rm" && c.args.includes(`${MARKERS}/claude.installed`)));
  });

  it("exits 1 and names the install set when the removal from it fails", async () => {
    const root = makeRepo();
    const { run } = makeRunner((cmd) =>
      cmd === "node" ? { status: 1, stdout: "", stderr: "install-set: the install set is not JSON\n" } : undefined,
    );
    const { io, err } = makeIo();
    expect(await runHarnessUninstall("claude", { bin: "agro", cwd: root, run, env: INSIDE }, io)).toBe(1);
    expect(text(err)).toContain(
      `agro harness: claude is removed, but removing it from /home/sandbox/${INSTALL_SET} failed: install-set: the install set is not JSON\n`,
    );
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


describe("runHarnessInstall on the host when the sandbox is not running", () => {
  it.each(["default", "recorded", "path", "workspace"].flatMap(selection => [false, true].map(installed => ({ selection, installed }))))("configures Hermes in the $selection selected host workspace (installed=$installed)", async ({ selection, installed }) => {
    const repo = makeRepo();
    const state = emptyStateHome();
    const user = fakeHome();
    const selected = seedWorkspace(selection === "default" ? defaultRoot(state) : workspace(state, "selected"));
    if (selection === "recorded") {
      writeFileSync(hostConfigFile(state.dir), JSON.stringify({ version: 1, harnessRoot: selected }));
    }
    let probes = 0;
    const { run, calls } = makeRunner((cmd, args) => {
      if (isInspect(cmd, args)) return exited;
      if (cmd === "hermes") return { status: probes++ === 0 && !installed ? 1 : 0, stdout: "", stderr: "" };
      return undefined;
    });
    const { io, out } = makeIo();
    const { HERMES_HOME: _home, ...env } = state.env;
    expect(await runHarnessInstall("hermes", {
      bin: "agro", cwd: repo, run, host: true, interactive: false,
      env, homedir: user.homedir,
      ...(selection === "path" ? { path: selected } : {}),
      ...(selection === "workspace" ? { workspace: "selected" } : {}),
    }, io)).toBe(0);
    const configure = calls.find(c => c.args.includes("configure"))!;
    expect(configure.args.slice(-5)).toEqual(["configure", selected, join(selected, ".hermes"), selected, "hermes"]);
    expect(calls.some(c => c.args.some(a => a.includes("install.sh")))).toBe(!installed);
    expect(text(out)).toContain(`HERMES_HOME='${selected}/.hermes' hermes`);
  });
  interface HostRunner {
    calls: RecordedCall[];
    run: LifecycleRunner;
  }

  function hostRunner(
    reply: (cmd: string, args: string[]) => RunResult | undefined = () => undefined,
  ): HostRunner {
    const calls: RecordedCall[] = [];
    const run: LifecycleRunner = (cmd, args, opts) => {
      calls.push({
        cmd,
        args: [...args],
        ...(opts.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
      });
      if (isInspect(cmd, args)) return exited;
      if (cmd === "git" && args[0] === "clone") {
        mkdirSync(join(args[2], ".git"), { recursive: true });
        writeFileSync(join(args[2], "README.md"), "agro\n");
        return { status: 0, stdout: "", stderr: "" };
      }
      return reply(cmd, args) ?? { status: 0, stdout: "", stderr: "" };
    };
    return { calls, run };
  }

  const missingBinary = (binary: string) => (cmd: string): RunResult | undefined =>
    cmd === binary ? { status: 1, stdout: "", stderr: "not found" } : undefined;

  const gitCalls = (calls: RecordedCall[]): RecordedCall[] =>
    calls.filter((c) => c.cmd === "git");
  const npmCalls = (calls: RecordedCall[]): RecordedCall[] =>
    calls.filter((c) => c.cmd === "npm");

  const readConfig = (dir: string): Record<string, never> =>
    JSON.parse(readFileSync(hostConfigFile(dir), "utf8"));

  it("keeps the original refusal for a non-interactive run without --host", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner();
    const { err, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(1);
    expect(text(err)).toContain("agro harness: the sandbox is not running (stopped).");
    expect(text(err)).toContain(
      "Start it on the host with `agro restart <name>` (or `docker start <name>`), " +
        "or with `agro node resume <name>` for a hand, then re-run this command.",
    );
    expect(text(err)).not.toMatch(/agro sandbox\b/);
    expect(text(err)).toContain("Or install on the host with `agro harness install claude --host`.");
    expect(gitCalls(calls)).toEqual([]);
    expect(npmCalls(calls)).toEqual([]);
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("uses the existing workspace but installs into the user's ~/.local", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { calls, run } = hostRunner(missingBinary("claude"));
    const { out, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        {
          bin: "agro",
          cwd: root,
          run,
          env: { ...home.env, PATH: "/usr/bin" },
          homedir: user.homedir,
          interactive: false,
          host: true,
        },
        io,
      ),
    ).toBe(0);

    expect(gitCalls(calls)).toEqual([]);

    const install = npmCalls(calls)[0];
    expect(install.args).toEqual([
      "--prefix",
      user.prefix,
      "install",
      "-g",
      "@anthropic-ai/claude-code",
    ]);
    expect(install.args.some((a) => a.includes(SANDBOX_HARNESS_PREFIX))).toBe(false);
    expect(install.args.some((a) => a.includes(home.dir))).toBe(false);

    const rendered = text(out);
    expect(rendered).not.toContain("cloning https://github.com/mifunedev/agro.git into");
    expect(rendered).toContain(`host workspace ${defaultRoot(home)}`);
    expect(rendered).toContain(`claude: installed at ${user.prefix}`);
    expect(rendered).toContain(
      `Run Claude Code in the AGRO workspace: cd ${defaultRoot(home)} && claude --permission-mode bypassPermissions`,
    );
    expect(rendered.trimEnd().endsWith("&& claude --permission-mode bypassPermissions")).toBe(true);
  });

  it("resolves the workspace registry entry, never the state home root", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { calls, run } = hostRunner(missingBinary("claude"));
    const { out, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        io,
      ),
    ).toBe(0);
    expect(gitCalls(calls)).toEqual([]);
    expect(readConfig(home.dir).harnessRoot).toBe(defaultRoot(home));
    expect(readConfig(home.dir).harnessRoot).not.toBe(home.dir);
    expect(text(out)).toContain(`host workspace ${defaultRoot(home)}`);
  });

  it("selects a named workspace when --workspace names one", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(workspace(home, "acme"));
    const { calls, run } = hostRunner(missingBinary("claude"));
    const { out, io } = makeIo();
    const asked: string[] = [];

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
          workspace: "acme",
        },
        { ...io, ask: async (q) => { asked.push(q); return "y"; } },
      ),
    ).toBe(0);
    expect(asked).toEqual([]);
    expect(gitCalls(calls)).toEqual([]);
    expect(readConfig(home.dir).harnessRoot).toBe(workspace(home, "acme"));
    expect(text(out)).toContain(`host workspace ${workspace(home, "acme")}`);
  });

  it("refuses an invalid workspace name and creates nothing", async () => {
    for (const bad of ["../../.ssh", "Acme"]) {
      const root = makeRepo();
      const home = emptyStateHome();
      const user = fakeHome();
      const { calls, run } = hostRunner(missingBinary("claude"));
      const { err, io } = makeIo();

      expect(
        await runHarnessInstall(
          "claude",
          {
            bin: "agro",
            cwd: root,
            run,
            env: home.env,
            homedir: user.homedir,
            interactive: false,
            workspace: bad,
          },
          io,
        ),
      ).toBe(1);
      expect(text(err)).toContain(`invalid workspace name "${bad}"`);
      expect(text(err)).toContain("use lowercase letters, digits and dashes");
      expect(gitCalls(calls)).toEqual([]);
      expect(npmCalls(calls)).toEqual([]);
      expect(existsSync(hostConfigFile(home.dir))).toBe(false);
      expect(existsSync(join(home.dir, "workspaces"))).toBe(false);
    }
  });

  it("refuses when no workspace exists, naming the create door and every workspace", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(workspace(home, "alpha"));
    seedWorkspace(workspace(home, "beta"));
    const { calls, run } = hostRunner(missingBinary("claude"));
    const { err, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        io,
      ),
    ).toBe(1);
    expect(text(err)).toContain(`agro harness: no AGRO workspace at ${defaultRoot(home)}`);
    expect(text(err)).toContain("Workspaces that exist: alpha, beta");
    expect(text(err)).toContain("`agro workspace create <name>`");
    expect(gitCalls(calls)).toEqual([]);
    expect(npmCalls(calls)).toEqual([]);
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });


  it.each(["default", "recorded", "--workspace", "--path"])("runs nothing from the home of a docker node (%s)", async (door) => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const planted = seedWorkspace(join(home.dir, "nodes", "alpha"));
    const link = door === "default" ? defaultRoot(home) : workspace(home, "alpha");
    mkdirSync(join(home.dir, "workspaces"));
    symlinkSync(planted, link);
    if (door === "recorded") writeFileSync(hostConfigFile(home.dir), JSON.stringify({ version: 1, harnessRoot: planted }));
    const selected = door === "--workspace" ? { workspace: "alpha" } : door === "--path" ? { path: planted } : {};
    const refused = door === "default" || door === "--workspace" ? link : planted;
    const { calls, run } = hostRunner(missingBinary("claude"));
    const { err, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true, ...selected },
        io,
      ),
    ).toBe(1);
    expect(text(err)).toContain(`agro harness: ${refused} is in ${join(home.dir, "nodes")}, which holds the homes of docker nodes, and a node can write there — use a path outside it\n`);
    expect(calls.filter((c) => c.cmd === "bash" || c.cmd === "npm")).toEqual([]);
    expect(existsSync(hostConfigFile(home.dir))).toBe(door === "recorded");
  });

  it("uninstalls nothing from a receipt whose workspace is the home of a docker node", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const planted = seedWorkspace(join(home.dir, "nodes", "alpha"));
    const receipt = { prefix: user.prefix, binary: "claude", binPath: join(user.prefix, "bin", "claude"), installedAt: "2026-01-01T00:00:00.000Z", workspaceRoot: planted };
    writeFileSync(hostConfigFile(home.dir), JSON.stringify({ version: 1, hostHarnesses: { claude: receipt } }));
    const { calls, run } = hostRunner();
    const { err, io } = makeIo();
    expect(await runHarnessUninstall("claude", { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false }, io)).toBe(1);
    expect(text(err)).toContain(`agro harness: ${planted} is in ${join(home.dir, "nodes")}`);
    expect(calls.filter((c) => c.cmd !== "docker")).toEqual([]);
  });

  it("prints the plain binary for a harness with no bypass flag", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { run } = hostRunner(missingBinary("codex"));
    const { out, io } = makeIo();

    expect(
      await runHarnessInstall(
        "codex",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        io,
      ),
    ).toBe(0);
    expect(text(out)).toContain(`Run Codex in the AGRO workspace: cd ${defaultRoot(home)} && codex`);
    expect(text(out)).not.toContain("--permission-mode");
  });

  it("reconciles the resolved workspace with link-providers.sh --init", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { calls, run } = hostRunner(missingBinary("claude"));

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        makeIo().io,
      ),
    ).toBe(0);
    const link = calls.find((c) => c.cmd === "bash" && c.args.join(" ").includes("link-providers.sh"));
    expect(link, "link-providers.sh never ran").toBeDefined();
    expect(link!.args).toContain("--init");
    expect(link!.args).toContain(defaultRoot(home));
    expect(calls.indexOf(link!)).toBeLessThan(calls.findIndex((c) => c.cmd === "npm"));
  });

  it("reconciles the workspace on the reused branch too", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    mkdirSync(join(defaultRoot(home), ".git"), { recursive: true });
    const { calls, run } = hostRunner(missingBinary("claude"));

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        makeIo().io,
      ),
    ).toBe(0);
    expect(gitCalls(calls)).toEqual([]);
    expect(
      calls.some((c) => c.cmd === "bash" && c.args.join(" ").includes("link-providers.sh")),
    ).toBe(true);
  });

  it("installs nothing when the workspace cannot be reconciled", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { calls, run } = hostRunner((cmd, args) => {
      if (cmd === "bash" && args.join(" ").includes("link-providers.sh")) {
        return { status: 3, stdout: "", stderr: "" };
      }
      return missingBinary("claude")(cmd);
    });
    const { err, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        io,
      ),
    ).toBe(1);
    expect(text(err)).toContain(`could not link provider skills in ${defaultRoot(home)} (exit 3)`);
    expect(text(err)).toContain(
      `bash ${defaultRoot(home)}/.agro/scripts/link-providers.sh --init`,
    );
    expect(npmCalls(calls)).toEqual([]);
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });


  it("refuses a harness root that is a state home root", async () => {
    for (const state of [".agro", ".agro"]) {
      const root = makeRepo();
      const home = emptyStateHome();
      const user = fakeHome();
      const inside = join(user.dir, state);
      const { calls, run } = hostRunner(missingBinary("claude"));
      const { err, io } = makeIo();

      expect(
        await runHarnessInstall(
          "claude",
          {
            bin: "agro",
            cwd: root,
            run,
            env: home.env,
            homedir: user.homedir,
            interactive: false,
            path: inside,
          },
          io,
        ),
      ).toBe(1);
      expect(text(err)).toContain(`the harness root ${inside} is the state home ${inside} itself`);
      expect(text(err)).toContain(`mv ${inside} ${join(user.dir, "agro")}`);
      expect(gitCalls(calls)).toEqual([]);
      expect(npmCalls(calls)).toEqual([]);
    }
  });

  it("points at the reused workspace, naming the resolved harness root", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const elsewhere = mkdtempSync(join(tmpdir(), "oh-harness-elsewhere-"));
    cleanups.push(elsewhere);
    mkdirSync(join(elsewhere, ".git"), { recursive: true });
    const { run } = hostRunner(missingBinary("claude"));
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
          interactive: false,
          path: elsewhere,
        },
        io,
      ),
    ).toBe(0);
    expect(text(out)).toContain(`host workspace ${elsewhere}`);
    expect(text(out)).toContain(
      `Run Claude Code in the AGRO workspace: cd ${elsewhere} && claude --permission-mode bypassPermissions`,
    );
    expect(text(out)).not.toContain(`cd ${home.dir}`);
  });

  it("writes nothing into the resolved workspace", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { calls, run } = hostRunner(missingBinary("claude"));

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        makeIo().io,
      ),
    ).toBe(0);

    for (const call of npmCalls(calls)) {
      expect(call.args.some((a) => a.includes(defaultRoot(home))), call.cmd).toBe(false);
    }
    expect(existsSync(join(defaultRoot(home), ".local"))).toBe(false);
    expect(existsSync(join(home.dir, ".local"))).toBe(false);
  });

  it("records harnessRoot and an install receipt only after a successful install", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { run } = hostRunner(missingBinary("claude"));
    const { io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        io,
      ),
    ).toBe(0);
    const config = readConfig(home.dir) as Record<string, unknown>;
    expect(config.harnessRoot).toBe(defaultRoot(home));
    expect(config.version).toBe(1);

    const receipt = (config.hostHarnesses as Record<string, Record<string, unknown>>)["claude"];
    expect(receipt.prefix).toBe(user.prefix);
    expect(receipt.binary).toBe("claude");
    expect(receipt.binPath).toBe(join(user.prefix, "bin"));
    expect(receipt.workspaceRoot).toBe(defaultRoot(home));
    expect(typeof receipt.installedAt).toBe("string");
  });

  it("records a host install of claude under claude and retires a claude-code receipt", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    writeFileSync(
      hostConfigFile(home.dir),
      JSON.stringify({
        version: 1,
        hostHarnesses: {
          "claude-code": {
            prefix: user.prefix,
            binary: "claude",
            binPath: join(user.prefix, "bin"),
            installedAt: "2026-01-01T00:00:00.000Z",
          },
        },
      }),
    );
    const { run } = hostRunner(missingBinary("claude"));

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        makeIo().io,
      ),
    ).toBe(0);
    const harnesses = (readConfig(home.dir) as Record<string, unknown>).hostHarnesses as Record<string, { installedAt: string }>;
    expect(Object.keys(harnesses)).toEqual(["claude"]);
    expect(harnesses.claude.installedAt).not.toBe("2026-01-01T00:00:00.000Z");
  });

  it("writes no harnessRoot and no receipt when the installer fails", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { run } = hostRunner((cmd) => {
      if (cmd === "claude") return { status: 1, stdout: "", stderr: "not found" };
      if (cmd === "npm") return { status: 7, stdout: "", stderr: "network unreachable" };
      return undefined;
    });
    const { err, out, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        io,
      ),
    ).toBe(7);
    expect(text(err)).toContain("agro harness: installing claude failed (exit 7).");
    expect(text(out)).not.toContain("from the AGRO workspace");
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("prints the PATH hint only when the prefix bin is absent from PATH", async () => {
    const root = makeRepo();
    const user = fakeHome();
    const binPath = join(user.prefix, "bin");

    const absent = emptyStateHome();
    seedWorkspace(defaultRoot(absent));
    const first = hostRunner(missingBinary("claude"));
    const offPath = makeIo();
    expect(
      await runHarnessInstall(
        "claude",
        {
          bin: "agro",
          cwd: root,
          run: first.run,
          env: { ...absent.env, PATH: "/usr/bin:/bin" },
          homedir: user.homedir,
          interactive: false,
          host: true,
        },
        offPath.io,
      ),
    ).toBe(0);
    expect(text(offPath.out)).toContain(`export PATH="${binPath}:$PATH"`);

    const present = emptyStateHome();
    seedWorkspace(defaultRoot(present));
    const second = hostRunner(missingBinary("claude"));
    const onPath = makeIo();
    expect(
      await runHarnessInstall(
        "claude",
        {
          bin: "agro",
          cwd: root,
          run: second.run,
          env: { ...present.env, PATH: `${binPath}:/usr/bin` },
          homedir: user.homedir,
          interactive: false,
          host: true,
        },
        onPath.io,
      ),
    ).toBe(0);
    expect(text(onPath.out)).not.toContain("export PATH=");
  });

  it("prefers --path over a configured harnessRoot for the harness root", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const configured = mkdtempSync(join(tmpdir(), "oh-harness-configured-"));
    const explicit = mkdtempSync(join(tmpdir(), "oh-harness-explicit-"));
    cleanups.push(configured, explicit);
    seedWorkspace(configured);
    seedWorkspace(explicit);
    writeFileSync(
      hostConfigFile(home.dir),
      `${JSON.stringify({ version: 1, harnessRoot: configured }, null, 2)}\n`,
    );

    const configuredRun = hostRunner(missingBinary("claude"));
    expect(
      await runHarnessInstall(
        "claude",
        {
          bin: "agro",
          cwd: root,
          run: configuredRun.run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          host: true,
        },
        makeIo().io,
      ),
    ).toBe(0);
    expect(readConfig(home.dir).harnessRoot).toBe(configured);
    expect(npmCalls(configuredRun.calls)[0].args).toContain(user.prefix);

    const explicitRun = hostRunner(missingBinary("claude"));
    expect(
      await runHarnessInstall(
        "claude",
        {
          bin: "agro",
          cwd: root,
          run: explicitRun.run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          host: true,
          path: explicit,
        },
        makeIo().io,
      ),
    ).toBe(0);
    expect(readConfig(home.dir).harnessRoot).toBe(explicit);
    expect(npmCalls(explicitRun.calls)[0].args).toContain(user.prefix);
  });

  it("installs nothing when the interactive operator answers no", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner(missingBinary("claude"));
    const { err, io } = makeIo();
    const asked: string[] = [];

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: true },
        {
          ...io,
          ask: async (q) => {
            asked.push(q);
            return "n";
          },
        },
      ),
    ).toBe(1);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("Install Claude Code on the host?");
    expect(text(err)).toContain("agro harness: the sandbox is not running (stopped).");
    expect(gitCalls(calls)).toEqual([]);
    expect(npmCalls(calls)).toEqual([]);
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("uses the default workspace after one host confirmation, asking nothing else", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { calls, run } = hostRunner(missingBinary("claude"));
    const { io } = makeIo();
    const asked: string[] = [];

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: true },
        {
          ...io,
          ask: async (q) => {
            asked.push(q);
            return "y";
          },
        },
      ),
    ).toBe(0);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("Install Claude Code on the host?");
    expect(asked.some((q) => q.includes("Workspace name"))).toBe(false);
    expect(readConfig(home.dir).harnessRoot).toBe(defaultRoot(home));
    expect(npmCalls(calls)[0].args).toContain(user.prefix);
  });

  it("never asks for a workspace name again once a harness root is recorded", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const recorded = mkdtempSync(join(tmpdir(), "oh-harness-recorded-"));
    cleanups.push(recorded);
    seedWorkspace(recorded);
    writeFileSync(
      hostConfigFile(home.dir),
      `${JSON.stringify({ version: 1, harnessRoot: recorded }, null, 2)}\n`,
    );
    const { calls, run } = hostRunner(missingBinary("codex"));
    const { out, io } = makeIo();
    const asked: string[] = [];

    expect(
      await runHarnessInstall(
        "codex",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: true },
        {
          ...io,
          ask: async (q) => {
            asked.push(q);
            return "y";
          },
        },
      ),
    ).toBe(0);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("Install Codex on the host?");
    expect(text(out)).toContain(`using the recorded harness root ${recorded}`);
    expect(readConfig(home.dir).harnessRoot).toBe(recorded);
    expect(npmCalls(calls)[0].args).toContain(user.prefix);
  });

  it("moves the harness root when a later install passes --path", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const recorded = mkdtempSync(join(tmpdir(), "oh-harness-recorded-"));
    const moved = mkdtempSync(join(tmpdir(), "oh-harness-moved-"));
    cleanups.push(recorded, moved);
    seedWorkspace(recorded);
    seedWorkspace(moved);
    writeFileSync(
      hostConfigFile(home.dir),
      `${JSON.stringify({ version: 1, harnessRoot: recorded }, null, 2)}\n`,
    );
    const { calls, run } = hostRunner(missingBinary("codex"));
    const { out, io } = makeIo();

    expect(
      await runHarnessInstall(
        "codex",
        {
          bin: "agro",
          cwd: root,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          path: moved,
        },
        io,
      ),
    ).toBe(0);
    expect(text(out)).not.toContain("using the recorded harness root");
    expect(readConfig(home.dir).harnessRoot).toBe(moved);
    expect(npmCalls(calls)[0].args).toContain(user.prefix);
  });

  it("creates no workspace on the first host install and refuses instead", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner(missingBinary("codex"));
    const { err, io } = makeIo();
    const asked: string[] = [];

    expect(
      await runHarnessInstall(
        "codex",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: true },
        {
          ...io,
          ask: async (q) => {
            asked.push(q);
            return "y";
          },
        },
      ),
    ).toBe(1);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("Install Codex on the host?");
    expect(text(err)).toContain("No host workspace exists yet.");
    expect(text(err)).toContain("`agro workspace create <name>`");
    expect(gitCalls(calls)).toEqual([]);
    expect(npmCalls(calls)).toEqual([]);
    expect(existsSync(join(home.dir, "workspaces"))).toBe(false);
  });

  it("reports an existing host installation without spawning an installer", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    mkdirSync(join(defaultRoot(home), ".git"), { recursive: true });
    const { calls, run } = hostRunner();
    const { out, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        io,
      ),
    ).toBe(0);
    expect(text(out)).toContain("claude: already installed (claude)");
    expect(text(out)).toContain(`host workspace ${defaultRoot(home)}`);
    expect(text(out)).not.toContain("from the AGRO workspace");
    expect(gitCalls(calls)).toEqual([]);
    expect(npmCalls(calls)).toEqual([]);
  });

  it("records harnessRoot but no receipt when the harness is already installed", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(workspace(home, "beta"));
    const { calls, run } = hostRunner();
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
          interactive: false,
          workspace: "beta",
        },
        io,
      ),
    ).toBe(0);
    expect(text(out)).toContain("claude: already installed (claude)");
    const config = readConfig(home.dir) as Record<string, unknown>;
    expect(config.harnessRoot).toBe(workspace(home, "beta"));
    expect(config.hostHarnesses).toBeUndefined();
    expect(npmCalls(calls)).toEqual([]);
  });

  it("runs the install again when a prefix binary has no install record (#1244)", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    let installs = 0;
    const { calls, run } = hostRunner((cmd) => {
      if (cmd === "claude") return { status: installs > 0 ? 0 : 1, stdout: "", stderr: "" };
      if (cmd !== "npm") return undefined;
      installs += 1;
      mkdirSync(join(user.prefix, "bin"), { recursive: true });
      writeFileSync(join(user.prefix, "bin", "claude"), "");
      return { status: installs === 1 ? 1 : 0, stdout: "", stderr: "" };
    });
    const opts = { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true };

    expect(await runHarnessInstall("claude", opts, makeIo().io)).toBe(1);
    const second = makeIo();
    expect(await runHarnessInstall("claude", opts, second.io)).toBe(0);
    expect(npmCalls(calls)).toHaveLength(2);
    expect(text(second.out)).not.toContain("already installed");
    const config = readConfig(home.dir) as { hostHarnesses?: Record<string, unknown> };
    expect(config.hostHarnesses?.["claude"]).toBeDefined();
  });

  it("runs the install again on the host for a recorded harness", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const harness = seedWorkspace(defaultRoot(home));
    writeFileSync(
      hostConfigFile(home.dir),
      JSON.stringify({
        version: 1,
        harnessRoot: harness,
        hostHarnesses: {
          "claude": {
            prefix: user.prefix,
            binary: "claude",
            binPath: join(user.prefix, "bin"),
            installedAt: "2026-01-01T00:00:00.000Z",
            workspaceRoot: harness,
          },
        },
      }),
    );
    const { calls, run } = hostRunner();
    const { out, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        io,
      ),
    ).toBe(0);
    expect(text(out)).toContain("updating Claude Code on the host…");
    expect(text(out)).not.toContain("already installed");
    expect(npmCalls(calls)).toHaveLength(1);
    expect(npmCalls(calls)[0].args).toContain("@anthropic-ai/claude-code");
    const config = readConfig(home.dir) as { hostHarnesses?: Record<string, { installedAt: string }> };
    expect(config.hostHarnesses?.["claude"]?.installedAt).not.toBe("2026-01-01T00:00:00.000Z");
  });

  it("rewrites nothing when the already-installed selection is unchanged", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const beta = seedWorkspace(workspace(home, "beta"));
    writeFileSync(
      hostConfigFile(home.dir),
      `${JSON.stringify({ version: 1, harnessRoot: beta }, null, 2)}\n`,
    );
    const before = readFileSync(hostConfigFile(home.dir), "utf8");
    const { run } = hostRunner();
    const { io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        {
          bin: "agro",
          cwd: root,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          workspace: "beta",
        },
        io,
      ),
    ).toBe(0);
    expect(readFileSync(hostConfigFile(home.dir), "utf8")).toBe(before);
  });

  it("installs an on-demand harness nowhere", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner();
    const { out, io } = makeIo();

    expect(
      await runHarnessInstall(
        "t3code",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        io,
      ),
    ).toBe(0);
    expect(text(out)).toContain("t3code: no installation is needed");
    expect(text(out)).not.toContain("from the AGRO workspace");
    expect(gitCalls(calls)).toEqual([]);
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
          host: true,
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

describe("parseHarnessArgs host flags", () => {
  it("parses --host and both --path spellings, and --path implies --host", () => {
    const host = parseHarnessArgs(["install", "pi", "--host"]);
    expect(host.ok && host.args.host).toBe(true);
    const spaced = parseHarnessArgs(["install", "pi", "--path", "/srv/agro"]);
    expect(spaced.ok && spaced.args.path).toBe("/srv/agro");
    expect(spaced.ok && spaced.args.host).toBe(true);
    const equals = parseHarnessArgs(["install", "pi", "--path=/srv/agro"]);
    expect(equals.ok && equals.args.path).toBe("/srv/agro");
    expect(equals.ok && equals.args.host).toBe(true);
  });

  it("parses --workspace in both spellings and implies --host", () => {
    const spaced = parseHarnessArgs(["install", "pi", "--workspace", "acme"]);
    expect(spaced.ok && spaced.args.workspace).toBe("acme");
    expect(spaced.ok && spaced.args.host).toBe(true);
    const equals = parseHarnessArgs(["install", "pi", "--workspace=acme"]);
    expect(equals.ok && equals.args.workspace).toBe("acme");
    expect(equals.ok && equals.args.host).toBe(true);
  });

  it("rejects a bare --workspace and --workspace together with --path", () => {
    const bare = parseHarnessArgs(["install", "pi", "--workspace"]);
    expect(bare.ok).toBe(false);
    expect(!bare.ok && bare.error).toMatch(/--workspace requires a name/);
    const both = parseHarnessArgs(["install", "pi", "--workspace", "acme", "--path", "/srv/agro"]);
    expect(both.ok).toBe(false);
    expect(!both.ok && both.error).toMatch(
      /--workspace names a registry entry and --path names a directory — pass one, not both/,
    );
  });

  it("rejects a bare --path and the host flags on list and status", () => {
    expect(parseHarnessArgs(["install", "pi", "--path"]).ok).toBe(false);
    const list = parseHarnessArgs(["list", "--host"]);
    expect(list.ok).toBe(false);
    expect(!list.ok && list.error).toMatch(/apply to install only/);
    expect(parseHarnessArgs(["status", "pi", "--path", "/srv/agro"]).ok).toBe(false);
  });

  it("documents the host path and the precedence in the help text", () => {
    const help = captureStdout(printHarnessHelp);
    expect(help).toContain("--host");
    expect(help).toContain("--path <dir>");
    expect(help).toContain("--workspace <name>");
    expect(help).toContain("~/.agro/workspaces/harness");
    expect(help).toContain("~/.agro/config.json");
    expect(help).toContain("harnessRoot");
    expect(help).not.toMatch(/It requires a running\nsandbox/);
  });
});

describe("runHarnessUninstall", () => {
  const RECEIPT_KEY = "hostHarnesses";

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

  function writeReceipt(dir: string, id: string, prefix: string, binary: string): void {
    writeFileSync(
      hostConfigFile(dir),
      `${JSON.stringify(
        {
          version: 1,
          harnessRoot: dir,
          [RECEIPT_KEY]: {
            [id]: {
              prefix,
              binary,
              binPath: join(prefix, "bin"),
              installedAt: "2026-09-15T00:00:00.000Z",
              workspaceRoot: dir,
            },
          },
        },
        null,
        2,
      )}\n`,
    );
  }

  const receiptsIn = (dir: string): Record<string, unknown> => {
    const config = JSON.parse(readFileSync(hostConfigFile(dir), "utf8")) as Record<string, unknown>;
    return (config[RECEIPT_KEY] ?? {}) as Record<string, unknown>;
  };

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
    const cleared = execCalls(calls).at(-2)!;
    expect(cleared.args.slice(-3)).toEqual(["rm", "-f", `${SANDBOX_HARNESS_PREFIX}/share/agro/harnesses/claude.installed`]);
    expect(execCalls(calls).at(-1)!.args.slice(-3)).toEqual([`/home/sandbox/${INSTALL_SET}`, "harnesses", "claude"]);
    expect(text(out)).toContain("claude: removed from /home/sandbox/.local");
    expect(existsSync(hostConfigFile(home.dir))).toBe(false);
  });

  it("removes from the receipt's prefix on the host and clears the receipt", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "claude", user.prefix, "claude");
    const { calls, run } = hostRunner();
    const { out, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(0);

    const removal = removals(calls)[0];
    expect(removal.cmd).toBe("npm");
    expect(removal.args).toEqual([
      "--prefix",
      user.prefix,
      "uninstall",
      "-g",
      "@anthropic-ai/claude-code",
    ]);
    expect(text(out)).toContain(`claude: removed from ${user.prefix}`);
    expect(text(out)).toContain("claude: cleared the host install record");
    expect(receiptsIn(home.dir)).toEqual({});
  });

  it("removes claude on the host from a receipt recorded under claude-code", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "claude-code", user.prefix, "claude");
    const { calls, run } = hostRunner();
    const { out, err, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(0);
    expect(text(err)).not.toContain("no record of installing");
    expect(removals(calls)[0].args).toContain(user.prefix);
    expect(text(out)).toContain("claude: cleared the host install record");
    expect(receiptsIn(home.dir)).toEqual({});
  });

  it("uses the recorded prefix even when it differs from the current ~/.local", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const oldHome = mkdtempSync(join(tmpdir(), "oh-harness-oldhome-"));
    cleanups.push(oldHome);
    const recordedPrefix = join(oldHome, ".local");
    writeReceipt(home.dir, "claude", recordedPrefix, "claude");
    const { calls, run } = hostRunner();

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        makeIo().io,
      ),
    ).toBe(0);

    const removal = removals(calls)[0];
    expect(removal.args).toContain(recordedPrefix);
    expect(removal.args.some((a) => a.includes(user.dir))).toBe(false);
  });

  it("keeps the receipt when the removal exits non-zero", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "claude", user.prefix, "claude");
    const { run } = hostRunner((cmd) =>
      cmd === "npm" ? { status: 9, stdout: "", stderr: "EACCES" } : undefined,
    );
    const { err, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(9);
    expect(text(err)).toContain("agro harness: removing claude failed (exit 9).");
    expect(Object.keys(receiptsIn(home.dir))).toEqual(["claude"]);
  });

  it("refuses on the host with no recorded install and names --force", async () => {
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
    expect(text(err)).toContain("agro harness: no record of installing claude on this host.");
    expect(text(err)).toContain("Removing it could delete a harness you installed yourself.");
    expect(text(err)).toContain(`Re-run with \`--force\` to remove it from ${user.prefix}.`);
    expect(removals(calls)).toEqual([]);
    expect(calls.every((c) => c.cmd === "docker")).toBe(true);
  });

  it("removes from ~/.local with --force and no recorded install", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = hostRunner();
    const { out, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "claude",
        {
          bin: "agro",
          cwd: root,
          run,
          env: home.env,
          homedir: user.homedir,
          interactive: false,
          force: true,
        },
        io,
      ),
    ).toBe(0);
    expect(removals(calls)[0].args).toContain(user.prefix);
    expect(text(out)).toContain(`claude: removed from ${user.prefix}`);
  });

  it.each([
    ["the sandbox", running],
    ["the host", exited],
  ])("removes nothing for an on-demand harness against %s", async (_where, inspect) => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = makeRunner((c, a) => (isInspect(c, a) ? inspect : undefined));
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

  it("reports an absent binary, removes nothing, and clears a stale receipt", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "claude", user.prefix, "claude");
    const { calls, run } = hostRunner((cmd) =>
      cmd === "claude" ? { status: 1, stdout: "", stderr: "not found" } : undefined,
    );
    const { out, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(0);
    expect(text(out)).toContain("claude: not installed (claude)");
    expect(text(out)).toContain("claude: cleared the host install record");
    expect(removals(calls)).toEqual([]);
    expect(receiptsIn(home.dir)).toEqual({});
  });

  it("removes nothing when the interactive operator answers no", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeReceipt(home.dir, "claude", user.prefix, "claude");
    const { calls, run } = hostRunner();
    const { err, io } = makeIo();
    const asked: string[] = [];

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: true },
        {
          ...io,
          ask: async (q) => {
            asked.push(q);
            return "n";
          },
        },
      ),
    ).toBe(1);
    expect(asked).toEqual([`Remove Claude Code from ${user.prefix}? [y/N]`]);
    expect(text(err)).toContain("agro harness: removed nothing.");
    expect(removals(calls)).toEqual([]);
    expect(Object.keys(receiptsIn(home.dir))).toEqual(["claude"]);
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
      if (cmd === "git" && args[0] === "clone") {
        mkdirSync(join(args[2], ".git"), { recursive: true });
        writeFileSync(join(args[2], "README.md"), "agro\n");
        return { status: 0, stdout: "", stderr: "" };
      }
      return reply(cmd, args) ?? { status: 0, stdout: "", stderr: "" };
    };
    return { calls, run };
  }

  const missing = (binary: string) => (cmd: string): RunResult | undefined =>
    cmd === binary ? { status: 1, stdout: "", stderr: "not found" } : undefined;

  const receiptsIn = (dir: string): Record<string, unknown> => {
    const config = JSON.parse(readFileSync(hostConfigFile(dir), "utf8")) as Record<string, unknown>;
    return (config.hostHarnesses ?? {}) as Record<string, unknown>;
  };

  it("installs on the host with --host", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { calls, run } = noRuntime(missing("claude"));
    const { out, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false, host: true },
        io,
      ),
    ).toBe(0);
    expect(calls.filter((c) => c.cmd === "git")).toHaveLength(0);
    expect(calls.filter((c) => c.cmd === "npm")[0].args).toContain(user.prefix);
    expect(text(out)).toContain(`claude: installed at ${user.prefix}`);
  });

  it("refuses non-interactively with no --host, naming the runtime and the flag", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { calls, run } = noRuntime();
    const { err, io } = makeIo();

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(1);
    expect(text(err)).toBe(
      "agro harness: no container runtime is on PATH.\n" +
        "Or install on the host with \`agro harness install claude --host\`.\n",
    );
    expect(calls.every((c) => c.cmd === "docker")).toBe(true);
  });

  it("asks without claiming the sandbox is stopped, then installs on yes", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(home));
    const { calls, run } = noRuntime(missing("claude"));
    const { io } = makeIo();
    const asked: string[] = [];

    expect(
      await runHarnessInstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: true },
        {
          ...io,
          ask: async (q) => {
            asked.push(q);
            return asked.length === 1 ? "y" : "";
          },
        },
      ),
    ).toBe(0);
    expect(asked[0]).toBe("No container runtime is on PATH. Install Claude Code on the host? [y/N]");
    expect(asked[0]).not.toContain("not running");
    expect(calls.filter((c) => c.cmd === "npm")[0].args).toContain(user.prefix);
  });

  it("uninstalls on the host from the receipt's prefix", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    writeFileSync(
      hostConfigFile(home.dir),
      `${JSON.stringify(
        {
          version: 1,
          harnessRoot: home.dir,
          hostHarnesses: {
            "claude": {
              prefix: user.prefix,
              binary: "claude",
              binPath: join(user.prefix, "bin"),
              installedAt: "2026-09-15T00:00:00.000Z",
              workspaceRoot: home.dir,
            },
          },
        },
        null,
        2,
      )}\n`,
    );
    const { calls, run } = noRuntime();
    const { out, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(0);
    expect(calls.filter((c) => c.cmd === "npm")[0].args).toEqual([
      "--prefix",
      user.prefix,
      "uninstall",
      "-g",
      "@anthropic-ai/claude-code",
    ]);
    expect(text(out)).toContain(`claude: removed from ${user.prefix}`);
    expect(receiptsIn(home.dir)).toEqual({});
  });

  it("refuses an unrecorded uninstall with the receipt message, not a docker error", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    const { run } = noRuntime();
    const { err, io } = makeIo();

    expect(
      await runHarnessUninstall(
        "claude",
        { bin: "agro", cwd: root, run, env: home.env, homedir: user.homedir, interactive: false },
        io,
      ),
    ).toBe(1);
    expect(text(err)).toContain("agro harness: no record of installing claude on this host.");
    expect(text(err)).not.toMatch(/docker/);
  });

  it("leaves list and status probing the host exactly as before", async () => {
    const root = makeRepo();
    const home = emptyStateHome();
    const user = fakeHome();
    mkdirSync(join(defaultRoot(home), ".git"), { recursive: true });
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

  it("keeps the container that SANDBOX_NAME sets", async () => {
    const cwd = registeredSandbox("agro-sbx-1");
    vi.stubEnv("SANDBOX_NAME", "agro-chosen");
    const { calls, run } = sandboxRunner();

    await runHarnessInstall("claude", { bin: "agro", cwd, run, env: HOST, homedir: fakeHome().homedir }, makeIo().io);

    expect(calls.find((c) => isInspect(c.cmd, c.args))!.args).toContain("agro-chosen");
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
  const isLink = (c: EnvCall): boolean => c.args.includes("scripts/link-providers.sh");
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

  it.each(["default", "recorded", "path", "workspace"].flatMap(selection => [false, true].map(installed => ({ selection, installed }))))("binds OpenClaw to the $selection selected host workspace (installed=$installed)", async ({ selection, installed }) => {
    const repo = makeRepo();
    const state = emptyStateHome();
    const user = fakeHome();
    const selected = seedWorkspace(selection === "default" ? defaultRoot(state) : workspace(state, "selected"));
    if (selection === "recorded") {
      writeFileSync(hostConfigFile(state.dir), JSON.stringify({ version: 1, harnessRoot: selected }));
    }
    const { calls, run } = openclawRunner({ installed });
    const { io, out } = makeIo();
    const { OPENCLAW_STATE_DIR: _state, ...env } = state.env;
    expect(await runHarnessInstall("openclaw", {
      bin: "agro", cwd: repo, run, host: true, interactive: false,
      env, homedir: user.homedir,
      ...(selection === "path" ? { path: selected } : {}),
      ...(selection === "workspace" ? { workspace: "selected" } : {}),
    }, io)).toBe(0);
    const configure = calls.find(isConfigure)!;
    expect(configure.args.slice(-4)).toEqual(["configure", selected, join(selected, ".openclaw"), "openclaw"]);
    expect(configure.env?.OPENCLAW_STATE_DIR).toBe(join(selected, ".openclaw"));
    expect(calls.some(isNpmInstall)).toBe(!installed);
    if (!installed) expect(calls.indexOf(configure)).toBeGreaterThan(calls.findIndex(isNpmInstall));
    expect(text(out)).toContain(`OPENCLAW_STATE_DIR=${selected}/.openclaw openclaw\n`);
  });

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

  it("reports no success when the host configuration fails", async () => {
    const repo = makeRepo();
    const state = emptyStateHome();
    const user = fakeHome();
    seedWorkspace(defaultRoot(state));
    const { run } = openclawRunner({ configExit: 3 });
    const { io, out } = makeIo();
    const { OPENCLAW_STATE_DIR: _state, ...env } = state.env;
    expect(await runHarnessInstall("openclaw", {
      bin: "agro", cwd: repo, run, host: true, interactive: false, env, homedir: user.homedir,
    }, io)).toBe(3);
    expect(text(out)).not.toMatch(success);
    expect(existsSync(hostConfigFile(state.dir))).toBe(false);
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

  it("refuses a conflicting inherited state directory on the host before linking providers", async () => {
    const repo = makeRepo();
    const state = emptyStateHome();
    const user = fakeHome();
    const selected = seedWorkspace(defaultRoot(state));
    const { calls, run } = openclawRunner();
    const { io, err } = makeIo();
    expect(await runHarnessInstall("openclaw", {
      bin: "agro", cwd: repo, run, host: true, interactive: false, homedir: user.homedir,
      env: { ...state.env, OPENCLAW_STATE_DIR: join(user.dir, ".openclaw") },
    }, io)).toBe(1);
    expect(calls.some(c => isLink(c) || isConfigure(c) || isNpmInstall(c))).toBe(false);
    expect(text(err)).toContain(join(user.dir, ".openclaw"));
    expect(text(err)).toContain(`${selected}/.openclaw`);
    expect(existsSync(hostConfigFile(state.dir))).toBe(false);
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

describe("the node user of the registry sandbox", () => {
  const HOST: NodeJS.ProcessEnv = { ...process.env, AGRO_EXECUTION_TARGET: "docker-compose" };
  const isLabelRead = (cmd: string, args: string[]): boolean =>
    cmd === "docker" && args[0] === "container" && args[1] === "inspect";

  function labeledRunner(label: string): { calls: RecordedCall[]; run: LifecycleRunner } {
    return makeRunner((cmd, args) => {
      if (isInspect(cmd, args)) return running;
      if (isLabelRead(cmd, args)) return { status: 0, stdout: `${label}\n`, stderr: "" };
      return undefined;
    });
  }

  const execUsers = (calls: RecordedCall[]): Set<string> =>
    new Set(execCalls(calls).map((c) => c.args[c.args.indexOf("-u") + 1]));

  it.each([
    ["an unlabeled", "", "sandbox"],
    ["a labeled", "mifune", "mifune"],
  ])("install, list, and uninstall reach %s container as -u %s", async (_kind, label, user) => {
    const root = makeRepo();
    const homedir = fakeHome().homedir;
    const opts = { bin: "agro", cwd: root, env: HOST, homedir, interactive: false };

    const installed = labeledRunner(label);
    expect(await runHarnessInstall("claude", { ...opts, run: installed.run }, makeIo().io)).toBe(0);
    const listed = labeledRunner(label);
    expect(await runHarnessList({ ...opts, run: listed.run, json: true }, makeIo().io)).toBe(0);
    const removed = labeledRunner(label);
    expect(await runHarnessUninstall("claude", { ...opts, run: removed.run }, makeIo().io)).toBe(0);

    for (const calls of [installed.calls, listed.calls, removed.calls]) {
      expect(calls.filter((c) => isLabelRead(c.cmd, c.args))).toHaveLength(1);
      expect(execUsers(calls)).toEqual(new Set([user]));
    }
    const install = execCalls(installed.calls).find((c) => c.args.includes("@anthropic-ai/claude-code"))!;
    expect(install.args).toContain(`/home/${user}/.local`);
    expect(execCalls(installed.calls).at(-1)!.args).toContain(`/home/${user}/${INSTALL_SET}`);
    expect(execCalls(removed.calls).at(-2)!.args.at(-1)).toBe(`/home/${user}/.local/share/agro/harnesses/claude.installed`);
  });
});

import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { AGRO_COMMANDS, INSTALLER_SUBCOMMANDS, TOOL_SUBCOMMANDS } from "../command-table.js";
import { runToolSetup, T3_MOBILE_ACTIONS, type T3MobileHost } from "../commands/t3-mobile.js";
import type { LifecycleRunner, RunResult } from "../lib/execution/runner.js";
import { findTool } from "../lib/tools/catalog.js";

const HOME = "/home/node";
const PREFIX = `${HOME}/.local`;
const AGRO_HOME = "/fake/agro-home";
const DEFAULT_HARNESS = `${AGRO_HOME}/workspaces/harness`;
const SANDBOX_HARNESS = `${HOME}/harness`;
const scriptIn = (root: string) => `${root}/.agro/scripts/tailscaled.sh`;
const SCRIPT = scriptIn(DEFAULT_HARNESS);

function cwdChain(): string[] {
  const chain = [process.cwd()];
  for (let parent = dirname(chain[0]); parent !== chain.at(-1); parent = dirname(parent)) chain.push(parent);
  return chain;
}

const RECORDED_HOME = mkdtempSync(join(tmpdir(), "agro-t3-mobile-home-"));
writeFileSync(join(RECORDED_HOME, "config.json"), JSON.stringify({ version: 1, harnessRoot: "/srv/harness" }));
afterAll(() => rmSync(RECORDED_HOME, { recursive: true, force: true }));

interface FakeHostOptions {
  installed?: boolean;
  daemonDir?: string | null;
  t3?: boolean;
  scriptRoots?: string[];
  inSandbox?: boolean;
  agroHome?: string;
  root?: { passwd: string; projectRoot?: string };
}

function fakeHost(o: FakeHostOptions) {
  const paths = new Set<string>();
  if (o.installed !== false) {
    paths.add(`${PREFIX}/bin/tailscale`);
    if (o.daemonDir !== null) paths.add(`${o.daemonDir ?? `${PREFIX}/bin`}/tailscaled`);
  }
  if (o.t3) paths.add(`${PREFIX}/bin/t3`);
  for (const root of o.scriptRoots ?? [DEFAULT_HARNESS]) paths.add(scriptIn(root));
  const host: T3MobileHost = {
    env: {
      PATH: "/usr/bin:/bin",
      HOME,
      AGRO_HOME: o.agroHome ?? AGRO_HOME,
      ...(o.inSandbox ? { AGRO_EXECUTION_TARGET: "local" } : { AGRO_EXECUTION_TARGET: "docker-compose" }),
      ...(o.root?.projectRoot ? { AGRO_PROJECT_ROOT: o.root.projectRoot } : {}),
    },
    home: HOME,
    exists: (path) => paths.has(path),
    ...(o.root ? { uid: 0, passwd: () => o.root!.passwd } : { uid: 1000, passwd: () => "" }),
  };
  return { host, paths };
}

type Responder = (argv: string[]) => RunResult | undefined;

async function invoke(action: string, o: FakeHostOptions, respond: (paths: Set<string>) => Responder) {
  const fake = fakeHost(o);
  const responder = respond(fake.paths);
  const calls: string[][] = [];
  const envs: (NodeJS.ProcessEnv | undefined)[] = [];
  const stdios: string[] = [];
  const cwds: (string | undefined)[] = [];
  const run: LifecycleRunner = (cmd, args, runOpts) => {
    const argv = [cmd, ...args];
    calls.push(argv);
    envs.push(runOpts.env);
    stdios.push(runOpts.stdio);
    cwds.push(runOpts.cwd);
    return responder(argv) ?? { status: 0 };
  };
  const out: string[] = [];
  const err: string[] = [];
  const io = { stdout: (s: string) => void out.push(s), stderr: (s: string) => void err.push(s) };
  const code = await runToolSetup(["t3-mobile", action], { bin: "agro", run, host: fake.host }, io);
  return { code, calls, envs, stdios, cwds, stdout: out.join(""), stderr: err.join(""), ...fake };
}

const enable = (o: FakeHostOptions, respond: (paths: Set<string>) => Responder) => invoke("enable", o, respond);

const DAEMON_START = ["bash", SCRIPT];
const isDaemonStart = (argv: string[]) => argv.join("\0") === DAEMON_START.join("\0");
const UPSTREAM_ENABLE = [
  ["tailscale", "up"],
  ["tailscale", "serve", "--bg", "--https=443", "http://127.0.0.1:3773"],
];
const NPX_PAIR = ["npx", "--yes", "t3@latest", "pair", "--tailscale"];
const T3_PAIR = ["t3", "pair", "--tailscale"];
const isUpstream = (argv: string[]) =>
  [...UPSTREAM_ENABLE, NPX_PAIR, T3_PAIR].some((u) => u.join("\0") === argv.join("\0"));

describe("agro tool setup t3-mobile enable — daemon", () => {
  it("runs the control-directory tailscaled.sh once with inherited stdio before tailscale up", async () => {
    const r = await enable({}, () => () => undefined);
    expect(r.code).toBe(0);
    expect(r.calls).toEqual([DAEMON_START, ...UPSTREAM_ENABLE, NPX_PAIR]);
    expect(r.stdios[0]).toBe("inherit");
    expect(r.calls.flat()).not.toContain("docker");
    expect(r.calls.some((c) => c[0] === "sudo" || c[0] === "tmux")).toBe(false);
  });

  it("puts the install prefix bin first on PATH for the script", async () => {
    const r = await enable({}, () => () => undefined);
    expect(r.envs[0]?.PATH?.split(":")[0]).toBe(`${PREFIX}/bin`);
    expect(r.envs[0]?.NPM_USER_PREFIX).toBe(PREFIX);
  });

  it.each(["enable", "pair"])("runs each command of %s in the user home, not in the current folder", async (action) => {
    const r = await invoke(action, {}, () => () => undefined);
    expect(r.code).toBe(0);
    expect(r.calls).toContainEqual(NPX_PAIR);
    expect(r.cwds).toEqual(r.calls.map(() => HOME));
  });

  it("a failing script stops enable with its exit status, names it on stderr, and runs no tailscale up", async () => {
    const r = await enable({}, () => (argv) => (isDaemonStart(argv) ? { status: 7 } : undefined));
    expect(r.code).toBe(7);
    expect(r.calls).toEqual([DAEMON_START]);
    expect(r.stderr).toContain("tailscaled.sh exited 7");
    expect(r.stderr.trim().split("\n")).toHaveLength(1);
  });

  it("a script that cannot start exits 1 and runs no tailscale up", async () => {
    const r = await enable({}, () => (argv) =>
      isDaemonStart(argv) ? { status: null, error: { code: "ENOENT", message: "spawn bash ENOENT" } } : undefined,
    );
    expect(r.code).toBe(1);
    expect(r.calls.some(isUpstream)).toBe(false);
  });

  it("uses the recorded harnessRoot copy", async () => {
    const r = await enable({ agroHome: RECORDED_HOME, scriptRoots: ["/srv/harness", DEFAULT_HARNESS] }, () => () => undefined);
    expect(r.code).toBe(0);
    expect(r.calls[0]).toEqual(["bash", scriptIn("/srv/harness")]);
  });

  it("inside the sandbox the sandbox checkout wins over the recorded harness", async () => {
    const r = await enable(
      { inSandbox: true, agroHome: RECORDED_HOME, scriptRoots: ["/srv/harness", SANDBOX_HARNESS] },
      () => () => undefined,
    );
    expect(r.code).toBe(0);
    expect(r.calls[0]).toEqual(["bash", scriptIn(SANDBOX_HARNESS)]);
  });

  it.each([
    ["the project root", "/home/mifune/projects/x"],
    ["no project root", undefined],
  ])("a root caller inside the sandbox finds the node account's harness checkout through %s", async (_kind, projectRoot) => {
    const passwd = "root:x:0:0:root:/root:/bin/bash\nmifune:x:501:20::/home/mifune:/bin/zsh\n";
    const r = await enable(
      { inSandbox: true, agroHome: RECORDED_HOME, scriptRoots: ["/srv/harness", "/home/mifune/harness"], root: { passwd, projectRoot } },
      () => () => undefined,
    );
    expect(r.code).toBe(0);
    expect(r.calls[0]).toEqual(["bash", "/home/mifune/harness/.agro/scripts/tailscaled.sh"]);
  });

  it("inside the sandbox falls back to the recorded harness when the checkout lacks the script", async () => {
    const r = await enable({ inSandbox: true, agroHome: RECORDED_HOME, scriptRoots: ["/srv/harness"] }, () => () => undefined);
    expect(r.code).toBe(0);
    expect(r.calls[0]).toEqual(["bash", scriptIn("/srv/harness")]);
  });

  it("never runs a script from the current directory or its parents, even with no harness copy", async () => {
    const r = await enable({ scriptRoots: cwdChain() }, () => () => undefined);
    expect(r.code).toBe(1);
    expect(r.calls).toEqual([]);
    expect(r.stderr).toContain(scriptIn(DEFAULT_HARNESS));
  });

  it("runs the harness copy, not a script planted in the current directory", async () => {
    const r = await enable({ scriptRoots: [...cwdChain(), DEFAULT_HARNESS] }, () => () => undefined);
    expect(r.code).toBe(0);
    expect(r.calls.filter((c) => c[0] === "bash")).toEqual([DAEMON_START]);
  });

  it("no harness script exits 1 with one stderr line naming the expected path before any install", async () => {
    const r = await enable({ installed: false, scriptRoots: [] }, () => () => undefined);
    expect(r.code).toBe(1);
    expect(r.calls).toEqual([]);
    expect(r.stderr).toContain(scriptIn(DEFAULT_HARNESS));
    expect(r.stderr.trim().split("\n")).toHaveLength(1);
  });

  it("no harness script inside the sandbox names the sandbox and recorded harness paths", async () => {
    const r = await enable({ inSandbox: true, agroHome: RECORDED_HOME, scriptRoots: [] }, () => () => undefined);
    expect(r.code).toBe(1);
    expect(r.calls).toEqual([]);
    expect(r.stderr).toContain(scriptIn(SANDBOX_HARNESS));
    expect(r.stderr).toContain(scriptIn("/srv/harness"));
  });

  it("a missing tailscale binary runs the catalog installArgv on this machine before the script", async () => {
    const installArgv = [...(findTool("tailscale")?.installArgv ?? [])];
    const r = await enable({ installed: false }, (paths) => (argv) => {
      if (argv.join("\0") === installArgv.join("\0")) {
        paths.add(`${PREFIX}/bin/tailscale`);
        paths.add(`${PREFIX}/bin/tailscaled`);
      }
      return undefined;
    });
    expect(installArgv.length).toBeGreaterThan(0);
    expect(r.code).toBe(0);
    expect(r.calls.slice(0, 2)).toEqual([installArgv, DAEMON_START]);
    expect(r.envs[0]?.NPM_USER_PREFIX).toBe(PREFIX);
    expect(r.stdout).toContain("installing Tailscale on this machine");
  });

  it("a failed catalog install stops enable with its exit status before the script", async () => {
    const r = await enable({ installed: false }, () => (argv) => (argv[0] === "bash" ? { status: 3 } : undefined));
    expect(r.code).toBe(3);
    expect(r.calls).toHaveLength(1);
    expect(r.calls.some(isDaemonStart)).toBe(false);
  });

  it("an installed tailscale skips the catalog install", async () => {
    const r = await enable({}, () => () => undefined);
    expect(r.stdout).not.toContain("installing Tailscale");
    expect(r.calls[0]).toEqual(DAEMON_START);
  });

  it("no tailscaled anywhere exits 1 with one stderr line naming the prefix path and runs no script or upstream", async () => {
    const r = await enable({ daemonDir: null }, () => () => undefined);
    expect(r.code).toBe(1);
    expect(r.calls).toEqual([]);
    expect(r.stderr).toContain(`${PREFIX}/bin/tailscaled`);
    expect(r.stderr.trim().split("\n")).toHaveLength(1);
  });

  it("an install that leaves no tailscaled exits 1 before the script", async () => {
    const installArgv = [...(findTool("tailscale")?.installArgv ?? [])];
    const r = await enable({ installed: false }, (paths) => (argv) => {
      if (argv.join("\0") === installArgv.join("\0")) paths.add(`${PREFIX}/bin/tailscale`);
      return undefined;
    });
    expect(r.code).toBe(1);
    expect(r.calls).toEqual([installArgv]);
    expect(r.stderr).toContain(`${PREFIX}/bin/tailscaled`);
  });

  it("a tailscaled elsewhere on PATH satisfies the daemon check", async () => {
    const r = await enable({ daemonDir: "/usr/bin" }, () => () => undefined);
    expect(r.code).toBe(0);
    expect(r.calls[0]).toEqual(DAEMON_START);
  });
});


const daemonUp: Responder = () => undefined;

describe("agro tool setup t3-mobile enable — a script in the home of a docker node", () => {
  it.each(["recorded", "linked default", "linked control folder", "sandbox"])("runs nothing for a planted script (%s)", async (door) => {
    const agroHome = mkdtempSync(join(tmpdir(), "agro-t3-mobile-nodes-"));
    try {
      const planted = join(agroHome, "nodes", "alpha");
      const harness = join(agroHome, "workspaces", "harness");
      mkdirSync(dirname(scriptIn(planted)), { recursive: true });
      writeFileSync(scriptIn(planted), "");
      mkdirSync(dirname(harness));
      if (door === "recorded" || door === "sandbox") writeFileSync(join(agroHome, "config.json"), JSON.stringify({ version: 1, harnessRoot: planted }));
      if (door === "linked default") symlinkSync(planted, harness);
      if (door === "linked control folder") {
        mkdirSync(harness);
        symlinkSync(join(planted, ".agro"), join(harness, ".agro"));
      }
      const root = door.startsWith("linked") ? harness : planted;
      expect(existsSync(scriptIn(root))).toBe(true);
      const r = await enable({ agroHome, scriptRoots: [root], inSandbox: door === "sandbox" }, () => () => undefined);
      expect(r.code).toBe(1);
      expect(r.calls).toEqual([]);
      expect(r.stderr).toContain(`${door === "sandbox" ? "" : `outside ${join(agroHome, "nodes")}`}\n`);
      expect(r.stderr).toContain("tailscaled.sh not found at ");
    } finally {
      rmSync(agroHome, { recursive: true, force: true });
    }
  });
});

describe("agro tool setup t3-mobile — upstream commands", () => {
  it("enable runs tailscale up, serve, then pair after the daemon step", async () => {
    const r = await enable({}, () => daemonUp);
    expect(r.code).toBe(0);
    expect(r.calls).toEqual([DAEMON_START, ...UPSTREAM_ENABLE, NPX_PAIR]);
  });

  it("enable stops at a failed tailscale up and exits with its status", async () => {
    const r = await enable({}, () => (argv) => (argv.join(" ") === "tailscale up" ? { status: 1 } : daemonUp(argv)));
    expect(r.code).toBe(1);
    expect(r.calls).toEqual([DAEMON_START, ["tailscale", "up"]]);
  });

  it("enable passes through the serve exit status and skips pair", async () => {
    const r = await enable({}, () => (argv) =>
      argv[0] === "tailscale" && argv[1] === "serve" ? { status: 3 } : daemonUp(argv),
    );
    expect(r.code).toBe(3);
    expect(r.calls.at(-1)).toEqual(UPSTREAM_ENABLE[1]);
    expect(r.calls).not.toContainEqual(NPX_PAIR);
  });

  it("enable uses t3 on PATH for the pair step", async () => {
    const r = await enable({ t3: true }, () => daemonUp);
    expect(r.code).toBe(0);
    expect(r.calls.at(-1)).toEqual(T3_PAIR);
  });

  it("pair uses t3 on PATH when present", async () => {
    const r = await invoke("pair", { t3: true }, () => daemonUp);
    expect(r.code).toBe(0);
    expect(r.calls).toEqual([T3_PAIR]);
  });

  it("pair falls back to npx t3@latest when t3 is not on PATH", async () => {
    const r = await invoke("pair", {}, () => daemonUp);
    expect(r.code).toBe(0);
    expect(r.calls).toEqual([NPX_PAIR]);
  });

  it("pair passes through the pair exit status", async () => {
    const r = await invoke("pair", {}, () => () => ({ status: 5 }));
    expect(r.code).toBe(5);
  });

  it("disable turns off the 443 Serve mapping", async () => {
    const r = await invoke("disable", {}, () => () => undefined);
    expect(r.code).toBe(0);
    expect(r.calls).toEqual([["tailscale", "serve", "--https=443", "off"]]);
  });

  it("disable passes through its exit status", async () => {
    const r = await invoke("disable", {}, () => () => ({ status: 6 }));
    expect(r.code).toBe(6);
  });

  it("status runs tailscale status then serve status and exits 0", async () => {
    const r = await invoke("status", {}, () => () => undefined);
    expect(r.code).toBe(0);
    expect(r.calls).toEqual([
      ["tailscale", "status"],
      ["tailscale", "serve", "status"],
    ]);
  });

  it("status runs serve status after a failed tailscale status and returns the first failure", async () => {
    const r = await invoke("status", {}, () => (argv) =>
      argv.join(" ") === "tailscale status" ? { status: 1 } : { status: 2 },
    );
    expect(r.code).toBe(1);
    expect(r.calls).toEqual([
      ["tailscale", "status"],
      ["tailscale", "serve", "status"],
    ]);
  });

  it("status returns the serve status exit when only it fails", async () => {
    const r = await invoke("status", {}, () => (argv) => (argv[1] === "serve" ? { status: 3 } : undefined));
    expect(r.code).toBe(3);
  });

  it("a command that cannot start exits 1 with one stderr line naming it", async () => {
    const r = await invoke("disable", {}, () => () => ({
      status: null,
      error: { code: "ENOENT", message: "spawn tailscale ENOENT" },
    }));
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("tailscale serve --https=443 off");
    expect(r.stderr.trim().split("\n")).toHaveLength(1);
  });

  it.each([["enable"], ["pair"], ["disable"], ["status"]])(
    "%s runs every upstream command with inherited stdio",
    async (action) => {
      const r = await invoke(action, {}, () => daemonUp);
      const upstream = r.calls.map((c, i) => [c, r.stdios[i]] as const);
      expect(upstream.length).toBeGreaterThan(0);
      for (const [, stdio] of upstream) expect(stdio).toBe("inherit");
    },
  );

  it("puts the install prefix bin first on PATH for upstream commands", async () => {
    const r = await invoke("status", {}, () => () => undefined);
    for (const env of r.envs) expect(env?.PATH?.split(":")[0]).toBe(`${PREFIX}/bin`);
  });
});

async function setup(rest: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const calls: string[][] = [];
  const run: LifecycleRunner = (cmd, args) => {
    calls.push([cmd, ...args]);
    return { status: 0 };
  };
  const io = { stdout: (s: string) => void out.push(s), stderr: (s: string) => void err.push(s) };
  const code = await runToolSetup(rest, { bin: "agro", run, host: fakeHost({}).host }, io);
  return { code, calls, stdout: out.join(""), stderr: err.join("") };
}

describe("agro tool setup — verb table", () => {
  it("gives tool its own verb list with setup and leaves harness unchanged", () => {
    expect(TOOL_SUBCOMMANDS).toEqual([...INSTALLER_SUBCOMMANDS, "setup"]);
    expect(AGRO_COMMANDS.tool).toEqual(TOOL_SUBCOMMANDS);
    expect(AGRO_COMMANDS.harness).toEqual(INSTALLER_SUBCOMMANDS);
    expect(AGRO_COMMANDS.harness).not.toContain("setup");
  });
});

describe("agro tool setup t3-mobile — parse", () => {
  it("names exactly the four actions", () => {
    expect([...T3_MOBILE_ACTIONS]).toEqual(["enable", "pair", "disable", "status"]);
  });

  it("exits 2 with usage on stderr when the target is missing", async () => {
    const r = await setup([]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("Usage:");
    expect(r.stderr).toContain("agro tool setup t3-mobile <enable|pair|disable|status>");
    expect(r.stdout).toBe("");
  });

  it("exits 2 with usage on stderr for an unknown target", async () => {
    const r = await setup(["rdp", "enable"]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('unknown target "rdp"');
    expect(r.stderr).toContain("Usage:");
    expect(r.stdout).toBe("");
  });

  it("exits 2 with usage on stderr when the action is missing", async () => {
    const r = await setup(["t3-mobile"]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("Usage:");
    expect(r.stdout).toBe("");
  });

  it("exits 2 with usage on stderr for an unknown action", async () => {
    const r = await setup(["t3-mobile", "update"]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('unknown action "update"');
    expect(r.stderr).toContain("Usage:");
    expect(r.stdout).toBe("");
  });

  it("exits 2 with usage on stderr for an extra argument", async () => {
    const r = await setup(["t3-mobile", "enable", "now"]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('unexpected argument "now"');
    expect(r.stderr).toContain("Usage:");
    expect(r.stdout).toBe("");
  });
});

describe("agro tool setup t3-mobile — help", () => {
  it.each([["--help"], ["-h"]])("prints the four actions on stdout for %s and exits 0", async (flag) => {
    const r = await setup(["t3-mobile", flag]);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    for (const action of T3_MOBILE_ACTIONS) {
      expect(r.stdout).toMatch(new RegExp(`^ {2}agro tool setup t3-mobile ${action} +\\S.*$`, "m"));
    }
    const actionLines = r.stdout.split("\n").filter((l) => /^ {2}agro tool setup t3-mobile [a-z]+ /.test(l));
    expect(actionLines).toHaveLength(4);
  });

  it("prints setup usage on stdout for agro tool setup --help and exits 0", async () => {
    const r = await setup(["--help"]);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    expect(r.stdout).toContain("agro tool setup t3-mobile <enable|pair|disable|status>");
  });
});

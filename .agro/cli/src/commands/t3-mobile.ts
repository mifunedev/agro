import { existsSync } from "node:fs";
import { userInfo } from "node:os";
import { delimiter, join } from "node:path";
import { isHelpFlag } from "../command-table.js";
import { isOneOf } from "../command-table.js";
import { runningInsideSandbox } from "../lib/execution/detect.js";
import { spawnRunner, type LifecycleRunner, type RunResult } from "../lib/execution/runner.js";
import { brainHarnessRoot } from "../lib/hands/provider.js";
import { isInNodesTree, nodesRoot } from "../lib/host-config.js";
import { resolveControlDir } from "../lib/layout.js";
import { findTool } from "../lib/tools/catalog.js";
import { nodeHomeOf, readPasswd, type PasswdReader } from "../lib/node-user.js";
import type { LifecycleIO } from "./lifecycle.js";

export const SETUP_TARGETS = ["t3-mobile"] as const;
export const T3_MOBILE_ACTIONS = ["enable", "pair", "disable", "status"] as const;

export type T3MobileAction = (typeof T3_MOBILE_ACTIONS)[number];

export interface T3MobileHost {
  env: NodeJS.ProcessEnv;
  home: string;
  exists: (path: string) => boolean;
  uid?: number;
  passwd?: PasswdReader;
}

export interface T3MobileOptions {
  bin: string;
  run?: LifecycleRunner;
  host?: T3MobileHost;
}

const USAGE_EXIT = 2;
const DAEMON_SCRIPT = "tailscaled.sh";

const ACTION_SUMMARIES: Readonly<Record<T3MobileAction, string>> = {
  enable: "Start Tailscale, publish T3 Code over Serve, then pair a phone",
  pair: "Pair a phone with the running T3 Code server",
  disable: "Remove the Tailscale Serve mapping for T3 Code",
  status: "Show Tailscale status and the Serve mapping",
};

export function t3MobileUsage(bin: string): string {
  const width = Math.max(...T3_MOBILE_ACTIONS.map((a) => a.length));
  const lines = T3_MOBILE_ACTIONS.map(
    (a) => `  ${bin} tool setup t3-mobile ${a.padEnd(width)}  ${ACTION_SUMMARIES[a]}`,
  );
  return `${bin} tool setup — Set up a tool on this machine

Usage:
  ${bin} tool setup t3-mobile <enable|pair|disable|status>

Actions:
${lines.join("\n")}
`;
}

export async function runToolSetup(rest: string[], opts: T3MobileOptions, io: LifecycleIO): Promise<number> {
  const [target, action, ...extra] = rest;
  const usageError = (message: string): number => {
    io.stderr(`${opts.bin} tool setup: ${message}\n\n${t3MobileUsage(opts.bin)}`);
    return USAGE_EXIT;
  };
  if (isHelpFlag(target)) {
    io.stdout(t3MobileUsage(opts.bin));
    return 0;
  }
  if (target === undefined) return usageError("a target is required");
  if (!isOneOf(SETUP_TARGETS, target)) return usageError(`unknown target "${target}" — expected t3-mobile`);
  if (isHelpFlag(action)) {
    io.stdout(t3MobileUsage(opts.bin));
    return 0;
  }
  if (action === undefined) return usageError("an action is required");
  if (!isOneOf(T3_MOBILE_ACTIONS, action)) {
    return usageError(`unknown action "${action}" — expected ${T3_MOBILE_ACTIONS.join(", ")}`);
  }
  if (extra.length > 0) return usageError(`unexpected argument "${extra[0]}"`);
  return runT3MobileSetup(action, opts, io);
}

export async function runT3MobileSetup(
  action: T3MobileAction,
  opts: T3MobileOptions,
  io: LifecycleIO,
): Promise<number> {
  const ctx = setupContext(opts, io);
  const pairArgv = ctx.onPath("t3") === undefined ? NPX_PAIR_ARGV : T3_PAIR_ARGV;
  switch (action) {
    case "enable": {
      const failed = ensureDaemon(ctx);
      if (failed !== 0) return failed;
      return runInOrder(ctx, [TAILSCALE_UP_ARGV, SERVE_ARGV, pairArgv]);
    }
    case "pair":
      return runInOrder(ctx, [pairArgv]);
    case "disable":
      return runInOrder(ctx, [SERVE_OFF_ARGV]);
    case "status":
      return runAll(ctx, [STATUS_ARGV, SERVE_STATUS_ARGV]);
  }
}

const TAILSCALE_UP_ARGV = ["tailscale", "up"];
const SERVE_ARGV = ["tailscale", "serve", "--bg", "--https=443", "http://127.0.0.1:3773"];
const SERVE_OFF_ARGV = ["tailscale", "serve", "--https=443", "off"];
const STATUS_ARGV = ["tailscale", "status"];
const SERVE_STATUS_ARGV = ["tailscale", "serve", "status"];
const T3_PAIR_ARGV = ["t3", "pair", "--tailscale"];
const NPX_PAIR_ARGV = ["npx", "--yes", "t3@latest", "pair", "--tailscale"];

interface SetupContext {
  bin: string;
  io: LifecycleIO;
  host: T3MobileHost;
  binDir: string;
  onPath: (binary: string) => string | undefined;
  step: (argv: readonly string[], what?: string) => number | undefined;
}

function setupContext(opts: T3MobileOptions, io: LifecycleIO): SetupContext {
  const run = opts.run ?? spawnRunner;
  const host = opts.host ?? defaultHost();
  const prefix = host.env.NPM_USER_PREFIX || join(host.home, ".local");
  const binDir = join(prefix, "bin");
  const env: NodeJS.ProcessEnv = {
    ...host.env,
    HOME: host.home,
    NPM_USER_PREFIX: prefix,
    PATH: [binDir, ...(host.env.PATH ?? "").split(delimiter).filter((p) => p !== "" && p !== binDir)].join(delimiter),
  };
  const pathDirs = (env.PATH ?? "").split(delimiter);
  return {
    bin: opts.bin,
    io,
    host,
    binDir,
    onPath: (binary) => pathDirs.find((dir) => host.exists(join(dir, binary))),
    step: (argv, what = argv.join(" ")) => {
      const r = run(argv[0], argv.slice(1), { stdio: "inherit", env, cwd: host.home });
      return r.error || r.status !== 0 ? stepFailure(io, opts.bin, what, r) : undefined;
    },
  };
}

function runInOrder(ctx: SetupContext, commands: readonly (readonly string[])[]): number {
  for (const argv of commands) {
    const failed = ctx.step(argv);
    if (failed !== undefined) return failed;
  }
  return 0;
}

function runAll(ctx: SetupContext, commands: readonly (readonly string[])[]): number {
  const results = commands.map((argv) => ctx.step(argv));
  return results.find((failed) => failed !== undefined) ?? 0;
}

function defaultHost(): T3MobileHost {
  return {
    env: process.env,
    home: userInfo().homedir,
    exists: existsSync,
  };
}

function stepFailure(io: LifecycleIO, bin: string, what: string, r: RunResult): number {
  if (r.error) {
    io.stderr(`${bin} tool setup t3-mobile: failed to run ${what}${r.error.message ? ` (${r.error.message})` : ""}\n`);
    return 1;
  }
  io.stderr(`${bin} tool setup t3-mobile: ${what} exited ${r.status ?? 1}\n`);
  return r.status ?? 1;
}

function daemonScriptIn(root: string): string {
  return join(resolveControlDir(root), "scripts", DAEMON_SCRIPT);
}

function harnessRoots(host: T3MobileHost): string[] {
  const recorded = brainHarnessRoot(host.env, host.home);
  const roots = recorded === undefined ? [] : [recorded];
  if (!runningInsideSandbox(host.env, host.exists)) return roots;
  const home = nodeHomeOf(host.uid ?? userInfo().uid, host.home, host.passwd ?? readPasswd, host.env);
  return [join(home, "harness"), ...roots];
}

function findDaemonScript(host: T3MobileHost): { script?: string; expected: string } {
  const paths = harnessRoots(host).map(daemonScriptIn);
  const present = paths.filter((path) => host.exists(path));
  const script = present.find((path) => !isInNodesTree(path, host.env, host.home));
  const refused = paths.length === 0 || present.length > 0;
  const places = paths.join(" or ") || "a harness root";
  return { script, expected: refused ? `${places} outside ${nodesRoot(host.env, host.home)}` : places };
}

function ensureDaemon(ctx: SetupContext): number {
  const { io, host, binDir, onPath, step } = ctx;
  const { script, expected } = findDaemonScript(host);
  if (script === undefined) {
    io.stderr(
      `${ctx.bin} tool setup t3-mobile: ${DAEMON_SCRIPT} not found at ${expected}\n`,
    );
    return 1;
  }

  if (onPath("tailscale") === undefined) {
    const installArgv = findTool("tailscale")?.installArgv;
    if (installArgv === undefined) {
      io.stderr(`${ctx.bin} tool setup t3-mobile: the tool catalog has no tailscale installer\n`);
      return 1;
    }
    io.stdout("installing Tailscale on this machine…\n");
    const failed = step([...installArgv], "the tailscale install");
    if (failed !== undefined) return failed;
  }

  if (onPath("tailscaled") === undefined) {
    io.stderr(`${ctx.bin} tool setup t3-mobile: tailscaled not found on PATH or at ${join(binDir, "tailscaled")}\n`);
    return 1;
  }

  return step(["bash", script], "scripts/tailscaled.sh") ?? 0;
}

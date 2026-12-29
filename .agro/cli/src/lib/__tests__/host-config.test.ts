import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertWorkspaceName,
  defaultHarnessRoot,
  hostConfigPath,
  isInNodesTree,
  nodeHomePath,
  nodesRoot,
  readHostConfig,
  readHostPath,
  resolveHarnessRoot,
  validateHostConfig,
  workspaceRoot,
  workspacesRoot,
  writeHostConfig,
} from "../host-config.js";
import { SANDBOX_NAME_PATTERN } from "../registry.js";

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function makeTemp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  cleanups.push(dir);
  return dir;
}

const OVERRIDDEN_HOME = join(tmpdir(), "host-config-home-never-read");

function stateHome(name: string): NodeJS.ProcessEnv {
  const base = makeTemp("host-config-");
  const home = join(base, name);
  mkdirSync(home, { recursive: true });
  return { AGRO_HOME: home };
}

function userHome(shape: "legacy-registry" | "agro-registry" | "split" | "clean"): string {
  const home = makeTemp("host-config-home-");
  if (shape === "legacy-registry" || shape === "split") {
    mkdirSync(join(home, ".agro", "sandboxes"), { recursive: true });
  }
  if (shape === "agro-registry" || shape === "split") {
    mkdirSync(join(home, ".agro", "sandboxes"), { recursive: true });
  }
  return home;
}

describe("hostConfigPath", () => {
  it("names config.json under the state home an override chooses", () => {
    const env = stateHome(".agro");
    expect(hostConfigPath(env, OVERRIDDEN_HOME)).toBe(join(env.AGRO_HOME!, "config.json"));
  });

  it("names <home>/.agro/config.json in a clean home", () => {
    const home = userHome("clean");
    expect(hostConfigPath({}, home)).toBe(join(home, ".agro", "config.json"));
  });

  it("names config.json on a home that carries a legacy registry, never a project config file", () => {
    const home = userHome("legacy-registry");
    const path = hostConfigPath({}, home);
    expect(path).toBe(join(home, ".agro", "config.json"));
    expect(path.endsWith("agro.json")).toBe(false);
    expect(path.endsWith("agro.json")).toBe(false);
  });

  it("round-trips a config through <home>/.agro/config.json", () => {
    const home = userHome("clean");
    writeHostConfig({ version: 1, harnessRoot: "/srv/recorded" }, {}, home);
    expect(existsSync(join(home, ".agro", "config.json"))).toBe(true);
    expect(readHostConfig({}, home).harnessRoot).toBe("/srv/recorded");
    expect(resolveHarnessRoot(undefined, {}, home)).toBe("/srv/recorded");
  });
});

describe("workspace roots", () => {
  it("names <home>/.agro/workspaces/<name>", () => {
    const home = userHome("clean");
    expect(workspaceRoot("acme", {}, home)).toBe(join(home, ".agro", "workspaces", "acme"));
    expect(workspacesRoot({}, home)).toBe(join(home, ".agro", "workspaces"));
  });

  it("sits beside the sandbox registry, never at the state home root", () => {
    const home = userHome("clean");
    const root = defaultHarnessRoot({}, home);
    expect(root).toBe(join(home, ".agro", "workspaces", "harness"));
    expect(root).not.toBe(join(home, ".agro"));
    expect(root.startsWith(join(home, ".agro", "sandboxes"))).toBe(false);
  });

  it("validates a workspace name exactly as a sandbox name", () => {
    const home = userHome("clean");
    for (const bad of ["../../.ssh", "/etc", "Acme", "-lead", "a b", ""]) {
      expect(() => workspaceRoot(bad, {}, home), bad).toThrow(/invalid workspace name/);
      expect(() => assertWorkspaceName(bad), bad).toThrow(
        /use lowercase letters, digits and dashes, starting with a letter or digit/,
      );
      expect(SANDBOX_NAME_PATTERN.test(bad), bad).toBe(false);
    }
    for (const good of ["default", "acme", "a1-b2"]) {
      expect(() => assertWorkspaceName(good), good).not.toThrow();
    }
  });

  it("follows an explicit state home override", () => {
    const env = stateHome(".agro");
    expect(defaultHarnessRoot(env, OVERRIDDEN_HOME)).toBe(
      join(env.AGRO_HOME!, "workspaces", "harness"),
    );
  });
});

describe("defaultHarnessRoot", () => {
  it("names <home>/.agro/workspaces/harness in a clean home", () => {
    const home = userHome("clean");
    expect(defaultHarnessRoot({}, home)).toBe(join(home, ".agro", "workspaces", "harness"));
  });

  it("stays on the agro generation when the home carries a legacy registry", () => {
    const home = userHome("legacy-registry");
    expect(defaultHarnessRoot({}, home)).toBe(join(home, ".agro", "workspaces", "harness"));
  });

  it("is never the state home root itself", () => {
    for (const shape of ["clean", "legacy-registry", "agro-registry", "split"] as const) {
      const home = userHome(shape);
      const root = defaultHarnessRoot({}, home);
      expect(root, shape).not.toBe(join(home, ".agro"));
      expect(root, shape).not.toBe(join(home, ".agro"));
    }
  });
});

describe("readHostConfig", () => {
  it("returns an empty version 1 config when the file is absent", () => {
    const env = stateHome(".agro");
    expect(readHostConfig(env, OVERRIDDEN_HOME)).toEqual({ version: 1 });
  });

  it("rejects a file that is not valid JSON", () => {
    const env = stateHome(".agro");
    writeFileSync(hostConfigPath(env, OVERRIDDEN_HOME), "{nope");
    expect(() => readHostConfig(env, OVERRIDDEN_HOME)).toThrow(/config\.json is not valid JSON/);
  });

  const legacyReceipt = {
    prefix: "/home/u/.local",
    binary: "claude",
    binPath: "/home/u/.local/bin",
    installedAt: "2026-01-01T00:00:00.000Z",
  };

  it("moves a claude-code receipt to claude", () => {
    const env = stateHome(".agro");
    writeFileSync(
      hostConfigPath(env, OVERRIDDEN_HOME),
      JSON.stringify({ version: 1, hostHarnesses: { "claude-code": legacyReceipt, codex: { ...legacyReceipt, binary: "codex" } } }),
    );
    const harnesses = readHostConfig(env, OVERRIDDEN_HOME).hostHarnesses!;
    expect(harnesses.claude).toEqual(legacyReceipt);
    expect(harnesses.codex.binary).toBe("codex");
    expect(Object.keys(harnesses)).not.toContain("claude-code");
  });

  it("moves a muse-code receipt to muse", () => {
    const env = stateHome(".agro");
    const museReceipt = { ...legacyReceipt, binary: "muse" };
    writeFileSync(hostConfigPath(env, OVERRIDDEN_HOME), JSON.stringify({ version: 1, hostHarnesses: { "muse-code": museReceipt } }));
    expect(readHostConfig(env, OVERRIDDEN_HOME).hostHarnesses).toEqual({ muse: museReceipt });
  });

  it("keeps the claude receipt and drops claude-code when both exist", () => {
    const env = stateHome(".agro");
    const current = { ...legacyReceipt, installedAt: "2026-09-01T00:00:00.000Z" };
    writeFileSync(
      hostConfigPath(env, OVERRIDDEN_HOME),
      JSON.stringify({ version: 1, hostHarnesses: { "claude-code": legacyReceipt, claude: current } }),
    );
    expect(readHostConfig(env, OVERRIDDEN_HOME).hostHarnesses).toEqual({ claude: current });
  });

  it("retires the claude-code key on the next write", () => {
    const env = stateHome(".agro");
    const path = hostConfigPath(env, OVERRIDDEN_HOME);
    writeFileSync(path, JSON.stringify({ version: 1, hostHarnesses: { "claude-code": legacyReceipt } }));
    writeHostConfig(readHostConfig(env, OVERRIDDEN_HOME), env, OVERRIDDEN_HOME);
    const stored = JSON.parse(readFileSync(path, "utf8")) as { hostHarnesses: Record<string, unknown> };
    expect(stored.hostHarnesses).toEqual({ claude: legacyReceipt });
  });
});

describe("writeHostConfig", () => {
  it("round-trips harnessRoot and stamps version 1", () => {
    const env = stateHome(".agro");
    writeHostConfig({ version: 1, harnessRoot: "/srv/agro" }, env, OVERRIDDEN_HOME);
    expect(readHostConfig(env, OVERRIDDEN_HOME)).toEqual({ version: 1, harnessRoot: "/srv/agro" });
  });

  it("writes the file with mode 0644", () => {
    const env = stateHome(".agro");
    writeHostConfig({ version: 1, harnessRoot: "/srv/agro" }, env, OVERRIDDEN_HOME);
    expect(statSync(hostConfigPath(env, OVERRIDDEN_HOME)).mode & 0o777).toBe(0o644);
  });

  it("creates a missing state home", () => {
    const base = makeTemp("host-config-");
    const env = { AGRO_HOME: join(base, "nested", ".agro") };
    writeHostConfig({ version: 1 }, env, OVERRIDDEN_HOME);
    expect(readHostConfig(env, OVERRIDDEN_HOME)).toEqual({ version: 1 });
  });
});

describe("validateHostConfig", () => {
  it("rejects a relative harnessRoot", () => {
    expect(() => validateHostConfig({ harnessRoot: "relative/path" })).toThrow(
      /harnessRoot must be an absolute path/,
    );
  });

  it("rejects an empty harnessRoot", () => {
    expect(() => validateHostConfig({ harnessRoot: "" })).toThrow(
      /harnessRoot must be a non-empty string/,
    );
  });

  it("rejects a non-object", () => {
    expect(() => validateHostConfig([])).toThrow(/must contain a JSON object/);
    expect(() => validateHostConfig("nope")).toThrow(/must contain a JSON object/);
  });

  it("rejects an unknown version", () => {
    expect(() => validateHostConfig({ version: 2 })).toThrow(/version must be 1/);
  });

  it.each(["console", "exedev", "docker"])("accepts hands.provider %s", (provider) => {
    expect(validateHostConfig({ hands: { provider } }).hands?.provider).toBe(provider);
  });

  it("accepts a hands section without a provider", () => {
    expect(validateHostConfig({ hands: {} }).hands).toEqual({});
  });

  it("rejects any other hands.provider value", () => {
    expect(() => validateHostConfig({ hands: { provider: "aws" } })).toThrow(
      /^config\.json: hands\.provider must be one of console, exedev, docker$/,
    );
  });

  it("rejects a hands section that is not an object", () => {
    expect(() => validateHostConfig({ hands: "exedev" })).toThrow(/^config\.json: hands must be a JSON object$/);
  });

  const receipt = {
    prefix: "/home/dev/.local",
    binary: "claude",
    binPath: "/home/dev/.local/bin",
    installedAt: "2026-09-15T00:00:00.000Z",
  };

  it("accepts a hostHarnesses receipt", () => {
    const config = validateHostConfig({ hostHarnesses: { "claude-code": receipt } });
    expect(config.hostHarnesses?.["claude-code"]).toEqual(receipt);
  });

  it("accepts a receipt that names its workspace root", () => {
    const withRoot = { ...receipt, workspaceRoot: "/srv/agro" };
    const config = validateHostConfig({ hostHarnesses: { "claude-code": withRoot } });
    expect(config.hostHarnesses?.["claude-code"].workspaceRoot).toBe("/srv/agro");
  });

  it("accepts old tool receipts that name a workspace root", () => {
    const hostTools = {
      herdr: { ...receipt, binary: "herdr", workspaceRoot: "/srv/gone" },
      "docker-engine": {
        scope: "root",
        binary: "docker",
        installedAt: receipt.installedAt,
        workspaceRoot: "/srv/gone",
      },
    };
    expect(validateHostConfig({ hostTools }).hostTools).toEqual(hostTools);
  });

  it("rejects a hostHarnesses map that is not an object", () => {
    expect(() => validateHostConfig({ hostHarnesses: [] })).toThrow(
      /hostHarnesses must be a JSON object keyed by harness id/,
    );
  });

  it("rejects a receipt that is not an object", () => {
    expect(() => validateHostConfig({ hostHarnesses: { "claude-code": "yes" } })).toThrow(
      /hostHarnesses\.claude-code must be a JSON object/,
    );
  });

  it("rejects a relative prefix, binPath or workspaceRoot", () => {
    for (const field of ["prefix", "binPath", "workspaceRoot"]) {
      expect(() =>
        validateHostConfig({
          hostHarnesses: { "claude-code": { ...receipt, [field]: "relative/path" } },
        }),
        field,
      ).toThrow(new RegExp(`hostHarnesses\\.claude-code\\.${field} must be an absolute path`));
    }
  });

  it("rejects a receipt with no binary or no install time", () => {
    for (const field of ["binary", "installedAt"]) {
      expect(() =>
        validateHostConfig({ hostHarnesses: { "claude-code": { ...receipt, [field]: "" } } }),
        field,
      ).toThrow(new RegExp(`hostHarnesses\\.claude-code\\.${field} must be a non-empty string`));
    }
  });

  it("round-trips a receipt through the config file", () => {
    const env = stateHome(".agro");
    writeHostConfig({ version: 1, hostHarnesses: { codex: { ...receipt, binary: "codex" } } }, env, OVERRIDDEN_HOME);
    expect(readHostConfig(env, OVERRIDDEN_HOME).hostHarnesses?.codex.binary).toBe("codex");
  });
});

describe("resolveHarnessRoot", () => {
  it("prefers an explicit path", () => {
    const env = stateHome(".agro");
    writeHostConfig({ version: 1, harnessRoot: "/srv/agro" }, env, OVERRIDDEN_HOME);
    expect(resolveHarnessRoot("/opt/explicit", env, OVERRIDDEN_HOME)).toBe("/opt/explicit");
  });

  it("falls back to the configured harnessRoot", () => {
    const env = stateHome(".agro");
    writeHostConfig({ version: 1, harnessRoot: "/srv/agro" }, env, OVERRIDDEN_HOME);
    expect(resolveHarnessRoot(undefined, env, OVERRIDDEN_HOME)).toBe("/srv/agro");
  });

  it("keeps a recorded default workspace instead of migrating it", () => {
    const home = userHome("clean");
    const recorded = workspaceRoot("default", {}, home);
    writeHostConfig({ version: 1, harnessRoot: recorded }, {}, home);
    expect(resolveHarnessRoot(undefined, {}, home)).toBe(recorded);
    expect(readHostConfig({}, home).harnessRoot).toBe(recorded);
  });

  it("falls back to <home>/.agro/workspaces/harness when no config exists", () => {
    const home = userHome("legacy-registry");
    expect(resolveHarnessRoot(undefined, {}, home)).toBe(defaultHarnessRoot({}, home));
    expect(resolveHarnessRoot(undefined, {}, home)).toBe(
      join(home, ".agro", "workspaces", "harness"),
    );
  });
});

describe("host folders", () => {
  it("reads a missing path, a file, an empty folder, a folder with content, and a link", () => {
    const root = realpathSync(makeTemp("host-folder-"));
    const folder = join(root, "node", "home");
    expect(readHostPath(folder)).toBeUndefined();
    mkdirSync(folder, { recursive: true });
    expect(readHostPath(folder)).toEqual({ folder: true, empty: true, realPath: folder });
    const file = join(folder, ".keep");
    writeFileSync(file, "");
    expect(readHostPath(file)).toEqual({ folder: false, empty: false, realPath: file });
    expect(readHostPath(join(file, "below"))).toBeUndefined();
    const link = join(root, "link");
    symlinkSync(folder, link);
    expect(readHostPath(link)).toEqual({ folder: true, empty: false, realPath: folder });
  });
});

describe("the nodes tree", () => {
  it("puts a node home in ~/.agro/nodes, or below AGRO_HOME", () => {
    expect(nodeHomePath("alpha", {}, "/home/me")).toBe("/home/me/.agro/nodes/alpha");
    expect(nodeHomePath("alpha", { AGRO_HOME: "/data/agro" }, "/home/me")).toBe("/data/agro/nodes/alpha");
    expect(nodesRoot({}, "/home/me")).toBe("/home/me/.agro/nodes");
    expect(() => nodeHomePath("../alpha", {}, "/home/me")).toThrow('"../alpha"');
  });

  it("holds the root and each path below it, and no neighbor", () => {
    const home = realpathSync(makeTemp("nodes-tree-"));
    const root = nodesRoot({}, home);
    for (const exists of [false, true]) {
      if (exists) mkdirSync(join(root, "alpha"), { recursive: true });
      for (const inside of ["", "/", "/alpha", "/alpha/missing/below", "/../nodes/alpha"]) {
        expect(isInNodesTree(`${root}${inside}`, {}, home)).toBe(true);
      }
      for (const outside of [`${root}-x`, `${root}-x/alpha`, `${root}/../workspaces/alpha`, home, "/"]) {
        expect(isInNodesTree(outside, {}, home)).toBe(false);
      }
    }
  });

  it("holds a path that reaches it through a link", () => {
    const home = realpathSync(makeTemp("nodes-tree-"));
    const root = nodesRoot({}, home);
    mkdirSync(join(root, "alpha"), { recursive: true });
    symlinkSync(join(root, "alpha"), join(home, "link"));
    for (const path of ["link", "link/missing/below"]) expect(isInNodesTree(join(home, path), {}, home)).toBe(true);
  });

  it("holds a dangling link into it, and ends on a link loop", () => {
    const home = realpathSync(makeTemp("nodes-tree-"));
    mkdirSync(join(home, ".agro", "workspaces"), { recursive: true });
    const link = (name: string, target: string) => symlinkSync(target, join(home, name));
    link("absolute", nodeHomePath("gone", {}, home));
    link("relative", ".agro/workspaces/../nodes/gone");
    link("chain", "relative/below");
    link("workspaces", ".agro/workspaces");
    link("parent", "workspaces/../nodes/gone");
    link("outside", ".agro/workspaces/gone");
    link("a", "b");
    link("b", "a/a");
    link("self", "self/self");
    for (const path of ["absolute", "relative", "chain", "parent", "absolute/sub"]) {
      expect([path, isInNodesTree(join(home, path), {}, home)]).toEqual([path, true]);
    }
    for (const path of ["outside", "a", "b/sub", "self"]) {
      expect([path, isInNodesTree(join(home, path), {}, home)]).toEqual([path, false]);
    }
  });

  it("refuses a harness root whose control folder is a link into the tree", () => {
    const home = realpathSync(makeTemp("nodes-tree-"));
    const root = join(home, "checkout");
    mkdirSync(root);
    symlinkSync(join(nodeHomePath("alpha", {}, home), ".agro"), join(root, ".agro"));
    const refusal = `${join(root, ".agro")} is in ${nodesRoot({}, home)}`;
    expect(() => resolveHarnessRoot(root, {}, home)).toThrow(refusal);
    mkdirSync(join(nodeHomePath("alpha", {}, home), ".agro"), { recursive: true });
    expect(() => resolveHarnessRoot(root, {}, home)).toThrow(refusal);
  });

  it.each([".agro", ".agro/nodes"])("holds the real folder of a linked %s", (linked) => {
    const base = realpathSync(makeTemp("nodes-tree-"));
    const home = join(base, "home");
    const real = join(base, "real");
    mkdirSync(real);
    mkdirSync(join(home, linked, ".."), { recursive: true });
    symlinkSync(real, join(home, linked));
    const nodes = linked === ".agro" ? join(real, "nodes") : real;
    for (const exists of [false, true]) {
      if (exists) mkdirSync(join(nodes, "alpha"), { recursive: true });
      expect(isInNodesTree(join(nodes, "alpha"), {}, home)).toBe(true);
      expect(isInNodesTree(join(home, ".agro", "nodes", "alpha"), {}, home)).toBe(true);
      expect(isInNodesTree(join(base, "real-x"), {}, home)).toBe(false);
    }
  });

  it("refuses an explicit, a recorded, and a default harness root in the tree", () => {
    const home = realpathSync(makeTemp("nodes-tree-"));
    const planted = nodeHomePath("alpha", {}, home);
    mkdirSync(planted, { recursive: true });
    const refusal = `${planted} is in ${nodesRoot({}, home)}, which holds the homes of docker nodes, and a node can write there — use a path outside it`;
    expect(() => resolveHarnessRoot(planted, {}, home)).toThrow(refusal);
    writeHostConfig({ version: 1, harnessRoot: planted }, {}, home);
    expect(() => resolveHarnessRoot(undefined, {}, home)).toThrow(refusal);
    writeHostConfig({ version: 1 }, {}, home);
    mkdirSync(workspacesRoot({}, home));
    symlinkSync(planted, defaultHarnessRoot({}, home));
    expect(() => resolveHarnessRoot(undefined, {}, home)).toThrow(`${defaultHarnessRoot({}, home)} is in`);
  });
});

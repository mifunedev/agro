import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGRO_REPO_URL, ensureHostWorkspace, listHostWorkspaces, resolveExistingWorkspace } from "../host-workspace.js";
import type { LifecycleRunner, RunResult } from "../execution/runner.js";

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

const USER_HOME = join(tmpdir(), "host-workspace-no-home");

function makeTemp(): string {
  const dir = mkdtempSync(join(tmpdir(), "host-workspace-"));
  cleanups.push(dir);
  return resolve(dir);
}

interface FakeRunner {
  run: LifecycleRunner;
  calls: { cmd: string; args: string[] }[];
}

function fakeRunner(status = 0): FakeRunner {
  const calls: { cmd: string; args: string[] }[] = [];
  const run: LifecycleRunner = (cmd, args): RunResult => {
    calls.push({ cmd, args: [...args] });
    if (status === 0) {
      const target = args[args.length - 1];
      mkdirSync(join(target, ".git"), { recursive: true });
      writeFileSync(join(target, "README.md"), "agro\n");
    }
    return { status, stdout: "", stderr: "" };
  };
  return { run, calls };
}

describe("ensureHostWorkspace", () => {
  it("reuses an existing checkout without running git", () => {
    const root = makeTemp();
    mkdirSync(join(root, ".git"));
    const runner = fakeRunner();

    expect(ensureHostWorkspace(root, {}, USER_HOME, runner.run)).toEqual({ root, action: "reused" });
    expect(runner.calls).toHaveLength(0);
  });

  it("clones into a missing directory", () => {
    const base = makeTemp();
    const root = join(base, "agro");
    const runner = fakeRunner();

    expect(ensureHostWorkspace(root, {}, USER_HOME, runner.run)).toEqual({ root, action: "cloned" });
    expect(runner.calls).toEqual([{ cmd: "git", args: ["clone", AGRO_REPO_URL, root] }]);
  });

  it("clones a ref with --branch when one is given", () => {
    const base = makeTemp();
    const root = join(base, "agro");
    const runner = fakeRunner();

    expect(ensureHostWorkspace(root, {}, USER_HOME, runner.run, "v0.15.0")).toEqual({ root, action: "cloned" });
    expect(runner.calls).toEqual([
      { cmd: "git", args: ["clone", "--branch", "v0.15.0", AGRO_REPO_URL, root] },
    ]);
  });

  it("clones a ref through staging into an existing empty directory", () => {
    const root = makeTemp();
    const runner = fakeRunner();

    expect(ensureHostWorkspace(root, {}, USER_HOME, runner.run, "main")).toEqual({ root, action: "cloned" });
    expect(runner.calls[0].args.slice(0, 4)).toEqual(["clone", "--branch", "main", AGRO_REPO_URL]);
    expect(existsSync(join(root, "README.md"))).toBe(true);
  });

  it("clones into a directory that holds only ignorable entries and preserves them", () => {
    const root = makeTemp();
    mkdirSync(join(root, "sandboxes"));
    writeFileSync(join(root, "agro.json"), "{}\n");
    writeFileSync(join(root, ".escalate"), "");
    const runner = fakeRunner();

    expect(ensureHostWorkspace(root, {}, USER_HOME, runner.run)).toEqual({ root, action: "cloned" });
    expect(runner.calls).toHaveLength(1);
    expect(runner.calls[0].args.slice(0, 2)).toEqual(["clone", AGRO_REPO_URL]);
    expect(readdirSync(root).sort()).toEqual([
      ".escalate",
      ".git",
      "README.md",
      "agro.json",
      "sandboxes",
    ]);
  });

  it("leaves no staging directory behind", () => {
    const base = makeTemp();
    const root = join(base, "state");
    mkdirSync(root);
    mkdirSync(join(root, "sandboxes"));

    ensureHostWorkspace(root, {}, USER_HOME, fakeRunner().run);
    expect(readdirSync(base)).toEqual(["state"]);
  });

  it("rejects a non-empty directory with no checkout", () => {
    const root = makeTemp();
    writeFileSync(join(root, "notes.txt"), "hello\n");
    const runner = fakeRunner();

    expect(() => ensureHostWorkspace(root, {}, USER_HOME, runner.run)).toThrow(/holds files but no git checkout/);
    expect(runner.calls).toHaveLength(0);
  });

  it("rejects a path that is not a directory", () => {
    const base = makeTemp();
    const root = join(base, "file");
    writeFileSync(root, "");

    expect(() => ensureHostWorkspace(root, {}, USER_HOME, fakeRunner().run)).toThrow(/is not a directory/);
  });

  it("reports a failed clone", () => {
    const base = makeTemp();
    const root = join(base, "agro");

    expect(() => ensureHostWorkspace(root, {}, USER_HOME, fakeRunner(128).run)).toThrow(
      new RegExp(`could not clone .*${root}.*128`),
    );
    expect(existsSync(join(root, ".git"))).toBe(false);
  });
});

describe("the nodes tree", () => {
  function nodeHome() {
    const stateHome = makeTemp();
    const root = join(stateHome, "nodes", "alpha");
    mkdirSync(join(root, ".git"), { recursive: true });
    mkdirSync(join(root, "projects", "planted", ".git"), { recursive: true });
    const link = join(stateHome, "workspaces", "linked");
    mkdirSync(join(stateHome, "workspaces"));
    symlinkSync(root, link);
    return { stateHome, root, link, env: { AGRO_HOME: stateHome } };
  }

  it.each(["", "projects/planted", "missing/below"])("is refused at %j below a node home, also through a link", (below) => {
    const { stateHome, root, link, env } = nodeHome();
    for (const path of [join(root, below), join(link, below)]) {
      const refusal = `${path} is in ${join(stateHome, "nodes")}, which holds the homes of docker nodes, and a node can write there — use a path outside it`;
      const runner = fakeRunner();
      expect(() => ensureHostWorkspace(path, env, stateHome, runner.run)).toThrow(refusal);
      expect(runner.calls).toEqual([]);
      const resolved = resolveExistingWorkspace("agro", path, env, stateHome);
      expect(!resolved.ok && resolved.refusal).toContain(`agro harness: ${refusal}\n`);
    }
    expect(existsSync(join(root, "missing"))).toBe(false);
  });

  it.each(["alpha", "alpha/sub"])("is refused behind a dangling link at %s", (path) => {
    const { stateHome, env } = nodeHome();
    const link = join(stateHome, "workspaces", "alpha");
    symlinkSync(join(stateHome, "nodes", "gone"), link);
    const root = join(stateHome, "workspaces", path);
    const runner = fakeRunner();

    expect(() => ensureHostWorkspace(root, env, stateHome, runner.run)).toThrow(`${root} is in ${join(stateHome, "nodes")}`);
    expect(resolveExistingWorkspace("agro", root, env, stateHome).ok).toBe(false);
    expect(runner.calls).toEqual([]);
    expect(readlinkSync(link)).toBe(join(stateHome, "nodes", "gone"));
  });

  it("is refused as the control folder of a checkout, which the list omits", () => {
    const { stateHome, root, env } = nodeHome();
    const checkout = join(stateHome, "workspaces", "beta");
    mkdirSync(join(checkout, ".git"), { recursive: true });
    mkdirSync(join(root, ".agro"));
    symlinkSync(join(root, ".agro"), join(checkout, ".agro"));
    const refusal = `${join(checkout, ".agro")} is in ${join(stateHome, "nodes")}`;

    const resolved = resolveExistingWorkspace("agro", checkout, env, stateHome);
    expect(!resolved.ok && resolved.refusal).toContain(`agro harness: ${refusal}`);
    expect(() => ensureHostWorkspace(checkout, env, stateHome, fakeRunner().run)).toThrow(refusal);
    expect(listHostWorkspaces(env, stateHome)).toEqual([]);
  });

  it("is omitted by listHostWorkspaces, also when the workspaces folder is a link", () => {
    const { stateHome, root, env } = nodeHome();
    mkdirSync(join(stateHome, "workspaces", "beta", ".git"), { recursive: true });
    expect(listHostWorkspaces(env, stateHome)).toEqual(["beta"]);

    rmSync(join(stateHome, "workspaces"), { recursive: true });
    symlinkSync(join(root, "projects"), join(stateHome, "workspaces"));
    expect(listHostWorkspaces(env, stateHome)).toEqual([]);
  });

  it("does not hold the neighbor folder nodes-x", () => {
    const { stateHome, env } = nodeHome();
    const root = join(stateHome, "nodes-x", "alpha");
    expect(ensureHostWorkspace(root, env, stateHome, fakeRunner().run)).toEqual({ root, action: "cloned" });
    expect(resolveExistingWorkspace("agro", root, env, stateHome)).toEqual({ ok: true, root });
  });
});

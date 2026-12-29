import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGRO_REPO_URL, ensureHostWorkspace, listHostWorkspaces, resolveExistingWorkspace } from "../host-workspace.js";
import type { LifecycleRunner, RunResult } from "../execution/runner.js";

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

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

    expect(ensureHostWorkspace(root, runner.run)).toEqual({ root, action: "reused" });
    expect(runner.calls).toHaveLength(0);
  });

  it("clones into a missing directory", () => {
    const base = makeTemp();
    const root = join(base, "agro");
    const runner = fakeRunner();

    expect(ensureHostWorkspace(root, runner.run)).toEqual({ root, action: "cloned" });
    expect(runner.calls).toEqual([{ cmd: "git", args: ["clone", AGRO_REPO_URL, root] }]);
  });

  it("clones a ref with --branch when one is given", () => {
    const base = makeTemp();
    const root = join(base, "agro");
    const runner = fakeRunner();

    expect(ensureHostWorkspace(root, runner.run, "v0.15.0")).toEqual({ root, action: "cloned" });
    expect(runner.calls).toEqual([
      { cmd: "git", args: ["clone", "--branch", "v0.15.0", AGRO_REPO_URL, root] },
    ]);
  });

  it("clones a ref through staging into an existing empty directory", () => {
    const root = makeTemp();
    const runner = fakeRunner();

    expect(ensureHostWorkspace(root, runner.run, "main")).toEqual({ root, action: "cloned" });
    expect(runner.calls[0].args.slice(0, 4)).toEqual(["clone", "--branch", "main", AGRO_REPO_URL]);
    expect(existsSync(join(root, "README.md"))).toBe(true);
  });

  it("clones into a directory that holds only ignorable entries and preserves them", () => {
    const root = makeTemp();
    mkdirSync(join(root, "sandboxes"));
    writeFileSync(join(root, "agro.json"), "{}\n");
    writeFileSync(join(root, ".escalate"), "");
    const runner = fakeRunner();

    expect(ensureHostWorkspace(root, runner.run)).toEqual({ root, action: "cloned" });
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

    ensureHostWorkspace(root, fakeRunner().run);
    expect(readdirSync(base)).toEqual(["state"]);
  });

  it("rejects a non-empty directory with no checkout", () => {
    const root = makeTemp();
    writeFileSync(join(root, "notes.txt"), "hello\n");
    const runner = fakeRunner();

    expect(() => ensureHostWorkspace(root, runner.run)).toThrow(/holds files but no git checkout/);
    expect(runner.calls).toHaveLength(0);
  });

  it("rejects a path that is not a directory", () => {
    const base = makeTemp();
    const root = join(base, "file");
    writeFileSync(root, "");

    expect(() => ensureHostWorkspace(root, fakeRunner().run)).toThrow(/is not a directory/);
  });

  it("reports a failed clone", () => {
    const base = makeTemp();
    const root = join(base, "agro");

    expect(() => ensureHostWorkspace(root, fakeRunner(128).run)).toThrow(
      new RegExp(`could not clone .*${root}.*128`),
    );
    expect(existsSync(join(root, ".git"))).toBe(false);
  });
});

describe("the home of a docker node", () => {
  function nodeHome(name: string, checkout = true) {
    const stateHome = makeTemp();
    const root = join(stateHome, "workspaces", name);
    mkdirSync(checkout ? join(root, ".git") : root, { recursive: true });
    const marker = `${root}.node-home`;
    writeFileSync(marker, "");
    return { stateHome, root, marker, env: { AGRO_HOME: stateHome } };
  }

  it.each([true, false])("is refused by ensureHostWorkspace, which runs no git (with .git: %s)", (checkout) => {
    const { root, marker } = nodeHome("alpha", checkout);
    const runner = fakeRunner();

    expect(() => ensureHostWorkspace(root, runner.run)).toThrow(
      `${root} belongs to the home of a docker node — choose another name or path; if that node and its folder no longer exist, delete ${marker}`,
    );
    expect(runner.calls).toEqual([]);
    expect(existsSync(marker)).toBe(true);
  });

  it.each(["projects/planted", "missing/below"])("covers the path %s below it, also through a link", (below) => {
    const { stateHome, root, env } = nodeHome("alpha");
    mkdirSync(join(root, "projects", "planted", ".git"), { recursive: true });
    const link = join(stateHome, "link");
    symlinkSync(root, link);

    for (const path of [join(root, below), join(link, below)]) {
      const runner = fakeRunner();
      expect(() => ensureHostWorkspace(path, runner.run)).toThrow("belongs to the home of a docker node");
      expect(runner.calls).toEqual([]);
      const resolved = resolveExistingWorkspace("agro", path, env, stateHome);
      expect(!resolved.ok && resolved.refusal).toContain(`${path} belongs to the home of a docker node`);
    }
    expect(existsSync(join(root, "missing"))).toBe(false);
  });

  it("is omitted by listHostWorkspaces", () => {
    const { stateHome, env } = nodeHome("alpha");
    mkdirSync(join(stateHome, "workspaces", "beta", ".git"), { recursive: true });

    expect(listHostWorkspaces(env, stateHome)).toEqual(["beta"]);
  });

  it("is refused by resolveExistingWorkspace, also through a link", () => {
    const { stateHome, root, marker, env } = nodeHome("alpha");
    const link = join(stateHome, "link");
    symlinkSync(root, link);

    for (const path of [root, `${root}/`, link]) {
      const resolved = resolveExistingWorkspace("agro", path, env, stateHome);
      expect(!resolved.ok && resolved.refusal).toContain(
        `agro harness: ${resolve(path)} belongs to the home of a docker node — choose another name or path; if that node and its folder no longer exist, delete ${marker}\n`,
      );
    }
  });

  it.each(["alpha", "alpha/sub"])("stays refused at %s without its folder until the marker is deleted", (path) => {
    const { stateHome, root: folder, marker, env } = nodeHome("alpha");
    rmSync(folder, { recursive: true });
    const root = join(stateHome, "workspaces", path);
    const runner = fakeRunner();

    expect(() => ensureHostWorkspace(root, runner.run)).toThrow(marker);
    const resolved = resolveExistingWorkspace("agro", root, env, stateHome);
    expect(!resolved.ok && resolved.refusal).toContain(marker);
    expect(runner.calls).toEqual([]);
    expect([existsSync(folder), existsSync(marker)]).toEqual([false, true]);

    rmSync(marker);
    expect(ensureHostWorkspace(root, runner.run)).toEqual({ root, action: "cloned" });
    expect(resolveExistingWorkspace("agro", root, env, stateHome)).toEqual({ ok: true, root });
  });

  it("stays refused when the folder returns after a refused create below it", () => {
    const { stateHome, root, marker, env } = nodeHome("alpha");
    rmSync(root, { recursive: true });
    expect(() => ensureHostWorkspace(join(root, "sub"), fakeRunner().run)).toThrow(marker);
    mkdirSync(join(root, "sub", ".git"), { recursive: true });

    for (const path of [root, join(root, "sub")]) {
      expect(() => ensureHostWorkspace(path, fakeRunner().run)).toThrow(marker);
      expect(resolveExistingWorkspace("agro", path, env, stateHome).ok).toBe(false);
    }
  });

  it.each(["alpha", "alpha/sub"])("is refused behind a dangling link at %s", (path) => {
    const { stateHome, root, marker } = nodeHome("alpha");
    rmSync(root, { recursive: true });
    symlinkSync(join(stateHome, "unmounted"), root);
    const runner = fakeRunner();

    expect(() => ensureHostWorkspace(join(stateHome, "workspaces", path), runner.run)).toThrow(marker);
    expect(runner.calls).toEqual([]);
    expect(existsSync(marker)).toBe(true);
  });
});

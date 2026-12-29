import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveProjectRoot } from "../project.js";

const cleanups: string[] = [];
afterEach(() => {
  while (cleanups.length > 0) rmSync(cleanups.pop()!, { recursive: true, force: true });
});

function userHome() {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "project-root-")));
  cleanups.push(home);
  const node = join(home, ".agro", "nodes", "alpha");
  mkdirSync(join(node, ".agro"), { recursive: true });
  mkdirSync(join(node, "src"));
  return { home, node, nodes: join(home, ".agro", "nodes") };
}

describe("resolveProjectRoot", () => {
  it.each(["alpha", "alpha/src", "alpha/missing", ""])("refuses a start folder in the nodes tree (%j)", (below) => {
    const { home, nodes } = userHome();
    const start = join(nodes, below);
    expect(() => resolveProjectRoot(start, {}, home)).toThrow(
      `${start} is in ${nodes}, which holds the homes of docker nodes, and a node can write there — use a path outside it`,
    );
  });

  it("refuses a link into the nodes tree", () => {
    const { home, node } = userHome();
    symlinkSync(node, join(home, "link"));
    expect(() => resolveProjectRoot(join(home, "link", "src"), {}, home)).toThrow("holds the homes of docker nodes");
  });

  it("refuses a project whose control folder is a link into the nodes tree", () => {
    const { home, node, nodes } = userHome();
    const project = join(home, "project");
    mkdirSync(join(project, "src"), { recursive: true });
    symlinkSync(join(node, ".agro"), join(project, ".agro"));
    expect(() => resolveProjectRoot(join(project, "src"), {}, home)).toThrow(`${join(project, ".agro")} is in ${nodes}`);
  });

  it("refuses the nodes tree of AGRO_HOME", () => {
    const { home, node } = userHome();
    expect(() => resolveProjectRoot(node, { AGRO_HOME: join(home, ".agro") }, "/home/other")).toThrow("holds the homes of docker nodes");
  });

  it("accepts a neighbor folder, and the same folder as the home of the user in a container", () => {
    const { home, node } = userHome();
    const neighbor = join(home, ".agro", "nodes-x", "alpha");
    mkdirSync(join(neighbor, ".agro"), { recursive: true });
    expect(resolveProjectRoot(neighbor, {}, home)).toBe(neighbor);
    expect(resolveProjectRoot(join(node, "src"), {}, node)).toBe(node);
  });
});

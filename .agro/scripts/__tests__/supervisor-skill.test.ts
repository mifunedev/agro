import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { skillDescription } from "./helpers/skill-doc.js";

const repoRoot = resolve(import.meta.dirname, "../../..");
const skill = readFileSync(join(repoRoot, ".agro/skills/supervisor/SKILL.md"), "utf8");

function rootBlock(): string {
  const section = /^### Harness folder and operator rules\n([\s\S]*?)(?=^## )/m.exec(skill)?.[1] ?? "";
  const blocks = [...section.matchAll(/^```bash\n([\s\S]*?)^```$/gm)].map((match) => match[1]);
  expect(blocks).toHaveLength(1);
  return blocks[0];
}

describe("supervisor harness root block", () => {
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "supervisor-root-"));
  });

  afterEach(() => {
    rmSync(home, { recursive: true, force: true });
  });

  function addHarness(path: string): void {
    const directory = join(home, path, ".agro/skills/supervisor");
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "SKILL.md"), "");
  }

  function run(script: string) {
    return spawnSync("bash", ["-c", script], {
      cwd: home,
      encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: home },
    });
  }

  it.each([
    ["container", ["harness"], "harness"],
    ["VM", [".agro/workspaces/harness"], ".agro/workspaces/harness"],
    ["combined", ["harness", ".agro/workspaces/harness"], "harness"],
  ])("prints the exact root for the %s layout", (_layout, harnesses, expected) => {
    harnesses.forEach(addHarness);
    const result = run(rootBlock());
    expect(result.stdout).toBe(`${join(home, expected)}\n`);
    expect(result.status).toBe(0);
  });

  it.each([
    ["no harness exists", []],
    ["only project clones exist", ["projects/x/y", ".agro/workspaces/other/projects/x/y"]],
  ])("fails without a path when %s", (_layout, harnesses) => {
    harnesses.forEach(addHarness);
    const result = run(rootBlock());
    expect(result.stdout).toBe("");
    expect(result.stderr).not.toBe("");
    expect(result.status).not.toBe(0);
  });

  it("rejects a root folder that holds no supervisor skill", () => {
    mkdirSync(join(home, "harness"));
    addHarness(".agro/workspaces/harness");
    expect(run(rootBlock()).stdout).toBe(`${join(home, ".agro/workspaces/harness")}\n`);
  });

  it("keeps the calling shell alive after a failure", () => {
    expect(run(`${rootBlock()}\nprintf alive`).stdout).toBe("alive");
  });
});

describe("supervisor Antigravity CLI monitor mapping", () => {
  const rows = skill
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
  const header = rows.find((cells) => cells[0] === "Capability") ?? [];
  const column = header.findIndex((cell) => cell.startsWith("Antigravity CLI"));

  it.each([
    ["Bounded monitor", "`run_command` with `NotificationTimeoutSeconds`"],
    ["Stop operation", "`manage_task` with `kill`"],
    ["List operation", "`manage_task` with `list`"],
  ])("maps %s", (capability, expected) => {
    expect(column).toBeGreaterThan(0);
    expect(rows.find((cells) => cells[0] === capability)?.[column]).toBe(expected);
  });

  it("names the tools in frontmatter within the description limit", () => {
    const { frontmatter, flat } = skillDescription(skill);
    const allowedTools = /^allowed-tools: (.+)$/m.exec(frontmatter)?.[1].split(", ") ?? [];
    expect(flat.length).toBeGreaterThan(0);
    expect(flat.length).toBeLessThanOrEqual(1024);
    for (const tool of ["run_command", "manage_task"]) {
      expect(flat).toContain(tool);
      expect(allowedTools).toContain(tool);
    }
  });
});

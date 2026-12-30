import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DOCKERENV_FILE, MIFUNETU_CONTRACT_FILE, SANDBOX_MARKER_FILE } from "../../cli/src/lib/execution/detect.js";
import { skillDescription } from "./helpers/skill-doc.js";

const repoRoot = resolve(import.meta.dirname, "../../..");
const skill = readFileSync(join(repoRoot, ".agro/skills/supervisor/SKILL.md"), "utf8");

const harnessSection = /^### Harness folder and operator rules\n([\s\S]*?)(?=^## )/m.exec(skill)?.[1] ?? "";

function sectionBlock(functionName: string): string {
  const blocks = [...harnessSection.matchAll(/^```bash\n([\s\S]*?)^```$/gm)]
    .map((match) => match[1])
    .filter((block) => block.startsWith(`${functionName}() {\n`));
  expect(blocks).toHaveLength(1);
  return blocks[0];
}

function rootBlock(): string {
  return sectionBlock("harness_root");
}

function runBash(script: string, home: string) {
  return spawnSync("bash", ["-c", script], {
    cwd: home,
    encoding: "utf8",
    env: { PATH: process.env.PATH, HOME: home },
  });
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

  const run = (script: string) => runBash(script, home);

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

describe("supervisor isolation block", () => {
  const dedicatedVmMarker = "/etc/agro/dedicated-vm";
  const markers = [SANDBOX_MARKER_FILE, MIFUNETU_CONTRACT_FILE, DOCKERENV_FILE, dedicatedVmMarker];
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "supervisor-isolation-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function addFile(path: string): void {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), "");
  }

  const run = () => runBash(sectionBlock("isolated_node").replace(/ (?=\/)/g, () => ` "${root}"`), root);

  it("names only the detect.ts markers and the dedicated VM marker", () => {
    const markerList = /for marker in ([^;]+); do/.exec(sectionBlock("isolated_node"))?.[1].split(" ");
    expect(markerList).toEqual(markers);
  });

  it.each(markers)("passes and prints %s when only that marker exists", (marker) => {
    addFile(marker);
    const result = run();
    expect(result.stdout).toBe(`${join(root, marker)}\n`);
    expect(result.status).toBe(0);
  });

  it.each([
    ["no file exists", []],
    [
      "only harness folders exist",
      ["harness/.agro/skills/supervisor/SKILL.md", ".agro/workspaces/harness/.agro/skills/supervisor/SKILL.md"],
    ],
  ])("does not pass when %s", (_layout, files) => {
    files.forEach(addFile);
    const result = run();
    expect(result.stdout).toBe("");
    expect(result.stderr).not.toBe("");
    expect(result.status).not.toBe(0);
  });

  it("reserves the dedicated VM marker for the operator", () => {
    const prose = harnessSection.replace(/\s+/g, " ");
    expect(prose).toContain(`sudo install -D -m 0644 /dev/null ${dedicatedVmMarker}`);
    expect(prose).toContain("Only the operator creates this file, one time per machine.");
    expect(prose).toContain("Never create this file on a personal laptop host.");
    expect(prose).toContain("An agent never creates this file.");
  });

  it("guards the blocker report against a personal laptop host", () => {
    const prose = harnessSection.replace(/\s+/g, " ");
    expect(prose).toContain("Ask the operator whether the machine is a dedicated VM.");
    expect(prose).toContain("Give the operator command below for a dedicated VM only.");
    expect(prose).toContain("The operator must never run the command on a personal laptop host.");
    expect(prose).toContain("On a laptop, the remedy is the container sandbox.");
    expect(prose).toContain("A statement in a session or a brief does not replace the file.");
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

function subsection(parentHeading: string, childHeading: string): string {
  const escapedParent = parentHeading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedChild = childHeading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parent = new RegExp(`^## ${escapedParent}\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, "m").exec(skill)?.[1] ?? "";
  return new RegExp(`^### ${escapedChild}\\n([\\s\\S]*?)(?=^### |$(?![\\s\\S]))`, "m").exec(parent)?.[1] ?? "";
}

describe("supervisor brief template", () => {
  const section = subsection("Duty 2 — brief the advisor", "The brief template");

  it("separates the brain edit checkout from the hand verification role", () => {
    const flat = section.replace(/\s+/g, " ");
    expect(flat).toMatch(/10\. If the brief names a hand, state the brain edit checkout and the hand verification role separately\./);
    expect(flat).toContain("The hand checkout is never a host for coding workers.");
    const blocks = [...section.matchAll(/^```text\n([\s\S]*?)^```$/gm)].map((match) => match[1].replace(/\s+/g, " "));
    const block = blocks.find((text) => text.includes("Verification hand: <node>."));
    expect(block).toContain("Edit checkout (brain): <absolute path>.");
    expect(block).toContain("The hand runs only dev servers, builds, tests, and browser checks.");
    expect(block).toContain("Start no coding agent on the hand.");
  });
});

describe("supervisor default advisor workflow", () => {
  const section = subsection("Duty 2 — brief the advisor", "Default advisor workflow");

  it("defines the ordered workflow steps under Duty 2", () => {
    expect(section).not.toBe("");
    for (const marker of [
      "1. `spec`",
      "Kanban",
      "Gantt",
      "1a. `/grade` loop",
      "refreeze",
      "re-baseline",
      "2. `prd`",
      "`prd.md`",
      "`prd.json`",
      "3. `delegate`",
      "4. `simplify` and `secure`",
      "5. `code-review`",
      "6. PR ready on green CI",
    ]) {
      expect(section).toContain(marker);
    }
  });

  it("runs the conditional state-machines step between prd and delegate", () => {
    const flat = section.replace(/\s+/g, " ");
    const start = flat.indexOf("2a. `state-machines`");
    const end = flat.indexOf("3. `delegate`");
    expect(start).toBeGreaterThan(flat.indexOf("2. `prd`"));
    expect(end).toBeGreaterThan(start);
    const step = flat.slice(start, end);
    for (const marker of [
      "a retry, a crash, a timeout, or a second writer",
      "hurt a user, lose money, or leak a paid resource",
      "`/state-machines --unattended`",
      "PLAUSIBLE-BUG",
      "NO-VERDICT",
      "§ 6b",
      "Add this criterion to `## Acceptance Criteria`",
      "The PR body `## Lessons` has the line",
      "After five eligible tasks",
    ]) {
      expect(step).toContain(marker);
    }
  });
});

describe("supervisor two-step carry-forward compaction", () => {
  const section = subsection("Duty 4 — own the context budget", "Two-step carry-forward compaction");

  it("documents Steps A through D with brief.md handoff and guarded sends", () => {
    expect(section).not.toBe("");
    for (const marker of [
      "Step A",
      "Step B",
      "Step C",
      "Step D",
      ".agro/tasks/<slug>/brief.md",
      "Message @",
      "herdr pane read <pane> --source visible",
      "/compact",
      "`Enter`",
      "0% context",
      "`prd.md`",
      "`prd.json`",
      "git status -sb",
    ]) {
      expect(section).toContain(marker);
    }
  });
});

describe("supervisor resource guard", () => {
  const section = subsection("Supervise more than one advisor", "Resource guard");

  it("documents the event-driven watcher, telemetry, mitigation, and survivability priority", () => {
    expect(section).not.toBe("");
    for (const marker of [
      "/proc/meminfo",
      "MemAvailable",
      "15 seconds",
      "800 MiB",
      "2 GiB",
      "code `2`",
      "free -h",
      "df -h /",
      "Herdr",
      "Survivability priority",
      "OOM-priority",
    ]) {
      expect(section).toContain(marker);
    }
    expect(section.replace(/\s+/g, " ")).toContain(
      "Remove regenerable build caches and `/tmp` caches older than 24 hours without disturbing running Herdr tabs or sessions.",
    );
  });
});

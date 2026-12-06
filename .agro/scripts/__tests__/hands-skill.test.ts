import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const skill = join(root, ".agro/skills/hands");
const entrypoint = readFileSync(join(skill, "SKILL.md"), "utf8");
const reference = (name: string) => readFileSync(join(skill, "references", `${name}.md`), "utf8");
const routes = [["hands", "hands"]];
const sections = ["Choose when", "Prerequisites", "Execute", "Verify", "Cleanup", "Failure remedies"];
const commandTable = readFileSync(join(root, ".agro/cli/src/command-table.ts"), "utf8");
const handsVerbs = [.../HANDS_VERBS = \[([^\]]+)\]/.exec(commandTable)![1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
const remedyRows = [
  "| `no console token` | Run `agro auth login`, then run the command again. |",
  "| A hand without status `running` | Do not resume the hand. Report the status to the operator, and offer the host. |",
  "| The brain HEAD and the hand HEAD differ | Stop. Report both HEAD values to the operator. |",
  "| The `docker` provider refuses a write | Stop. Do not add the label `agro.hand=1` or change the brain container. Report the refusal to the operator. |",
];
const flatDescription = /^description: \|\n((?:  .*(?:\n|$))+)/m.exec(entrypoint)?.[1].replace(/\s+/g, " ").trim() ?? "";

function localLinks(text: string): string[] {
  return [...text.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/g)]
    .map((match) => match[1])
    .filter((target) => !/^[a-z]+:/i.test(target));
}

describe("hands skill", () => {
  it("exposes one small canonical entrypoint with Pi-compatible metadata", () => {
    const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(entrypoint)?.[1];
    expect(frontmatter).toBeDefined();
    expect(frontmatter).toMatch(/^name: hands$/m);
    const description = /^description: \|\n((?:  .*(?:\n|$))+)/m.exec(frontmatter!)?.[1].trim();
    expect(description).toBeTruthy();
    expect(description!.length).toBeLessThanOrEqual(1024);
    expect(description).toContain("TRIGGER when:");
    expect(description).toContain("offload work to a hand");
    expect(handsVerbs).toHaveLength(10);
    for (const verb of handsVerbs) expect(flatDescription, verb).toMatch(new RegExp(`\\b${verb}\\b`));
    for (const route of ["/validate-agro", "/herdr", "/worktrees"]) expect(flatDescription).toContain(route);
    expect(flatDescription).toMatch(/AGRO validation[^.]*\/validate-agro/);
    expect(flatDescription).toMatch(/interactive process[^.]*\/herdr/);
    expect(flatDescription).toMatch(/checkout isolation[^.]*\/worktrees/);
    for (const moved of ["hosting matrix", "cgroup probe", "restart test", "Hermes home", "Docker egress", "validation adapter"]) {
      expect(flatDescription).not.toContain(moved);
    }
    expect(entrypoint).toMatch(/^# Hands$/m);
    expect(entrypoint).not.toMatch(/^# Sandbox$/m);
    expect(description).not.toMatch(/agro run|local\/docker|local\/msb/);
    expect(entrypoint.trimEnd().split("\n").length).toBeLessThanOrEqual(120);
    expect(frontmatter).not.toMatch(/argument-hint:|context: fork/);
    for (const retired of ["sandbox", "remote-sandbox"]) {
      expect(existsSync(join(root, ".agro/skills", retired))).toBe(false);
    }
  });

  it("links every route and bundled reference directly without broken local links", () => {
    for (const [route, name] of routes) {
      expect(entrypoint).toContain(`\`${route}\``);
      expect(localLinks(entrypoint)).toContain(`references/${name}.md`);
      const headings = [...reference(name).matchAll(/^## (.+)$/gm)].map((match) => match[1]);
      expect(headings.filter((heading) => heading !== "Contents")).toEqual(sections);
    }
    const table = entrypoint.slice(entrypoint.indexOf("| Route |"), entrypoint.indexOf("Choose the route from"));
    expect([...table.matchAll(/^\| `([^`]+)` \|/gm)].map((match) => match[1])).toEqual(["host", "hands"]);
    const host = table.split("\n").find((line) => line.startsWith("| `host` |"));
    expect(host).toContain("`projects/<owner>/<repo>`");
    expect(host).toContain("worktree");
    expect(localLinks(host!)).toContain("../worktrees/SKILL.md");
    const references = readdirSync(join(skill, "references")).filter((name) => name.endsWith(".md"));
    expect(references.sort()).toEqual(["hands.md"]);
    expect(localLinks(entrypoint)).toContain("../validate-agro/SKILL.md");
    for (const name of references) expect(localLinks(entrypoint)).toContain(`references/${name}`);
    const files = ["SKILL.md", ...references.map((name) => `references/${name}`)];
    for (const file of files) {
      const text = readFileSync(join(skill, file), "utf8");
      for (const target of localLinks(text)) {
        expect(existsSync(resolve(dirname(join(skill, file)), target)), `${file}: ${target}`).toBe(true);
      }
      if (file !== "SKILL.md" && text.trimEnd().split("\n").length > 100) {
        expect(text, file).toContain("## Contents");
      }
      expect(text).not.toContain(".agro/tasks/");
    }
  });

  it("retains capability, isolation, authority, and credential guards", () => {
    expect(entrypoint).toContain("The host is the node that runs `agro`");
    expect(entrypoint).toContain("The host is the default place for work in `projects/<owner>/<repo>`");
    expect(entrypoint).toContain("When work needs isolation or its own resources, use a hand");
    expect(entrypoint).toContain("Never build nested isolation inside the brain");
    expect(entrypoint).toContain("explicit operator authority before billable create or fork");
    expect(entrypoint).toContain("Never silently switch to weaker isolation");
    expect(entrypoint).toContain("Installed help remains the authority");
    expect(entrypoint).toContain("/herdr");
    expect(entrypoint).toContain("/worktrees");
    const hands = reference("hands");
    expect(hands).toContain("Never read, print, or copy the brain token");
    expect(hands).toContain("HTTP 403, stop. Do not retry");
    expect(hands).toContain("BRAIN_TOKEN_FORBIDDEN");
    expect(hands).toContain("BRAIN_TOKEN_TARGET_FORBIDDEN");
    expect(hands).toContain("including credentials");
    expect(hands).toContain("SSH transport, not a container or runtime boundary");
    expect(hands).toContain("agro hands exec <hand> --project <owner>/<repo> -- <command>");
    expect(hands).toContain("The hand itself is the isolation boundary");
    expect(hands).toContain("lacks a tool that the command needs, stop");
    for (const guard of ["ssh exe.dev tag <vm> agro-hand", "`hands.provider`", "without the tag `agro-hand`", "to the brain itself",
      "If a guard refuses, stop", "creating n4", "`--spec` applies only to console hands", "login shell"]) {
      expect(hands).toContain(guard);
    }
    for (const text of [entrypoint, hands]) {
      expect(text).not.toMatch(/agro run\b|local\/docker|local\/msb|microsandbox|--isolation microvm/);
    }
  });

  it("states one ordered default that uses a hand only for isolation or resources", () => {
    const select = entrypoint.slice(entrypoint.indexOf("## Select a route"), entrypoint.indexOf("## Boundaries"));
    const steps = [...select.matchAll(/^(\d+)\. /gm)].map((match) => Number(match[1]));
    expect(steps).toEqual([1, 2, 3, 4]);
    for (const term of ["explicit location", "isolation or its own resources", "`running`", "`agro hands list`", "ask the operator",
      "`hand-<hand>`", "agro hands exec <hand> --project <owner>/<repo> -- <command>", "Otherwise, use the host", "`/worktrees`"]) {
      expect(select).toContain(term);
    }
    expect(select).toContain("The default never resumes or creates a hand");
    const hands = reference("hands");
    const choose = hands.slice(hands.indexOf("## Choose when"), hands.indexOf("## Prerequisites"));
    expect(localLinks(choose)).toContain("../SKILL.md");
    expect(choose).toContain("../SKILL.md#select-a-route");
  });

  it("states the console token order, the lifecycle authority, and one remedy table", () => {
    const hands = reference("hands");
    const prerequisites = hands.slice(hands.indexOf("## Prerequisites"), hands.indexOf("## Execute"));
    expect(prerequisites).toContain("A console brain reads the brain token, then the `agro auth login` credentials.");
    expect(prerequisites).toContain("`no console token`");
    expect(prerequisites).toContain("run `agro auth login`");
    expect(hands).toContain("agro hands lifecycle <hand>");
    expect(hands).toContain("The `lifecycle` subcommand needs operator authority.");
    const remedies = hands.slice(hands.indexOf("## Failure remedies"));
    const rows = remedies.split("\n").filter((line) => line.startsWith("|"));
    expect(rows[0]).toBe("| Failure | Remedy |");
    expect(rows[1]).toMatch(/^\|-+\|-+\|$/);
    expect(rows.slice(2, 6)).toEqual(remedyRows);
    const later = rows.slice(6).join("\n");
    for (const guard of ["HTTP 403, stop. Do not retry", "BRAIN_TOKEN_FORBIDDEN", "BRAIN_TOKEN_TARGET_FORBIDDEN", "without the tag `agro-hand`",
      "to the brain itself", "If a guard refuses, stop", "lacks a tool that the command needs, stop"]) {
      expect(later, guard).toContain(guard);
    }
    expect(remedies.split("\n").filter((line) => line.trim() && !line.startsWith("|") && !line.startsWith("#"))).toEqual([]);
  });

  it("documents clone retrieval prerequisites before fetch", () => {
    const hands = reference("hands");
    const clone = hands.slice(hands.indexOf("For a GitHub source"));
    expect(clone.indexOf("matching brain checkout")).toBeLessThan(clone.indexOf("Then fetch"));
    expect(clone).toContain("remote get-url hand-<index>");
    expect(clone).toContain("sandbox@<alias>:projects/<owner>/<repo>");
    expect(clone).toContain("approved `/worktrees` project-clone workflow");
  });

  it("uses the source-backed brain harness root for setup and the hand checkout for SSH retrieval", () => {
    const source = readFileSync(join(root, ".agro/cli/src/commands/hands.ts"), "utf8");
    const provider = readFileSync(join(root, ".agro/cli/src/lib/hands/provider.ts"), "utf8");
    const rootBody = /function brainHarnessRoot\([^]*?\n\}/.exec(provider)?.[0];
    expect(rootBody).toContain("readHostConfig(env, home).harnessRoot ?? defaultHarnessRoot(env, home)");
    const brainBody = /function brainProjectPath\([^]*?\n\}/.exec(source)?.[0];
    expect(brainBody).toContain("join(brainHarnessRoot(");
    const segments = [...brainBody!.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    expect(segments).toEqual(["projects"]);
    expect(brainBody).toContain('"projects", slug.owner, slug.repo');
    const brainPath = `<harness-root>/${segments.join("/")}/<owner>/<repo>`;
    const handPath = /function handProjectPath\([^]*?return `([^`]+)`;/.exec(source)?.[1]
      .replace("${slug.owner}", "<owner>").replace("${slug.repo}", "<repo>");
    expect(handPath).toBeDefined();
    expect(source).toContain(`${brainPath} on the brain`);
    expect(source).toMatch(/harnessRoot\\?` in ~\/\.agro\/config\.json/);
    const hands = reference("hands");
    const setupPaths = [...hands.matchAll(/^\s*(?:GIT_SSH_COMMAND="[^"]*" )?git -C (\S+)/gm)].map((match) => match[1]);
    expect(setupPaths).toEqual(Array(5).fill(brainPath));
    const existing = hands.slice(hands.indexOf("### Put a project on an existing hand"), hands.indexOf("### Clone on the hand"));
    expect(existing).toContain("agro hands exec <hand> -- git init -q projects/<owner>/<repo>");
    expect(existing).toContain("receive.denyCurrentBranch updateInstead");
    expect(existing).toContain(`hand-<vm> <vm>.exe.xyz:${handPath}`);
    expect(existing).toContain('GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=accept-new -o HostKeyAlias=<vm>"');
    expect(existing).toContain(`push hand-<vm> HEAD`);
    expect(existing.indexOf("If an existing remote differs, stop")).toBeLessThan(existing.indexOf("remote add"));
    expect(hands).toContain("`agro hands` owns this route");
    expect(hands).toContain("Application work runs directly in `projects/<owner>/<repo>` on the hand");
    expect(hands).toContain(`brain checkout is \`${brainPath}\``);
    expect(hands).toContain(`hand checkout is \`~/${handPath}\``);
    expect(hands).toContain(`sandbox@<alias>:${handPath}`);
    expect(hands).toContain(`<vm>.exe.xyz:${handPath}`);
    expect(hands).toContain("agro hands --help");
    expect(brainPath).not.toBe(handPath);
    expect(brainPath).not.toBe(`~/${handPath}`);
    const worktrees = readFileSync(join(root, ".agro/skills/worktrees/SKILL.md"), "utf8");
    expect(worktrees).toContain(brainPath);
    expect(worktrees).toContain("agro hands --help");
    for (const text of [hands, worktrees]) expect(text).not.toContain("workspaces/harness");
  });
});

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const skill = join(root, ".agro/skills/validate-agro");
const read = (file: string) => readFileSync(join(skill, file), "utf8");
const entrypoint = () => read("SKILL.md");
const reference = (name: string) => read(`references/${name}.md`);
const referenceNames = ["exedev.md", "providers.md", "rationale.md", "validation.md"];
const sections = ["Choose when", "Prerequisites", "Execute", "Verify", "Cleanup", "Failure remedies"];
const guards = [
  "Use `agro` as the control interface, not as a provider name.",
  "Get explicit operator authority before billable create or fork operations.",
  "Agree on resource ownership and teardown scope before creation.",
  "Never silently switch to weaker isolation after a refusal.",
  "Stop at a guard. Follow its remedy or report the block.",
  "Installed help remains the authority.",
  "Do not shell-poll logs with sleep loops.",
  "Do not infer billable authority from a route selection.",
];

function localLinks(text: string): string[] {
  return [...text.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/g)]
    .map((match) => match[1])
    .filter((target) => !/^[a-z]+:/i.test(target));
}

function description(): string {
  const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(entrypoint())?.[1];
  expect(frontmatter).toBeDefined();
  expect(frontmatter).toMatch(/^name: validate-agro$/m);
  const text = /^description: \|\n((?:  .*(?:\n|$))+)/m.exec(frontmatter!)?.[1].trim();
  expect(text).toBeTruthy();
  return text!.replace(/\s+/g, " ");
}

describe("validate-agro skill", () => {
  it("exposes one small canonical entrypoint with Pi-compatible metadata", () => {
    const text = description();
    expect(text.length).toBeLessThanOrEqual(1024);
    expect(text).toContain("TRIGGER when:");
    for (const term of ["fresh-install check", "hosting matrix", "cgroup probe", "restart test", "Hermes generated home",
      "Docker egress allowlist", "validation adapter", "exe.dev command API"]) {
      expect(text).toContain(term);
    }
    expect(text).toContain("AGRO itself, not a user application");
    expect(text).toContain("/hands");
    expect(text).not.toMatch(/agro run|local\/docker|local\/msb/);
    expect(entrypoint().trimEnd().split("\n").length).toBeLessThanOrEqual(120);
    expect(entrypoint()).not.toMatch(/argument-hint:|context: fork/);
  });

  it("copies each shared guard word for word", () => {
    const text = entrypoint();
    const start = text.indexOf("## Shared safety");
    expect(start).toBeGreaterThan(-1);
    const end = text.indexOf("\n## ", start + 1);
    const safety = text.slice(start, end === -1 ? undefined : end);
    for (const guard of guards) expect(safety).toContain(guard);
  });

  it("names the exedev route and the validation driver and links every bundled file", () => {
    const text = entrypoint();
    expect(text).toContain("`exedev`");
    expect(text).toContain("validation driver");
    expect(localLinks(text)).toContain("../hands/SKILL.md");
    const references = readdirSync(join(skill, "references")).filter((name) => name.endsWith(".md"));
    expect(references.sort()).toEqual(referenceNames);
    for (const name of references) expect(localLinks(text)).toContain(`references/${name}`);
    for (const dir of ["scripts", "adapters", "checks"]) {
      for (const file of readdirSync(join(skill, dir))) expect(localLinks(text)).toContain(`${dir}/${file}`);
    }
  });

  it("resolves each local link in the entrypoint and references", () => {
    for (const file of ["SKILL.md", ...referenceNames.map((name) => `references/${name}`)]) {
      const text = read(file);
      for (const target of localLinks(text)) {
        expect(existsSync(resolve(dirname(join(skill, file)), target)), `${file}: ${target}`).toBe(true);
      }
      if (file !== "SKILL.md" && text.trimEnd().split("\n").length > 100) {
        expect(text, file).toContain("## Contents");
      }
      expect(text).not.toContain(".agro/tasks/");
      expect(text).not.toMatch(/agro run\b|local\/docker|local\/msb|microsandbox|--isolation microvm/);
      expect(text).not.toContain("Sandbox skill");
    }
  });

  it("keeps the exedev execution reference", () => {
    const exedev = reference("exedev");
    const headings = [...exedev.matchAll(/^## (.+)$/gm)].map((match) => match[1]);
    expect(headings.filter((heading) => heading !== "Contents")).toEqual(sections);
    expect(exedev).not.toMatch(/no stop\/pause|no pause/);
    expect(exedev).toContain("`pause` and `resume`");
    expect(localLinks(exedev)).toContain("../../hands/references/hands.md");
    expect(exedev).toContain("ssh <name>.exe.xyz 'cd <checkout> && <command>'");
  });

  it("scopes stop limitations to the retained adapter", () => {
    expect(reference("providers")).toContain("retained exe.dev adapter exposes no stop/pause operation");
    expect(reference("providers")).not.toContain("An exe.dev VM has no stop command");
  });

  it("keeps validation contracts without teaching shell polling", () => {
    const validation = reference("validation");
    expect(validation).toContain("REMOTE_SANDBOX_ADAPTERS");
    expect(validation).toContain("RESULT <id> <PASS|FAIL|SKIPPED> <detail>");
    expect(validation).toContain("MonitorCreate");
    expect(validation).toContain("onDone");
    expect(validation).not.toMatch(/until .*RUN DONE|do sleep/);
    expect(validation).toContain("SKILL=.agro/skills/validate-agro");
    expect(validation).toContain("setsid bash .agro/skills/validate-agro/scripts/run.sh exedev");
    expect(validation).toContain("in the `hands` skill");
    expect([...validation.matchAll(/^### (?:Main|Second|Third|Fourth) scenario:/gm)]).toHaveLength(4);
    expect(validation).not.toMatch(/^### Fifth scenario/m);
    for (const fn of ["preflight", "create", "exec", "destroy", "list"]) {
      expect(validation).toContain(`<p>_${fn}`);
    }
    expect(readdirSync(join(skill, "adapters")).sort()).toEqual(["console.sh", "exedev.sh", "vercel.sh"]);
    expect(readdirSync(join(skill, "checks")).sort()).toEqual(["agro-rows.sh", "cg-probe.sh", "docker-egress.sh", "fresh-install.sh", "hermes-home.sh"]);
    expect(readdirSync(join(skill, "scripts"))).toHaveLength(4);
    for (const dir of ["checks", "scripts"]) {
      for (const file of readdirSync(join(skill, dir))) {
        if (file !== "lib.sh") expect(statSync(join(skill, dir, file)).mode & 0o111).toBe(0o111);
      }
    }
    for (const adapter of ["console", "exedev", "vercel"]) {
      const source = read(`adapters/${adapter}.sh`);
      for (const fn of ["preflight", "create", "exec", "destroy", "list"]) {
        expect(source).toContain(`${adapter}_${fn}()`);
      }
    }
  });
});

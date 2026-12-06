import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const skill = join(root, ".agro/skills/spec");
const entrypoint = () => readFileSync(join(skill, "SKILL.md"), "utf8");
const parts = ["Scope", "Evidence", "Design", "Mock", "Kanban", "Gantt"];
const references = ["scope", "evidence", "design", "mock", "kanban", "gantt", "serve"];

function localLinks(text: string): string[] {
  return [...text.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/g)]
    .map((match) => match[1])
    .filter((target) => !/^[a-z]+:/i.test(target));
}

function section(text: string, heading: string): string {
  const start = text.indexOf(`## ${heading}\n`);
  expect(start, heading).toBeGreaterThanOrEqual(0);
  const next = text.indexOf("\n## ", start + 1);
  return text.slice(start, next === -1 ? undefined : next);
}

describe("spec skill", () => {
  it("exposes one canonical entrypoint with trigger-rich metadata", () => {
    const text = entrypoint();
    const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1];
    expect(frontmatter).toBeDefined();
    expect(frontmatter).toMatch(/^name: spec$/m);
    expect(frontmatter).not.toMatch(/^(context|model|hooks):/m);
    const description = /^description: \|\n((?:  .*(?:\n|$))+)/m.exec(frontmatter!)?.[1].trim();
    expect(description).toBeTruthy();
    expect(description!.length).toBeLessThanOrEqual(1024);
    expect(description).toContain("TRIGGER when:");
    for (const trigger of ["spec page", "kanban", "gantt", "HTML spec"]) {
      expect(description).toContain(trigger);
    }
    const negative = description!.slice(description!.indexOf("Do NOT trigger"));
    expect(description).toContain("Do NOT trigger");
    expect(negative).toContain("prd.md");
    expect(negative).toContain("/prd");
    expect(text.trimEnd().split("\n").length).toBeLessThan(500);
  });

  it("lists the six parts in order with Evidence right after Scope", () => {
    const text = entrypoint();
    const listed = [...section(text, "Parts").matchAll(/^\d+\. \*\*([A-Za-z]+)\*\*/gm)].map((match) => match[1]);
    expect(listed).toEqual(parts);
    expect(text).toContain("The operator decided to put Evidence right after Scope.");
    expect(text).toContain("The evidence comes from a reproduction, and the reproduction runs after the agent sets the scope.");
    expect(text).toContain("Omit the tab of each part without content.");
    expect(text).toContain("The Scope part names each omitted part and the reason for the omission.");
  });

  it("states the page rule and the record rule", () => {
    const text = entrypoint();
    expect(text).toContain(
      "The page is one self-contained HTML file for any static host, with no network request. The only sibling files are the relative evidence images.",
    );
    expect(text).toContain(
      "`prd.md` and `prd.json` stay the record for `/delegate`. The spec page shows the record and never replaces the record.",
    );
  });

  it("links each part reference, the serve reference, and the template", () => {
    const text = entrypoint();
    const links = localLinks(text);
    for (const name of references) expect(links).toContain(`references/${name}.md`);
    expect(links).toContain("assets/spec-template.html");
    for (const target of links) {
      expect(existsSync(resolve(skill, target)), target).toBe(true);
    }
  });
});

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { localLinks, referenceSections, sectionHeadings, skillDescription } from "./helpers/skill-doc.js";

const root = resolve(import.meta.dirname, "../../..");
const skill = join(root, ".agro/skills/validate-agro");
const read = (file: string) => readFileSync(join(skill, file), "utf8");
const entrypoint = read("SKILL.md");
const referenceNames = ["exedev.md", "providers.md", "rationale.md", "validation.md"];
const docs: Record<string, string> = {
  "SKILL.md": entrypoint,
  ...Object.fromEntries(referenceNames.map((name) => [`references/${name}`, read(`references/${name}`)])),
};
const reference = (name: string) => docs[`references/${name}.md`];
const { name, description, flat } = skillDescription(entrypoint);
const adapters = readdirSync(join(skill, "adapters"));
const checks = readdirSync(join(skill, "checks"));
const scripts = readdirSync(join(skill, "scripts"));

describe("validate-agro skill", () => {
  it("exposes one small canonical entrypoint with Pi-compatible metadata", () => {
    expect(name).toBe("validate-agro");
    expect(description).toBeTruthy();
    expect(flat.length).toBeLessThanOrEqual(1024);
    expect(flat).toContain("TRIGGER when:");
    for (const term of ["fresh-install check", "hosting matrix", "cgroup probe", "restart test", "Hermes generated home",
      "validation adapter", "exe.dev command API"]) {
      expect(flat).toContain(term);
    }
    expect(flat).not.toContain("egress");
    expect(flat).toContain("AGRO itself, not a user application");
    expect(flat).toContain("/agro");
    expect(flat).not.toContain("/hands");
    expect(flat).not.toMatch(/agro run|local\/docker|local\/msb/);
    expect(entrypoint.trimEnd().split("\n").length).toBeLessThanOrEqual(120);
    expect(entrypoint).not.toMatch(/argument-hint:|context: fork/);
  });

  it("points shared safety to /agro instead of copying its guards", () => {
    const start = entrypoint.indexOf("## Shared safety");
    expect(start).toBeGreaterThan(-1);
    const end = entrypoint.indexOf("\n## ", start + 1);
    const safety = entrypoint.slice(start, end === -1 ? undefined : end);
    expect(localLinks(safety)).toContain("../agro/SKILL.md");
    expect(safety).toContain("](../agro/SKILL.md#shared-safety)");
    expect(entrypoint).not.toMatch(
      /before billable create or fork|weaker isolation after a refusal|Installed help remains the authority|bounded harness completion monitoring/,
    );
  });

  it("names the exedev route and the validation driver and links every bundled file", () => {
    expect(entrypoint).toContain("`exedev`");
    expect(entrypoint).toContain("validation driver");
    expect(localLinks(entrypoint)).toContain("../agro/SKILL.md");
    expect(entrypoint).not.toContain("/hands");
    const references = readdirSync(join(skill, "references")).filter((name) => name.endsWith(".md"));
    expect(references.sort()).toEqual(referenceNames);
    for (const name of references) expect(localLinks(entrypoint)).toContain(`references/${name}`);
    for (const [dir, files] of [["scripts", scripts], ["adapters", adapters], ["checks", checks]] as const) {
      for (const file of files) expect(localLinks(entrypoint)).toContain(`${dir}/${file}`);
    }
  });

  it("resolves each local link in the entrypoint and references", () => {
    for (const [file, text] of Object.entries(docs)) {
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
    expect(sectionHeadings(exedev)).toEqual(referenceSections);
    expect(exedev).not.toMatch(/no stop\/pause|no pause/);
    expect(exedev).toContain("`pause` and `resume`");
    expect(localLinks(exedev)).toContain("../../agro/references/node.md");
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
    expect(validation).toContain("in the `/agro` skill");
    expect([...validation.matchAll(/^### (?:Main|Second|Third) scenario:/gm)]).toHaveLength(3);
    expect(validation).not.toMatch(/^### (?:Fourth|Fifth) scenario/m);
    for (const fn of ["preflight", "create", "exec", "destroy", "list"]) {
      expect(validation).toContain(`<p>_${fn}`);
    }
    expect([...adapters].sort()).toEqual(["console.sh", "exedev.sh", "vercel.sh"]);
    expect([...checks].sort()).toEqual(["agro-rows.sh", "cg-probe.sh", "fresh-install.sh", "hermes-home.sh"]);
    expect(scripts).toHaveLength(4);
    for (const [dir, files] of [["checks", checks], ["scripts", scripts]] as const) {
      for (const file of files) {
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

  it("names only the node lifecycle doors in checks, scripts, and references", () => {
    const retired = /agro (sandbox|stop|logs|ps)\b|sandbox install docker/;
    for (const [dir, files] of [["checks", checks], ["scripts", scripts]] as const) {
      for (const file of files) expect(read(`${dir}/${file}`), `${dir}/${file}`).not.toMatch(retired);
    }
    for (const [file, text] of Object.entries(docs)) expect(text, file).not.toMatch(retired);
    expect(read("scripts/run.sh")).not.toContain("SANDBOX_IMAGE");
    expect(reference("validation")).not.toContain("SANDBOX_IMAGE");
  });

  it("creates the host-mode brain with the node door and stops it with pause and resume", () => {
    const rows = read("checks/agro-rows.sh");
    expect(rows).toContain('agro node create --provider docker --name "$SBX" --profile brain');
    expect(rows).not.toContain("--docker-socket");
    expect(rows).toContain('agro node pause "$SBX"');
    expect(rows).toContain('agro node resume "$SBX"');
    expect(rows).toContain('CTR="agro-hand-$SBX"');
    expect(rows).not.toMatch(/agro restart "\$SBX"/);
    const rationale = reference("rationale");
    expect(rationale).toContain("`agro node create --provider docker --profile brain`");
    expect(rationale).not.toContain("--docker-socket");
    expect(rationale).toContain("`agro node shell`");
    expect(rationale).not.toContain("docker-egress");
  });

  it("runs every validation command through agro node", () => {
    const sources = [
      ...Object.entries(docs),
      ...adapters.map((file) => [`adapters/${file}`, read(`adapters/${file}`)]),
      ...checks.map((file) => [`checks/${file}`, read(`checks/${file}`)]),
    ];
    for (const [file, text] of sources) expect(text, file).not.toMatch(/agro hands\b/);
    expect(read("adapters/console.sh")).toContain("agro node check --provider console --operator");
  });
});

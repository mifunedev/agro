import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { afterAll, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const skill = join(root, ".agro/skills/spec");
const entrypoint = () => readFileSync(join(skill, "SKILL.md"), "utf8");
const parts = ["Scope", "Evidence", "Design", "Mock", "Kanban", "Gantt"];
const references = ["scope", "evidence", "design", "mock", "kanban", "gantt", "serve"];
const referenceSections = ["Inputs", "Method", "Output", "Completion check"];
const template = () => readFileSync(join(skill, "assets/spec-template.html"), "utf8");
const serveScript = join(skill, "scripts/serve.py");
const hasSs = spawnSync("ss", ["-V"]).status === 0;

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
      "`prd.md` and `prd.json` in the task repository stay the record for `/delegate`. The copy in the spec repository is a snapshot that the page shows. The page never replaces the record.",
    );
  });

  it("names the spec repository, its scripts, its layout, and the index step", () => {
    const text = entrypoint();
    for (const name of ["<owner>/pages", "<owner>/specs"]) expect(text).toContain(name);
    for (const script of ["scripts/resolve-repo.sh", "scripts/build-index.py"]) {
      expect(localLinks(text)).toContain(script);
      expect(existsSync(join(skill, script)), script).toBe(true);
    }
    const repository = section(text, "Spec repository");
    expect(repository).toContain("`gh repo create <owner>/<name> --private`");
    expect(repository).toContain("operator authority");
    const states = [...repository.matchAll(/^- `([a-z]+)`: /gm)].map((match) => match[1]);
    expect(states).toEqual(["spec", "empty", "taken", "missing"]);
    expect(repository).toContain("The script prints `use` for the state `spec` and for the state `empty`.");
    expect(repository).not.toContain("An empty repository has the state `taken`.");
    for (const term of ["spec repository", "taken", "missing", "HTTP 404", "<slug>/index.html", ".agro/tasks/<slug>/", "$PROJECTS_ROOT/<owner>/<name>"]) {
      expect(repository, term).toContain(term);
    }
    expect(section(text, "Procedure")).toContain("python3 .agro/skills/spec/scripts/build-index.py");
    expect(text).not.toContain("spec.html");
  });

  it("serves the spec repository with serve.py only", () => {
    const serve = readFileSync(join(skill, "references/serve.md"), "utf8");
    expect(serve).not.toContain("http.server");
    expect(serve).toContain("spec-<name>");
    expect(serve).toContain("`/index.html`");
    expect(serve).toContain("tmux has-session -t spec-<name>");
    expect(serve).toContain("### Stop the tunnel after sharing");
    expect(serve).not.toContain("`tmux has-session -t spec-<name>` exits 1");
    expect(section(serve, "Completion check")).toContain("Each spec page and the root index use the one open server in `dev-spec-<name>` or `spec-<name>`.");
  });

  it("names the open mode, the share mode, and where each process runs", () => {
    const serve = readFileSync(join(skill, "references/serve.md"), "utf8");
    expect(serve).toContain("Open mode is the default. Open mode has no passphrase.");
    expect(serve).toContain("Share mode starts with `--share`. Share mode requires a passphrase.");
    expect(serve).toContain("Never point a cloudflared tunnel at an open-mode server.");
    expect(serve).toContain("serve.py --share --port <share-port>");
    expect(serve).toContain("`dev-*`");
    expect(serve).toContain("herdr tab create --cwd <harness-root> --label dev-spec-<name> --no-focus");
    expect(serve).toContain("tmux new-session -d -s spec-<name>-share");
    expect(serve).toContain("`--host <address>`");
    expect(serve).toContain("Never write a passphrase to a tracked file or an env file.");
    expect(serve).toContain("The gate applies only in share mode.");
    expect(entrypoint()).toContain("Never write a passphrase to a tracked file or an env file.");
    expect(entrypoint()).toContain("Point a public tunnel only at a `serve.py --share` server.");
    expect(serve).not.toContain("spec.html");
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

  it("gives each reference the four headings in order", () => {
    for (const name of references) {
      const text = readFileSync(join(skill, "references", `${name}.md`), "utf8");
      const headings = [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1]);
      expect(headings.filter((heading) => heading !== "Contents"), name).toEqual(referenceSections);
    }
  });

  it("ships a self-contained template with the six tabs in order", () => {
    const html = template();
    const tabs = [...html.matchAll(/<[^>]*\brole="tab"[^>]*>/g)].map((match) => /\bid="([^"]+)"/.exec(match[0])?.[1]);
    expect(tabs).toEqual(parts.map((part) => `tab-${part.toLowerCase()}`));
    expect(html.match(/\bconst STORIES\b/g)).toHaveLength(1);
    expect(html.match(/id="scope-table"/g)).toHaveLength(1);
    const scopeView = html.slice(html.indexOf('id="view-scope"'), html.indexOf('id="view-evidence"'));
    expect(scopeView).toContain('id="scope-table"');
    expect(scopeView).toContain('id="scope-omitted"');
    const columns = /const COLUMNS = \[([\s\S]*?)\];/.exec(html)?.[1];
    expect(columns).toBeDefined();
    expect([...columns!.matchAll(/name: "([^"]+)"/g)].map((match) => match[1])).toEqual(["Backlog", "In progress", "Review", "Done"]);
    expect(html).not.toMatch(/\b(?:src|href)\s*=\s*["']?\s*https?:\/\//i);
    expect(html).not.toMatch(/url\(\s*["']?https?:|@import|<link\b|<script\b[^>]*\bsrc=/i);
    expect(html).not.toMatch(/localStorage|sessionStorage|\bfetch\(|XMLHttpRequest/);
    expect(html).not.toMatch(/<!--|\/\*|^\s*\/\/ /m);
  });

  const designView = () => template().slice(template().indexOf('id="view-design"'), template().indexOf('id="view-mock"'));

  it("gives the Design view an inline svg component diagram with lanes and a node detail panel", () => {
    const view = designView();
    const svg = /<svg\b[\s\S]*?<\/svg>/.exec(view)?.[0];
    expect(svg).toBeDefined();
    expect(svg!.match(/<rect class="lane"/g)!.length).toBeGreaterThanOrEqual(2);
    expect(svg!.match(/class="lane-label"/g)!.length).toBe(svg!.match(/<rect class="lane"/g)!.length);
    expect(svg).toContain('id="design-nodes"');
    expect(view).toContain('id="design-detail"');
    expect(template().match(/\bconst DESIGN\b/g)).toHaveLength(1);
  });

  it("gives the Design view a contract table and a state table", () => {
    const view = designView();
    const headers = (id: string) => {
      const table = new RegExp(`<table[^>]*id="${id}"[\\s\\S]*?</table>`).exec(view)?.[0];
      expect(table, id).toBeDefined();
      return [.../<th>([^<]+)<\/th>/g[Symbol.matchAll](/<thead>[\s\S]*?<\/thead>/.exec(table!)![0])].map((match) => match[1]);
    };
    expect(headers("design-contract").length).toBeGreaterThanOrEqual(3);
    expect(headers("design-states")).toEqual(["State", "Transition", "On failure", "Stories"]);
  });

  it("keeps the PROPOSAL label and the stage anchors that the Kanban cards link to", () => {
    const view = designView();
    expect(view).toContain('class="pill prop">PROPOSAL<');
    const anchors = [...view.matchAll(/\bid="(stage-\d+)"/g)].map((match) => match[1]);
    expect(anchors).toContain("stage-1");
    for (const story of baseStories()) {
      if (story.link?.startsWith("#stage-")) expect(anchors, story.id).toContain(story.link.slice(1));
    }
    expect(template()).not.toMatch(/localStorage|sessionStorage/);
  });
});

type DesignNode = { id: string; lane: number; name: string; input: string; output: string; failure: string; stories: string[]; to?: string[] };
type Story = { id: string; status: string; deps: string[]; mins: number; gate?: boolean; link?: string; [field: string]: unknown };
type Stub = { id: string; innerHTML: string; hidden: boolean; open: boolean; [key: string]: unknown };

function baseStories(): Story[] {
  const literal = /const STORIES = (\[[\s\S]*?\n {6}\]);/.exec(template())?.[1];
  return new Function(`return ${literal};`)() as Story[];
}

function baseDesign(): { nodes: DesignNode[] } {
  const literal = /const DESIGN = (\{[\s\S]*?\n {6}\});/.exec(template())?.[1];
  return new Function(`return ${literal};`)() as { nodes: DesignNode[] };
}

function runTemplate(stories: Story[], removeSections: string[] = [], hash = "", design?: { nodes: DesignNode[] }) {
  let html = template();
  for (const section of removeSections) html = html.replace(new RegExp(`<section id="${section}"[\\s\\S]*?</section>`), "");
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]
    .replace(/const STORIES = \[[\s\S]*?\n {6}\];/, `const STORIES = ${JSON.stringify(stories)};`)
    .replace(/const DESIGN = \{[\s\S]*?\n {6}\};/, (literal) => (design ? `const DESIGN = ${JSON.stringify(design)};` : literal));
  const panelOf = new Map<string, string>();
  for (const [section, panel] of html.matchAll(/<section id="(view-[a-z]+)"[\s\S]*?<\/section>/g)) {
    for (const [, id] of section.matchAll(/\bid="([^"]+)"/g)) panelOf.set(id, panel);
  }
  const clicked: string[] = [];
  const hashes: string[] = [];
  const elements = new Map<string, Stub>();
  const listeners = new Map<string, (() => void)[]>();
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) {
    elements.set(id, {
      id, innerHTML: "", hidden: false, open: false, style: { setProperty() {} },
      setAttribute() {}, showModal() { this.open = true; }, close() { this.open = false; },
      getAttribute: (name: string) => (name === "aria-controls" && id.startsWith("tab-") ? `view-${id.slice(4)}` : null),
      closest: (selector: string) => (selector === "[role=tabpanel]" && panelOf.has(id) ? elements.get(panelOf.get(id)!) : null),
      click: () => { clicked.push(id); for (const handler of listeners.get(id) ?? []) handler(); },
      addEventListener: (type: string, handler: () => void) => { if (type === "click") listeners.set(id, [...(listeners.get(id) ?? []), handler]); },
      scrollIntoView() {},
    });
  }
  const handlers: Record<string, ((event: unknown) => void)[]> = {};
  const windowHandlers: Record<string, (() => void)[]> = {};
  const all = (prefix: string) => [...elements.values()].filter((element) => element.id.startsWith(prefix) && !removeSections.includes(`view-${element.id.slice(prefix.length)}`) && parts.some((part) => element.id === `${prefix}${part.toLowerCase()}`));
  const context: Record<string, unknown> = {
    document: {
      getElementById: (id: string) => elements.get(id) ?? null,
      querySelectorAll: (selector: string) => (selector === "[role=tab]" ? all("tab-") : selector === "[role=tabpanel]" ? all("view-") : []),
      querySelector: (selector: string) => {
        const panel = /^\[role=tab\]\[aria-controls="view-([a-z]+)"\]$/.exec(selector)?.[1];
        return panel ? elements.get(`tab-${panel}`) ?? null : null;
      },
      addEventListener: (type: string, handler: (event: unknown) => void) => { (handlers[type] ??= []).push(handler); },
    },
    window: { addEventListener: (type: string, handler: () => void) => { (windowHandlers[type] ??= []).push(handler); } },
    history: { replaceState: (_state: unknown, _title: string, url: string) => { hashes.push(url); } },
    location: { hash, search: "" },
    innerWidth: 1280,
    setTimeout: (handler: () => void) => { handler(); return 0; },
    clearTimeout() {},
  };
  runInNewContext(script, context);
  const fire = (type: string, target: unknown, event: Record<string, unknown> = {}) => {
    for (const handler of handlers[type] ?? []) handler({ target, stopPropagation() {}, preventDefault() {}, ...event });
  };
  const dispatch = (type: string, attribute: string, value: string, extra: Record<string, unknown> = {}, event: Record<string, unknown> = {}) => {
    const match = { dataset: { [attribute]: value }, ...extra };
    fire(type, { closest: (selector: string) => (selector === `[data-${attribute}]` ? match : null) }, event);
  };
  const html_ = (id: string) => elements.get(id)?.innerHTML ?? "";
  const resize = (width: number) => { context.innerWidth = width; for (const handler of windowHandlers.resize ?? []) handler(); };
  return { html: html_, dispatch, fire, elements, clicked, hashes, resize };
}

describe("spec template script", () => {
  it("renders the placeholder stories without an error", () => {
    const page = runTemplate(baseStories());
    expect(page.html("progress")).toContain("1/3 done");
    expect(page.html("board")).toContain('data-col="done"');
    expect(page.html("gantt")).toContain('data-bar="US-003"');
    expect(page.elements.get("page-errors")?.hidden).toBe(true);
  });

  it("names the unresolved stories for an unknown dependency or a cycle and still renders", () => {
    const unknown = baseStories();
    unknown[1].deps = ["US-999"];
    const page = runTemplate(unknown);
    expect(page.elements.get("page-errors")?.hidden).toBe(false);
    expect(page.html("page-errors")).toContain("US-002");
    expect(page.html("page-errors")).toContain("US-003");
    expect(page.html("board")).toContain("US-002");
    expect(page.html("gantt")).toContain('data-bar="US-001"');
    const cycle = baseStories();
    cycle[0].deps = ["US-003"];
    const looped = runTemplate(cycle);
    for (const id of ["US-001", "US-002", "US-003"]) expect(looped.html("page-errors")).toContain(id);
    expect(looped.html("scope-table")).toContain("US-001");
  });

  it("names a story with an unknown status and still renders", () => {
    const stories = baseStories();
    stories[1].status = "blocked";
    const page = runTemplate(stories);
    expect(page.html("page-errors")).toContain("US-002");
    expect(page.html("page-errors")).toContain("blocked");
    expect(page.html("scope-table")).toContain("US-002");
    expect(page.html("gantt")).toContain('data-bar="US-002"');
  });

  it("keeps working when the agent removes a part", () => {
    for (const section of ["view-scope", "view-evidence", "view-design", "view-mock", "view-kanban", "view-gantt"]) {
      const page = runTemplate(baseStories(), [section]);
      expect(page.html("progress"), section).toContain("1/3 done");
    }
    const page = runTemplate(baseStories(), ["view-kanban", "view-gantt"]);
    page.dispatch("click", "reopen", "US-001");
    expect(page.html("progress")).toContain("0/3 done");
  });

  it("restores the recorded status on reopen and clears the unsaved note", () => {
    const stories = baseStories();
    stories[1].status = "review";
    const page = runTemplate(stories);
    page.dispatch("click", "done", "US-002");
    expect(page.html("progress")).toContain("not saved");
    page.dispatch("click", "reopen", "US-002");
    expect(page.html("scope-table")).toMatch(/US-002<\/td>(?:<td>[^<]*<\/td>){1}<td>Review<\/td>/);
    expect(page.html("progress")).not.toContain("not saved");
    page.dispatch("click", "reopen", "US-001");
    expect(page.html("scope-table")).toMatch(/US-001<\/td>(?:<td>[^<]*<\/td>){1}<td>In progress<\/td>/);
  });

  it("rounds clock times without a 60-minute remainder", () => {
    const stories = baseStories();
    stories[0].mins = 59.7;
    const page = runTemplate(stories);
    expect(page.html("gantt")).toContain("T+1:00");
    expect(page.html("gantt")).not.toMatch(/T\+\d+:60/);
  });

  it("links a card to a local Design stage or Mock screen only", () => {
    const stories = baseStories();
    stories[0].link = "#stage-1";
    stories[1].link = "https://example.invalid/";
    const page = runTemplate(stories);
    expect(page.html("board")).toContain('href="#stage-1"');
    expect(page.html("board")).not.toContain("example.invalid");
  });

  it("escapes each story field that reaches the page", () => {
    const hostile = '<b>"x';
    const stories = baseStories();
    stories[0].priority = hostile;
    stories[0].worker = hostile;
    stories[0].epic = hostile;
    stories[1].status = hostile;
    stories[1].priority = hostile;
    const page = runTemplate(stories);
    page.dispatch("click", "story", "US-002");
    for (const id of ["scope-table", "board", "gantt", "page-errors", "detail-body"]) {
      expect(page.html(id), id).not.toContain(hostile);
      expect(page.html(id), id).toContain("&lt;b&gt;&quot;x");
    }
    const deps = baseStories();
    deps[1].deps = [hostile];
    const unresolved = runTemplate(deps);
    unresolved.dispatch("click", "story", "US-002");
    expect(unresolved.html("page-errors")).toContain("US-002");
    for (const id of ["scope-table", "detail-body"]) {
      expect(unresolved.html(id), id).not.toContain(hostile);
      expect(unresolved.html(id), id).toContain("&lt;b&gt;&quot;x");
    }
  });

  it("opens the panel that holds a Design stage or Mock screen from the URL hash", () => {
    expect(runTemplate(baseStories(), [], "#stage-1").clicked).toEqual(["tab-design"]);
    expect(runTemplate(baseStories(), [], "#mock-m1").clicked).toEqual(["tab-mock"]);
    expect(runTemplate(baseStories(), [], "#gantt").clicked).toEqual(["tab-gantt"]);
    expect(runTemplate(baseStories(), [], "#nothing-here").clicked).toEqual([]);
  });

  it("draws each Design node as a focusable button tied to a placeholder story", () => {
    const design = baseDesign();
    const ids = new Set(baseStories().map((story) => story.id));
    expect(design.nodes.length).toBeGreaterThanOrEqual(2);
    const page = runTemplate(baseStories());
    for (const node of design.nodes) {
      const drawn = new RegExp(`<g [^>]*data-node="${node.id}"[^>]*>`).exec(page.html("design-nodes"))?.[0];
      expect(drawn, node.id).toBeDefined();
      expect(drawn).toContain('tabindex="0"');
      expect(drawn).toContain('role="button"');
      expect(node.stories.length, node.id).toBeGreaterThan(0);
      for (const story of node.stories) expect(ids.has(story), story).toBe(true);
    }
  });

  it("fills the Design detail panel with the input, output, failure path, and stories of the selected node", () => {
    const design = baseDesign();
    design.nodes[0] = { ...design.nodes[0], input: "input-one", output: "output-one", failure: "failure-one", stories: ["US-001"] };
    design.nodes[1] = { ...design.nodes[1], input: "input-two", output: "output-two", failure: "failure-two", stories: ["US-002"] };
    const page = runTemplate(baseStories(), [], "", design);
    expect(page.html("design-detail")).toContain("input-one");
    page.dispatch("click", "node", design.nodes[1].id);
    for (const text of ["Input", "Output", "On failure", "Stories", "input-two", "output-two", "failure-two", "US-002"]) {
      expect(page.html("design-detail"), text).toContain(text);
    }
    expect(page.html("design-detail")).not.toContain("input-one");
    expect(page.elements.get("detail")?.open).toBe(false);
    page.dispatch("keydown", "node", design.nodes[0].id, {}, { key: "Enter" });
    expect(page.html("design-detail")).toContain("input-one");
  });

  it("escapes each Design field that reaches the page", () => {
    const hostile = '<b>"x';
    const design = baseDesign();
    design.nodes[0] = { ...design.nodes[0], name: hostile, input: hostile, output: hostile, failure: hostile, stories: [hostile] };
    const page = runTemplate(baseStories(), [], "", design);
    for (const id of ["design-nodes", "design-detail"]) {
      expect(page.html(id), id).not.toContain(hostile);
      expect(page.html(id), id).toContain("&lt;b&gt;&quot;x");
    }
  });

  it("skips the Design renderer when the agent removes the Design part", () => {
    const page = runTemplate(baseStories(), ["view-design"]);
    expect(page.html("progress")).toContain("1/3 done");
    expect(() => page.dispatch("click", "node", baseDesign().nodes[0].id)).not.toThrow();
  });

  it("opens the Design view from a Kanban card link to a stage", () => {
    const page = runTemplate(baseStories());
    const link = { getAttribute: (name: string) => (name === "href" ? "#stage-1" : null) };
    page.fire("click", { closest: (selector: string) => (selector === "a.card-link" ? link : null) });
    expect(page.clicked).toEqual(["tab-design"]);
  });

  type Box = { x: number; y: number; w: number; h: number };
  function boxes(svg: string): Record<string, Box> {
    return Object.fromEntries([...svg.matchAll(/data-node="([^"]+)"[^>]*>\s*<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)]
      .map(([, id, x, y, w, h]) => [id, { x: Number(x), y: Number(y), w: Number(w), h: Number(h) }]));
  }
  function points(d: string): [number, number][] {
    const result: [number, number][] = [];
    let at: [number, number] = [0, 0];
    for (const [, op, args] of d.matchAll(/([MHV])\s*([-\d.]+(?:[ ,]+[-\d.]+)?)/g)) {
      const values = args.trim().split(/[ ,]+/).map(Number);
      at = op === "M" ? [values[0], values[1]] : op === "H" ? [values[0], at[1]] : [at[0], values[0]];
      result.push(at);
    }
    return result;
  }
  const crosses = (a: [number, number], b: [number, number], box: Box) => {
    const [x1, x2] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
    const [y1, y2] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    return Math.min(x2, box.x + box.w) - Math.max(x1, box.x) > (x1 === x2 ? -1 : 0) && x1 < box.x + box.w && x2 > box.x
      && Math.min(y2, box.y + box.h) - Math.max(y1, box.y) > (y1 === y2 ? -1 : 0) && y1 < box.y + box.h && y2 > box.y;
  };
  const edgeDesign = () => {
    const node = (id: string, lane: number, to: string[]) => ({ id, lane, name: id, input: "i", output: "o", failure: "f", stories: ["US-001"], to });
    return { nodes: [node("a", 0, ["b", "c", "d", "e"]), node("b", 0, ["c", "a"]), node("c", 1, ["a", "c"]), node("d", 0, ["ghost"]), node("e", 2, [])] };
  };

  it("routes each Design edge from the node positions without crossing a node box", () => {
    const page = runTemplate(baseStories(), [], "", edgeDesign());
    const svg = page.html("design-nodes");
    const box = boxes(svg);
    const edges = Object.fromEntries([...svg.matchAll(/<path [^>]*data-edge="([^"]+)"[^>]*\bd="([^"]+)"/g)].map(([, edge, d]) => [edge.replace("&gt;", ">"), points(d)]));
    expect(Object.keys(edges).sort()).toEqual(["a>b", "a>c", "a>d", "a>e", "b>a", "b>c", "c>a"]);
    for (const [edge, path] of Object.entries(edges)) {
      const [from, to] = edge.split(">");
      for (let i = 1; i < path.length; i++) {
        for (const [id, b] of Object.entries(box)) expect(crosses(path[i - 1], path[i], b), `${edge} crosses ${id}`).toBe(false);
      }
      const [start, end] = [path[0], path[path.length - 1]];
      const onEdge = (p: [number, number], b: Box) => (p[0] === b.x || p[0] === b.x + b.w) ? p[1] >= b.y && p[1] <= b.y + b.h : (p[1] === b.y || p[1] === b.y + b.h) && p[0] >= b.x && p[0] <= b.x + b.w;
      expect(onEdge(start, box[from]), `${edge} start`).toBe(true);
      expect(onEdge(end, box[to]), `${edge} end`).toBe(true);
    }
    expect(edges["b>c"][0][0]).toBe(box.b.x + box.b.w);
    expect(edges["b>c"].at(-1)![0]).toBe(box.c.x);
    expect(edges["c>a"][0][0]).toBe(box.c.x);
    expect(edges["c>a"].at(-1)![0]).toBe(box.a.x + box.a.w);
    expect(edges["a>b"][0]).toEqual([box.a.x + box.a.w / 2, box.a.y + box.a.h]);
    expect(edges["a>b"].at(-1)).toEqual([box.b.x + box.b.w / 2, box.b.y]);
    expect(edges["b>a"].length).toBeGreaterThan(2);
  });

  it("names each Design edge that the page cannot draw", () => {
    const page = runTemplate(baseStories(), [], "", edgeDesign());
    expect(page.elements.get("page-errors")?.hidden).toBe(false);
    expect(page.html("page-errors")).toContain("d → ghost");
    expect(page.html("page-errors")).toContain("c → c");
    expect(page.html("page-errors")).not.toContain("a → b");
    expect(runTemplate(baseStories()).elements.get("page-errors")?.hidden).toBe(true);
  });

  it("names each duplicate story ID and each story with a negative or non-numeric estimate", () => {
    const duplicate = baseStories();
    duplicate[2].id = "US-002";
    duplicate[2].deps = ["US-001"];
    const page = runTemplate(duplicate);
    expect(page.elements.get("page-errors")?.hidden).toBe(false);
    expect(page.html("page-errors")).toContain("US-002 appears 2 times");
    const estimates = baseStories();
    estimates[0].mins = -5;
    (estimates[1] as { mins: unknown }).mins = "soon";
    const bad = runTemplate(estimates);
    expect(bad.html("page-errors")).toMatch(/US-001[^<]*estimate/);
    expect(bad.html("page-errors")).toMatch(/US-002[^<]*estimate/);
    expect(bad.html("gantt")).not.toContain("NaN");
  });

  it("shows 0/0 and 0% with no stories", () => {
    const page = runTemplate([]);
    expect(page.html("progress")).toContain("0/0 done");
    expect(page.html("progress")).toContain(">0%<");
    expect(page.html("progress")).toContain('aria-valuenow="0"');
    expect(page.html("progress")).not.toContain("NaN");
  });

  it("keeps a stage anchor in the URL after a deep link opens Design", () => {
    const page = runTemplate(baseStories(), [], "#stage-1");
    expect(page.clicked).toEqual(["tab-design"]);
    expect(page.hashes.at(-1)).toBe("#stage-1");
    const tab = runTemplate(baseStories(), [], "#gantt");
    expect(tab.hashes.at(-1)).toBe("#gantt");
  });

  it("redraws the Gantt scale after a window resize", () => {
    const page = runTemplate(baseStories());
    const left = () => Number(/data-bar="US-002" style="left:([\d.]+)px/.exec(page.html("gantt"))?.[1]);
    const wide = left();
    page.resize(390);
    expect(left()).toBeLessThan(wide);
    page.resize(1280);
    expect(left()).toBe(wide);
  });

  it("keeps a gate at T+0 on the chart and leaves gates out of the total effort", () => {
    const stories = baseStories();
    const gate = stories.find((story) => story.gate)!;
    gate.deps = [];
    gate.mins = 30;
    const page = runTemplate(stories);
    const left = Number(/data-bar="US-003" style="left:(-?[\d.]+)px/.exec(page.html("gantt"))?.[1]);
    expect(left).toBeGreaterThanOrEqual(0);
    expect(page.html("gantt-summary")).toContain("75 min (1.3 h)");
  });
});

describe("spec serve.py", () => {
  const children: ChildProcess[] = [];
  const site = mkdtempSync(join(tmpdir(), "spec-serve-"));
  writeFileSync(join(site, "index.html"), "<!DOCTYPE html><title>spec</title>");
  mkdirSync(join(site, "demo"));
  writeFileSync(join(site, "demo", "index.html"), "<title>demo page</title>");
  writeFileSync(join(site, "demo", "shot.png"), "png");
  mkdirSync(join(site, "evidence"));
  writeFileSync(join(site, "evidence", "notes.md"), "notes");
  mkdirSync(join(site, "pages"));
  writeFileSync(join(site, "pages", "index.html"), "<title>index</title>");
  mkdirSync(join(site, ".agro", "tasks", "demo"), { recursive: true });
  writeFileSync(join(site, ".agro", "tasks", "demo", "prd.json"), "{\"hidden\": true}");
  mkdirSync(join(site, ".git"));
  writeFileSync(join(site, ".git", "config"), "hidden");

  afterAll(() => {
    for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    rmSync(site, { recursive: true, force: true });
  });

  function freePort(): Promise<number> {
    return new Promise((done, fail) => {
      const probe = createServer();
      probe.once("error", fail);
      probe.listen(0, "127.0.0.1", () => {
        const address = probe.address();
        const port = typeof address === "object" && address ? address.port : 0;
        probe.close(() => done(port));
      });
    });
  }

  function start(port: number, passphrase: string, options: string[] = ["--share"]) {
    const child = spawn("python3", [serveScript, "--port", String(port), "--directory", site, ...options], {
      env: { ...process.env, SPEC_PASSPHRASE: passphrase },
      stdio: ["ignore", "pipe", "pipe"],
    });
    children.push(child);
    let stdout = "";
    let stderr = "";
    child.stdout!.on("data", (chunk) => { stdout += chunk; });
    child.stderr!.on("data", (chunk) => { stderr += chunk; });
    const exited = new Promise<number | null>((done) => child.once("exit", (code) => done(code)));
    const ready = new Promise<void>((done, fail) => {
      const timer = setTimeout(() => fail(new Error(`serve.py not ready: ${stderr}`)), 10000);
      child.stdout!.on("data", () => { if (stdout.includes("serving ")) { clearTimeout(timer); done(); } });
      void exited.then((code) => { clearTimeout(timer); fail(new Error(`serve.py exited ${code}: ${stderr}`)); });
    });
    return { child, ready, exited, output: () => ({ stdout, stderr }) };
  }

  function stop(child: ChildProcess): Promise<void> {
    if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
    return new Promise((done) => { child.once("exit", () => done()); child.kill("SIGTERM"); });
  }

  const basic = (user: string, secret: string) => ({ Authorization: `Basic ${Buffer.from(`${user}:${secret}`).toString("base64")}` });

  it("gates the folder behind a set passphrase with --share, binds only 127.0.0.1, and refuses a busy port", async () => {
    const port = await freePort();
    const secret = "test-only-passphrase";
    const server = start(port, secret);
    try {
      await server.ready;
      const url = `http://127.0.0.1:${port}/index.html`;
      const anonymous = await fetch(url);
      expect(anonymous.status).toBe(401);
      expect(anonymous.headers.get("www-authenticate")).toMatch(/^Basic /);
      expect((await fetch(url, { headers: basic("spec", "wrong") })).status).toBe(401);
      const granted = await fetch(url, { headers: basic("spec", secret) });
      expect(granted.status).toBe(200);
      expect(await granted.text()).toContain("<title>spec</title>");
      if (hasSs) {
        const listeners = spawnSync("ss", ["-ltnH", `sport = :${port}`], { encoding: "utf8" }).stdout
          .trim().split("\n").filter(Boolean).map((line) => line.trim().split(/\s+/)[3]);
        expect(listeners).toEqual([`127.0.0.1:${port}`]);
      }
      const busy = start(port, secret);
      busy.ready.catch(() => undefined);
      expect(await busy.exited).not.toBe(0);
      expect(await busy.exited).toBe(1);
      expect(busy.output().stderr).toContain(`cannot bind 127.0.0.1:${port}`);
      expect(server.output().stdout).not.toContain(secret);
      expect(server.output().stderr).not.toContain(secret);
    } finally {
      await stop(server.child);
    }
  });

  it("prints a generated passphrase once with --share when SPEC_PASSPHRASE is unset", async () => {
    const port = await freePort();
    const server = start(port, "");
    try {
      await server.ready;
      const { stdout } = server.output();
      const secret = /^passphrase: (\S+)$/m.exec(stdout)?.[1];
      expect(secret).toBeTruthy();
      expect(stdout.split(secret!).length - 1).toBe(1);
      const url = `http://127.0.0.1:${port}/index.html`;
      expect((await fetch(url)).status).toBe(401);
      expect((await fetch(url, { headers: basic("any", secret!) })).status).toBe(200);
      expect(server.output().stderr).not.toContain(secret!);
    } finally {
      await stop(server.child);
    }
  });

  it("redirects the bare root to the repository index so the cloudflared probe passes, and lists no directory", async () => {
    const port = await freePort();
    const secret = "test-only-passphrase";
    const server = start(port, secret);
    try {
      await server.ready;
      const base = `http://127.0.0.1:${port}`;
      for (const method of ["GET", "HEAD"]) {
        const root = await fetch(`${base}/`, { method, redirect: "manual" });
        expect(root.status, method).toBe(302);
        expect(root.headers.get("location"), method).toBe("/index.html");
        expect(await root.text(), method).toBe("");
      }
      expect(spawnSync("curl", ["-fsS", "-o", "/dev/null", base]).status).toBe(0);
      expect((await fetch(`${base}/index.html`)).status).toBe(401);
      expect((await fetch(`${base}/evidence/`)).status).toBe(401);
      for (const path of ["/evidence", "/evidence/", "/pages", "/pages/", "/pages/?x=1"]) {
        const response = await fetch(`${base}${path}`, { headers: basic("spec", secret), redirect: "manual" });
        expect(response.status, path).toBe(404);
        expect(await response.text(), path).not.toContain("<title>index</title>");
      }
      for (const path of ["/demo", "/demo/"]) {
        const response = await fetch(`${base}${path}`, { headers: basic("spec", secret), redirect: "manual" });
        expect(response.status, path).toBe(404);
        expect(await response.text(), path).not.toContain("demo page");
      }
      const page = await fetch(`${base}/index.html`, { headers: basic("spec", secret) });
      expect(page.status).toBe(200);
      expect(await page.text()).toContain("<title>spec</title>");
      expect((await fetch(`${base}/demo/index.html`)).status).toBe(401);
      const demo = await fetch(`${base}/demo/index.html`, { headers: basic("spec", secret) });
      expect(demo.status).toBe(200);
      expect(await demo.text()).toContain("demo page");
      expect((await fetch(`${base}/demo/shot.png`, { headers: basic("spec", secret) })).status).toBe(200);
      for (const path of ["/.agro/tasks/demo/prd.json", "/.git/config"]) {
        const response = await fetch(`${base}${path}`, { headers: basic("spec", secret), redirect: "manual" });
        expect(response.status, path).toBe(404);
        expect(await response.text(), path).not.toContain("hidden");
      }
      expect((await fetch(`${base}/pages/index.html`, { headers: basic("spec", secret) })).status).toBe(200);
      expect((await fetch(`${base}/evidence/notes.md`, { headers: basic("spec", secret) })).status).toBe(200);
    } finally {
      await stop(server.child);
    }
  });

  it("refuses a symlink that leaves the directory and each dot segment, with credentials", async () => {
    const outside = mkdtempSync(join(tmpdir(), "spec-outside-"));
    writeFileSync(join(outside, "secret.txt"), "outside");
    symlinkSync(join(outside, "secret.txt"), join(site, "escape.txt"));
    symlinkSync(outside, join(site, "escape-dir"));
    writeFileSync(join(site, ".env"), "TOKEN=x");
    mkdirSync(join(site, ".hidden"));
    writeFileSync(join(site, ".hidden", "x"), "hidden");
    writeFileSync(join(site, "evidence", ".notes"), "hidden");
    symlinkSync(".env", join(site, "env"));
    symlinkSync(".git/config", join(site, "cfg"));
    symlinkSync(".git", join(site, "gitdir"));
    const port = await freePort();
    const secret = "test-only-passphrase";
    const server = start(port, secret);
    try {
      await server.ready;
      const base = `http://127.0.0.1:${port}`;
      for (const path of ["/escape.txt", "/escape-dir/secret.txt", "/.env", "/.hidden/x", "/evidence/.notes", "/%2Eenv", "/evidence/../.env", "/env", "/cfg", "/gitdir/config"]) {
        for (const method of ["GET", "HEAD"]) {
          const response = await fetch(`${base}${path}`, { method, headers: basic("spec", secret), redirect: "manual" });
          expect(response.status, `${method} ${path}`).toBe(404);
          expect(await response.text(), path).not.toMatch(/outside|hidden|TOKEN/);
        }
      }
      expect((await fetch(`${base}/.env`)).status).toBe(401);
      expect((await fetch(`${base}/evidence/notes.md`, { headers: basic("spec", secret) })).status).toBe(200);
    } finally {
      await stop(server.child);
    }
    const openPort = await freePort();
    const open = start(openPort, "", []);
    try {
      await open.ready;
      const base = `http://127.0.0.1:${openPort}`;
      for (const path of ["/escape.txt", "/escape-dir/secret.txt", "/.env", "/.hidden/x", "/evidence/.notes", "/%2Eenv", "/evidence/../.env", "/env", "/cfg", "/gitdir/config"]) {
        for (const method of ["GET", "HEAD"]) {
          const response = await fetch(`${base}${path}`, { method, redirect: "manual" });
          expect(response.status, `open ${method} ${path}`).toBe(404);
          expect(await response.text(), path).not.toMatch(/outside|hidden|TOKEN/);
        }
      }
      expect((await fetch(`${base}/evidence/notes.md`)).status).toBe(200);
    } finally {
      await stop(open.child);
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it("serves without a passphrase by default and keeps every other guard", async () => {
    const port = await freePort();
    const server = start(port, "", []);
    try {
      await server.ready;
      const { stdout } = server.output();
      expect(stdout).toContain(`on http://127.0.0.1:${port}/ without a passphrase`);
      expect(stdout).not.toMatch(/^passphrase:/m);
      const base = `http://127.0.0.1:${port}`;
      for (const method of ["GET", "HEAD"]) {
        const root = await fetch(`${base}/`, { method, redirect: "manual" });
        expect(root.status, method).toBe(302);
        expect(root.headers.get("location"), method).toBe("/index.html");
        expect(await root.text(), method).toBe("");
      }
      const index = await fetch(`${base}/index.html`);
      expect(index.status).toBe(200);
      expect(index.headers.get("www-authenticate")).toBeNull();
      expect(await index.text()).toContain("<title>spec</title>");
      const demo = await fetch(`${base}/demo/index.html`);
      expect(demo.status).toBe(200);
      expect(await demo.text()).toContain("demo page");
      expect((await fetch(`${base}/demo/shot.png`)).status).toBe(200);
      for (const path of ["/demo", "/demo/", "/pages/", "/evidence/", "/.agro/tasks/demo/prd.json", "/.git/config"]) {
        const response = await fetch(`${base}${path}`, { redirect: "manual" });
        expect(response.status, path).toBe(404);
        expect(await response.text(), path).not.toMatch(/demo page|<title>index<\/title>|hidden/);
      }
      if (hasSs) {
        const listeners = spawnSync("ss", ["-ltnH", `sport = :${port}`], { encoding: "utf8" }).stdout
          .trim().split("\n").filter(Boolean).map((line) => line.trim().split(/\s+/)[3]);
        expect(listeners).toEqual([`127.0.0.1:${port}`]);
      }
      const busy = start(port, "", []);
      busy.ready.catch(() => undefined);
      expect(await busy.exited).toBe(1);
      expect(busy.output().stderr).toContain(`cannot bind 127.0.0.1:${port}`);
    } finally {
      await stop(server.child);
    }
  });

  it("binds exactly the address that --host names", async () => {
    const port = await freePort();
    const server = start(port, "", ["--host", "127.0.0.2"]);
    try {
      await server.ready;
      expect(server.output().stdout).toContain(`on http://127.0.0.2:${port}/`);
      expect((await fetch(`http://127.0.0.2:${port}/index.html`)).status).toBe(200);
      if (hasSs) {
        const listeners = spawnSync("ss", ["-ltnH", `sport = :${port}`], { encoding: "utf8" }).stdout
          .trim().split("\n").filter(Boolean).map((line) => line.trim().split(/\s+/)[3]);
        expect(listeners).toEqual([`127.0.0.2:${port}`]);
      }
    } finally {
      await stop(server.child);
    }
  });

  it("refuses SPEC_PASSPHRASE without --share and names --share without echoing the value", async () => {
    const port = await freePort();
    const secret = "test-only-passphrase";
    const server = start(port, secret, []);
    server.ready.catch(() => undefined);
    expect(await server.exited).toBe(2);
    expect(server.output().stderr).toContain("--share");
    expect(server.output().stderr).not.toContain(secret);
    expect(server.output().stdout).not.toContain(secret);
  });

  it("refuses a passphrase shorter than 16 characters without echoing it", async () => {
    const port = await freePort();
    const short = "fifteen-chars-x";
    expect(short).toHaveLength(15);
    const server = start(port, short);
    server.ready.catch(() => undefined);
    expect(await server.exited).toBe(2);
    expect(server.output().stderr).toContain("SPEC_PASSPHRASE");
    expect(server.output().stderr).not.toContain(short);
    expect(server.output().stdout).not.toContain(short);
  });

  it("uses only the Python standard library and writes no file", () => {
    const source = readFileSync(serveScript, "utf8");
    const imports = [...source.matchAll(/^(?:import|from) (\w+)/gm)].map((match) => match[1]);
    expect(imports.sort()).toEqual(["argparse", "base64", "binascii", "functools", "hmac", "http", "os", "secrets", "sys"]);
    expect(source).not.toMatch(/open\(|write_text|write_bytes|\.env\b/);
    expect(source).toContain("hmac.compare_digest");
    expect(source).toContain('HOST = "127.0.0.1"');
    expect(source.split("\n").slice(1).some((line) => /^\s*#/.test(line))).toBe(false);
  });
});

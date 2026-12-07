import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const BUILD_INDEX = fileURLToPath(new URL("../build-index.py", import.meta.url));
const HOSTILE_TITLE = "Beta </script><img src=x onerror=alert(1)> &amp; co";

let repo;

function write(relative, content) {
  const file = join(repo, relative);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function git(args, date) {
  const env = { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date };
  const result = spawnSync("git", ["-C", repo, ...args], { encoding: "utf8", env });
  if (result.status !== 0) throw new Error(result.stderr);
}

function commit(date, files) {
  for (const [relative, content] of Object.entries(files)) write(relative, content);
  git(["add", "-A"], date);
  git(["commit", "-q", "-m", date], date);
}

function page(title) {
  return `<!DOCTYPE html><html><head><title>${title}</title></head><body><title>Second</title></body></html>`;
}

function prdJson(passes, extra = {}) {
  return JSON.stringify({ userStories: passes.map((value, index) => ({ id: `US-00${index + 1}`, passes: value })), ...extra });
}

function build(root = repo) {
  const result = spawnSync("python3", [BUILD_INDEX, root], { encoding: "utf8" });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function html(root = repo) {
  return readFileSync(join(root, "index.html"), "utf8");
}

function entries(text) {
  const match = text.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/);
  return JSON.parse(match[1]);
}

beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), "build-index-"));
  git(["init", "-q"], "2024-01-01T00:00:00Z");
  git(["config", "user.email", "fixture@example.invalid"], "2024-01-01T00:00:00Z");
  git(["config", "user.name", "fixture"], "2024-01-01T00:00:00Z");
  git(["config", "commit.gpgsign", "false"], "2024-01-01T00:00:00Z");
  commit("2024-01-01T00:00:00Z", {
    "index.html": page("Old root index"),
    "alpha/index.html": page("Alpha &amp; Spec"),
    ".hidden/x/index.html": page("Hidden"),
    "a/b/c/index.html": page("Too deep"),
  });
  commit("2024-02-01T00:00:00Z", {
    "beta/index.html": page(HOSTILE_TITLE),
    ".agro/tasks/beta/prd.json": prdJson([true, false]),
  });
  commit("2024-03-01T00:00:00Z", { "docs/gamma/index.html": page("Gamma\n    Docs") });
  commit("2024-04-01T00:00:00Z", {
    ".agro/tasks/alpha/prd.json": prdJson([true, true]),
    ".agro/tasks/alpha/prd.md": "# PRD: Ignored Heading\n",
    "zeta/index.html": "<!DOCTYPE html><html><body>no title</body></html>",
    ".agro/tasks/zeta/prd.json": "{not json",
  });
  commit("2024-05-01T00:00:00Z", { ".agro/tasks/delta/prd.md": "intro\n# PRD: Delta Plan\n# Later\n" });
  commit("2024-06-01T00:00:00Z", {
    ".agro/tasks/epsilon/prd.json": prdJson([true], { blocked: "waiting on operator" }),
    ".agro/tasks/evidence-only/evidence/log.txt": "evidence\n",
  });
});

afterAll(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe("build-index.py", () => {
  test("is executable", () => {
    expect(statSync(BUILD_INDEX).mode & 0o111).not.toBe(0);
  });

  test("prints the count of linked pages", () => {
    const result = build();
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("indexed 4 pages\n");
  });

  test("lists joins, exclusions, fields, and order", () => {
    build();
    expect(entries(html())).toEqual([
      { path: null, slug: "epsilon", title: "epsilon", status: "blocked", stories: ["US-001"], date: "2024-06-01T00:00:00+00:00" },
      { path: null, slug: "delta", title: "Delta Plan", status: "page", stories: [], date: "2024-05-01T00:00:00+00:00" },
      { path: "alpha/index.html", slug: "alpha", title: "Alpha & Spec", status: "done", stories: ["US-001", "US-002"], date: "2024-04-01T00:00:00+00:00" },
      { path: "zeta/index.html", slug: "zeta", title: "zeta", status: "page", stories: [], date: "2024-04-01T00:00:00+00:00" },
      { path: "docs/gamma/index.html", slug: "gamma", title: "Gamma Docs", status: "page", stories: [], date: "2024-03-01T00:00:00+00:00" },
      { path: "beta/index.html", slug: "beta", title: HOSTILE_TITLE.replace("&amp;", "&"), status: "in progress 1/2", stories: ["US-001", "US-002"], date: "2024-02-01T00:00:00+00:00" },
    ]);
  });

  test("escapes the data block and makes no external reference", () => {
    build();
    const text = html();
    expect(text).not.toContain("</script><img");
    expect(text).not.toContain("<img");
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).not.toMatch(/<[^>]*\s(src|href)=/);
    expect(text).not.toContain("innerHTML");
  });

  test("gives the same bytes on a second run", () => {
    build();
    const first = html();
    build();
    expect(html()).toBe(first);
  });

  test("falls back to the file modification time outside git", () => {
    const plain = mkdtempSync(join(tmpdir(), "build-index-plain-"));
    try {
      mkdirSync(join(plain, "solo"));
      writeFileSync(join(plain, "solo", "index.html"), page("Solo"));
      utimesSync(join(plain, "solo", "index.html"), 1700000000, 1700000000);
      expect(build(plain).stdout).toBe("indexed 1 pages\n");
      expect(entries(html(plain))).toEqual([
        { path: "solo/index.html", slug: "solo", title: "Solo", status: "page", stories: [], date: "2023-11-14T22:13:20+00:00" },
      ]);
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
  });
});

class FakeNode {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.textContent = "";
    this.value = "";
    this.listeners = {};
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }
  setAttribute(name, value) {
    this[name] = value;
  }
  text() {
    return this.textContent + this.children.map((child) => child.text()).join("");
  }
}

function renderedPage(root = repo) {
  build(root);
  const text = html(root);
  const script = text.match(/<script>([\s\S]*?)<\/script>/)[1];
  const data = text.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)[1];
  const nodes = { data: new FakeNode("script"), search: new FakeNode("input"), sort: new FakeNode("select"), list: new FakeNode("ul"), count: new FakeNode("span") };
  nodes.data.textContent = data;
  nodes.sort.value = "newest";
  const document = { getElementById: (id) => nodes[id], createElement: (tag) => new FakeNode(tag) };
  vm.runInNewContext(script, { document });
  const titles = () => nodes.list.children.map((item) => item.children[0].textContent);
  return { nodes, titles };
}

describe("inline script", () => {
  test("renders every entry newest first with a count", () => {
    const { nodes, titles } = renderedPage();
    expect(titles()).toEqual(["epsilon", "Delta Plan", "Alpha & Spec", "zeta", "Gamma Docs", HOSTILE_TITLE.replace("&amp;", "&")]);
    expect(nodes.count.textContent).toBe("6 of 6");
    expect(nodes.list.children[2].children[0].href).toBe("./alpha/index.html");
    expect(nodes.list.children[0].children[0].tag).toBe("span");
  });

  test("links each page through a percent-encoded relative URL", () => {
    const plain = mkdtempSync(join(tmpdir(), "build-index-href-"));
    try {
      for (const directory of ["javascript:alert(1)", "a#b", "docs/q?r%s"]) {
        mkdirSync(join(plain, directory), { recursive: true });
        writeFileSync(join(plain, directory, "index.html"), page(directory));
      }
      const { nodes } = renderedPage(plain);
      const links = Object.fromEntries(nodes.list.children.map((item) => [item.children[0].textContent, item.children[0].href]));
      expect(links).toEqual({
        "javascript:alert(1)": "./javascript%3Aalert(1)/index.html",
        "a#b": "./a%23b/index.html",
        "docs/q?r%s": "./docs/q%3Fr%25s/index.html",
      });
      expect(entries(html(plain)).map((item) => item.path).sort()).toEqual(["a#b/index.html", "docs/q?r%s/index.html", "javascript:alert(1)/index.html"]);
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
  });

  test("filters without case across title, slug, status, stories, and path", () => {
    const { nodes, titles } = renderedPage();
    const filter = (value) => {
      nodes.search.value = value;
      nodes.search.listeners.input();
      return titles();
    };
    expect(filter("GAMMA docs")).toEqual(["Gamma Docs"]);
    expect(filter("EPSILON")).toEqual(["epsilon"]);
    expect(filter("In Progress")).toEqual([HOSTILE_TITLE.replace("&amp;", "&")]);
    expect(filter("us-002")).toEqual(["Alpha & Spec", HOSTILE_TITLE.replace("&amp;", "&")]);
    expect(filter("docs/")).toEqual(["Gamma Docs"]);
    expect(nodes.count.textContent).toBe("1 of 6");
  });

  test("sorts oldest first and by title", () => {
    const { nodes, titles } = renderedPage();
    nodes.sort.value = "oldest";
    nodes.sort.listeners.change();
    expect(titles()).toEqual([HOSTILE_TITLE.replace("&amp;", "&"), "Gamma Docs", "Alpha & Spec", "zeta", "Delta Plan", "epsilon"]);
    nodes.sort.value = "title";
    nodes.sort.listeners.change();
    expect(titles()).toEqual(["Alpha & Spec", HOSTILE_TITLE.replace("&amp;", "&"), "Delta Plan", "epsilon", "Gamma Docs", "zeta"]);
  });
});
